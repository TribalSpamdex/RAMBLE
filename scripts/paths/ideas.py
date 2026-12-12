"""Find closed path circuits and named landmark return walks, separate from published trails.
All routing follows way segments joined only by OSM node ID. A minor road is a terminus,
not a link. Sight positions label the route; no path to them is interpolated.
"""

import heapq
import math
import pathlib
import pickle
import sys
from collections import Counter, defaultdict

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString
from shapely.ops import polygonize, unary_union

MILE = 1609.344


def run(src, output):
    blocked, starts, paths, sights, places = pickle.load(src.open("rb"))
    if src.stem == "ireland-and-northern-ireland":
        _, ways, borders = pickle.load((output.parent / "index" / src.name).open("rb"))
        ni = unary_union(list(polygonize([ways[i][2] for i in borders["GB-NIR"]])))
        assert ni.area > 2
        shapely.prepare(ni)
        paths = [x for x in paths if shapely.contains_xy(ni, x[1][0][1], x[1][0][2])]
        sights = [x for x in sights if shapely.contains_xy(ni, *x[3][0])]
        places = [x for x in places if shapely.contains_xy(ni, *x[:2])]
    xy = {i: (x, y) for _, pts, _, _ in paths for i, x, y in pts if i not in blocked}
    starts = {i: s for i, s in starts.items() if i in xy}
    cos = math.cos(math.radians(sum(y for x, y in xy.values()) / len(xy)))
    scale = np.array([111195 * cos, 111195])
    keys = list(xy)
    kd = cKDTree(np.array(list(xy.values())) * scale)
    targets = defaultdict(list)
    for i, name, kind, pts in sights:
        if (
            len(name) < 3
            or len(name) > 65
            or name.lower()
            in (
                "pond",
                "lake",
                "the pond",
                "water",
                "the lake",
                "park",
                "the park",
                "wood",
                "woodland",
                "playground",
                "the green",
                "play area",
                "unnamed",
                "village green",
                "the common",
                "the wood",
            )
        ):
            continue
        d, ix = kd.query(np.array(pts) * scale, distance_upper_bound=40)
        order = np.argsort(d)
        chosen = []
        for j in order:
            if d[j] > 40 or len(chosen) == 12:
                break
            v = keys[ix[j]]
            if v in starts or any(
                abs(xy[v][0] - z[0]) < 0.003 and abs(xy[v][1] - z[1]) < 0.002
                for z in chosen
            ):
                continue
            chosen.append(xy[v])
            targets[v].append((i, name, kind, round(d[j])))
    del kd
    # Contract uninterrupted chains while preserving every original vertex.
    count = Counter(i for _, pts, _, _ in paths for i, _, _ in pts)
    adj = defaultdict(list)
    edges = []
    for way, pts, kind, name in paths:
        last = 0
        for j, (v, x, y) in enumerate(pts):
            if v in blocked:
                last = j + 1
                continue
            if (
                j == len(pts) - 1
                or count[v] > 1
                or v in starts
                or v in targets
                or pts[j + 1][0] in blocked
            ):
                if j > last:
                    chain = pts[last : j + 1]
                    u = chain[0][0]
                    dist = sum(
                        math.hypot(
                            (a[1] - b[1]) * math.cos(math.radians((a[2] + b[2]) / 2)),
                            a[2] - b[2],
                        )
                        * 111195.08
                        for a, b in zip(chain, chain[1:])
                    )
                    if dist > 0.2 and dist < 13000:
                        k = len(edges) + 1
                        edges.append((way, chain, dist, kind))
                        adj[u].append((v, k, dist))
                        adj[v].append((u, -k, dist))
                last = j
    places = [p for p in places if p[3] not in ("locality", "isolated_dwelling")]
    towns = cKDTree(np.array([p[:2] for p in places]) * scale)
    del count, paths
    candidates = {}
    priority = {
        "Waterfalls": 45,
        "Photo spots": 40,
        "Coast": 35,
        "Hills": 32,
        "Castle": 30,
        "Nature reserve": 30,
        "Woodland": 25,
        "Rivers": 20,
        "Park": 18,
    }
    for start in starts:
        if not adj[start]:
            continue
        # Shortest distances and path tree to the next road, closed circuits or sights.
        costs = {start: 0}
        stack = [(0, start)]
        via = {start: ()}
        n = 0

        def add(route, dist, loop, tag, spur=0, start=start):
            if not MILE + 1 <= dist <= 22530 or len(route) > 185:
                return
            wids = frozenset(abs(k) for k in route)
            i, name, kind, offset = tag or ("", "", "", 0)
            score = (
                (85 if loop else 0)
                + priority.get(kind, 12 if name else 0)
                + min(dist / 160, 22)
                - max(0, (dist - 9000) / 1600)
                - offset / 10
                - 60 * spur / dist
                + bool(starts[start]) * 4
            )
            key = (wids, i)
            if key not in candidates or candidates[key][0] < score:
                candidates[key] = (score, start, route, dist, loop, tag, spur)

        while stack and n < 700:
            dist, u = heapq.heappop(stack)
            if costs[u] < dist:
                continue
            n += 1
            if u in targets and dist >= MILE / 2:
                for tag in targets[u]:
                    add(via[u], 2 * dist, False, tag)
            for v, k, d in adj[u]:
                if v in starts and v != start:
                    continue
                total = dist + d
                if total < costs.get(v, math.inf) and total < 11265:
                    costs[v] = total
                    via[v] = via[u] + (k,)
                    heapq.heappush(stack, (total, v))
                elif (
                    v in via
                    and (dist, u) >= (costs[v], v)
                    and total + costs[v] >= MILE + 1
                ):
                    if (via[u] and via[u][-1] == -k) or (via[v] and via[v][-1] == k):
                        continue
                    a, b = via[u], via[v]
                    spur = 0
                    for left, right in zip(a, b):
                        if left != right:
                            break
                        spur += edges[abs(left) - 1][2]
                    if 2 * spur > 0.27 * (total + costs[v]):
                        continue
                    circuit = a + (k,) + tuple(-i for i in reversed(b))
                    if len(circuit) > 185:
                        continue
                    sights_on_route = [
                        p
                        for e in circuit
                        for p in targets.get(
                            edges[abs(e) - 1][1][0 if e > 0 else -1][0], ()
                        )
                    ]
                    tag = max(
                        sights_on_route,
                        key=lambda t: priority.get(t[2], 12) - t[3] * 0.1,
                        default=None,
                    )
                    add(circuit, total + costs[v], True, tag, spur)
    used = defaultdict(float)
    records = []
    poi_used = set()
    areas = set()
    bins = defaultdict(list)
    for score, origin, path, dist, loop, tag, spur in sorted(
        candidates.values(), key=lambda p: (-p[0], p[1], p[2])
    ):
        s = {abs(k) for k in path}
        oneway = dist if loop else dist / 2
        if sum(edges[k - 1][2] for k in s if k in used) > 0.30 * oneway:
            continue
        if not loop and tag[0] in poi_used:
            continue
        x, y = xy[origin]
        a, b = math.floor(x * 70), math.floor(y * 110)
        if any(
            math.hypot((x - z) * cos, y - t) < 0.003
            for m in range(a - 1, a + 2)
            for n in range(b - 1, b + 2)
            for z, t in bins[m, n]
        ):
            continue
        near, j = towns.query(np.array([x, y]) * scale)
        if near > 6500:
            continue
        place = places[j][2]
        name = tag[1] if tag else ""
        road = starts[origin]
        if len(road) > 60 or road.lower() in (
            "unnamed road",
            "unnamed",
            "access road",
            "private road",
            "no name",
        ):
            road = ""
        if not name and not road and near > 1800:
            continue
        label = (place.lower(), (name or road).lower())
        if label in areas:
            continue
        pts = []
        ids = []
        step = False
        for k in path:
            wid, chain, _, h = edges[abs(k) - 1]
            if k < 0:
                chain = chain[::-1]
            if pts:
                assert pts[-1][0] == chain[0][0]
            pts.extend(chain[bool(pts) :])
            if not ids or wid != ids[-1]:
                ids.append(wid)
            if h == "steps":
                step = True
        if loop and pts[0][0] != pts[-1][0]:
            continue
        coords = [p[1:] for p in pts]
        if src.stem == "ireland-and-northern-ireland" and not ni.covers(
            LineString(coords)
        ):
            continue
        if loop:
            axy = np.array(coords) * scale
            area = (
                abs(np.dot(axy[:-1, 0], axy[1:, 1]) - np.dot(axy[1:, 0], axy[:-1, 1]))
                / 2
            )
            if area < 0.012 * dist**2:
                continue
        elif (
            math.hypot((coords[-1][0] - x) * cos, coords[-1][1] - y) * 111195
            < oneway * 0.45
        ):
            continue
        for k in s:
            used[k] = 1
        areas.add(label)
        bins[a, b].append((x, y))
        if tag:
            poi_used.add(tag[0])
        records.append(
            (place, round(near), road, tag, loop, step, round(spur), ids, coords)
        )
    with (output / src.name).open("wb") as f:
        pickle.dump(records, f)
    print(
        src.stem,
        len(candidates),
        len(records),
        "loops",
        sum(x[4] for x in records),
        flush=True,
    )


if __name__ == "__main__":
    for filename in sys.argv[2:]:
        run(pathlib.Path(filename), pathlib.Path(sys.argv[1]))
