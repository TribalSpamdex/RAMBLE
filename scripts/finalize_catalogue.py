#!/usr/bin/env python3
"""Add conservative official Forestry routes and explicit approximate start localities."""
import json,math,re,unicodedata,collections,pathlib,hashlib,argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source-dir',type=pathlib.Path,required=True)
parser.add_argument('--output-dir',type=pathlib.Path,required=True)
parser.add_argument('--start-matches',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parents[1]/'data-audit/start-locality-matches.json')
args=parser.parse_args();BASE=args.source_dir.resolve();OUT=args.output_dir.resolve();DATA=OUT/'data'
doc=json.loads((DATA/'catalogue.json').read_text());rs=doc['routes'];meta=doc['meta']
def norm(s):return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower()).strip()
def hav(a,b):
 p,q=map(math.radians,[a[1],b[1]]);dp=q-p;dl=math.radians(b[0]-a[0]);z=math.sin(dp/2)**2+math.cos(p)*math.cos(q)*math.sin(dl/2)**2
 return 6371.0088*2*math.asin(min(1,math.sqrt(z)))
def lines(g):return [g['coordinates']] if g['type']=='LineString' else g['coordinates']
def length(g):return sum(hav(a,b) for l in lines(g) for a,b in zip(l,l[1:]))
def tokens(n):return set(norm(n).split())-{'trail','walk','walking','the','circular','route','forest','and','of'}
# Existing source IDs and all live saved IDs remain unchanged.
existing_byname=collections.defaultdict(list)
for r in rs:existing_byname[norm(r['name'])].append(r)
forest=json.loads((BASE/'forestry-walking.geojson').read_text())['features']
forestry_name_counts=collections.Counter(norm(f['properties']['asset_name']) for f in forest)
faudit=[];adds=[];fgeo={}
forest_source='https://data-forestry.opendata.arcgis.com/datasets/c1b69c1180d1455b84409bcd8b0abeb3_0/explore'
forest_service='https://services2.arcgis.com/mHXjwgl3OARRqqD4/arcgis/rest/services/Forestry_England_Recreation_Routes/FeatureServer/0'
for f in forest:
 p=f['properties'];name=(p.get('asset_name') or '').strip();nn=norm(name);g=f['geometry'];oid=str(p['OBJECTID'])
 why=''
 if not nn or nn in ('unknown','other','forest trail','easy forest trail','nature trail','walking trail'):why='unnamed or generic feature'
 elif forestry_name_counts[nn]>1:why='repeated source name: segments or identity need review'
 elif g['type']!='LineString':why='multi-line source: completeness needs review'
 elif not g.get('coordinates') or len(g['coordinates'])<2:why='no usable line'
 elif nn in existing_byname:why='same title already catalogued; identity needs review'
 if why:faudit.append({'id':oid,'name':name,'omitted':why});continue
 km=float(p.get('Shape__Length',0))/1000
 if km<1.609344:faudit.append({'id':oid,'name':name,'omitted':'under user 1-mile minimum'});continue
 pts=g['coordinates'];a=pts[0];b=pts[-1]
 # Check overlapping named candidates. This conservative test can omit some legitimate variants.
 candidate=None;nt=tokens(name)
 for r in rs:
  if r.get('lat') is None:continue
  rt=tokens(r['name']);same=len(nt&rt)/max(1,len(nt|rt))
  if same<.5:continue
  if min(hav(a,q) for q in (r.get('routePoints') or [[r['lon'],r['lat']]]))<2:
   candidate=r['id'];break
 if candidate:faudit.append({'id':oid,'name':name,'omitted':'name/proximity duplicate candidate','existing':candidate});continue
 rid='forestry-en-'+oid;point=pts[0];bbox=[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)]
 # Endpoints close after 5-decimal output can indicate circularity, but keep this geometric estimate explicit.
 shape='Circular' if hav(a,b)<.025 else 'Linear'
 r={'id':rid,'name':name,'nations':['England'],'nation':'England','area':p.get('cots_district_id') or 'England','region':p.get('cots_district_id') or 'England','km':round(km,2),'miles':round(km/1.609344,2),'kind':'Day walk','type':shape,'shapeSource':'estimated from source line endpoints','start':'','finish':'','source':'Forestry England','url':forest_source,'publisher':forest_source,'check':'official mapped walking route','checked':'2026-02-17','lengthSource':'Forestry England source mapped length','warning':'','lat':point[1],'lon':point[0],'coordinateType':'mapped-route-point','locationRole':'mapped-route-point','locationSource':'Forestry England walking route geometry; not a verified trailhead','bbox':bbox,'geometryId':rid,'geometryKey':rid,'geometryComplete':None,'geometryStatus':'single-line','geometryLineCount':1,'connectedComponentCount':1,'geometrySource':'forestry-england-2026-02-17','geometryApproxKm':round(length(g),3),'licence':'OGL-3.0','sourceFeatureId':oid,'sourceFeatureUrl':forest_service+'/query?objectIds='+oid+'&outFields=*&f=geojson','routePoints':[pts[round(i*(len(pts)-1)/15)] for i in range(16)],'searchTags':['Woodland'],'tagSource':'official Forestry England walking-route source','difficulty':p.get('route_grade') or None,'routeSubtype':p.get('route_type') or ''}
 adds.append(r);fgeo[rid]=g;faudit.append({'id':oid,'name':name,'added':rid})
