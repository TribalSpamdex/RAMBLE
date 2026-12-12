#!/usr/bin/env python3
"""Build separately licensed, same-origin route data from the pinned AOF CSV."""
import csv, sys, json, hashlib, pathlib, math
from urllib.parse import urlsplit
src=pathlib.Path(sys.argv[1])
regions=dict(NE='North East',NW='North West',YH='Yorkshire and the Humber',EM='East Midlands',WM='West Midlands',EE='East of England',LN='London',SE='South East',SW='South West',WA='Wales',SC='Scotland',NI='Northern Ireland',UK='UK national trail')
uk_nations={}
def nation_codes(v,ids):
 for k in ids.split(): uk_nations[k]=v.split('|')
nation_codes('Scotland','010 011 013 017 018 019 020 021 022 023 025 027 028 029 030 031 032 034 035 036 040 041 042 046 047')
nation_codes('England|Scotland','001 016 045')
nation_codes('England|Wales','004')
nation_codes('Wales','003 024 038')
nation_codes('Northern Ireland','009')
nation_codes('England','002 005 006 007 008 012 014 015 026 033 037 039 043 044')
def https(value):
 try:
  parsed=urlsplit(value)
  if parsed.scheme=='https' and parsed.hostname and not parsed.username and not parsed.password: return value
 except ValueError: pass
 return ''
out=[]
omitted=[]
duplicates={'UK 003','UK 007','UK 010','NI 1218','NI 1227'}
retired=0
seen=set()
for r in csv.DictReader(src.open(encoding='utf-8-sig',newline='')):
 if r['status']!='live':
  retired+=1
  continue
 code=r['code']
 if code in duplicates: omitted.append(code); continue
 page=https(r['page'])
 assert urlsplit(page).hostname=='adventureonfoot.co.uk' and urlsplit(page).path.startswith('/trails/'), code
 assert code not in seen, code
 seen.add(code)
 region=r['region']; counties=r['counties'].replace(';',',')
 nations=uk_nations[code.split()[1]] if region=='UK' else [regions[region] if region in ('WA','SC','NI') else 'England']
 miles=float(r['miles']) if r['miles'] else None
 miles=miles if miles is not None and math.isfinite(miles) and miles>0 else None
 kind={'national trail':'National trail','long-distance route':'Long-distance route','walk':'Day walk'}[r['kind']]
 shape={'circular':'Circular','linear':'Linear','out_and_back':'Out and back','':'Route shape not recorded'}[r['shape']]
 warning=''
 if 'tarr steps' in r['name'].casefold():
  warning='The original Tarr Steps circuit is disrupted: check the Exmoor National Park notice for both bridge closures and alternatives.'
 out.append(dict(id='aof-'+code.lower().replace(' ','-'),name=r['name'],nations=nations,nation=' / '.join(nations),area=counties or regions[region],region=regions[region],km=round(miles*1.609344,2) if miles is not None else None,kind=kind,type=shape,start=r['start'],finish=r['finish'],source='Adventure On Foot',url=page,publisher=https(r['checked_against']) if r['check']=='checked' else '',check=r['check'],checked=r['checked_on'],lengthSource=r['length_from'],warning=warning))
assert len(out)+len(omitted)==4694 and retired==96
meta=dict(release='2026-10',sha256=hashlib.sha256(src.read_bytes()).hexdigest(),licence='https://opendatacommons.org/licenses/odbl/1-0/',credit='© OpenStreetMap contributors; Adventure On Foot',original='https://adventureonfoot.co.uk/registry/releases/aof-registry-2026-10.csv',omitted=sorted(omitted),retired=retired)
data=dict(meta=meta,routes=out)
pathlib.Path('public/walking-registry.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
pathlib.Path('public/walking-registry.js').write_text('const walkingRegistry='+json.dumps(out,ensure_ascii=True,separators=(',',':'))+';\n')
print(len(out),meta['sha256'])
