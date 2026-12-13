"""Build return walks from rowmaps GeoJSON exports. Pass the directory of downloads."""
import collections
import hashlib
import json
import math
from pathlib import Path
import sys
from osgeo import ogr

source = Path(sys.argv[1])
data = Path(__file__).resolve().parents[2] / 'data'
areas = json.loads((source/'areas.json').read_text())
pack = lambda obj: json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
rows, tiles, authorities, seen = [], [], {}, set()

def encode(points):
    previous = [0, 0]
    encoded = []
    for point in points:
        for i, value in enumerate(point):
            current = round(value * 1000000)
            delta = current - previous[i]
            previous[i] = current
            n = (delta << 1) ^ (delta >> 31)
            while n >= 32:
                encoded.append(chr(95 + (n & 31)))
                n >>= 5
            encoded.append(chr(63+n))
    return ''.join(encoded)

def distance(a,b):
    return 111195 * math.hypot((a[0]-b[0])*math.cos(math.radians((a[1]+b[1])/2)), a[1]-b[1])

def chains(lines):
    ends = collections.defaultdict(list)
    for ix,line in enumerate(lines):
        for end in (line[0],line[-1]): ends[end].append(ix)
    used=set()
    for first, attached in sorted(ends.items()):
        if len(attached)==2: continue
        for ix in attached:
            if ix in used: continue
            point=first
            points=[point]
            while ix not in used:
                used.add(ix)
                line=lines[ix]
                points.extend((line if line[0]==point else line[::-1])[1:])
                point=points[-1]
                if len(ends[point])!=2: break
                ix=next((i for i in ends[point] if i not in used),ix)
            yield points

for authority, area in sorted(areas.items()):
    tile={}
    edges={}
    credits=set()
    for kind in (1,2):
        path=source/f'{authority}-mutated{kind}.json'
        if not path.exists(): continue
        groups=collections.defaultdict(list)
        features=json.loads(path.read_text())['features']
        file_notice=next((f['properties']['Attribution'] for f in features if f.get('properties',{}).get('Attribution')), '')
        for feature in features:
            props=feature.get('properties') or {}
            notice=props.get('Attribution') or file_notice
            if 'open government licence' not in notice.lower(): continue
            geometry=feature.get('geometry') or {}
            if geometry.get('type')!='LineString': continue
            line=[tuple(p[:2]) for p in geometry['coordinates']]
            if len(line)<2 or not all(-9<x<3 and 49<y<56.2 for x,y in line): continue
            credits.add(notice)
            groups[props.get('Name') or authority].append(line)
        for ref,lines in sorted(groups.items()):
            for pts in chains(lines):
                metres=sum(distance(a,b) for a,b in zip(pts,pts[1:]))
                if 8<metres<16000:
                    ends=(pts[0],pts[-1])
                    order=pts if ends[0]<=ends[1] else pts[::-1]
                    edges.setdefault(tuple(order),(order,ref,kind))
                if not 805<=metres<=45000 or distance(pts[0],pts[-1])<0.25*metres: continue
                if pts[0]>pts[-1]: pts.reverse()
                line=ogr.Geometry(ogr.wkbLineString)
                for x,y in pts: line.AddPoint_2D(x,y)
                simple=[p[:2] for p in line.SimplifyPreserveTopology(.000018).GetPoints()]
                if abs(sum(distance(a,b) for a,b in zip(simple,simple[1:]))/metres-1) >= .049: continue
                encoded=encode(simple)
                if encoded in seen: continue
                seen.add(encoded)
                suffix=hashlib.sha256(encoded.encode()).hexdigest()[:14]
                key='row-'+authority+'-'+suffix
                tile[key]=[encoded,[]]
                label=' '.join(s.strip() for s in ref.split('|')[1:] if s.strip()) or suffix[:6]
                rows.append([authority,suffix,label,kind,round(pts[0][1],6),round(pts[0][0],6),round(2*metres),len(tiles)])
    # Trace faces of the recorded path network, turning at exact shared endpoints.
    # Reject walks that revisit a junction, use a path twice, or enclose little area.
    outgoing=collections.defaultdict(list)
    graph=list(edges.values())
    def bearing(a,b):
        return math.atan2(b[1]-a[1], (b[0]-a[0])*math.cos(math.radians(a[1])))
    for i,(pts,ref,kind) in enumerate(graph):
        for direction,line in ((0,pts),(1,pts[::-1])):
            neighbour=next((p for p in line[1:] if p!=line[0]),None)
            if neighbour: outgoing[line[0]].append((bearing(line[0],neighbour),2*i+direction))
    next_edge={}
    for links in outgoing.values():
        turns=[edge for angle,edge in sorted(links)]
        for j,edge in enumerate(turns): next_edge[edge^1]=turns[j-1]
    visited=set()
    for initial in sorted(next_edge):
        if initial in visited: continue
        face=[]
        edge=initial
        while edge not in visited:
            visited.add(edge)
            face.append(edge)
            edge=next_edge[edge]
        if edge!=initial or len(face)>60 or len({e//2 for e in face})!=len(face): continue
        points=[]
        junctions=set()
        for e in face:
            path=graph[e//2][0]
            if e%2: path=path[::-1]
            if path[0] in junctions: break
            junctions.add(path[0]);points.extend(path if not points else path[1:])
        else:
            if len(points)<4 or points[0]!=points[-1]:continue
            scale=math.cos(math.radians(points[0][1]))
            area_m2=sum(((a[0]-points[0][0])*(b[1]-points[0][1])-(b[0]-points[0][0])*(a[1]-points[0][1])) for a,b in zip(points,points[1:]))*scale*111195**2/2
            length=sum(distance(a,b) for a,b in zip(points,points[1:]))
            if not 1610<=length<=32000 or area_m2<length**2*.004: continue
            line=ogr.Geometry(ogr.wkbLineString)
            for x,y in points: line.AddPoint_2D(x,y)
            if not line.IsSimple():continue
            simple=[p[:2] for p in line.SimplifyPreserveTopology(.000018).GetPoints()]
            origin=min(range(len(simple)-1),key=simple.__getitem__)
            ring=simple[origin:-1]+simple[:origin+1]
            encoded=encode(ring)
            if encoded in seen:continue
            seen.add(encoded)
            suffix=hashlib.sha256(encoded.encode()).hexdigest()[:14]
            ref=graph[face[0]//2][1]
            label=' '.join(s.strip() for s in ref.split('|')[1:] if s.strip()) or suffix[:6]
            tile['row-'+authority+'-'+suffix]=[encoded,[]]
            rows.append([authority,suffix,label,3,round(ring[0][1],6),round(ring[0][0],6),round(length),len(tiles)])
    if tile:
        content=pack(tile)
        filename='row-'+authority+'-'+hashlib.sha256(content.encode()).hexdigest()[:10]+'.json'
        (data/'paths'/filename).write_text(content+'\n')
        tiles.append(filename)
        authorities[authority]=dict(area=area,credit=sorted(credits))
(data/'council-returns.json').write_text(pack(dict(files=tiles,authorities=authorities,rows=rows))+'\n')
print(len(rows),len(authorities),collections.Counter(r[0] for r in rows).most_common(10))
