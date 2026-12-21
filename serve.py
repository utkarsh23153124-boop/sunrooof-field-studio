"""Run the private field workspace locally, optionally with its Sunrooof catalogue."""
import argparse
from hashlib import sha256
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

APP = Path(__file__).resolve().parent
SHELL = {'cloud-store.js','cloud.js','vendor/supabase/supabase-2.117.2.js','vendor/supabase/LICENSE','app.js','plan-view.js', 'style.css', 'model.js','cad.js', 'placement.js','placement-worker.js', 'product-view.js','post-pdf.js','marked-areas.js', 'curves.js', 'guides.js', 'handoff.js',
         'manifest.webmanifest', 'field-180.png', 'field-192.png', 'field-512.png',
         'brand/wordmark.png', 'brand/Original-Light.woff2', 'brand/DM-Sans-Regular.woff2',
         'offline-worker.js', 'survey-storage.js', 'dxf-template.js'}
PLANNER = {'vendor/pdf-lib/pdf-lib.esm.min.js', 'src/panel-geometry.js', 'src/planner-interactions.js', 'src/post-handoff.js', 'src/manual-room.js', 'src/area-rotation.js', 'src/engine.js', 'src/quote.js', 'src/obstacle-tools.js', 'src/country-pricing.js',
           'src/gcc-pricebook.js', 'data/rules.json', 'data/catalog.json'}


def planner_worker(worker, planner):
    """Only the private loopback server adds a planner to the offline shell."""
    # Refresh the complete snapshot on engine, catalogue or field edits.
    revision = sha256()
    for name in sorted(SHELL | {'index.html'}):
        revision.update((APP / name).read_bytes())
    for name in sorted(PLANNER):
        revision.update((planner / name).read_bytes())
    config = {'revision': revision.hexdigest(),
              'assets': ['/planner/' + name for name in sorted(PLANNER)]}
    return ('self.fieldPlanner = ' + json.dumps(config) + ';\n').encode() + worker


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
            if name == 'offline-worker.js' and self.server.planner:
                data = planner_worker(data, self.server.planner)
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
