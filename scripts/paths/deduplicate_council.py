"""Remove near-identical council traces, including returns walked in reverse."""
import collections,json,math
from pathlib import Path
from osgeo import ogr
root=Path(__file__).resolve().parents[2]/'data'
directory=root/'council-returns.json'
data=json.loads(directory.read_text())
by_cell=collections.defaultdict(list)

def trace(code):
    v=shift=i=0
    xy=[0,0]
    g=ogr.Geometry(ogr.wkbLineString)
    for c in code:
        n=ord(c)-63;v|=(n&31)<<shift;shift+=5
        if n<32:
            xy[i]+=(v>>1)^-(v&1)
            if i:g.AddPoint_2D(xy[0]*.63,xy[1])
            i=1-i;v=shift=0
    return g

def add(code,metres,loop,check):
    line=trace(code)
    box=line.GetEnvelope()
    cx=int((box[0]+box[1])/2000);cy=int((box[2]+box[3])/2000)
    if check:
        for x in range(cx-1,cx+2):
            for y in range(cy-1,cy+2):
                for b,m,other in by_cell[x,y,loop]:
                    if abs(m-metres)>metres*.05 or any(abs(a-z)>220 for a,z in zip(box,b)):continue
                    candidate=trace(other)
                    if line.Within(candidate.Buffer(220)) and candidate.Within(line.Buffer(220)):return False
    by_cell[cx,cy,loop].append((box,metres,code))
    return True

for index in ('paths/index.json','cornwall-paths.json'):
    source=json.loads((root/index).read_text())
    legacy='ideas' in source
    files=source['ideaFiles'] if legacy else source['files']
    maps=[json.loads((root/'paths'/f).read_text()) for f in files]
    for row in source['ideas' if legacy else 'rows']:
        id=row[0];tile=row[1] if legacy else row[7]
        add(maps[tile][id][0],row[5] if legacy else row[6],bool(row[15]) if legacy else False,False)
tiles=[json.loads((root/'paths'/f).read_text()) for f in data['files']]
rows=[]
for r in data['rows']:
    code=tiles[r[7]]['row-'+r[0]+'-'+r[1]][0]
    if add(code,r[6],r[3]==3,True):rows.append(r)
print('Removed',len(data['rows'])-len(rows),'near-identical tracks;',len(rows),'new walks')
data['rows']=rows
directory.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
