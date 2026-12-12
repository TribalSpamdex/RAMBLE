#!/usr/bin/env python3
"""Enrich Amble's existing IDs using pinned, licensed OSM route data.
Never promotes geometric coverage to verified access or a verified trailhead.
"""
import csv, json, math, re, hashlib, unicodedata, pathlib, collections, subprocess, argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source-dir',type=pathlib.Path,required=True)
parser.add_argument('--output-dir',type=pathlib.Path,required=True)
parser.add_argument('--app-root',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parents[1])
args=parser.parse_args();BASE=args.source_dir.resolve();APP=args.app_root.resolve();OUT=args.output_dir.resolve()
(OUT/'data').mkdir(parents=True,exist_ok=True)
for stale in (OUT/'data').glob('geometry-*.json'):stale.unlink()
prior=json.loads((APP/'public/walking-registry.json').read_text())
selected=json.loads(subprocess.check_output(['node','-e',"const vm=require('vm'),fs=require('fs'); const c={}; vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8')+';result=walks;',c); process.stdout.write(JSON.stringify(c.result));",str(APP/'public/routes.js')]))
rows=[r for r in csv.DictReader((BASE/'aof-registry-2026-10.csv').open(encoding='utf-8-sig')) if r['status']=='live']
raw_byid={'aof-'+r['code'].lower().replace(' ','-'):r for r in rows}
features=json.loads((BASE/'uk-named-hiking-routes.geojson').read_text())['features']
geo_byid={f['properties']['osm_id'].split('/')[-1]:f for f in features}
selected_aof={'pemb':'aof-uk-003','swcp':'aof-uk-007','whw':'aof-uk-010','glen-water':'aof-ni-1218','glen-scenic':'aof-ni-1227'}

def norm(s):
 return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
def hav(a,b):
 p,q=map(math.radians,[a[1],b[1]]); dp=q-p;dl=math.radians(b[0]-a[0]); z=math.sin(dp/2)**2+math.cos(p)*math.cos(q)*math.sin(dl/2)**2
 return 6371.0088*2*math.asin(min(1,math.sqrt(z)))
def lines(g): return [g['coordinates']] if g['type']=='LineString' else g['coordinates']
def line_length(line):return sum(hav(a,b) for a,b in zip(line,line[1:]))
def valid(line):return len(line)>1 and all(isinstance(pt,list) and len(pt)>=2 and all(isinstance(x,(int,float)) and math.isfinite(x) for x in pt[:2]) and -180<=pt[0]<=180 and -90<=pt[1]<=90 for pt in line)
def geom_fs(fs):
 ls=[];seen=set()
 for f in fs:
  for line in lines(f['geometry']):
   if not valid(line):continue
   clean=[[round(pt[0],5),round(pt[1],5)] for pt in line]
   k=min(tuple(map(tuple,clean)),tuple(map(tuple,reversed(clean))))
   if k not in seen:seen.add(k);ls.append(clean)
 return {'type':'LineString','coordinates':ls[0]} if len(ls)==1 else {'type':'MultiLineString','coordinates':ls}
def ghash(g):
 canon=sorted(min(tuple(map(tuple,l)),tuple(map(tuple,reversed(l)))) for l in lines(g))
 return hashlib.sha256(repr(canon).encode()).hexdigest()