rs.extend(adds)
# Append lazy geometry chunks without disturbing existing geometry paths.
next_chunk=max(int(p.stem.split('-')[-1]) for p in DATA.glob('geometry-*.json'))+1
chunk={};size=0
for rid,g in fgeo.items():
 sz=len(json.dumps(g,separators=(',',':')))
 if chunk and size+sz>320000:
  fn=f'data/geometry-{next_chunk:03d}.json';(OUT/fn).write_text(json.dumps(chunk,separators=(',',':'))+'\n')
  for r in adds:
   if r['id'] in chunk:r['geometryFile']=fn
  next_chunk+=1;chunk={};size=0
 chunk[rid]=g;size+=sz
if chunk:
 fn=f'data/geometry-{next_chunk:03d}.json';(OUT/fn).write_text(json.dumps(chunk,separators=(',',':'))+'\n')
 for r in adds:
  if r['id'] in chunk:r['geometryFile']=fn
# Replay reviewed, source-stated locality matches; no mutable full gazetteer required.
# To refresh matching, review and replace this attributed derived-data audit first.
pinned=json.loads(args.start_matches.read_text());gaz=pinned['meta'];geocode_audit=[]
route_byid={r['id']:r for r in rs}
for match in pinned['matches']:
 r=route_byid.get(match['id'])
 if r is None or r.get('lat') is not None:continue
 if r.get('start')!=match['start']:raise ValueError('Start text changed; review locality match for '+r['id'])
 lat,lon=match['lat'],match['lon']
 if not(49.8<=lat<=61.3 and -9<=lon<=2.5):raise ValueError('Locality outside UK scope: '+r['id'])
 r.update(lat=lat,lon=lon,coordinateType='approximate-start-locality',locationRole='approximate-start-locality',locationLabel=match['matched'],locationSource='GeoNames; matched source-stated start locality, not a verified trailhead',locationSourceUrl='https://www.geonames.org/'+str(match['geonamesId']),locationLicence='CC-BY-4.0',locationMatch=match['match'])
 geocode_audit.append({k:v for k,v in match.items() if k!='match'})
counts=meta['counts'];counts.update(additionalForestryRecords=len(adds),forestrySourceFeatures=len(forest),totalRecordsIncludingSelected=len(rs),recordsWithGeometry=sum(bool(r.get('geometryFile')) for r in rs),recordsWithoutGeometry=sum(not r.get('geometryFile') for r in rs),recordsWithCoordinates=sum(r.get('lat') is not None for r in rs),recordsUnlocated=sum(r.get('lat') is None for r in rs),approximateStartLocalities=len(geocode_audit),singleLineGeometries=sum(r.get('geometryStatus')=='single-line' for r in rs),multipleLineGeometries=sum(r.get('geometryStatus')=='multiple-lines' for r in rs),geometryChunks=len(list(DATA.glob('geometry-*.json'))))
meta['forestrySource']={'url':forest_source,'service':forest_service,'snapshot':'2026-02-17','licence':'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/','credit':'Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2026 Ordnance Survey AC0000814847','featuresDownloaded':len(forest),'routesAdded':len(adds),'selection':'Permanent official walking features only; named single-line features; minimum one mile; unique source names; conservative cross-source deduplication','sha256':hashlib.sha256((BASE/'forestry-walking.geojson').read_bytes()).hexdigest()}
meta['localitySource']={k:gaz[k] for k in ('source','source_page','license','license_url','attribution','retrieved_at')}
meta['limitations'].append('Approximate start localities locate a source-named settlement or feature; they are not exact parking or start points and do not provide a route line.')
(DATA/'catalogue.json').write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'))+'\n')
(OUT/'forestry-audit.json').write_text(json.dumps(faudit,ensure_ascii=False,indent=2)+'\n')
(OUT/'geocoding-audit.json').write_text(json.dumps(geocode_audit,ensure_ascii=False,indent=2)+'\n')
(OUT/'catalogue-counts.json').write_text(json.dumps(counts,indent=2)+'\n')
print(json.dumps(counts,indent=2));print('Selected',[(r['id'],r.get('coordinateType'),r.get('locationLabel')) for r in rs if r.get('selected')]);print('data size',sum(p.stat().st_size for p in DATA.glob('*.json')))
