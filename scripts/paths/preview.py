"""Build small, north-up route thumbnails independently of full-resolution path tiles."""

import json
import math
from pathlib import Path

from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[2]
alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_"


def preview(parts):
    points = [p for line in parts for p in line]
    xx, yy = zip(*points)
    x0 = (min(xx) + max(xx)) / 2
    y0 = (min(yy) + max(yy)) / 2
    c = math.cos(math.radians(y0))
    scale = 62 / max((max(xx) - min(xx)) * c, max(yy) - min(yy), 1e-7)
    if len(parts) > 45:
        return ""

    def project(line):
        raw = [((x - x0) * c * scale + 31.5, (y0 - y) * scale + 31.5) for x, y in line]
        return "".join(
            alphabet[round(x)] + alphabet[round(y)]
            for x, y in LineString(raw).simplify(0.74, preserve_topology=False).coords
        )

    return ".".join(project(line) for line in parts)


def decode(s):
    points = []
    value = offset = 0
    last = [0, 0]
    i = 0
    for char in s:
        v = ord(char) - 63
        value |= (v & 31) << offset
        offset += 5
        if v < 32:
            last[i] += (value >> 1) ^ -(value & 1)
            if i:
                points.append((last[0] / 1e6, last[1] / 1e6))
            i = 1 - i
            value = offset = 0
    return points


def build():
    out = {}
    base = json.loads((ROOT / "data/catalogue.json").read_text())
    for path in sorted((ROOT / "data").glob("geometry-*.json")):
        chunk = json.loads(path.read_text())
        for w in base["routes"]:
            if w.get("geometryFile") != "data/" + path.name:
                continue
            g = chunk[w.get("geometryId") or w["id"]]
            out[w["id"]] = preview(
                [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
            )
    for path in sorted((ROOT / "data/paths").glob("*-*.json")):
        for key, val in json.loads(path.read_text()).items():
            out[key] = preview(
                [decode(v) for v in (val[:1] if key.startswith("idea-") else val)]
            )
    out = {k: v for k, v in out.items() if v}
    (ROOT / "data/paths/outlines.json").write_text(
        json.dumps(out, separators=(",", ":")) + "\n"
    )
    print("Card outlines:", len(out))


if __name__ == "__main__":
    build()
