/* Ramble / Amble data services. No keys, no automatic geocoding or POI polling.
 * GeoNames fallback: CC BY 4.0, https://www.geonames.org/ (12 December 2026).
 * Postcodes.io: https://postcodes.io/docs/overview/ and /docs/place/query/.
 * OSM POIs: © OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright.
 */
(function (root, factory) {
  const services = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = services;
  else root.AmbleServices = services;
})(typeof window === 'undefined' ? globalThis : window, function (root) {
  'use strict';
  const EARTH_M = 6371008.8;
  const MILE_M = 1609.344;
  const DAY = 86400000;
  const SOURCE = 'https://www.openstreetmap.org/copyright';
  const POSTCODES = 'https://api.postcodes.io';
  const OVERPASS = 'https://overpass-api.de/api/interpreter';
  const geometryCache = new Map();
  const poiTileCache = new Map();
  const memoryCache = new Map();
  let gazetteerPromise;
  let poiManifestPromise;
  let lastPOIRequest = 0;
  let poiInFlight = false;
  // Small verified fallback if the fuller, separately attributed NI gazetteer is unavailable.
  const NI_FALLBACK = [
    ['Belfast',54.59682,-5.92541,'City of Belfast',348005],
    ['Derry',54.9981,-7.30934,'Derry City and Strabane',83652,'Londonderry'],
    ['Lisburn',54.52337,-6.03527,'Lisburn and Castlereagh',77506],
    ['Bangor',54.66079,-5.66802,'Ards and North Down',61011],
    ['Carrickfergus',54.7158,-5.8058,'Mid and East Antrim',29208],
    ['Ballymena',54.86357,-6.27628,'Mid and East Antrim',28932],
    ['Newry',54.17841,-6.33739,'Newry Mourne and Down',27757],
    ['Coleraine',55.13333,-6.66667,'Causeway Coast and Glens',25681],
    ['Omagh',54.6,-7.3,'Fermanagh and Omagh',21056],
    ['Antrim',54.7175,-6.211,'Antrim and Newtownabbey',19661],
    ['Larne',54.85,-5.81667,'Mid and East Antrim',18421],
    ['Armagh',54.35,-6.66667,'Armagh City Banbridge and Craigavon',14801],
    ['Enniskillen',54.34615,-7.64133,'Fermanagh and Omagh',14472],
    ['Strabane',54.82373,-7.46916,'Derry City and Strabane',14198],
    ['Dungannon',54.50344,-6.76723,'Mid Ulster',11935],
    ['Cookstown',54.64305,-6.74595,'Mid Ulster',11081],
    ['Downpatrick',54.32814,-5.71529,'Newry Mourne and Down',10507],
    ['Magherafelt',54.75356,-6.60656,'Mid Ulster',9157],
    ['Portstewart',55.18132,-6.71402,'Causeway Coast and Glens',8394],
    ['Warrenpoint',54.10148,-6.25731,'Newry Mourne and Down',7670],
    ['Newcastle',54.21804,-5.88979,'Newry Mourne and Down',7444],
    ['Portrush',55.19592,-6.6493,'Causeway Coast and Glens',6684],
    ['Kilkeel',54.06196,-6.00308,'Newry Mourne and Down',6447],
    ['Ballycastle',55.20444,-6.24298,'Causeway Coast and Glens',5566],
    ['Rostrevor',54.1,-6.2,'Newry Mourne and Down',2515],
    ['Bushmills',55.20493,-6.51918,'Causeway Coast and Glens',1309],
    ['Glenariff',55.05,-6.06667,'Causeway Coast and Glens',1286,'Glenariffe','Waterfoot']
  ];
  function normalise(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  }
  function validPoint(p) {
    return Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  }
  function asPoint(p) {
    if (validPoint(p)) return p;
    if (p && typeof p === 'object' && Number.isFinite(p.lat) && Number.isFinite(p.lon)) {
      const point = [p.lon,p.lat];
      if (validPoint(point)) return point;
    }
    return null;
  }
  function haversine(a,b) {
    a = asPoint(a); b = asPoint(b);
    if (!a || !b) return NaN;
    const rad = Math.PI / 180;
    const dlat = (b[1]-a[1])*rad, dlon = (b[0]-a[0])*rad;
    const s = Math.sin(dlat/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dlon/2)**2;
    return 2*EARTH_M*Math.asin(Math.sqrt(Math.min(1,Math.max(0,s))));
  }
  function routeLines(input) {
    if (!input) return [];
    if (input.type === 'Feature') return routeLines(input.geometry);
    if (input.geometry) return routeLines(input.geometry);
    if (input.type === 'GeometryCollection') return (input.geometries || []).flatMap(routeLines);
    const raw = input.type === 'LineString' ? [input.coordinates] : input.type === 'MultiLineString' ? input.coordinates : [];
    const result = [];
    for (const points of raw || []) {
      let line = [];
      for (const point of points || []) {
        // Missing geometry is a break, never an invented straight-line connector.
        if (!validPoint(point)) { if (line.length > 1) result.push(line); line = []; }
        else { const last = line[line.length-1]; if (!last || last[0] !== point[0] || last[1] !== point[1]) line.push([point[0],point[1]]); }
      }
      if (line.length > 1) result.push(line);
    }
    return result;
  }
  function lineLength(line) {
    let length = 0;
    for (let i=1;i<line.length;i++) length += haversine(line[i-1],line[i]);
    return length;
  }
  function routeLengthM(input) { return routeLines(input).reduce((sum,line)=>sum+lineLength(line),0); }
  function routeInfo(input) {
    const lines=routeLines(input), lengthM=lines.reduce((sum,line)=>sum+lineLength(line),0);
    const coords=lines.flat();
    let bbox=null;
    for (const p of coords) {
      if (!bbox) bbox=[...p,...p];
      else {bbox[0]=Math.min(bbox[0],p[0]);bbox[1]=Math.min(bbox[1],p[1]);bbox[2]=Math.max(bbox[2],p[0]);bbox[3]=Math.max(bbox[3],p[1]);}
    }
    return {lengthM,miles:lengthM/MILE_M,parts:lines.length,pointCount:coords.length,continuous:lines.length===1,bbox,first:coords[0] || null,last:coords[coords.length-1] || null};
  }
  function segmentProjection(point,a,b) {
    const rad = Math.PI/180;
    const scale = Math.cos((point[1]+a[1]+b[1])/3*rad);
    const ax=(a[0]-point[0])*scale, ay=a[1]-point[1];
    const bx=(b[0]-point[0])*scale, by=b[1]-point[1];
    const dx=bx-ax, dy=by-ay;
    const denom=dx*dx+dy*dy;
    const t=denom ? Math.max(0,Math.min(1,-(ax*dx+ay*dy)/denom)) : 0;
    const p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
    return {point:p,t,distanceM:haversine(point,p)};
  }
  function projectPoint(point,input) {
    point=asPoint(point);
    if (!point) return null;
    const lines=routeLines(input);
    let best=null,total=0;
    for (let partIndex=0;partIndex<lines.length;partIndex++) {
      const line=lines[partIndex]; let partM=0;
      for(let i=1;i<line.length;i++) {
        const length=haversine(line[i-1],line[i]);
        const p=segmentProjection(point,line[i-1],line[i]);
        if (!best || p.distanceM<best.distanceM-0.001) {
          const along=partM+p.t*length;
          best={...p,partIndex,segmentIndex:i-1,alongM:total+along,distanceAlongM:total+along,alongPartM:along,orderReliable:lines.length===1};
        }
        partM+=length;
      }
      total+=partM;
    }
    return best;
  }
  function simplifyLine(line,toleranceM) {
    if(line.length<=2) return line.slice();
    const keep=new Set([0,line.length-1]),stack=[[0,line.length-1]];
    while(stack.length){const [first,last]=stack.pop();let max=toleranceM,index=-1;for(let i=first+1;i<last;i++){const d=segmentProjection(line[i],line[first],line[last]).distanceM;if(d>max){max=d;index=i;}}if(index>=0){keep.add(index);stack.push([first,index],[index,last]);}}
    return [...keep].sort((a,b)=>a-b).map(i=>line[i]);
  }
  function cacheGet(key,maxAge) {
    let value=memoryCache.get(key);
    if(!value)try{value=JSON.parse(root.localStorage?.getItem(key)||'null');}catch(_){}
    if(value && Date.now()-value.at<maxAge) return value.data;
    return null;
  }
  function cacheSet(key,data) {
    const value={at:Date.now(),data};memoryCache.set(key,value);
    try{root.localStorage?.setItem(key,JSON.stringify(value));}catch(_){}
  }
  async function requestJSON(url,options={}) {
    const controller=new AbortController(), upstream=options.signal;
    const abort=()=>controller.abort();
    if(upstream?.aborted)controller.abort(); else upstream?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,options.timeout || 15000);
    try{
      const response=await root.fetch(url,{...options,signal:controller.signal});
      if(!response.ok){const error=new Error('Request failed ('+response.status+').');error.status=response.status;throw error;}
      const json=await response.json();
      if(json && typeof json.status==='number' && json.status>=400){const error=new Error(json.error || 'Request failed.');error.status=json.status;throw error;}
      return json;
    }catch(error){
      if(error.name==='AbortError'&&!upstream?.aborted)throw Error('Request timed out.');
      throw error;
    }finally{clearTimeout(timer);upstream?.removeEventListener('abort',abort);}
  }
  // Compact WGS84 path tiles use longitude-first, signed millionth-degree deltas.
  function decodePath(input){
    if(typeof input!=='string')throw Error('Invalid path line');
    const pts=[],last=[0,0];let i=0,value=0,shift=0;
    for(let j=0;j<input.length;j++){
      const v=input.charCodeAt(j)-63;
      if(v<0||v>63||shift>30)throw Error('Invalid path coordinate');
      value|=(v&31)<<shift;shift+=5;
      if(v<32){
        last[i]+=(value>>>1)^-(value&1);
        if(i)pts.push([last[0]/1e6,last[1]/1e6]);
        i=1-i;value=shift=0;
      }
    }
    if(shift||i||pts.length<2)throw Error('Incomplete path line');
    return pts;
  }
  function pathGeometry(raw,route){
    if(!Array.isArray(raw))throw Error('Missing map line');
    if(route.idea){
      const points=decodePath(raw[0]),turn=points[points.length-1];
      if(route.type==='Out and back')return {type:'LineString',coordinates:points.concat(points.slice(0,-1).reverse()),turn,wayIds:raw[1]};
      return {type:'LineString',coordinates:points,wayIds:raw[1]};
    }
    return raw.length===1?{type:'LineString',coordinates:decodePath(raw[0])}:{type:'MultiLineString',coordinates:raw.map(decodePath)};
  }
  async function getGeometry(route,options={}) {
    if(routeLines(route).length) return route.type==='Feature' ? route.geometry : route.geometry || route;
    const file=route?.geometryFile;
    if(!file)return null;
    // Catalogue geometry is a same-origin bundled asset, never a foreign endpoint.
    if(!/^(?:\.\/)?[a-zA-Z0-9_./-]+\.json$/.test(file) || file.includes('..'))throw new Error('Invalid route geometry file.');
    if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');
    let item=geometryCache.get(file);
    if(!item||item.signal?.aborted){
      item={signal:options.signal};
      item.promise=requestJSON(file,options).then(data=>{item.signal=null;return data;}).catch(error=>{
        if(geometryCache.get(file)===item)geometryCache.delete(file);
        if(error.name!=='AbortError')error.tileFailed=true;
        throw error;
      });
      geometryCache.set(file,item);
      if(geometryCache.size>5)geometryCache.delete(geometryCache.keys().next().value);
    }
    let chunk;
    try{chunk=await item.promise;}catch(error){
      if(error.name==='AbortError'&&item.signal?.aborted&&!options.signal?.aborted)return getGeometry(route,options);
      throw error;
    }
    if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');
    const raw=chunk[route.geometryId || route.geometryKey || route.id];
    return file.startsWith('data/paths/')?pathGeometry(raw,route):raw||null;
  }
  function niLocation(row) {
    return {id:'geonames:'+row[0],name:row[1],label:row[1]+', '+(row[7]?row[7]+', ':'')+'Northern Ireland',lat:row[3],lon:row[4],kind:'place',source:'GeoNames · CC BY 4.0',population:row[8]||0,aliases:row[2]||[]};
  }
  function fallbackPlaces() {
    return NI_FALLBACK.map((r,i)=>niLocation(['fallback-'+i,r[0],r.slice(5),r[1],r[2],'PPL','NIR',r[3],r[4]]));
  }
  async function niGazetteer() {
    if(!gazetteerPromise)gazetteerPromise=requestJSON('ni-places.json',{timeout:7000}).then(data=>(data.places||[]).filter(r=>!String(r[5]).endsWith('H')).map(niLocation)).catch(()=>fallbackPlaces());
    return gazetteerPromise;
  }
  function findPlaces(query,places) {
    const q=normalise(query);
    const rank=p=>normalise(p.name)===q?3:(p.aliases||[]).some(a=>normalise(a)===q)?2:1;
    return places.filter(p=>[p.name,...(p.aliases||[])].some(n=>normalise(n).includes(q))).sort((a,b)=>rank(b)-rank(a)||b.population-a.population).slice(0,8);
  }
  async function geocode(query,options={}) {
    const value=String(query||'').trim().slice(0,120);
    if(value.length<2)return [];
    const key='amble-location-v2:'+normalise(value),cached=cacheGet(key,30*DAY);
    if(cached)return cached;
    const full=/^(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/i.test(value);
    const outward=/^[A-Z]{1,2}\d[A-Z\d]?$/i.test(value);
    if(full||outward){
      try{
        const body=await requestJSON(POSTCODES+(full?'/postcodes/':'/outcodes/')+encodeURIComponent(value.replace(/\s/g,'').toUpperCase()),options);
        const p=body.result;
        if(!p || !asPoint({lat:p.latitude,lon:p.longitude}))return [];
        const results=[{id:'postcode:'+(p.postcode||p.outcode),name:p.postcode||p.outcode,label:(p.postcode||p.outcode)+(p.admin_district?', '+p.admin_district:''),lat:p.latitude,lon:p.longitude,kind:full?'postcode':'outcode',source:'Postcodes.io · ONS postcode data',approximate:true}];
        cacheSet(key,results);return results;
      }catch(error){if(error.status===404)return [];throw error;}
    }
    const ni=niGazetteer().then(places=>findPlaces(value,places));
    let gb=[],failure;
    try{
      const body=await requestJSON(POSTCODES+'/places?q='+encodeURIComponent(value)+'&limit=8',options);
      gb=(body.result||[]).filter(p=>asPoint({lat:p.latitude,lon:p.longitude})).map(p=>({id:p.code,name:p.name_1,label:[p.name_1,p.county_unitary,p.country].filter(Boolean).join(', '),lat:p.latitude,lon:p.longitude,kind:'place',source:'Postcodes.io · OS Open Names',population:0,aliases:[p.name_2].filter(Boolean)}));
    }catch(error){failure=error;}
    if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
    const all=[...gb,...await ni];
    if(!all.length&&failure)throw failure;
    const seen=new Set();
    const unique=all.filter(p=>{const k=normalise(p.name)+':'+p.lat.toFixed(3)+':'+p.lon.toFixed(3);if(seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>(normalise(b.name)===normalise(value))-(normalise(a.name)===normalise(value))||b.population-a.population).slice(0,12);
    if(unique.length)cacheSet(key,unique);
    return unique;
  }
  function mapsURL(action,params) {
    const url=new URL('https://www.google.com/maps/'+action+'/');url.searchParams.set('api','1');
    for(const [key,value] of Object.entries(params))if(value!==undefined&&value!==null&&value!=='')url.searchParams.set(key,String(value));
    return url.href;
  }
  function googleMapsPlace(place) {
    const point=asPoint(place);
    const name=place?.name||place?.label||'';
    return mapsURL('search',{query:point?(name?name+' ':'')+point[1]+','+point[0]:name||String(place||'')});
  }
  function googleMapsLinks(route) {
    if(route?.book && asPoint(route))return {startURL:mapsURL('search',{query:route.lat+','+route.lon}),startLabel:'View guide area in Google Maps',preciseStart:false};
    if(route?.idea && asPoint(route))return {startURL:mapsURL('search',{query:route.lat+','+route.lon}),startLabel:'View start in Google Maps',preciseStart:false};
    const startText=typeof route?.start==='string'?route.start.trim():'';
    const explicitPoint=asPoint(route?.startCoordinates)||asPoint(route?.trailhead)||asPoint(route?.start);
    if(explicitPoint)return {startURL:mapsURL('dir',{destination:explicitPoint[1]+','+explicitPoint[0],travelmode:'driving'}),startLabel:'Directions to start',preciseStart:true};
    if(startText)return {startURL:mapsURL('dir',{destination:startText,travelmode:'driving'}),startLabel:'Directions to start',preciseStart:false};
    const point=asPoint(route);
    if(point && (route.locationRole==='trailhead'||route.coordinateType==='trailhead'))return {startURL:mapsURL('dir',{destination:point[1]+','+point[0],travelmode:'driving'}),startLabel:'Directions to start',preciseStart:true};
    if(point)return {startURL:mapsURL('search',{query:point[1]+','+point[0]}),startLabel:'View mapped location',preciseStart:false};
    return {startURL:mapsURL('search',{query:[route?.name,route?.area,route?.nation,'walk start'].filter(Boolean).join(' ')}),startLabel:'Find start in Google Maps',preciseStart:false};
  }
  function googleMapsStart(route){return googleMapsLinks(route).startURL;}
  function classifyPOI(tags={}) {
    const a=tags.amenity,t=tags.tourism,n=tags.natural,w=tags.waterway;
    if(a==='cafe')return {category:'cafe',label:'Café',group:'Food & drink'};
    if(a==='pub'||a==='bar')return {category:'pub',label:a==='pub'?'Pub':'Bar',group:'Food & drink'};
    if(['restaurant','fast_food','ice_cream'].includes(a))return {category:'restaurant',label:a==='restaurant'?'Restaurant':a==='ice_cream'?'Ice cream':'Food stop',group:'Food & drink'};
    if(tags.shop)return {category:'shop',label:'Shop',group:'Shops'};
    if(a==='shelter'||['wilderness_hut','alpine_hut'].includes(t))return {category:'hut',label:a==='shelter'?'Shelter':'Hut',group:'Huts & shelters'};
    if(w==='waterfall'||n==='waterfall')return {category:'waterfall',label:'Waterfall',group:'Nature',photo:true};
    if(t==='viewpoint')return {category:'viewpoint',label:'Viewpoint',group:'Photo spots',photo:true};
    if(n==='coastline'||n==='beach')return {category:'coast',label:n==='beach'?'Beach':'Coast',group:'Nature',photo:true};
    if(['river','stream','canal'].includes(w))return {category:'water',label:w==='canal'?'Canal':w==='river'?'River':'Stream',group:'Nature'};
    if(n==='water')return {category:'water',label:tags.water==='lake'?'Lake':'Water',group:'Nature',photo:true};
    if(n==='peak'||n==='cave_entrance'||n==='spring')return {category:'nature',label:n==='peak'?'Peak':n==='spring'?'Spring':'Cave entrance',group:'Nature',photo:n!=='spring'};
    if(a==='toilets'||a==='drinking_water'||a==='parking'||a==='bench')return {category:'facility',label:{toilets:'Toilets',drinking_water:'Drinking water',parking:'Parking',bench:'Bench'}[a],group:'Facilities'};
    if(t==='picnic_site')return {category:'picnic',label:'Picnic spot',group:'Facilities'};
    if(tags.historic)return {category:'historic',label:'Historic place',group:'Sights',photo:true};
    if(t)return {category:'sight',label:t==='information'?'Visitor information':'Place of interest',group:'Sights',photo:['attraction','artwork'].includes(t)};
    return {category:'place',label:'Place',group:'Other stops'};
  }
  function safeWebsite(value) {
    if(!value)return null;
    try{const url=new URL(/^[a-z]+:/i.test(value)?value:'https://'+value);return /^https?:$/.test(url.protocol)?url.href:null;}catch(_){return null;}
  }
  function displayPOIName(name,fallback) {
    const value=String(name||'').trim();
    // Some extracts use a type plus source ID when a place has no recorded name.
    if(!value || /^(?:(?:picnic (?:site|spot)|viewpoint|shelter|hut|waterfall|toilets|drinking water|place)\s+)?(?:node|way|relation)\/\d+$/i.test(value))return fallback;
    return value;
  }
  function poiParts(element) {
    const point=asPoint(element);
    if(point)return [[point]];
    const parts=[];
    const raw=element.geometry?[element.geometry]:(element.members||[]).filter(m=>m.geometry).map(m=>m.geometry);
    for(const points of raw){let part=[];for(const item of points){const p=asPoint(item);if(p)part.push(p);else{if(part.length)parts.push(part);part=[];}}if(part.length)parts.push(part);}
    if(parts.length)return parts;
    const center=asPoint(element.center);return center?[[center]]:[];
  }
  function routeIndex(lines) {
    const middle=lines[0]?.[0]?.[1]||54,scaleX=111195*Math.max(0.1,Math.cos(middle*Math.PI/180)),scaleY=111195,cell=250;
    const bins=new Map(),segments=[];let totalM=0;
    const rect=(a,b,pad)=>[Math.floor((Math.min(a[0],b[0])*scaleX-pad)/cell),Math.floor((Math.min(a[1],b[1])*scaleY-pad)/cell),Math.floor((Math.max(a[0],b[0])*scaleX+pad)/cell),Math.floor((Math.max(a[1],b[1])*scaleY+pad)/cell)];
    for(let partIndex=0;partIndex<lines.length;partIndex++){let partM=0;const line=lines[partIndex];for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],length=haversine(a,b),segment={a,b,length,partIndex,segmentIndex:i-1,partM,totalM:totalM+partM};const index=segments.length;segments.push(segment);const box=rect(a,b,0);for(let x=box[0];x<=box[2];x++)for(let y=box[1];y<=box[3];y++){const key=x+','+y;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(index);}partM+=length;}totalM+=partM;}
    return {segments,candidates(a,b,pad){const box=rect(a,b,pad),ids=new Set();if((box[2]-box[0]+1)*(box[3]-box[1]+1)>50000)return segments;for(let x=box[0];x<=box[2];x++)for(let y=box[1];y<=box[3];y++)for(const i of bins.get(x+','+y)||[])ids.add(i);return [...ids].map(i=>segments[i]);},describe(segment,p){const alongPartM=segment.partM+p.t*segment.length;return {...p,partIndex:segment.partIndex,alongPartM,alongM:segment.totalM+p.t*segment.length,orderReliable:lines.length===1};}};
  }
  function segmentIntersection(a,b,c,d) {
    const rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],den=rx*sy-ry*sx;
    if(Math.abs(den)<1e-15)return null;
    const qx=c[0]-a[0],qy=c[1]-a[1],t=(qx*sy-qy*sx)/den,u=(qx*ry-qy*rx)/den;
    if(t<0||t>1||u<0||u>1)return null;
    return {point:[a[0]+t*rx,a[1]+t*ry],t,distanceM:0};
  }
  function nearPOI(element,index,radiusM) {
    let best=null,anchor=null;
    const accept=(segment,p,poiPoint)=>{if(!best||p.distanceM<best.distanceM-0.001){best=index.describe(segment,p);anchor=poiPoint;}};
    for(const part of poiParts(element)){
      if(part.length===1){for(const segment of index.candidates(part[0],part[0],radiusM+2)){const p=segmentProjection(part[0],segment.a,segment.b);accept(segment,p,part[0]);}continue;}
      for(let i=1;i<part.length;i++){
        const c=part[i-1],d=part[i];
        for(const segment of index.candidates(c,d,radiusM+2)){
          const {a,b}=segment,intersection=segmentIntersection(a,b,c,d);
          if(intersection){accept(segment,intersection,intersection.point);continue;}
          for(const point of [c,d])accept(segment,segmentProjection(point,a,b),point);
          for(const [point,t] of [[a,0],[b,1]]){const other=segmentProjection(point,c,d);accept(segment,{point,t,distanceM:other.distanceM},other.point);}
        }
      }
    }
    return {best,anchor};
  }
  function analysePOIs(elements,input,options={}) {
    const geometry=input?.geometry||input,lines=routeLines(geometry);
    if(!lines.length)return [];
    // Projection remains against real route segments; we never join disconnected parts.
    const maxDistance=Number.isFinite(options.radiusM)?options.radiusM:150;
    const seen=new Set(),items=[],index=routeIndex(lines);
    for(const element of elements||[]){
      const id=element.type+'/'+element.id;if(seen.has(id))continue;seen.add(id);
      const tags=element.tags||{};
      if(tags.disused==='yes'||tags.abandoned==='yes'||tags.demolished==='yes'||tags.access==='private'||tags.access==='no')continue;
      const {best,anchor}=nearPOI(element,index,maxDistance);
      if(!best||best.distanceM>maxDistance)continue;
      const kind=element.presentation||classifyPOI(tags);
      items.push({id,osmId:element.type==='node'||element.type==='way'||element.type==='relation'?element.id:null,osmType:element.type,name:displayPOIName(tags.name||tags['name:en'],kind.label),...kind,lat:anchor[1],lon:anchor[0],distanceM:Math.round(best.distanceM),alongM:Math.round(best.alongM),alongPartM:Math.round(best.alongPartM),partIndex:best.partIndex,orderReliable:best.orderReliable,proximity:'near-route',openingHours:tags.opening_hours||null,openingStatus:'unknown',website:safeWebsite(tags.website||tags['contact:website']),phone:tags.phone||tags['contact:phone']||null,wheelchair:tags.wheelchair||null,fee:tags.fee||null,image:safeWebsite(tags.image),wikimediaCommons:tags.wikimedia_commons||null,wikidata:tags.wikidata||null,sourceURL:element.sourceURL||'https://www.openstreetmap.org/'+id,source:element.source||'OpenStreetMap',sourceCategory:element.sourceCategory||null,accessVerified:false});
    }
    return items.sort((a,b)=>a.partIndex-b.partIndex||a.alongPartM-b.alongPartM||a.distanceM-b.distanceM);
  }
  function bundledElement(row) {
    const [source,id,name,lat,lon,kind,details={}]=row;
    const tags={name,...details};
    const kinds={
      food:{category:'food',label:'Restaurant / café / canteen',group:'Food & drink'},
      pub:{category:'pub',label:'Pub / bar / nightclub',group:'Food & drink'},
      takeaway:{category:'restaurant',label:'Takeaway / sandwich shop',group:'Food & drink'},
      shop:{category:'shop',label:'Shop (registered food retailer)',group:'Shops'},
      supermarket:{category:'shop',label:'Supermarket',group:'Shops'},
      picnic:{category:'picnic',label:'Picnic spot',group:'Facilities'},
      waterfall:{category:'waterfall',label:'Waterfall',group:'Nature',photo:true},
      peak:{category:'nature',label:'Peak',group:'Nature',photo:true},
      hill:{category:'nature',label:'Hill',group:'Nature',photo:true},
      headland:{category:'coast',label:'Headland',group:'Nature',photo:true},
      lake:{category:'water',label:'Lake location',group:'Nature',photo:true},
      river:{category:'water',label:'River location',group:'Nature'},
      canal:{category:'water',label:'Canal location',group:'Nature'},
      cliff:{category:'coast',label:'Cliff location',group:'Nature',photo:true},
      beach:{category:'coast',label:'Beach location',group:'Nature',photo:true},
      cave:{category:'nature',label:'Cave location',group:'Nature',photo:true},
      spring:{category:'nature',label:'Spring location',group:'Nature'}
    };
    if(source==='osm'){
      const [type,osmId]=id.split('/');
      return {type,id:osmId,lat,lon,tags,presentation:kinds[kind],source:'OpenStreetMap',sourceURL:'https://www.openstreetmap.org/'+id};
    }
    const fsaCategories={food:'Restaurant/Cafe/Canteen',pub:'Pub/bar/nightclub',takeaway:'Takeaway/sandwich shop',shop:'Retailers - other',supermarket:'Retailers - supermarkets/hypermarkets'};
    return {type:source,id,lat,lon,tags,presentation:kinds[kind],sourceCategory:source==='fsa'?(fsaCategories[kind]||kind):kind,source:source==='fsa'?'Food Standards Agency':'GeoNames',sourceURL:source==='fsa'?'https://ratings.food.gov.uk/business/'+id:'https://www.geonames.org/'+id};
  }
  async function lookupBundledPOIs(input,options={}) {
    const info=routeInfo(input);
    if(!info.bbox)return null;
    if(!poiManifestPromise)poiManifestPromise=requestJSON('data/poi/index.json',{timeout:12000}).catch(error=>{poiManifestPromise=null;throw error;});
    let manifest;
    try{manifest=await poiManifestPromise;}catch(error){if(options.signal?.aborted)throw error;return null;}
    const radiusM=Math.max(30,Math.min(400,Number(options.radiusM)||150)),b=info.bbox;
    const pad=radiusM/111000,lonpad=pad/Math.max(.2,Math.cos((b[1]+b[3])/2*Math.PI/180));
    const bounds=[b[0]-lonpad,b[1]-pad,b[2]+lonpad,b[3]+pad],scale=1/manifest.tileSize,keys=[];
    for(let y=Math.floor(bounds[1]*scale);y<=Math.floor(bounds[3]*scale);y++)for(let x=Math.floor(bounds[0]*scale);x<=Math.floor(bounds[2]*scale);x++){const key=y+'_'+x;if(manifest.tiles[key])keys.push(key);}
    if(keys.length>64)return {status:'route-too-large',items:[],message:'Choose a shorter stage to inspect stops along this long route.'};
    let candidates=[];
    for(let i=0;i<keys.length;i+=4){
      if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
      const batches=await Promise.all(keys.slice(i,i+4).map(async key=>{
        if(!poiTileCache.has(key)){
          const promise=requestJSON('data/poi/'+key+'.json',{timeout:15000,signal:options.signal}).catch(error=>{poiTileCache.delete(key);throw error;});
          poiTileCache.set(key,promise);if(poiTileCache.size>16)poiTileCache.delete(poiTileCache.keys().next().value);
        }
        return poiTileCache.get(key);
      }));
      for(const rows of batches)for(const row of rows)if(row[3]>=bounds[1]&&row[3]<=bounds[3]&&row[4]>=bounds[0]&&row[4]<=bounds[2])candidates.push(bundledElement(row));
      if(candidates.length>75000)return {status:'route-too-large',items:[],message:'Choose a shorter stage to inspect this very busy area.'};
    }
    const items=analysePOIs(candidates,input,{radiusM});
    return {status:items.length?'ready':'no-mapped-stops',items,fetchedAt:manifest.snapshot+'T00:00:00Z',snapshot:manifest.snapshot,source:'Food Standards Agency · OpenStreetMap · GeoNames',sourceURL:'data/poi/index.json',radiusM,bundled:true,cached:true,partialCoverage:true,message:items.length?'Mapped stops within '+radiusM+' m of the trail. Food data: '+manifest.snapshot+'. Source categories, opening and walking access can be incomplete.':'No source records found within '+radiusM+' m of this trail. Coverage is incomplete; this does not mean there are no places.'};
  }
  function createPOIQuery(input,radiusM=150) {
    const lines=routeLines(input),info=routeInfo(input);
    if(!lines.length)return {status:'no-geometry',message:'A mapped route is needed to find stops along it.'};
    if(info.lengthM>50000||lines.length>12)return {status:'route-too-large',message:'Choose a shorter stage to look up nearby stops on this long or multipart route.'};
    radiusM=Math.max(30,Math.min(400,Number(radiusM)||150));
    const tolerance=20,prepared=lines.map(line=>simplifyLine(line,tolerance));
    if(prepared.reduce((n,l)=>n+l.length,0)>200)return {status:'route-too-complex',message:'This route is too detailed for a small live lookup. Its mapped route is still available.'};
    const selectors=['[amenity~"^(cafe|pub|bar|restaurant|fast_food|ice_cream|toilets|drinking_water|shelter|parking)$"]','[shop]','[tourism~"^(viewpoint|picnic_site|attraction|wilderness_hut|alpine_hut|information|artwork)$"]','[natural~"^(peak|beach|spring|cave_entrance|water|coastline|waterfall)$"]','[waterway~"^(waterfall|river|stream|canal)$"]','[historic~"^(castle|ruins|monument|archaeological_site|standing_stone)$"]'];
    const statements=[];
    for(const line of prepared){const corridor='(around:'+(radiusM+tolerance)+','+line.map(p=>p[1].toFixed(6)+','+p[0].toFixed(6)).join(',')+')';for(const selector of selectors)statements.push('nwr'+selector+corridor+';');}
    const pad=(radiusM+tolerance)/111000,b=info.bbox;const lonpad=pad/Math.max(0.2,Math.cos((b[1]+b[3])/2*Math.PI/180));
    const bbox=[b[1]-pad,b[0]-lonpad,b[3]+pad,b[2]+lonpad].map(n=>n.toFixed(6)).join(',');
    return {status:'ready',radiusM,query:'[out:json][timeout:20][maxsize:33554432];('+statements.join('')+');out body center geom('+bbox+');'};
  }
  function hashGeometry(input){let hash=2166136261;const s=JSON.stringify(routeLines(input));for(let i=0;i<s.length;i++){hash^=s.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(36);}
  async function lookupPOIs(route,options={}) {
    let geometry;
    try{geometry=await getGeometry(route,options);}catch(error){if(options.signal?.aborted)throw error;return {status:'geometry-unavailable',items:[],message:'The route map could not be loaded. Try again when connected.'};}
    if(!options.live){
      try{const bundled=await lookupBundledPOIs(geometry,options);if(bundled)return bundled;}catch(error){if(options.signal?.aborted)throw error;return {status:'unavailable',items:[],message:'The saved stop data could not load. Please try again when connected.'};}
    }
    const built=createPOIQuery(geometry,options.radiusM);
    if(built.status!=='ready')return {...built,items:[]};
    const key='amble-poi-v1:'+hashGeometry(geometry)+':'+built.radiusM;
    const cached=cacheGet(key,7*DAY);
    if(cached&&!options.force)return {...cached,cached:true};
    let last=lastPOIRequest;
    try{last=Math.max(last,Number(root.localStorage?.getItem('amble-poi-request-at')||0));}catch(_){}
    if(poiInFlight||Date.now()-last<60000)return {status:'rate-limited',items:[],message:'Please wait a minute before another live stop lookup.',retryAfterSeconds:Math.ceil((60000-(Date.now()-last))/1000)};
    lastPOIRequest=Date.now();poiInFlight=true;
    try{root.localStorage?.setItem('amble-poi-request-at',String(lastPOIRequest));}catch(_){}
    try{
      const data=await requestJSON(OVERPASS,{method:'POST',body:new URLSearchParams({data:built.query}),headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},timeout:28000,signal:options.signal});
      if(data.remark)return {status:'incomplete',items:[],message:'The map service could not finish this lookup. No complete stop list is available yet.'};
      if(!Array.isArray(data.elements))return {status:'unavailable',items:[],message:'The map service returned no usable stop data. Try again later.'};
      if(data.elements.length>5000)return {status:'too-many-stops',items:[],message:'This area contains too many mapped places for a small live lookup. Choose a shorter route or stage.'};
      const items=analysePOIs(data.elements,geometry,{radiusM:built.radiusM});
      const result={status:items.length?'ready':'no-mapped-stops',items,fetchedAt:new Date().toISOString(),source:'OpenStreetMap',sourceURL:SOURCE,radiusM:built.radiusM,cached:false,message:items.length?'Mapped places near the route. Walking access and opening times are not confirmed.':'No matching stops were mapped within '+built.radiusM+' m of this route. This does not mean there are none.'};
      cacheSet(key,result);return result;
    }catch(error){
      if(options.signal?.aborted)throw error;
      return {status:error.status===429?'rate-limited':'unavailable',items:[],message:error.status===429?'The map service is busy. Try again later.':'Stops could not be checked right now. The route remains available.',retryAfterSeconds:error.status===429?60:undefined};
    }finally{poiInFlight=false;}
  }
  return {concurrentTiles:true,MILE_M,normalise,validPoint,asPoint,haversine,routeLines,routeLengthM,routeInfo,segmentProjection,projectPoint,simplifyLine,getGeometry,geocode,googleMapsStart,googleMapsPlace,googleMapsLinks,classifyPOI,analysePOIs,createPOIQuery,bundledElement,lookupBundledPOIs,lookupPOIs,safeWebsite,sourceAttribution:{geocoder:'Postcodes.io · ONS and OS Open Names',ni:'GeoNames · CC BY 4.0',pois:'Food Standards Agency · OGL; © OpenStreetMap contributors · ODbL; GeoNames · CC BY 4.0'}};
});
