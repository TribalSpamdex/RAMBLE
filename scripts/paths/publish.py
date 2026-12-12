"""Create an additive, spatially sorted catalogue overlay and lazy route files."""

import collections
import hashlib
import json
import math
import pickle
import re
import sys
import unicodedata
from pathlib import Path

import shapely
from shapely.geometry import LineString
from shapely.ops import linemerge, polygonize, unary_union

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data/paths"
AUDIT = ROOT / "data-audit"
MILE = 1609.344


def text(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def read(path):
    return json.loads(path.read_text())


def norm(name):
    return re.sub(
        "[^a-z0-9]+",
        " ",
        unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower(),
    ).strip()


def words(name):
    return set(norm(name).split()) - set(
        "the of a to from and circular linear trail walk route path walking loop way".split()
    )


def metres(line):
    rad = math.pi / 180

    def dist(a, b):
        h = (
            math.sin(rad * (a[1] - b[1]) / 2) ** 2
            + math.cos(rad * a[1])
            * math.cos(rad * b[1])
            * math.sin(rad * (a[0] - b[0]) / 2) ** 2
        )
        return 12742017.6 * math.asin(math.sqrt(h))

    return sum(dist(a, b) for a, b in zip(line, line[1:]))


def normalize(line):
    coords = []
    for x, y in line:
        p = [round(x, 6), round(y, 6)]
        if not coords or coords[-1] != p:
            coords.append(p)
    return coords


def encode(line):
    # Signed deltas in millionths of a degree, longitude first.
    out = []
    p = [0, 0]
    for point in line:
        for i, v in enumerate(point):
            q = round(v * 1e6)
            d = q - p[i]
            p[i] = q
            v = (d << 1) ^ (d >> 31)
            while v >= 32:
                out.append(chr((v & 31) + 95))
                v >>= 5
            out.append(chr(v + 63))
    return "".join(out)


def bounds(lines):
    x, y = zip(*(point for line in lines for point in line))
    return [min(x), min(y), max(x), max(y)]


def in_range(b):
    return b[0] >= -9 and b[1] >= 49.8 and b[2] <= 2.5 and b[3] <= 61.3


def gridkey(box):
    x, y = [round((a + b) * 50) for a, b in zip(box, box[2:])]
    x += 900
    y -= 4980
    return sum(
        ((x >> i) & 1) << (2 * i) | ((y >> i) & 1) << (2 * i + 1) for i in range(11)
    )


def load(index, sources):
    rels = {}
    ways = {}
    borders = {}
    irish = set()
    for file in sorted(index.glob("*.pickle")):
        with file.open("rb") as stream:
            r, w, b = pickle.load(stream)
        rels.update(r)
        ways.update(w)
        borders.update(b)
        if file.stem.startswith("ireland"):
            irish.update(r)
    for i in [160844041, 160844042]:
        data = read(sources / f"{i}.json")["elements"]
        nodes = {n["id"]: (n["lon"], n["lat"]) for n in data if n["type"] == "node"}
        ids = next(w["nodes"] for w in data if w["id"] == i and w["type"] == "way")
        ways[i] = (ids[0], ids[-1], [nodes[n] for n in ids], False)
    areas = {}
    for iso, name in [
        ("GB-SCT", "Scotland"),
        ("GB-WLS", "Wales"),
        ("GB-NIR", "Northern Ireland"),
    ]:
        poly = unary_union(list(polygonize([ways[i][2] for i in borders[iso]])))
        assert poly.area > {"GB-SCT": 10, "GB-WLS": 4, "GB-NIR": 2}[iso], (
            name,
            poly.area,
        )
        shapely.prepare(poly)
        areas[name] = poly
    return rels, ways, areas, irish


def nation(point, areas):
    for name, poly in areas.items():
        if shapely.contains_xy(poly, *point):
            return name
    return "England"


def members(i, rels, parents=()):
    if i in parents or len(parents) > 8 or i not in rels:
        raise ValueError("missing or nested relation")
    for kind, j, role in rels[i][1]:
        if kind == "r":
            yield from members(j, rels, parents + (i,))
        else:
            yield j


def route(ids, rels, ways, areas, irish):
    refs = list(dict.fromkeys(j for i in ids for j in members(i, rels)))
    if not refs or any(j not in ways for j in refs):
        raise ValueError("missing ways")
    if any(ways[j][3] for j in refs):
        raise ValueError("restricted or unavailable section")
    parts = [ways[j][2] for j in refs]
    if not in_range(bounds(parts)):
        raise ValueError("outside scope")
    if any(i in irish for i in ids) and not all(
        areas["Northern Ireland"].covers(LineString(line)) for line in parts
    ):
        raise ValueError("outside Northern Ireland")
    # Endpoints must agree in OSM identity as well as coordinates.
    ends = {}
    for j in refs:
        start, end, part, _ = ways[j]
        for p, node in [(part[0], start), (part[-1], end)]:
            if ends.setdefault(p, node) != node:
                raise ValueError("ambiguous junction")
    merged = linemerge(parts)
    lines = [merged] if merged.geom_type == "LineString" else list(merged.geoms)
    # Light simplification of long relation lines. Never add a segment between parts.
    ls = [normalize(l.simplify(0.000014).coords) for l in lines if l.length > 0]
    ls = [line for line in ls if len(line) > 1]
    if not ls:
        raise ValueError("empty")
    return ls, sum(metres(line) for line in ls)


def rows_of_names(rows):
    for row in rows:
        yield (
            row["id"],
            norm(row["name"]),
            words(row["name"]),
            row.get("nation"),
            row.get("lat"),
            row.get("lon"),
        )


def duplicate(name, n, box, names):
    s = norm(name)
    t = words(name)
    for rid, short, other, region, lat, lon in names:
        if short == s:
            return rid
        if region not in (n, "United Kingdom"):
            continue
        if lat is not None and not (
            box[1] - 0.015 < lat < box[3] + 0.015
            and box[0] - 0.024 < lon < box[2] + 0.024
        ):
            continue
        if len(t & other) / max(1, len(t | other)) >= 0.60:
            return rid
    return None


def build_guides(build, sources):
    rels, ways, areas, irish = load(build / "index", sources)
    base = read(ROOT / "data/catalogue.json")["routes"]
    used = {int(i) for r in base for i in r.get("osmRelations", [])}
    used.update(int(r["osm"]) for r in read(AUDIT / "dedup-audit.json"))
    names = list(rows_of_names(base))
    mapped = []
    added = []
    audit = []
    geoms = {}

    def add_map(row, lines, dist, new=False):
        rid = row["id"]
        x, y = lines[0][0]
        geoms[rid] = [encode(line) for line in lines]
        mapped.append([rid, None, y, x, bounds(lines), round(dist), len(lines)])
        if new:
            added.append(row)
            names.append(
                (rid, norm(row["name"]), words(row["name"]), row["nation"], y, x)
            )

    for r in base:
        if not r.get("osmRelations") or r.get("geometryFile"):
            continue
        ids = list(map(int, r["osmRelations"]))
        try:
            lines, dist = route(ids, rels, ways, areas, irish)
            if not r.get("miles") or not 0.70 <= dist / (MILE * r["miles"]) <= 1.32:
                raise ValueError("distance discrepancy")
            box = bounds(lines)
            if r.get("lat") is not None and not (
                box[1] - 0.05 < r["lat"] < box[3] + 0.05
                and box[0] - 0.08 < r["lon"] < box[2] + 0.08
            ):
                raise ValueError("start area discrepancy")
            if len(lines) > 400:
                raise ValueError("too fragmented")
            if r["nation"] in (
                "England",
                "Wales",
                "Scotland",
                "Northern Ireland",
            ) and not any(
                nation(line[0], areas) == r["nation"]
                or nation(line[-1], areas) == r["nation"]
                for line in lines
            ):
                raise ValueError("nation discrepancy")
            add_map(r, lines, dist)
            audit.append([r["id"], "mapped"])
        except ValueError as ex:
            audit.append([r["id"], str(ex)])

    def new_walk(rid, name, lines, dist, source, url, fields):
        n = nation(lines[0][0], areas)
        box = bounds(lines)
        if dist < MILE or dist > 120000:
            raise ValueError("outside addition distance range")
        if len(lines) != 1:
            raise ValueError("not a continuous line")
        if not in_range(box):
            raise ValueError("outside scope")
        if any(nation(p, areas) != n for p in lines[0][:: max(1, len(lines[0]) // 12)]):
            raise ValueError("needs cross-border review")
        other = duplicate(name, n, box, names)
        if other:
            raise ValueError("possible duplicate " + other)
        if not words(name) or len(name) > 128:
            raise ValueError("generic or overlong name")
        row = dict(
            id=rid,
            name=name,
            nation=n,
            nations=[n],
            area=n,
            kind="Mapped trail",
            source=source,
            url=url,
            miles=round(dist / MILE, 3),
            km=round(dist / 1000, 3),
            type="Circular" if lines[0][0] == lines[0][-1] else "Not recorded",
            lengthSource="mapped line measurement",
            **fields,
        )
        add_map(row, lines, dist, True)

    for i, (tags, entries) in sorted(rels.items()):
        if i in used:
            continue
        name = tags.get("name", "").strip()
        rid = "osm-r" + str(i)
        try:
            if norm(name) in {
                "red circular walk",
                "doorstep walk",
                "circular walk 18",
                "hill walk",
                "east trail",
                "green",
                "circular walk pink",
                "red route",
                "blue route",
                "blue trail",
                "yellow trail",
                "purple trail",
                "river trail",
                "coastal path",
                "greenbrae",
                "the green road",
                "lakeside trail",
                "glenties to killeter",
                "man v barge",
                "have fun on the family trail",
            }:
                raise ValueError("generic or needs review")
            if not name or re.search(
                r"\b(former|run|challenge|spoke|lane|part|FP|BR|BOAT|link|connector|proposed|disused|access|alternative|diversion|connection|extension|relay|footpath|bridleway|private|crossing|parkrun|shortcut|spur|temporary|closed|test|cut through|diverted|byway|undefined|unknown)\b|\b(FP|BR|BW)\s*\d",
                name,
                re.I,
            ):
                raise ValueError("unnamed, path section or link")
            ls, dist = route([i], rels, ways, areas, irish)
            new_walk(
                rid,
                name,
                ls,
                dist,
                "OpenStreetMap",
                "https://www.openstreetmap.org/relation/" + str(i),
                dict(osmRelations=[str(i)], licence="ODbL-1.0"),
            )
            audit.append([rid, "added"])
        except ValueError as ex:
            audit.append([rid, str(ex)])
    fls = read(sources / "fls.json")["features"]
    assert len(fls) == 1599
    walks = [
        f
        for f in fls
        if (p := f["properties"])["status"] == "Permanent - Official"
        and p["for_publication"] == "Yes"
        and p["route_type"]
        in ("Forest Trail", "Nature Trail", "Heritage Trail", "Education Trail")
        and not p["end_date"]
    ]
    repeats = collections.Counter(
        norm(f["properties"]["asset_name"] or "") for f in walks
    )
    for f in walks:
        p = f["properties"]
        name = " ".join((p["asset_name"] or "").split())
        rid = "fls-" + p["GlobalID"].lower()
        try:
            if (
                not name
                or repeats[norm(name)] > 1
                or not re.search(r"\b(trail|walk|loop|circuit)\b", name, re.I)
                or re.search(
                    r"\b(link|connector|spur|section|cycle|bike|access|path|part|unknown|diversion|trails|cut|extension|other|road|car park)\b",
                    name,
                    re.I,
                )
            ):
                raise ValueError("repeated name or possible section")
            if f["geometry"]["type"] != "LineString":
                raise ValueError("not a continuous line")
            line = normalize(f["geometry"]["coordinates"])
            if nation(line[0], areas) != "Scotland":
                raise ValueError("outside Scotland")
            if abs(metres(line) - p["Shape__Length"]) > max(
                15, p["Shape__Length"] * 0.015
            ):
                raise ValueError("length discrepancy")
            url = "https://forestryandland.gov.scot/visit"
            new_walk(
                rid,
                name,
                [line],
                metres(line),
                "Forestry and Land Scotland",
                url,
                dict(
                    licence="OGL-3.0",
                    sourceFeatureId=p["OBJECTID"],
                    searchTags=["Woodland"],
                    sourceFeatureUrl="https://services6.arcgis.com/JF5BD4Y14a3LnPcJ/ArcGIS/rest/services/Recreation_Routes/FeatureServer/0/query?objectIds="
                    + str(p["OBJECTID"])
                    + "&outFields=*&f=geojson&outSR=4326",
                ),
            )
            audit.append([rid, "added"])
        except ValueError as ex:
            audit.append([rid, str(ex)])
    print(
        "Guides:",
        len(mapped),
        len(added),
        collections.Counter(r["source"] for r in added),
        collections.Counter(reason.split(" duplicate")[0] for rid, reason in audit),
        flush=True,
    )
    (AUDIT / "path-review.json").write_text(text(audit) + "\n")
    return areas, mapped, added, geoms


def write_tiles(rows, geoms, prefix):
    parts = []
    part = {}
    size = 0
    for row in sorted(rows, key=lambda r: gridkey(r[4])):
        uid = row[0]
        item = geoms[uid]
        n = len(text(item)) + len(uid) + 4
        if size + n > 510000 and part:
            parts.append(part)
            part = {}
            size = 0
        row[1] = len(parts)
        part[uid] = item
        size += n
    if part:
        parts.append(part)
    paths = []
    for p in parts:
        blob = (text(p) + "\n").encode()
        name = prefix + "-" + hashlib.sha256(blob).hexdigest()[:12] + ".json"
        (DATA / name).write_bytes(blob)
        paths.append(name)
    return paths


def fill(build, guides):
    areas, mapped, added, geoms = guides
    for polygon in areas.values():
        shapely.prepare(polygon)
    DATA.mkdir(exist_ok=True)
    base = read(ROOT / "data/catalogue.json")["routes"]
    byid = {r["id"]: r for r in base}
    # A trail and its stages may overlap. Skip ideas matching a similar-length mapped walk.
    existing = collections.defaultdict(list)

    def existing_line(b, km):
        existing[math.floor(b[0] * 50), math.floor(b[1] * 50)].append((b, km))

    countries = {}
    for path in sorted((ROOT / "data").glob("geometry-*.json")):
        parts = read(path)
        for r in base:
            if r.get("geometryFile") != "data/" + path.name:
                continue
            existing_line(r["bbox"], r.get("km") or 0)
            if r["nation"] != "United Kingdom":
                continue
            coords = parts[r.get("geometryId") or r["id"]]["coordinates"]
            if isinstance(coords[0][0], (int, float)):
                coords = [coords]
            countries[r["id"]] = sorted(
                {
                    nation(p, areas)
                    for line in coords
                    for p in line[:: max(1, len(line) // 20)] + [line[-1]]
                }
            )
    for rid, _, y, x, box, dist, _ in mapped:
        existing_line(box, dist / 1000)
    guidefiles = write_tiles(mapped, geoms, "guides")
    ideas = []
    lines = {}
    seen = set()
    clusters = collections.defaultdict(list)
    rejections = collections.Counter()
    names = collections.Counter()
    network_files = sorted((build / "ideas").glob("*.pickle"))
    assert len(network_files) == 50
    for path in network_files:
        for place, near, road, tag, loop, step, spur, ways, raw in pickle.load(
            path.open("rb")
        ):
            line = normalize(raw)
            x, y = line[0]
            n = nation(line[0], areas)
            if not loop and not tag:
                raise ValueError("Missing destination")
            if loop and line[0] != line[-1]:
                raise ValueError("Broken circuit")
            if tag and (
                norm(tag[1])
                in (
                    "camp",
                    "tumulus",
                    "cairn",
                    "standing stone",
                    "viewpoint",
                    "ruins",
                    "castle",
                    "artwork",
                    "earthwork",
                    "earthworks",
                    "tumulus tumuli",
                    "tumuli",
                    "pavilion",
                    "monument",
                    "unnamed",
                    "mound",
                    "recreation ground",
                    "the recreation ground",
                    "playing field",
                    "playing fields",
                    "memorial",
                    "statue",
                    "bench",
                    "pond",
                    "the lake",
                    "fish pond",
                    "the woods",
                    "the garden",
                    "tennis courts",
                    "football pitch",
                    "footbridge",
                    "foot bridge",
                    "play park",
                    "play area",
                    "the meadow",
                    "the plantation",
                    "sculpture",
                    "burial mound",
                )
                or len(norm(tag[1])) < 3
            ):
                rejections["uninformative landmark"] += 1
                continue
            if any(
                nation(p, areas) != n
                for p in line[:: max(1, len(line) // 12)] + [line[-1]]
            ):
                rejections["border"] += 1
                continue
            length = metres(line) * (1 if loop else 2)
            box = bounds([line])
            if (
                not in_range(box)
                or length < MILE
                or length > 14 * MILE
                or max(metres(pair) for pair in zip(line, line[1:])) > 550
            ):
                rejections["extent, distance or sparse path"] += 1
                continue
            ix, iy = math.floor(box[0] * 50), math.floor(box[1] * 50)
            if any(
                abs(km * 1000 - length) < 0.17 * length
                and max(abs(a - b) for a, b in zip(other, box)) < 0.00125
                for i in range(ix - 1, ix + 2)
                for j in range(iy - 1, iy + 2)
                for other, km in existing[i, j]
            ):
                rejections["similar to published walk"] += 1
                continue
            point, name, kind, offset = tag or ("", "", "", 0)
            region = (
                path.stem.replace("-", " ")
                .title()
                .replace(" And ", " and ")
                .replace(" Of ", " of ")
                .replace(" With ", " with ")
            )
            if n != "England" or path.stem in ("scotland", "wales"):
                region = n
            key = norm(place + " " + (name or road))
            ix, iy = math.floor(x * 70), math.floor(y * 110)
            if any(
                (key == other and abs(x - lon) < 0.03 and abs(y - lat) < 0.018)
                or math.hypot((x - lon) * 0.48, y - lat) < 0.0023
                for i in range(ix - 2, ix + 3)
                for j in range(iy - 2, iy + 3)
                for other, lon, lat in clusters[i, j]
            ):
                rejections["nearby alternative"] += 1
                continue
            # Stable ID independent of sort order, source file or position in a tile.
            uid = (
                "idea-"
                + hashlib.sha256(text([ways, point, loop, x, y]).encode()).hexdigest()[
                    :16
                ]
            )
            if uid in seen or uid in byid:
                raise ValueError("ID collision")
            seen.add(uid)
            clusters[ix, iy].append((key, x, y))
            ideas.append(
                [
                    uid,
                    None,
                    y,
                    x,
                    box,
                    round(length),
                    n,
                    region,
                    place,
                    near,
                    road,
                    name,
                    kind,
                    offset,
                    point,
                    int(loop),
                    int(step),
                    spur,
                ]
            )
            lines[uid] = [encode(line), ways]
            names[n] += 1
    ideas.sort(key=lambda r: (r[8], r[11], r[0]))
    files = write_tiles(ideas, lines, "ideas")
    oldlocated = sum(r.get("lat") is not None for r in base)
    located = oldlocated + sum(byid.get(r[0], {}).get("lat") is None for r in mapped)
    counts = dict(
        published=len(base) + len(added),
        newPublished=len(added),
        newMapsForExisting=len(mapped) - len(added),
        newlyLocatedExisting=located - oldlocated - len(added),
        publishedMapped=sum(bool(r.get("geometryFile")) for r in base) + len(mapped),
        publishedLocated=located,
        ideas=len(ideas),
        loops=sum(row[15] for row in ideas),
        returns=sum(1 - row[15] for row in ideas),
        ideasByNation=dict(names),
        total=len(base) + len(added) + len(ideas),
    )
    overlay = dict(
        version=1,
        counts=counts,
        guides=added,
        mapped=mapped,
        countries=countries,
        guideFiles=guidefiles,
        ideaFiles=files,
        ideas=ideas,
    )
    (DATA / "index.json").write_text(text(overlay) + "\n")
    (AUDIT / "paths-counts.json").write_text(
        json.dumps(dict(counts=counts, excludedIdeas=dict(rejections)), indent=2) + "\n"
    )
    for f in DATA.glob("*.json"):
        if f.name not in files + guidefiles + ["index.json", "outlines.json"]:
            f.unlink()
    print(counts, dict(rejections), len(files), len(guidefiles))


if __name__ == "__main__":
    build = Path(sys.argv[1])
    sources = Path(sys.argv[2])
    guides = build_guides(build, sources)
    fill(build, guides)
