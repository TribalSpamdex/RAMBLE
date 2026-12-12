"""Filter actual path segments and named sights for the optional walking ideas index."""

import pathlib
import pickle
import sys

import osmium as o

PLACES = {
    "city",
    "town",
    "suburb",
    "village",
    "hamlet",
    "neighbourhood",
    "locality",
    "isolated_dwelling",
}
SIGHTS = {
    "natural": {
        "peak": "Hills",
        "beach": "Coast",
        "wood": "Woodland",
        "water": "Rivers",
        "waterfall": "Waterfalls",
        "bay": "Coast",
        "cliff": "Coast",
        "cape": "Coast",
        "cave_entrance": "Cave",
        "rock": "Outcrop",
        "heath": "Heath",
        "fell": "Hills",
        "spring": "Spring",
        "wetland": "Wetland",
        "ridge": "Hills",
        "valley": "Valley",
        "scrub": "Scrubland",
        "promontory": "Coast",
        "hill": "Hills",
    },
    "tourism": {
        "viewpoint": "Photo spots",
        "picnic_site": "Picnic spot",
        "artwork": "Art",
        "attraction": "Attraction",
        "alpine_hut": "Hut",
        "wilderness_hut": "Hut",
    },
    "waterway": {
        "river": "Rivers",
        "canal": "Rivers",
        "waterfall": "Waterfalls",
        "lock_gate": "Rivers",
        "weir": "Rivers",
    },
    "landuse": {
        "forest": "Woodland",
        "recreation_ground": "Recreation ground",
        "village_green": "Village green",
        "meadow": "Meadow",
        "reservoir": "Rivers",
        "orchard": "Orchard",
    },
    "leisure": {
        "park": "Park",
        "nature_reserve": "Nature reserve",
        "garden": "Garden",
        "common": "Common",
    },
    "historic": {
        "castle": "Castle",
        "ruins": "Ruins",
        "monument": "Monument",
        "fort": "Fort",
        "archaeological_site": "Heritage",
        "manor": "Heritage",
        "battlefield": "Heritage",
        "abbey": "Heritage",
        "city_gate": "Heritage",
        "stone_circle": "Heritage",
    },
    "man_made": {
        "lighthouse": "Coast",
        "windmill": "Windmill",
        "watermill": "Watermill",
        "pier": "Coast",
        "tower": "Tower",
        "obelisk": "Monument",
    },
}


def allowed(t):
    return (
        t.get("access") in (None, "public", "yes", "permissive", "designated")
        and t.get("foot")
        in (None, "yes", "designated", "permissive", "public", "official")
        and not any(
            k in t
            for k in (
                "access:conditional",
                "foot:conditional",
                "ford",
                "hazard",
                "construction",
                "proposed",
                "seasonal",
                "tidal",
                "opening_hours",
                "locked",
                "fee",
                "toll",
                "indoor",
                "military",
                "disused",
                "abandoned",
                "private",
                "informal",
            )
        )
        and t.get("sac_scale") in (None, "hiking")
        and t.get("trail_visibility") in (None, "excellent", "good")
        and t.get("oneway:foot") in (None, "no")
    )


def feature(t):
    for key, valuemap in SIGHTS.items():
        if key in t and t[key] in valuemap:
            return valuemap[t[key]]


def process(src, out):
    blocked = set()
    junctions = {}
    paths = []
    sights = []
    places = []
    # Retain real node identities. Surface crossings at different heights never create junctions.
    proc = (
        o.FileProcessor(str(src), o.osm.NODE | o.osm.WAY)
        .with_locations("sparse_mem_array")
        .with_filter(
            o.filter.KeyFilter(
                "highway",
                "name",
                "access",
                "foot",
                "ford",
                "barrier",
                "hazard",
                "railway",
                "access:conditional",
                "foot:conditional",
                "locked",
            )
        )
    )
    for el in proc:
        t = el.tags
        name = t.get("name", "")
        h = t.get("highway")
        if el.is_node():
            if (
                not allowed(t)
                or t.get("railway") in ("level_crossing", "crossing")
                or t.get("barrier")
                not in (
                    None,
                    "gate",
                    "kissing_gate",
                    "swing_gate",
                    "stile",
                    "lift_gate",
                    "bollard",
                    "cycle_barrier",
                    "entrance",
                    "sally_port",
                    "wicket_gate",
                )
            ):
                blocked.add(el.id)
                continue
            if name and t.get("place") in PLACES:
                places.append((el.lon, el.lat, name, t["place"]))
            if name and (kind := feature(t)):
                sights.append(("n" + str(el.id), name, kind, [(el.lon, el.lat)]))
            continue
        if h in (
            "trunk",
            "trunk_link",
            "motorway",
            "motorway_link",
            "primary",
            "primary_link",
            "secondary",
            "secondary_link",
            "tertiary",
            "tertiary_link",
        ):
            blocked.update(n.ref for n in el.nodes)
            continue
        if not allowed(t):
            continue
        if h in ("residential", "living_street", "unclassified") or (
            h == "service" and t.get("service") == "parking_aisle"
        ):
            for n in el.nodes:
                junctions[n.ref] = name or ""
        if name and len(name) <= 80 and (kind := feature(t)):
            pts = [(n.lon, n.lat) for n in el.nodes if n.location.valid()]
            if pts:
                sights.append(("w" + str(el.id), name, kind, pts))
        if h not in (
            "footway",
            "pedestrian",
            "path",
            "steps",
            "bridleway",
            "track",
            "cycleway",
        ):
            continue
        if (
            t.get("area") == "yes"
            or t.get("footway") in ("sidewalk", "crossing", "traffic_island")
            or t.get("crossing")
            or t.get("route") == "ferry"
        ):
            continue
        if (
            h in ("track", "cycleway")
            and t.get("foot") not in ("designated", "yes", "permissive")
            and t.get("designation")
            not in (
                "public_footpath",
                "public_bridleway",
                "restricted_byway",
                "byway_open_to_all_traffic",
            )
        ):
            continue
        pts = [(n.ref, n.lon, n.lat) for n in el.nodes if n.location.valid()]
        if len(pts) == len(el.nodes) and len(pts) >= 2:
            paths.append((el.id, pts, h, name))
    nodes = {n[0] for _, pts, _, _ in paths for n in pts}
    junctions = {
        i: name for i, name in junctions.items() if i in nodes and i not in blocked
    }
    dest = out / (src.name.split(".")[0] + ".pickle")
    with dest.open("wb") as f:
        pickle.dump((blocked & nodes, junctions, paths, sights, places), f)
    print(
        dest,
        len(nodes),
        len(junctions),
        len(paths),
        len(sights),
        len(places),
        flush=True,
    )


if __name__ == "__main__":
    for arg in sys.argv[2:]:
        process(pathlib.Path(arg), pathlib.Path(sys.argv[1]))