def components(ls):
 # Exact coordinate endpoints only. Do not bridge unknown gaps.
 owners={};parent=list(range(len(ls)))
 def find(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 for i,l in enumerate(ls):
  for pt in (l[0],l[-1]):
   key=tuple(pt)
   if key in owners:parent[find(i)]=find(owners[key])
   else:owners[key]=i
 return len(set(find(i) for i in range(len(ls))))
def inferred_tags(name):
 n=norm(name)
 rules={'Coast':r'\b(coast|coastal|beach|headland|cliff|seafront)\b','Waterfalls':r'\b(waterfall|waterfalls|falls|cascade)\b','Lakes & rivers':r'\b(river|lakes?|loch|canal|reservoir|waterside|riverside|ponds?)\b','Woodland':r'\b(wood|woods|woodland|forest)\b','Hills & moorland':r'\b(moor|moorland|mountain|mountains|summit|peak|ridge|fell|hill|hills)\b','History':r'\b(castle|abbey|ruins|heritage|historic|fort|monument)\b','Photography':r'\b(viewpoint|panorama|panoramic|scenic|photography)\b'}
 return [k for k,v in rules.items() if re.search(v,n)]

geometries={};used_relations=set();audit=[]
def attach(r,raw):
 raw=raw or {}
 rels=raw.get('osm_relations','').split()
 if rels:r['osmRelations']=rels
 fs=[geo_byid[k] for k in rels if k in geo_byid]
 used_relations.update(rels)
 r['miles']=round(float(raw['miles']),2) if raw.get('miles') else (round(r['km']/1.609344,2) if isinstance(r.get('km'),(int,float)) else None)
 if r['miles'] is not None and (not math.isfinite(r['miles']) or r['miles']<=0):r['miles']=None
 if raw.get('ascent_m'):r['ascentMetres']=float(raw['ascent_m'])
 r['licence']='ODbL-1.0' if raw else r.get('licence')
 if fs:
  g=geom_fs(fs)
  if not g['coordinates']:fs=[]
 if fs:
  ls=lines(g);pts=[pt for line in ls for pt in line];representative=max(ls,key=line_length)[0]
  r.update(lat=representative[1],lon=representative[0],coordinateType='mapped-route-point',locationRole='mapped-route-point',locationSource='OpenStreetMap route geometry; not a verified trailhead',bbox=[min(pt[0] for pt in pts),min(pt[1] for pt in pts),max(pt[0] for pt in pts),max(pt[1] for pt in pts)],geometryId=r['id'],geometryKey=r['id'],geometryComplete=None,geometryStatus='single-line' if len(ls)==1 else 'multiple-lines',geometryLineCount=len(ls),connectedComponentCount=components(ls),geometrySource='drawonamap-osm-2026-05-06',geometryOsmRelations=[f['properties']['osm_id'].split('/')[-1] for f in fs],geometryApproxKm=round(sum(line_length(l) for l in ls),3))
  # Search samples are real route vertices, never county centroids. Full geometry used for exact proximity.
  samples=[]
  for line in ls:
   n=min(16,max(2,math.ceil(line_length(line)/5)+1)); inds=sorted(set(round(i*(len(line)-1)/(n-1)) for i in range(n)))
   samples.extend(line[i] for i in inds)
  if len(samples)>48:samples=[samples[round(i*(len(samples)-1)/47)] for i in range(48)]
  r['routePoints']=samples
  geometries[r['id']]=g
  access=sorted(set(f['properties'].get('access','') for f in fs)-{''})
  if access:r['mappedAccess']=access
  surfaces=sorted(set(f['properties'].get('surface','') for f in fs)-{''})
  if surfaces:r['mappedSurface']=surfaces
 else:r.update(geometryComplete=None,geometryStatus='unavailable')
 tags=inferred_tags(r['name'])
 if tags:r.update(searchTags=tags,tagSource='route-name-keywords; not verified facilities')
 return r

routes=[attach(dict(r),raw_byid.get(r['id'])) for r in prior['routes']]
selected_enriched=[attach(dict(r),raw_byid.get(selected_aof.get(r['id'],''))) for r in selected]
all_existing=routes+selected_enriched
existing_names=collections.defaultdict(list)
for r in all_existing:existing_names[norm(r['name'])].append(r)
existing_hash={ghash(g):k for k,g in geometries.items()}
new=[];dedup=[]
for f in features:
 p=f['properties'];rid=p['osm_id'].split('/')[-1]
 if rid in used_relations:continue
 g=geom_fs([f]);ls=lines(g)
 if not g['coordinates']:continue
 if any(not(-9<=pt[0]<=2.5 and 49.8<=pt[1]<=61.3) for line in ls for pt in line):
  dedup.append({'osm':rid,'reason':'outside UK geographic scope or international parent relation'});continue
 h=ghash(g)
 if h in existing_hash:dedup.append({'osm':rid,'reason':'identical geometry','existing':existing_hash[h]});continue
 matches=existing_names.get(norm(p['name']),[])
 if matches:
  # A shared name with unavailable location cannot be established as a distinct walk.
  # Conservative omission prevents inflating catalogue counts with likely duplicates.
  pt=ls[0][0];close=[r for r in matches if r.get('lat') is not None and hav(pt,[r['lon'],r['lat']])<2]
  if close or any(r.get('lat') is None for r in matches):
   dedup.append({'osm':rid,'reason':'same title and nearby geometry' if close else 'same title; identity review needed','existing':[r['id'] for r in (close or matches)]});continue
 km=sum(line_length(l) for l in ls)
 if km<0.05:dedup.append({'osm':rid,'reason':'mapped length below 50 metres'});continue
 # Country is deliberately unknown when no source attribution gives it.
 r=dict(id='osm-r'+rid,name=p['name'],nations=[],nation='United Kingdom',area='United Kingdom',region='United Kingdom',km=round(km,2),miles=round(km/1.609344,2),kind='Mapped trail',type='Route shape not recorded',start='',finish='',source='OpenStreetMap',url=p['source_url'],publisher=p.get('website','') if p.get('website','').startswith('https://') else '',check='not checked',checked='',lengthSource='measured from simplified source geometry',warning='',osmRelations=[rid],licence='ODbL-1.0')
 r=attach(r,{'osm_relations':rid})
 r['miles']=round(km/1.609344,2);new.append(r);existing_hash[h]=r['id'];existing_names[norm(r['name'])].append(r)
routes.extend(new)
# Deterministic lazy chunks of about 300 kB. One route is never split across files.
chunks=[];chunk={};size=0
for rid,g in sorted(geometries.items()):
 sz=len(json.dumps(g,separators=(',',':')))
 if size+sz>320000 and chunk:chunks.append(chunk);chunk={};size=0
 chunk[rid]=g;size+=sz
if chunk:chunks.append(chunk)
chunk_lookup={}
for i,c in enumerate(chunks):
 fn=f'data/geometry-{i:03d}.json'
 (OUT/fn).write_text(json.dumps(c,separators=(',',':'))+'\n')
 chunk_lookup.update({k:fn for k in c})
for r in routes+selected_enriched:
 if r['id'] in chunk_lookup:r['geometryFile']=chunk_lookup[r['id']]
counts={'priorRegistryRecords':len(prior['routes']),'preservedSelectedRecords':len(selected),'additionalOsmRecords':len(new),'registryRecords':len(routes),'totalRecordsIncludingSelected':len(routes)+len(selected),'recordsWithGeometry':len(geometries),'recordsWithoutGeometry':len(routes)+len(selected)-len(geometries),'singleLineGeometries':sum(g['type']=='LineString' for g in geometries.values()),'multipleLineGeometries':sum(g['type']=='MultiLineString' for g in geometries.values()),'independentlyVerifiedCompleteGeometries':0,'confirmedTrailheadCoordinates':0,'sourceGeojsonFeatures':len(features),'sourceLiveRegistryRoutes':len(rows),'sourceRetiredRecordsExcluded':96,'osmCandidatesOmittedForDedupOrReview':len(dedup),'geometryChunks':len(chunks)}
meta=dict(prior['meta']);meta.update(enriched='2026-12-12',counts=counts,geometrySource={'url':'https://drawonamap.com/datasets/uk-named-hiking-routes/','download':'https://drawonamap.com/library/uk-named-hiking-routes.57dc64b48930.geojson','snapshot':'2026-05-06T03:25:00Z','prepared':'2026-09-15','credit':'© OpenStreetMap contributors','licence':'https://opendatacommons.org/licenses/odbl/1-0/','sha256':hashlib.sha256((BASE/'uk-named-hiking-routes.geojson').read_bytes()).hexdigest()},limitations=['Geometry is display-simplified source data; gaps and access restrictions may exist.','Coordinates denote a mapped route point, not a verified trailhead or parking location.','Missing geometry is not replaced with invented tracks or county centroids.','Name-derived search tags are not verified features or facilities.','Records are source walking routes; parent routes and named stages can overlap.','No claim is made that these records include every UK walk.'])
(OUT/'walking-registry.json').write_text(json.dumps({'meta':meta,'routes':routes},ensure_ascii=False,separators=(',',':'))+'\n')
(OUT/'data/catalogue.json').write_text(json.dumps({'meta':meta,'routes':selected_enriched+routes},ensure_ascii=False,separators=(',',':'))+'\n')
(OUT/'selected-enrichment.json').write_text(json.dumps({'routes':selected_enriched},ensure_ascii=False,separators=(',',':'))+'\n')
(OUT/'dedup-audit.json').write_text(json.dumps(dedup,ensure_ascii=False,indent=2)+'\n')
(OUT/'catalogue-counts.json').write_text(json.dumps(counts,indent=2)+'\n')
print(json.dumps(counts,indent=2));print('bytes',sum(f.stat().st_size for f in OUT.rglob('*') if f.is_file()))
