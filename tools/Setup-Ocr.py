"""Install pinned official OCR language data into the ignored local cache."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

REVISION = '87416418657359cb625c412a48b6e1d6d41c29bd'
target = Path(__file__).resolve().parents[1] / '.cache/ocr/tessdata'
target.mkdir(parents=True, exist_ok=True)
manifest = {'repository': 'https://github.com/tesseract-ocr/tessdata_fast',
            'revision': REVISION, 'files': {}}
for name in ('eng.traineddata', 'vie.traineddata', 'LICENSE'):
    url = f'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/{REVISION}/{name}'
    with urlopen(url, timeout=60) as response:
        content = response.read(20 * 1024 * 1024 + 1)
    if not content or len(content) > 20 * 1024 * 1024:
        raise RuntimeError('Invalid OCR download size')
    (target / name).write_bytes(content)
    manifest['files'][name] = {'url': url, 'sha256': hashlib.sha256(content).hexdigest()}
    print(f'{name}: {len(content)} bytes')
(target / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
print(f'OCR data ready: {target}')
