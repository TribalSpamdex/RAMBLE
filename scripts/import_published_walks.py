"""Rebuild a reviewed selection of factual route records from cached publisher pages.

No route prose, images or map geometry is redistributed. Source hashes pin the review.
"""
import argparse,ast,hashlib,json,math,pathlib,re,unicodedata,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
def norm(s):
 return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
def os_transform():
 tree=ast.parse((ROOT/'scripts/publisher_starts.py').read_text())
 fun=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='osgb_to_wgs')
 scope={'math':math};exec(compile(ast.Module(body=[fun],type_ignores=[]),'transform','exec'),scope)
 return scope['osgb_to_wgs']
def gridpoint(text):
 m=re.search(r'\b([A-HJ-Z]{2})\s*(\d{5}\s+\d{5}|\d{4}\s+\d{4}|\d{3}\s+\d{3}|\d{10}|\d{8}|\d{6})\b',text)
 if not m:return None
 a,b=[ord(c)-65-(c>'I') for c in m[1]];digits=re.sub(r'\s','',m[2]);half=len(digits)//2;unit=10**(5-half)
 east=((a-2)%5*5+b%5)*100000+int(digits[:half])*unit+unit/2
 north=(19-(a//5)*5-b//5)*100000+int(digits[half:])*unit+unit/2
 if not(0<=east<=700000 and 0<=north<=1300000):raise ValueError('invalid grid')
 lat,lon=os_transform()(east,north)
 return dict(lat=lat,lon=lon,gridReference=m[1]+digits,coordinatePrecisionMetres=unit,coordinateType='publisher-start-grid',locationRole='publisher-start-grid',locationSource='Publisher start grid reference, converted from OSGB36 to WGS84 at grid-cell centre')
def path(url):return urllib.parse.urlparse(url).path.rstrip('/')
def main(cache):
 rows=json.loads((ROOT/'data/catalogue.json').read_text())['routes']+json.loads((ROOT/'data/paths/index.json').read_text())['guides']
 names={norm(r['name']):r for r in rows}
 urls={path(r[k]):r for r in rows for k in ['url','publisher'] if r.get(k)}
 new=[];updates=[];audit=[];manifest=[];seen=set()
 for f in sorted(cache.glob('*.html')):
  raw=f.read_bytes()
  try:
   p=json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>',raw.decode()).group(1))['props']['pageProps']
   d=json.loads(p['document'])['model']['data'];slug=p['configuration']['path']
   url='https://www.nationaltrust.org.uk'+slug
   if slug in seen:continue
   seen.add(slug)
   a=d['keyActivityInformation']['trailActivities'][0]
   if a['trailCategoryType']!='trails.category-type.walking':continue
   miles=float(a['minDistance'])
   if miles<1:audit.append(dict(url=url,decision='under one mile'));continue
   name=d['title'];start=d['trailRoute']['startLocation'];end=d['trailRoute']['endLocation']
   # Only a grid reference explicitly in the start, never a later route stage.
   point=gridpoint(start)
   if point is None:
    g=d.get('gettingThere',{})
    lat,lon=float(g['latitude']),float(g['longitude'])
    if not(49.8<=lat<=61.3 and -9<=lon<=2.5):raise ValueError('Invalid publisher point')
    point=dict(lat=lat,lon=lon,coordinateType='publisher-location',locationRole='publisher-location',locationSource='Publisher getting-here coordinate; approximate walk area, check the guide for the starting point')
   point['locationSourceUrl']=url;point['coordinateChecked']='2026-12-13'
   manifest.append(dict(url=url,sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),name=name,miles=miles,startGrid=point.get('gridReference'),file=f.name))
   match=urls.get(slug) or names.get(norm(name))
   if match:
    # Keep geometry-backed coordinates. Add a published start only when explicitly given.
    if match.get('lat') is None or match.get('coordinateType')=='approximate-start-locality':
     updates.append(dict(id=match['id'],**point))
     audit.append(dict(url=url,id=match['id'],decision='location updated'))
    else:audit.append(dict(url=url,id=match['id'],decision='already located'))
    continue
   tokens=set(norm(name).split())-{'walk','trail','circular','the','at','and','to'}
   possible=[r for r in rows if r.get('miles') and abs(r['miles']-miles)<.21 and len(tokens & set(norm(r['name']).split()))/max(1,len(tokens))>=.70]
   if possible:
    audit.append(dict(url=url,decision='possible duplicate',ids=[r['id'] for r in possible]));continue
   intro=d.get('introparagraph','').lower()
   tags=[t for t,regex in [('Coast',r'coast|beach|cliff|sea|estuary'),('Rivers',r'river|reservoir|lake|water|pool|loch'),('Woodland',r'wood|forest'),('Waterfalls',r'waterfall|falls'),('Parkland',r'parkland|estate|garden'),('Hills',r'hill|moor|mountain|summit'),('History',r'castle|fort|historic|abbey|heritage'),('Nature reserve',r'nature reserve|wildlife|wetland|reed')] if re.search(regex,intro+' '+name.lower())]
   shape='Circular' if norm(start)==norm(end) or re.search(r'\bcircular\b',name+' '+intro) else 'Not recorded'
   rid='publisher-'+hashlib.sha256(url.encode()).hexdigest()[:14]
   nation='Wales' if '/wales/' in url else 'Northern Ireland' if '/northern-ireland/' in url else 'England'
   row=dict(id=rid,name=name,nation=nation,nations=[nation],area=d['breadcrumbs'][2]['name'],miles=miles,km=round(miles*1.609344,3),type=shape,
    source='National Trust',publisher=url,url=url,start=re.sub(r',?\s*grid ref(?:erence)?:?.*','',start,flags=re.I).strip(),
    kind='Published walk',geometryComplete=None,geometryStatus='unavailable',lengthSource='publisher walking distance',searchTags=tags,tagSource='publisher route introduction; facilities require checking',
    theme=tags[0] if tags else 'Countryside',difficulty=a['grade'].split('.')[-1].capitalize(),
    summary='A '+str(miles).rstrip('0').rstrip('.')+'-mile '+('circular walk' if shape=='Circular' else 'walking route')+' in '+d['breadcrumbs'][2]['name']+'. Follow the publisher’s guide for directions.',
    note='Check the walking guide for current access, parking, opening times and any admission charge. National Trust membership may cover eligible entry or parking.',
    checked='2026-12-13',**point)
   if point['coordinateType']=='publisher-start-grid':row['startCoordinates']={'lat':point['lat'],'lon':point['lon']}
   new.append(row);rows.append(row);names[norm(name)]=row;urls[slug]=row
   audit.append(dict(url=url,id=rid,decision='added'))
  except Exception as e:audit.append(dict(file=f.name,decision='needs review',reason=str(e)))
 data=dict(version=1,checked='2026-12-13',routes=new,locations=updates)
 (ROOT/'data/published-walks.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
 (ROOT/'data-audit/published-walks.json').write_text(json.dumps(dict(sources=manifest,decisions=audit),ensure_ascii=False,indent=2)+'\n')
 print('New',len(new),'Locations',len(updates))
 for r in new:print(r['name'],r['miles'],r['lat'],r['lon'],r.get('gridReference'))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('cache',type=pathlib.Path);args=parser.parse_args();main(args.cache)
