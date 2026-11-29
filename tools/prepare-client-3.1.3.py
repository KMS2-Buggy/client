"""Prepare client 3.1.3 using only the rebuilt XML pair; preserve all other manifest entries."""
import datetime as dt
import hashlib
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent.parent
BASE = "3.1.2"
VERSION = "3.1.3"
REPO = "buggywhiletrue/client"
TAG = "client-v" + VERSION

def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest().upper()

def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")

latest = json.loads((ROOT / "latest.json").read_text(encoding="utf-8-sig"))
if latest["clientVersion"] != BASE:
    raise SystemExit("Current client version changed; refusing to overwrite latest.json.")
source_manifest = ROOT / "manifests" / ("client-" + BASE + ".json")
if source_manifest.stat().st_size != latest["manifest"]["size"] or sha256(source_manifest) != latest["manifest"]["sha256"].upper():
    raise SystemExit("Base manifest hash/size mismatch.")
manifest = json.loads(source_manifest.read_text(encoding="utf-8-sig"))
if manifest["clientVersion"] != BASE:
    raise SystemExit("Unexpected base manifest version.")
stamp = dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
manifest.update(clientVersion=VERSION, releaseTag=TAG, generatedAtUtc=stamp)
latest.update(clientVersion=VERSION, releaseTag=TAG, generatedAtUtc=stamp)
out = ROOT / "_release"
out.mkdir(exist_ok=True)
installed_delta = 0
download_delta = 0
for ext in ("m2d", "m2h"):
    rel = f"Data/Xml.{ext}"
    matches = [entry for entry in manifest["files"] if entry["path"] == rel]
    if len(matches) != 1:
        raise SystemExit(f"Missing/duplicate manifest entry: {rel}")
    entry = matches[0]
    if entry["delivery"] != "file" or len(entry["assets"]) != 1:
        raise SystemExit(f"Unexpected delivery structure: {rel}")
    src = ROOT / "_xml" / f"Xml.{ext}"
    name = f"Data__Xml.{ext}"
    dst = out / name
    if not src.is_file() or src.stat().st_size <= 0:
        raise SystemExit(f"Missing or empty packed file: {src}")
    shutil.copyfile(src, dst)
    size = dst.stat().st_size
    digest = sha256(dst)
    installed_delta += size - entry["size"]
    download_delta += size - entry["assets"][0]["size"]
    entry.update(size=size, sha256=digest)
    entry["assets"] = [dict(name=name, size=size, sha256=digest, url=f"https://github.com/{REPO}/releases/download/{TAG}/{name}")]
    print(f"{rel}: {size} bytes SHA256 {digest}")
manifest["totalInstalledBytes"] += installed_delta
manifest["totalDownloadBytes"] += download_delta
new_path = ROOT / "manifests" / ("client-" + VERSION + ".json")
if new_path.exists():
    raise SystemExit("3.1.3 manifest already exists; refusing overwrite.")
dump(new_path, manifest)
latest["manifest"] = dict(url=f"https://raw.githubusercontent.com/{REPO}/main/manifests/client-{VERSION}.json", size=new_path.stat().st_size, sha256=sha256(new_path))
latest["releaseUrl"] = f"https://github.com/{REPO}/releases/tag/{TAG}"
dump(ROOT / "latest.json", latest)
print("Prepared 3.1.3 manifest and atomic XML pair.")
