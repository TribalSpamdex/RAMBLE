#!/usr/bin/env python3
"""Publisher-stated OS grid starts; transformation retains the 100 m source precision."""
import math,json,pathlib,argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output-dir',type=pathlib.Path,required=True)
args=parser.parse_args();OUT=args.output_dir.resolve()
def osgb_to_wgs(E,N):
 a,b=6377563.396,6356256.909;F=.9996012717;lat0,lon0=map(math.radians,(49,-2));N0,E0=-100000,400000;e2=1-b*b/(a*a);n=(a-b)/(a+b);lat=lat0;M=0
 while abs(N-N0-M)>=.00001:
  lat+=(N-N0-M)/(a*F)
  M=b*F*((1+n+1.25*n*n+1.25*n**3)*(lat-lat0)-(3*n+3*n*n+21/8*n**3)*math.sin(lat-lat0)*math.cos(lat+lat0)+(15/8*n*n+15/8*n**3)*math.sin(2*(lat-lat0))*math.cos(2*(lat+lat0))-35/24*n**3*math.sin(3*(lat-lat0))*math.cos(3*(lat+lat0)))
 s,c,t=math.sin(lat),math.cos(lat),math.tan(lat);nu=a*F/math.sqrt(1-e2*s*s);rho=a*F*(1-e2)/(1-e2*s*s)**1.5;eta=nu/rho-1;de=E-E0
 lat-=t/(2*rho*nu)*de**2-t/(24*rho*nu**3)*(5+3*t*t+eta-9*t*t*eta)*de**4+t/(720*rho*nu**5)*(61+90*t*t+45*t**4)*de**6
 lon=lon0+de/(c*nu)-(nu/rho+2*t*t)/(6*c*nu**3)*de**3+(5+28*t*t+24*t**4)/(120*c*nu**5)*de**5-(61+662*t*t+1320*t**4+720*t**6)/(5040*c*nu**7)*de**7
 v=a/math.sqrt(1-e2*math.sin(lat)**2);x=v*math.cos(lat)*math.cos(lon);y=v*math.cos(lat)*math.sin(lon);z=(1-e2)*v*math.sin(lat)
 rx,ry,rz=[v*math.pi/(180*3600) for v in (.1502,.2470,.8421)];scale=1-20.4894e-6
 x,y,z=446.448+scale*x-rz*y+ry*z,-125.157+rz*x+scale*y-rx*z,542.060-ry*x+rx*y+scale*z
 a2,b2=6378137,6356752.3141;e22=1-b2*b2/(a2*a2);p=math.hypot(x,y);lat2=math.atan2(z,p*(1-e22))
 for _ in range(10):
  v=a2/math.sqrt(1-e22*math.sin(lat2)**2);lat2=math.atan2(z+e22*v*math.sin(lat2),p)
 return round(math.degrees(lat2),6),round(math.degrees(math.atan2(y,x)),6)
def grid(ref):
 # SS = E200000,N100000; SR = E100000,N100000. Only referenced squares used.
 east,north={'SS':(200000,100000),'SR':(100000,100000)}[ref[:2]]
 return osgb_to_wgs(east+int(ref[2:5])*100+50,north+int(ref[5:8])*100+50)
# Independent well-known OS worked point (approx WGS84).
test=osgb_to_wgs(651409.903,313177.270);assert abs(test[0]-52.657979)<.00002 and abs(test[1]-1.716052)<.00002,test
refs={'baggy':('SS432397','Baggy Point car park','https://www.nationaltrust.org.uk/visit/devon/baggy-point/baggy-point-short-circular-walk'),'baggy-long':('SS430398','Baggy Point car park','https://www.nationaltrust.org.uk/visit/devon/baggy-point/baggy-point-to-woolacombe-circular-walk'),'heddon':('SS655480','National Trust gift shop, Heddon Valley','https://www.nationaltrust.org.uk/visit/devon/heddon-valley/heddon-valley-coast-walk'),'arlington':('SS611405','Old Kitchen tea-room, Arlington Court','https://www.nationaltrust.org.uk/visit/devon/arlington-court-and-the-national-trust-carriage-museum/old-lake-walk'),'bosherston':('SR966948','Bosherston Lily Ponds car park','https://www.nationaltrust.org.uk/visit/wales/stackpole-estate/bosherston-lily-ponds-trail-at-stackpole'),'stackpole':('SR990958','Stackpole Quay car park','https://www.nationaltrust.org.uk/visit/wales/stackpole-estate/stackpole-wildlife-walk'),'peppercombe':('SS383239','Peppercombe Valley walking start','https://www.nationaltrust.org.uk/visit/devon/bideford-bay-and-hartland/north-devon-peppercombe-valley')}
p=OUT/'data/catalogue.json';d=json.loads(p.read_text());audit=[]
for r in d['routes']:
 if r['id'] not in refs:continue
 ref,label,url=refs[r['id']];lat,lon=grid(ref)
 r.update(lat=lat,lon=lon,start=label,startCoordinates={'lat':lat,'lon':lon},coordinateType='publisher-start-grid',locationRole='publisher-start-grid',locationLabel=label,locationSource='National Trust published start grid reference; 100 m grid cell',locationSourceUrl=url,coordinatePrecisionMetres=100,gridReference=ref,coordinateChecked='2026-12-12')
 for stale in ('locationLicence','locationMatch'):r.pop(stale,None)
 # The old Arlington URL had changed; preserve the route ID while repairing the source link.
 if r['id']=='arlington':r['url']=url
 if r['id'] in ('bosherston','peppercombe'):
  r['miles']=1.0;r['lengthSource']='publisher';r['sourceDistanceNote']='Publisher reports 1 mile / 1.6 km (rounded units).'
 audit.append({'id':r['id'],'gridReference':ref,'lat':lat,'lon':lon,'source':url})
cs=d['meta']['counts'];cs.update(recordsWithCoordinates=sum(r.get('lat') is not None for r in d['routes']),recordsUnlocated=sum(r.get('lat') is None for r in d['routes']),approximateStartLocalities=sum(r.get('coordinateType')=='approximate-start-locality' for r in d['routes']),publisherStartCoordinates=len(audit))
d['meta']['publisherStartSource']={'checked':'2026-12-12','records':audit,'precisionMetres':100,'transform':'OSGB36 Airy 1830 inverse National Grid, seven-parameter WGS84 Helmert; grid-cell centre; not survey precision'}
p.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n');(OUT/'publisher-starts.json').write_text(json.dumps(audit,indent=2)+'\n');(OUT/'catalogue-counts.json').write_text(json.dumps(cs,indent=2)+'\n');print(json.dumps(cs,indent=2));print(audit)
