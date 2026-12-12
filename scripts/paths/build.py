"""Rebuild the extended path index from a local source cache. No network access."""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

from preview import build as preview
from publish import build_guides, fill
from verify import verify

folder = Path(__file__).resolve().parent
root = folder.parents[1]


def main(sources, work):
    manifest = json.loads((root / "data-audit/paths-sources.json").read_text())
    files = []
    for source in manifest["sources"]:
        path = sources / source["file"]
        with path.open("rb") as handle:
            digest = hashlib.file_digest(handle, "sha256").hexdigest()
        if path.stat().st_size != source["bytes"] or digest != source["sha256"]:
            raise ValueError("Check source version: " + str(path))
        if path.suffix == ".pbf":
            files.append(path)
    if len(files) != 50:
        raise ValueError("Expected 50 regional extracts")
    # Keep the two lower-memory stages in their own processes. Never load external pickle files.
    work.mkdir(exist_ok=False, parents=True)
    for sub in ["index", "paths", "ideas"]:
        (work / sub).mkdir()

    def run(script, dest, src):
        subprocess.run([sys.executable, folder / script, work / dest, src], check=True)

    for file in files:
        run("extract.py", "index", file)
        run("network.py", "paths", file)
        run("ideas.py", "ideas", work / "paths" / (file.name.split(".")[0] + ".pickle"))
    verify(work)
    fill(work, build_guides(work, sources))
    preview()


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
