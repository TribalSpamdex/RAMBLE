"""Verify every suggested walk against its restricted pedestrian graph, before tile encoding."""

import pickle
import sys
from collections import Counter
from pathlib import Path


def verify(build):
    stats = Counter()
    for path in sorted((build / "ideas").glob("*.pickle")):
        suggestions = pickle.load(path.open("rb"))
        blocked, junctions, paths, sights, places = pickle.load(
            (build / "paths" / path.name).open("rb")
        )
        required = {i for suggestion in suggestions for i in suggestion[-2]}
        edges = set()
        roads = set()
        for i, nodes, h, name in paths:
            if i not in required:
                continue
            for a, b in zip(nodes, nodes[1:]):
                if a[0] in blocked or b[0] in blocked:
                    continue
                edges.add((a[1:], b[1:]))
                if a[0] in junctions:
                    roads.add(a[1:])
                if b[0] in junctions:
                    roads.add(b[1:])
        for place, near, road, tag, loop, step, spur, ids, line in suggestions:
            assert line[0] in roads
            assert loop or tag
            if loop:
                assert line[0] == line[-1]
            if tag:
                assert 0 <= tag[-1] <= 40
            for a, b in zip(line, line[1:]):
                assert (a, b) in edges or (b, a) in edges, (path.stem, place, a, b)
            stats["candidates"] += 1
            stats["segments"] += len(line) - 1
        stats["regions"] += 1
        del paths, sights, junctions, blocked, roads, edges
    assert stats["regions"] == 50
    print(dict(stats))


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
