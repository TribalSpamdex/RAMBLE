"""Split the council index for static hosting and add compact, local map previews."""
from pathlib import Path
import json, math, hashlib
from osgeo import ogr

root=Path(__file__).resolve().parents[2]/'data'
index=root/'council-returns.json'
data=json.loads(index.read_text())
rows=data.pop('rows')
alphabet='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
tiles={}
def outline(encoded):
    value=offset=i=0
    last=[0,0]
    points=[]
    for character in encoded:
        v=ord(character)-63
        value|=(v&31)<<offset
        offset+=5
        if v<32:
            last[i]+=(value>>1)^-(value&1)
            if i:points.append(tuple(last))
            i=1-i
            value=offset=0
    xs,ys=zip(*points)
    c=math.cos(math.radians(ys[0]/1e6))
    scale=62/max((max(xs)-min(xs))*c,max(ys)-min(ys),1)
    x0=(min(xs)+max(xs))/2
    y0=(min(ys)+max(ys))/2
    line=ogr.Geometry(ogr.wkbLineString)
    for x,y in points:line.AddPoint_2D((x-x0)*c*scale+31.5,(y0-y)*scale+31.5)
    return ''.join(alphabet[round(x)]+alphabet[round(y)] for x,y,*_ in line.Simplify(1).GetPoints())
for row in rows:
    code,suffix,*_,tile=row
    if tile not in tiles:tiles={tile:json.loads((root/'paths'/data['files'][tile]).read_text())}
    row.append(outline(tiles[tile]['row-'+code+'-'+suffix][0]))
data['indexes']=[]
for i in range(0,len(rows),2200):
    content=json.dumps(rows[i:i+2200],ensure_ascii=False,separators=(',',':'))
    name='council-index-'+hashlib.sha256(content.encode()).hexdigest()[:12]+'.json'
    (root/name).write_text(content+'\n')
    data['indexes'].append(name)
index.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
