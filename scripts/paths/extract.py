"""Collect OSM walking relations, members and UK boundaries from dated regional extracts."""

import pathlib
import pickle
import sys

import osmium as osm


def extract(filename, folder):
    ways, rels, borders, members = {}, {}, {}, set()
    for rel in osm.FileProcessor(str(filename), osm.osm.RELATION).with_filter(
        osm.filter.KeyFilter("route", "ISO3166-2")
    ):
        tags = rel.tags
        iso = tags.get("ISO3166-2")
        if (
            iso in ("GB-NIR", "GB-ENG", "GB-WLS", "GB-SCT")
            and tags.get("boundary") == "administrative"
        ):
            borders[iso] = [
                m.ref for m in rel.members if m.type == "w" and m.role == "outer"
            ]
            members.update(borders[iso])
        if not set((tags.get("route") or "").split(";")).intersection(
            ("foot", "hiking", "walking")
        ):
            continue
        if tags.get("type") not in ("route", "superroute") or tags.get("state") in (
            "proposed",
            "abandoned",
            "disused",
            "inactive",
            "construction",
            "planned",
        ):
            continue
        if tags.get("access") in ("private", "no") or tags.get("foot") in (
            "private",
            "no",
        ):
            continue
        entries = [
            (m.type, m.ref, m.role)
            for m in rel.members
            if m.type in ("w", "r")
            and m.role
            not in (
                "link",
                "excursion",
                "alternative",
                "approach",
                "shortcut",
                "connection",
                "diversion",
            )
        ]
        members.update(i for t, i, _ in entries if t == "w")
        rels[rel.id] = (dict(tags), entries)
    for way in (
        osm.FileProcessor(str(filename), osm.osm.NODE | osm.osm.WAY)
        .with_locations("sparse_mem_array")
        .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
        .with_filter(osm.filter.IdFilter(members))
    ):
        if way.id not in members:
            continue
        coords = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(coords) != len(way.nodes) or len(coords) < 2:
            continue
        t = way.tags
        blocked = (
            t.get("foot") in ("no", "private", "customers")
            or (
                t.get("access") in ("no", "private", "customers")
                and t.get("foot") not in ("yes", "designated", "permissive")
            )
            or t.get("highway")
            in ("construction", "proposed", "motorway", "motorway_link")
        )
        ways[way.id] = (way.nodes[0].ref, way.nodes[-1].ref, coords, blocked)
    path = folder / (filename.name.split(".")[0] + ".pickle")
    with path.open("wb") as f:
        pickle.dump((rels, ways, borders), f)
    print(
        path, len(rels), len(ways), {k: len(v) for k, v in borders.items()}, flush=True
    )


if __name__ == "__main__":
    folder = pathlib.Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for src in sys.argv[2:]:
        extract(pathlib.Path(src), folder)
