#!/usr/bin/env python3
"""Merge reviewed identical selected/registry walks without breaking their historical IDs."""
import argparse,json,pathlib
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output-dir',type=pathlib.Path,required=True)
args=parser.parse_args();out=args.output_dir.resolve();path=out/'data/catalogue.json'
d=json.loads(path.read_text());routes=d['routes'];byid={r['id']:r for r in routes}
reviewed={'aof-sw-1136':'heddon','aof-sw-1183':'arlington','aof-wa-1088':'bosherston','aof-wa-1017':'stackpole'}
merges=[]
for old,new in reviewed.items():
 canonical=byid[new];duplicate=byid.get(old)
 if duplicate is None:
  if d['meta'].get('aliases',{}).get(old)==new:continue
  raise ValueError('Expected legacy duplicate not found: '+old)
 if canonical.get('url','').rstrip('/')!=duplicate.get('publisher','').rstrip('/'):
  raise ValueError('Publisher identity changed; review '+old)
 if abs(canonical['miles']-duplicate['miles'])>.12:raise ValueError('Length changed; review '+old)
 for key in ('geometryFile','geometryId','geometryKey','geometryComplete','geometryStatus','geometryLineCount','connectedComponentCount','geometrySource','geometryOsmRelations','geometryApproxKm','bbox','routePoints','osmRelations','mappedAccess','mappedSurface','ascentMetres'):
  if key in duplicate and (not canonical.get('geometryFile') or key not in canonical):canonical[key]=duplicate[key]
 # Set all geometry fields together; publisher start coordinates remain untouched.
 if duplicate.get('geometryFile'):
  for key,value in duplicate.items():
   if key.startswith('geometry') or key in ('bbox','routePoints','connectedComponentCount','osmRelations'):canonical[key]=value
 canonical['aliasIds']=sorted(set(canonical.get('aliasIds',[])+[old]))
 canonical['registryUrl']=duplicate['url'];canonical['registrySource']=duplicate['source']
 canonical['sourceLinks']=[{'name':canonical['source'],'url':canonical['url']},{'name':duplicate['source'],'url':duplicate['url']}]
 canonical['licence']='ODbL-1.0'
 if duplicate.get('lengthSource')=='publisher':
  canonical['miles']=duplicate['miles'];canonical['lengthSource']='publisher'
 for key in ('check','checked'):
  if key in duplicate:canonical[key]=duplicate[key]
 merges.append({'alias':old,'canonical':new,'evidence':'Identical official publisher URL and matching reported length','publisher':canonical['url'],'registry':duplicate['url']})
d['routes']=[r for r in routes if r['id'] not in reviewed]
d['meta']['aliases']={**d['meta'].get('aliases',{}),**reviewed}
rs=d['routes'];cs=d['meta']['counts'];cs.update(totalRecordsIncludingSelected=len(rs),distinctDisplayRecords=len(rs),selectedDuplicatesMerged=len(reviewed),preservedLegacyIds=4706,registryRecords=sum(not r.get('selected') and r.get('source')!='Forestry England' for r in rs),recordsWithGeometry=sum(bool(r.get('geometryFile')) for r in rs),recordsWithoutGeometry=sum(not r.get('geometryFile') for r in rs),recordsWithCoordinates=sum(r.get('lat') is not None for r in rs),recordsUnlocated=sum(r.get('lat') is None for r in rs),singleLineGeometries=sum(r.get('geometryStatus')=='single-line' for r in rs),multipleLineGeometries=sum(r.get('geometryStatus')=='multiple-lines' for r in rs),approximateStartLocalities=sum(r.get('coordinateType')=='approximate-start-locality' for r in rs),publisherStartCoordinates=sum(r.get('coordinateType')=='publisher-start-grid' for r in rs))
path.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n')
(out/'canonical-alias-audit.json').write_text(json.dumps(merges or d['meta']['aliases'],ensure_ascii=False,indent=2)+'\n')
(out/'catalogue-counts.json').write_text(json.dumps(cs,indent=2)+'\n')
print(json.dumps(cs,indent=2))
