"""Package only allowlisted public assets. Keep survey and planner files private."""
import argparse
import json
import re
from zipfile import ZipFile, ZIP_DEFLATED

from serve import APP, SHELL


def build(path):
    assets = SHELL | {'index.html'}
    worker = (APP / 'offline-worker.js').read_text(encoding='utf8')
    paths = re.search(r'const assets\s*=\s*(\[.*?\])', worker, re.S)
    if not paths or set(json.loads(paths[1].replace("'", '"'))) != assets - {'offline-worker.js'}:
        raise ValueError('Offline and server assets differ. Review the app files before packaging.')
    for name in assets:
        file = APP / name
        if not file.is_file() or file.resolve() != file or not file.stat().st_size:
            raise ValueError(f'Missing, linked or empty app asset {name}')
    with ZipFile(path, 'x', ZIP_DEFLATED) as package:
        for name in sorted(assets):
            package.write(APP / name, 'field/' + name)
        package.write(APP / 'PILOT.md', 'PILOT.md')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', help='New zip file')
    build(parser.parse_args().destination)
