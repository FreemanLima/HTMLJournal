"""Zip the Junk Jar add-on for upload to addons.mozilla.org.

manifest.json has to sit at the top of the zip (not inside an 'extension' folder).
"""
import json
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source = root / 'extension'
version = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))['version']
out = root / 'web-ext-artifacts' / f'junk-jar-{version}.zip'
out.parent.mkdir(exist_ok=True)

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for path in sorted(source.rglob('*')):
        if path.is_file() and path.name != 'README.md' and not path.name.startswith('.'):
            z.write(path, path.relative_to(source).as_posix())
    print(*z.namelist(), sep='\n')

print(f'\nUpload this file: {out}')
