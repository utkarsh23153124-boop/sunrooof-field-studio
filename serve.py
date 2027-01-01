"""Run the private field workspace locally, optionally with its panel catalogue."""
import argparse
from hashlib import sha256
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

APP = Path(__file__).resolve().parent
CLIPS = {'voice/'+f.name for f in (APP / 'voice').glob('*.m4a')}
SHELL = {
    'offline-worker.js', 'field-flow.js','object-measurements.js','sync-health.js','measurements.js','measurement-inputs.js', 'room-management.js', 'kitchen.js',
    'plane-points.js', 'kitchen-ui.js', 'kitchen.css', 'field-flow.css',
    'studio.css', 'site-media.css', 'site-media.js', 'media-store.js',
    'guidance.css', 'guidance.js', 'measurement-lessons.js', 'field-language.js',
    'style.css', 'laptop.css', 'cloud-store.js', 'cloud.js',
    'vendor/supabase/supabase-2.121.0.js', 'vendor/supabase/LICENSE', 'app.js', 'object-commands.js',
    'footprints.js', 'room-shapes.js', 'room-preview.js', 'room-scene.js',
    'room-photo.js', 'room-tour.js', 'room-samples.js', 'room-finishes.js',
    'finishes/Marble001.webp', 'finishes/interior_tiles.webp', 'finishes/oak_wood_planks.webp', 'finishes/rough_linen.webp',
    'finishes/sunny_vondelpark.webp', 'finishes/white_oak_veneer.webp', 'finishes/white_plaster_02.webp', 'room-panels.js',
    'room-planters.js', 'room-inspect.js', 'room-controls.js', 'daylight.js',
    'daylight.css', 'room-walk.js','room-navigation.js','room-map.js', 'room-joints.js', 'room-studio.css',
    'workspace.css', 'workspace-security.js', 'vendor/three/three.js', 'vendor/three/LICENSE',
    'spoken-run.js', 'openings.js', 'quotation.js', 'quote-rooms.js',
    'quotation/client-name.js', 'quotation/commercial.js', 'quotation/country-pricing.js', 'quotation/revision.js',
    'quotation/quotation-document.js', 'plan-view.js', 'survey-storage.js', 'edit-history.js',
    'model.js', 'cad.js', 'placement.js', 'placement-worker.js',
    'product-view.js', 'post-pdf.js', 'marked-areas.js', 'measure-tools.js',
    'plan-measure.js', 'curves.js', 'guides.js', 'handoff.js',
    'dxf-template.js', 'manifest.webmanifest', 'field-180.png', 'field-192.png',
    'field-512.png', 'brand/gallery/GR-cover.webp', 'brand/gallery/MI-BZ-1.jpg', 'brand/gallery/CL-TK-2.jpg',
    'brand/Original-Light.woff2', 'brand/DM-Sans-Regular.woff2',
}
PLANNER = {'vendor/pdf-lib/pdf-lib.esm.min.js', 'src/panel-geometry.js', 'src/planner-interactions.js', 'src/post-handoff.js', 'src/manual-room.js', 'src/area-rotation.js', 'src/engine.js', 'src/quote.js', 'src/obstacle-tools.js', 'src/country-pricing.js',
           'src/gcc-pricebook.js', 'data/rules.json', 'data/catalog.json'}


def planner_worker(worker, planner):
    """Only the private loopback server adds a planner to the offline shell."""
    # Refresh the complete snapshot on engine, catalogue or field edits.
    revision = sha256()
    for name in sorted(SHELL | CLIPS | {'index.html'}):
        revision.update((APP / name).read_bytes())
    modules = sorted(PLANNER) if planner else []
    for name in modules:
        revision.update((planner / name).read_bytes())
    config = {'clips': sorted(CLIPS), 'revision': revision.hexdigest(),
              'assets': ['/planner/' + name for name in modules]}
    return ('self.fieldPlanner = ' + json.dumps(config) + ';\n').encode() + worker


class Workspace(SimpleHTTPRequestHandler):
    def send_head(self):
        name = urlsplit(self.path).path.lstrip('/')
        # The field entry uses its own asset URLs. Installed legacy workers at
        # the origin cannot serve an old shell or module for these paths.
        if name.startswith('field/'):
            name = name[len('field/'):]
            if name not in ('', 'index.html') and name not in SHELL and name not in CLIPS:
                self.send_error(404)
                return None
        if name == 'private-pricing.json' and self.server.prices:
            if self.headers.get('Host') not in ('127.0.0.1:'+str(self.server.server_port),'localhost:'+str(self.server.server_port)):
                self.send_error(403)
                return None
            data = self.server.prices.read_bytes()
            self.send_response(200)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            return BytesIO(data)
        if name in ('', 'index.html'):
            shell = (APP / 'index.html').read_bytes()
            if self.server.planner:
                shell = shell.replace(b'<html lang="en">', b'<html lang="en" data-planner-root="/planner/">')
            if CLIPS:
                shell = shell.replace(b'<html lang="en"', b'<html lang="en" data-guide-audio')
            if self.server.prices:
                shell = shell.replace(b'<html lang="en"', b'<html lang="en" data-local-pricing')
            self.send_response(200)
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(shell)))
            self.end_headers()
            return BytesIO(shell)
        if name in SHELL or name in CLIPS:
            file = APP / name
        elif name.startswith('planner/') and name[8:] in PLANNER and self.server.planner:
            file = self.server.planner / name[8:]
        else:
            self.send_error(404)
            return None
        try:
            data = file.read_bytes()
            if name == 'offline-worker.js' and (self.server.planner or CLIPS):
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
    parser.add_argument('--prices', type=Path)
    parser.add_argument('--planner', type=Path)
    parser.add_argument('--port', type=int, default=5098)
    parser.add_argument('--bind', default='127.0.0.1', help='Local interface for the standalone measurement app')
    args = parser.parse_args()
    if args.prices and (not args.planner or not args.prices.is_file()):
        parser.error('Use --planner and an authorised private quotation file')
    if args.planner and args.bind != '127.0.0.1':
        parser.error('Use loopback for the private planner, or omit --planner for a phone survey')
    if args.planner and any(not (args.planner / name).is_file() for name in PLANNER):
        parser.error('Planner checkout is missing catalogue or engine files')
    with ThreadingHTTPServer((args.bind, args.port), Workspace) as server:
        server.prices = args.prices
        server.planner = args.planner
        server.serve_forever()
