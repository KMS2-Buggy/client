import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

version = '3.1.4'
tag = f'client-v{version}'
repo = 'buggywhiletrue/client'
release_url = f'https://github.com/{repo}/releases/tag/{tag}'
download = f'https://github.com/{repo}/releases/download/{tag}'
release = Path('release')
manifest = json.loads(Path('manifests/client-3.1.3.json').read_text(encoding='utf-8-sig'))
now = datetime.now(timezone.utc).isoformat()
manifest.update(clientVersion=version, releaseTag=tag, generatedAtUtc=now)
for extension in ('m2d', 'm2h'):
    asset = release / f'Data__Xml.{extension}'
    size = asset.stat().st_size
    sha = hashlib.file_digest(asset.open('rb'), 'sha256').hexdigest().upper()
    entry, = (row for row in manifest['files'] if row['path'] == f'Data/Xml.{extension}')
    entry.update(size=size, sha256=sha, assets=[
        dict(name=asset.name, size=size, sha256=sha, url=f'{download}/{asset.name}')
    ])
manifest['totalInstalledBytes'] = sum(row['size'] for row in manifest['files'])
manifest['totalDownloadBytes'] = sum(asset['size'] for row in manifest['files'] for asset in row['assets'])
manifest_path = Path('manifests') / f'client-{version}.json'
manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
manifest_bytes = manifest_path.read_bytes()
latest = json.loads(Path('latest.json').read_text(encoding='utf-8-sig'))
assert latest['clientVersion'] == '3.1.3'
latest.update(clientVersion=version, releaseTag=tag, releaseUrl=release_url, generatedAtUtc=now, manifest={
    'url': f'https://raw.githubusercontent.com/{repo}/main/{manifest_path.as_posix()}',
    'size': len(manifest_bytes),
    'sha256': hashlib.sha256(manifest_bytes).hexdigest().upper(),
})
Path('latest.json').write_text(json.dumps(latest, indent=2)+'\n', encoding='utf-8')
