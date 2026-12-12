#!/usr/bin/env python3
"""Append reviewed open walking datasets to an existing catalogue; preserve all saved IDs.

python scripts/expand_catalogue.py --source-dir /tmp/ramble-expansion --download
Pinned inputs deliberately reject source drift. No path combinations or invented locations.
"""
import argparse,collections,csv,hashlib,io,json,math,pathlib,re,unicodedata,urllib.request

ROOT=pathlib.Path(__file__).resolve().parents[1]
def norm(s):return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower()).strip()
def tokens(s):return set(norm(s).split())-{'the','and','trail','walk','walking','route','circular','forest','of'}
def hav(a,b):
 p,q=map(math.radians,[a[1],b[1]]);v=math.sin((q-p)/2)**2+math.cos(p)*math.cos(q)*math.sin(math.radians(b[0]-a[0])/2)**2
 return 6371.0088*2*math.asin(min(1,math.sqrt(v)))
def lines(g):return [g['coordinates']] if g['type']=='LineString' else g['coordinates']
def length(g):return sum(hav(a,b) for l in lines(g) for a,b in zip(l,l[1:]))
def clean_geometry(g):
 if not g or g.get('type') not in ('LineString','MultiLineString'):return None
 ls=[]
 for raw in lines(g):
  line=[]
  for p in raw:
   if len(p)<2 or not all(isinstance(v,(int,float)) and math.isfinite(v) for v in p[:2]) or not (-9<=p[0]<=2.5 and 49.8<=p[1]<=61.3):return None
   q=[round(p[0],5),round(p[1],5)]
   if not line or q!=line[-1]:line.append(q)
  if len(line)>1:ls.append(line)
 if not ls:return None
 return {'type':'LineString','coordinates':ls[0]} if len(ls)==1 else {'type':'MultiLineString','coordinates':ls}
