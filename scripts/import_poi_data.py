#!/usr/bin/env python3
"""Build the app's geographically tiled UK POI snapshot from public bulk sources.

Raw downloads stay in --cache-dir, outside the repository. No API key is needed.
Use --verify-source-lock scripts/poi-sources.json to reproduce the pinned release.
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import urllib.request
import zipfile

SOURCES = {
    "FHRS_All_en-GB.csv": "https://safhrsprodstorage.blob.core.windows.net/opendatafileblobstorage/FHRS_All_en-GB.csv",
    "GB.zip": "https://download.geonames.org/export/dump/GB.zip",
    "picnic-sites.geojson": "https://drawonamap.com/library/uk-picnic-sites.a80fdb9fd98d.geojson",
}
FSA_KINDS = {
    "Restaurant/Cafe/Canteen": "food",
    "Pub/bar/nightclub": "pub",
    "Takeaway/sandwich shop": "takeaway",
    "Retailers - other": "shop",
    "Retailers - supermarkets/hypermarkets": "supermarket",
}
NATURE_KINDS = {
    "FLLS": "waterfall", "FLLS.L": "waterfall", "BCH": "beach", "BCHS": "beach",
    "MT": "peak", "PK": "peak", "HLL": "hill", "HLLS": "hill", "LK": "lake",
    "LKS": "lake", "CAVE": "cave", "SPNG": "spring", "STM": "river", "STMS": "river",
    "CNL": "canal", "CLF": "cliff", "CLFS": "cliff", "CAPE": "headland",
}


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as stream:
        while chunk := stream.read(2 * 1024 * 1024):
            result.update(chunk)
    return result.hexdigest()


def download(url: str, path: Path) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": "Ramble-static-POI-import/1.0"})
    temporary = path.with_suffix(path.suffix + ".part")
    with urllib.request.urlopen(request, timeout=45) as response, temporary.open("wb") as output:
        metadata = {"lastModified": response.headers.get("Last-Modified")}
        while chunk := response.read(2 * 1024 * 1024):
            output.write(chunk)
    temporary.replace(path)
    return metadata


def build(cache: Path, output: Path, snapshot: str, *, fetch: bool = False,
          verify_lock: Path | None = None, write_lock: Path | None = None) -> dict:
    dt.date.fromisoformat(snapshot)
    cache.mkdir(parents=True, exist_ok=True)
    output.mkdir(parents=True, exist_ok=True)
    source_files = {}
    for name, url in SOURCES.items():
        path = cache / name
        metadata = download(url, path) if fetch else {}
        if not path.is_file():
            raise FileNotFoundError(f"Missing {path}; pass --download to fetch the three public files.")
        source_files[name] = {"url": url, "sha256": digest(path), "bytes": path.stat().st_size, **metadata}
    if verify_lock:
        locked = json.loads(verify_lock.read_text(encoding="utf-8"))
        for name, data in source_files.items():
            if data["sha256"] != locked["files"][name]["sha256"]:
                raise ValueError(f"{name} differs from the pinned release; do not label a new source as the old snapshot.")
    if write_lock:
        write_lock.parent.mkdir(parents=True, exist_ok=True)
        write_lock.write_text(json.dumps({"snapshot": snapshot, "files": source_files}, indent=2) + "\n", encoding="utf-8")

    tiles = collections.defaultdict(list)
    counts, source_counts, skipped = collections.Counter(), collections.Counter(), collections.Counter()
    seen = set()

    def add(source, identity, name, lat, lon, kind, details=None):
        if not (math.isfinite(lat) and math.isfinite(lon) and 49.5 <= lat <= 61.2 and -8.8 <= lon <= 2.1):
            skipped["outside_uk_bbox"] += 1
            return
        identity = str(identity)
        key = source + ":" + identity
        if key in seen:
            skipped["duplicate"] += 1
            return
        seen.add(key)
        tile = f"{math.floor(lat * 4)}_{math.floor(lon * 4)}"
        record = [source, identity, name, round(lat, 6), round(lon, 6), kind]
        if details:
            record.append(details)
        tiles[tile].append(record)
        counts[kind] += 1
        source_counts[source] += 1

    with (cache / "FHRS_All_en-GB.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            kind = FSA_KINDS.get(row["BusinessType"])
            if not kind:
                continue
            try:
                lat, lon = float(row["Latitude"]), float(row["Longitude"])
            except (ValueError, TypeError):
                skipped["fsa_missing_coordinates"] += 1
                continue
            name = row["BusinessName"].strip()
            if not name:
                skipped["no_name"] += 1
                continue
            address = " ".join(row.get(f"AddressLine{i}", "") for i in range(1, 5)).lower()
            if any(text in address for text in ("address withheld", "private address", "home address")):
                skipped["fsa_private_address"] += 1
                continue
            # Keep locality/postcode; omit full addresses, inspection scores and ratings.
            add("fsa", row["FHRSID"], name, lat, lon, kind,
                {"postcode": row.get("PostCode", ""), "area": row["LocalAuthorityName"]})

    picnic = json.loads((cache / "picnic-sites.geojson").read_text(encoding="utf-8"))
    for feature in picnic["features"]:
        props = feature["properties"]
        lon, lat = feature["geometry"]["coordinates"][:2]
        if props.get("access") in ("private", "no"):
            skipped["osm_private_access"] += 1
            continue
        details = {key: props[key] for key in ("website", "opening_hours", "access", "fee", "wheelchair") if props.get(key)}
        add("osm", props["osm_id"], props["name"], lat, lon, "picnic", details)

    with zipfile.ZipFile(cache / "GB.zip") as archive:
        for line in archive.read("GB.txt").decode("utf-8").splitlines():
            row = line.split("\t")
            kind = NATURE_KINDS.get(row[7])
            if kind:
                add("geonames", row[0], row[1], float(row[4]), float(row[5]), kind, {"modified": row[18]})

    manifest = {
        "version": 1, "snapshot": snapshot, "count": sum(counts.values()),
        "counts": dict(counts), "sourceCounts": dict(source_counts), "skipped": dict(skipped),
        "tileSize": .25, "columns": ["source", "id", "name", "lat", "lon", "kind", "details"],
        "tiles": {key: len(records) for key, records in sorted(tiles.items())},
        "sourceFiles": source_files,
        "sources": {
            "fsa": {
                "title": "Food Standards Agency / local authorities", "url": "https://ratings.food.gov.uk/open-data",
                "download": SOURCES["FHRS_All_en-GB.csv"], "snapshot": snapshot,
                "license": "Open Government Licence v3.0",
                "licenseURL": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
                "attribution": "Contains Food Standards Agency data and public sector information licensed under the Open Government Licence v3.0. Venue names, source categories and geocodes selected; hygiene ratings not included.",
                "limitations": "Registration does not establish current opening, walk-in access or exact entrance position. Source categories combine restaurants/cafes/canteens and pubs/bars/nightclubs. Retailers - other includes shops registered to sell food; it does not imply a dedicated food shop."
            },
            "osm": {
                "title": "OpenStreetMap picnic sites, via Draw on a Map",
                "url": "https://drawonamap.com/datasets/uk-picnic-sites/", "snapshot": "2026-09-14T23:03:21Z",
                "license": "ODbL 1.0", "licenseURL": "https://opendatacommons.org/licenses/odbl/1-0/",
                "attribution": "© OpenStreetMap contributors. Picnic-site extract prepared by Draw on a Map.",
                "limitations": "Mapped point or bounding-box centre; facilities and public access are not confirmed."
            },
            "geonames": {
                "title": "GeoNames geographical features", "url": SOURCES["GB.zip"], "snapshot": snapshot,
                "license": "CC BY 4.0", "licenseURL": "https://creativecommons.org/licenses/by/4.0/",
                "attribution": "Geographical feature data © GeoNames, CC BY 4.0. Selected feature classes and rounded coordinates.",
                "limitations": "Named feature points can be approximate or historical; a river/lake point is not its full geometry or a guaranteed viewpoint."
            }
        },
        "coverage": "Nationwide source records with gaps and approximate geocodes. No claim to include every venue, waterfall or photo spot. Distance is to mapped points, not a verified walking detour. Huts, viewpoints, non-food shops and some facilities require additional sources."
    }
    for key, records in sorted(tiles.items()):
        (output / (key + ".json")).write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (output / "index.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-dir", type=Path, required=True, help="Raw source cache outside the repository")
    parser.add_argument("--output-dir", type=Path, required=True, help="Destination for index.json and spatial tiles")
    parser.add_argument("--snapshot", required=True, help="Verified source snapshot date, YYYY-MM-DD")
    parser.add_argument("--download", action="store_true", help="Download/replace all three public source cache files")
    parser.add_argument("--verify-source-lock", type=Path)
    parser.add_argument("--write-source-lock", type=Path)
    args = parser.parse_args()
    manifest = build(args.cache_dir, args.output_dir, args.snapshot, fetch=args.download,
                     verify_lock=args.verify_source_lock, write_lock=args.write_source_lock)
    print(json.dumps({"count": manifest["count"], "tiles": len(manifest["tiles"]),
                      "sourceCounts": manifest["sourceCounts"], "counts": manifest["counts"]}))


if __name__ == "__main__":
    main()
