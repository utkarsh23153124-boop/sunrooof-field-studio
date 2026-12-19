"""Run the private field workspace locally, optionally with its Sunrooof catalogue."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

APP = Path(__file__).resolve().parent
SHELL = {'app.js', 'style.css', 'model.js','cad.js', 'placement.js', 'curves.js', 'guides.js', 'handoff.js',
         'manifest.webmanifest', 'field-180.png', 'field-192.png', 'field-512.png',
         'brand/wordmark.png', 'brand/Original-Light.woff2', 'brand/DM-Sans-Regular.woff2',
         'offline-worker.js', 'survey-storage.js', 'dxf-template.js'}
PLANNER = {'src/post-handoff.js', 'src/manual-room.js', 'src/area-rotation.js', 'src/engine.js', 'src/quote.js', 'src/obstacle-tools.js', 'src/country-pricing.js',
           'src/gcc-pricebook.js', 'data/rules.json', 'data/catalog.json'}


class Workspace(SimpleHTTPRequestHandler):
    def send_head(self):
        name = urlsplit(self.path).path.lstrip('/')
        # The field entry uses its own asset URLs. Installed legacy workers at
        # the origin cannot serve an old shell or module for these paths.
        if name.startswith('field/'):
            name = name[len('field/'):]
            if name not in ('', 'index.html') and name not in SHELL:
                self.send_error(404)
                return None
        if name in ('', 'index.html'):
            shell = (APP / 'index.html').read_bytes()
            if self.server.planner:
                shell = shell.replace(b'<html lang="en">', b'<html lang="en" data-planner-root="/planner/">')
            self.send_response(200)
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(shell)))
            self.end_headers()
            return BytesIO(shell)
        if name in SHELL:
            file = APP / name
        elif name.startswith('planner/') and name[8:] in PLANNER and self.server.planner:
            file = self.server.planner / name[8:]
        else:
            self.send_error(404)
            return None
        try:
            data = file.read_bytes()
        except OSError:
            self.send_error(404)
            return None
        self.send_response(200)
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Content-Type', self.guess_type(str(file)))
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        return BytesIO(data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--planner', type=Path)
    parser.add_argument('--port', type=int, default=5098)
    parser.add_argument('--bind', default='127.0.0.1', help='Local interface for the standalone measurement app')
    args = parser.parse_args()
    if args.planner and args.bind != '127.0.0.1':
        parser.error('Use loopback for the private planner, or omit --planner for a phone survey')
    if args.planner and any(not (args.planner / name).is_file() for name in PLANNER):
        parser.error('Planner checkout is missing catalogue or engine files')
    with ThreadingHTTPServer((args.bind, args.port), Workspace) as server:
        server.planner = args.planner
        server.serve_forever()