def signature(g):return repr(sorted(min(tuple(map(tuple,l)),tuple(map(tuple,reversed(l)))) for l in lines(g)))
def tags(name):
 n=norm(name);rules={'Woodland':r'wood|forest|coed','Waterfalls':r'falls|waterfall|cascade|sgwd|pistyll','Lakes & rivers':r'river|llyn|lake|loch|gorge|severn','Coast':r'coast|beach|cliff','Hills & moorland':r'hill|mountain|summit|ridge|foel|moel','History':r'heritage|castle|abbey|mine'}
 return [k for k,v in rules.items() if re.search(v,n)]
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--source-dir',type=pathlib.Path,required=True);parser.add_argument('--download',action='store_true');args=parser.parse_args()
 args.source_dir.mkdir(parents=True,exist_ok=True)
 manifest=json.loads((ROOT/'data-audit/expansion-sources.json').read_text())
 for src in manifest['sources']:
  p=args.source_dir/src['file']
  if not p.exists() and args.download:
   with urllib.request.urlopen(src['url'],timeout=90) as r:p.write_bytes(r.read())
  b=p.read_bytes()
  if hashlib.sha256(b).hexdigest()!=src['sha256']:raise ValueError('Source changed: '+src['file']+'; review a new snapshot before importing')
 doc=json.loads((ROOT/'data/catalogue.json').read_text());meta=doc['meta'];old=meta.get('expansion',{});previous=set(old.get('addedIds',[]));rows=[r for r in doc['routes'] if r['id'] not in previous]
 for f in old.get('geometryFiles',[]):(ROOT/f).unlink(missing_ok=True)
 base_count=len(rows);base_ids={r['id'] for r in rows};adds=[];geometries={};audit=[]
 existing_signatures=set()
 for f in sorted((ROOT/'data').glob('geometry-*.json')):
  for g in json.loads(f.read_text()).values():existing_signatures.add(signature(g))
 def duplicate(name,g=None,nation=None):
  nt=tokens(name);pts=lines(g)[0] if g else None
  for r in rows+adds:
   if nation and r.get('nation')!=nation:continue
   same=norm(name)==norm(r['name']);rt=tokens(r['name']);similar=len(nt&rt)/max(1,len(nt|rt))>=.5
   if same and (g is None or r.get('lat') is None):return r['id']
   if g and (same or similar) and r.get('lat') is not None:
    rp=r.get('routePoints') or [[r['lon'],r['lat']]]
    if any(hav(p,q)<2 for p in pts[::max(1,len(pts)//12)] for q in rp):return r['id']
  if g and signature(g) in existing_signatures:return 'existing-geometry'
  return None
 def add_mapped(r,g):
  ls=lines(g);pts=[p for l in ls for p in l];rid=r['id'];a=pts[0]
  r.update(lat=a[1],lon=a[0],coordinateType='mapped-route-point',locationRole='mapped-route-point',locationSource=r['source']+' recorded route geometry; not a verified trailhead',geometryFile='',geometryId=rid,geometryKey=rid,geometryComplete=None,geometryStatus='single-line' if len(ls)==1 else 'multi-line',geometryLineCount=len(ls),connectedComponentCount=len(ls),geometryApproxKm=round(length(g),3),geometrySource=r['source']+' snapshot 2026-12-12',bbox=[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)],routePoints=[pts[round(i*(len(pts)-1)/15)] for i in range(16)])
  if len(ls)==1 and hav(ls[0][0],ls[0][-1])<.025:r.update(type='Circular',shapeSource='estimated from source line endpoints')
  adds.append(r);geometries[rid]=g;existing_signatures.add(signature(g))
 def base(rid,name,nation,source,url):
  return dict(id=rid,name=name,nation=nation,nations=[nation],area=nation,region=nation,kind='Day walk',type='Not recorded',start='',finish='',source=source,url=url,publisher=url,checked='2026-12-12',check='source mapped walking route',warning='',searchTags=tags(name),tagSource='name-keyword hints; not verified features')
 nrw=json.loads((args.source_dir/'nrw.json').read_text())['features']
 walking=[f for f in nrw if f['properties'].get('ROUTE_TYPE')==1 and f['properties'].get('STATUS')==2 and f['properties'].get('FOR_PUBLICATION')==1]
 names=collections.Counter(norm(f['properties'].get('ROUTE_NAME')) for f in walking)
 for f in walking:
  p=f['properties'];name=(p.get('ROUTE_NAME') or '').strip();oid=str(p['OBJECTID']);g=clean_geometry(f.get('geometry'));why=None
  if not name or norm(name) in ('none','forest walk','riverside walk','puzzle trail','woodland loop','all ability trail'):why='unnamed or generic feature needing review'
  elif re.search(r'\b(link|links|pt|part|footpath|footpasth|diversion|car park|other|access|geocache|tread|trot)\b',name,re.I):why='partial route, connector or path network'
  elif norm(name) in ('sirhywi valley walk','kerry ridgeway','penrhys trail'):why='recorded segment of a longer named route; not a complete new walk'
  elif names[norm(name)]>1:why='repeated name: possible segments need identity review'
  elif not g or len(lines(g))!=1:why='missing or multipart source: completeness needs review'
  elif length(g)<1.609344:why='under one mile'
  match=duplicate(name,g,'Wales') if not why else None
  if match:why='cross-source name/proximity duplicate candidate: '+match
  if why:audit.append(dict(source='NRW',id=oid,name=name,omitted=why));continue
  url='https://datamap.gov.wales/layers/inspire-nrw:NRW_GB_RECREATION_ROUTES';r=base('nrw-walk-'+oid,name,'Wales','Natural Resources Wales',url);km=length(g)
  r.update(km=round(km,3),miles=round(km/1.609344,3),licence='OGL-3.0',lengthSource='measured source walking-route geometry',sourceFeatureId=oid,sourceFeatureUrl=url,routeSubtype=p.get('ROUTE_SUB_TYPE'),sourceRouteType=p['ROUTE_TYPE'],sourceStatus=p['STATUS'],sourceForPublication=p['FOR_PUBLICATION'])
  add_mapped(r,g);audit.append(dict(source='NRW',id=oid,name=name,added=r['id']))
 bright=json.loads((args.source_dir/'brightwater.json').read_text())['features']
 if len(bright)!=15:raise ValueError('Review Brightwater source feature count')
 for f in bright:
  p=f['properties'];name=p['Walking_Route_Name'].strip();oid=str(p['OBJECTID']);g=clean_geometry(f.get('geometry'));mi=p.get('Approximate_Length_miles');why=None
  if not g or not isinstance(mi,(int,float)) or mi<1:why='missing geometry or below one-mile minimum'
  match=duplicate(name,g,'England') if not why else None
  if match:why='cross-source name/proximity duplicate candidate: '+match
  if why:audit.append(dict(source='Brightwater',id=oid,name=name,omitted=why));continue
  url=p.get('Trail_Link_Hyperlink') or p.get('Adventure_Guide_PDF_Hyperlink')
  r=base('brightwater-'+oid,name,'England','Discover Brightwater',url)
  r.update(area='County Durham',region='North East',km=p['Approximate_Length_km'],miles=mi,licence='OGL-3.0; ODbL-1.0',lengthSource='publisher approximate walking distance',start=p.get('Start_Location_Postcode') or '',sourceFeatureId=oid,sourceFeatureUrl=manifest['sources'][1]['url'])
  add_mapped(r,g);audit.append(dict(source='Brightwater',id=oid,name=name,added=r['id']))
 # New live-registry records only. Explicit omissions preserve historical selected canonicals.
 regions={'EE':('East of England','England'),'EM':('East Midlands','England'),'NE':('North East','England'),'NW':('North West','England'),'SC':('Scotland','Scotland'),'SE':('South East','England'),'SW':('South West','England'),'WA':('Wales','Wales'),'WM':('West Midlands','England'),'YH':('Yorkshire and the Humber','England'),'NI':('Northern Ireland','Northern Ireland')}
 omitted=set(meta.get('omitted',[]));aliases=meta.get('aliases',{})
 for p in csv.DictReader(io.StringIO((args.source_dir/'aof-live.txt').read_text())):
  rid='aof-'+p['code'].lower().replace(' ','-')
  if rid in base_ids or rid in aliases or p['code'] in omitted:continue
  name=p['name'];mi=float(p['miles']) if p.get('miles') else 0;region,nation=regions.get(p['region'],('United Kingdom','United Kingdom'));why=None
  if mi<1:why='under one mile or unknown distance'
  match=duplicate(name,nation=nation) if not why else None
  if match:why='same-name duplicate candidate: '+match
  if why:audit.append(dict(source='AOF live',id=p['code'],name=name,omitted=why));continue
  r=base(rid,name,nation,'Adventure On Foot',p['link']);r.update(region=region,area=region,kind=p['kind'],miles=mi,km=round(mi*1.609344,3),licence='ODbL-1.0',lengthSource='Adventure On Foot live registry reported distance',geometryStatus='unavailable',geometryComplete=None,check='live registry entry; location not recorded')
  adds.append(r);audit.append(dict(source='AOF live',id=p['code'],name=name,added=rid))
 files=[];start=max([int(f.stem.split('-')[1]) for f in (ROOT/'data').glob('geometry-*.json')],default=-1)+1
 ids=list(geometries)
 for i in range(0,len(ids),75):
  file='data/geometry-%03d.json'%(start+i//75);files.append(file);part={k:geometries[k] for k in ids[i:i+75]};(ROOT/file).write_text(json.dumps(part,separators=(',',':'))+'\n')
  for r in adds:
   if r['id'] in part:r['geometryFile']=file
 rows+=adds;doc['routes']=rows;c=meta['counts'];mapped=[r for r in rows if r.get('geometryFile')];located=[r for r in rows if isinstance(r.get('lat'),(float,int))]
 c.update(registryRecords=sum(r['source'] in ('Adventure On Foot','OpenStreetMap') for r in rows),liveRegistrySnapshotRows=4718,distinctDisplayRecords=len(rows),totalRecordsIncludingSelected=len(rows),recordsWithGeometry=len(mapped),recordsWithoutGeometry=len(rows)-len(mapped),recordsWithCoordinates=len(located),recordsUnlocated=len(rows)-len(located),singleLineGeometries=sum(r.get('geometryLineCount')==1 for r in mapped),multipleLineGeometries=sum(r.get('geometryLineCount',0)>1 for r in mapped),geometryChunks=len(list((ROOT/'data').glob('geometry-*.json'))),additionalDecemberRecords=len(adds))
 meta['expansion']=dict(date='2026-12-12',baseRecords=base_count,addedRecords=len(adds),addedMappedRecords=len(geometries),addedIds=[r['id'] for r in adds],geometryFiles=files,sources=manifest['sources'],countsBySource=dict(collections.Counter(r['source'] for r in adds)))
 for file,data in [('data/catalogue.json',doc),('data-audit/catalogue-counts.json',c),('data-audit/expansion-audit.json',audit)]:
  (ROOT/file).write_text(json.dumps(data,separators=(',',':') if file.startswith('data/') else None,indent=None if file.startswith('data/') else 2)+'\n')
 print(json.dumps(meta['expansion']['countsBySource']));print('Catalogue:',len(rows),'(added',len(adds),'; mapped additions',len(geometries),')')
if __name__=='__main__':main()
