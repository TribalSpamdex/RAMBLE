/* Optional catalogue layer. The original IDs, legacy aliases and photo keys stay intact. */
(function(root) {
 'use strict';
 const file=(name)=>{
  if(!/^(ideas|guides)-[a-f0-9]{12}\.json$/.test(name))throw Error('Invalid path tile');
  return 'data/paths/'+name;
 };
 function merge(base,overlay){
  if(overlay.version!==1||overlay.counts.published!==base.routes.length+overlay.guides.length)throw Error('Catalogue version mismatch');
  const routes=base.routes.map(r=>({...r})).concat(overlay.guides.map(r=>({...r,fromMap:true})));
  const byId=new Map(routes.map(r=>[r.id,r]));
  for(const [id,nations] of Object.entries(overlay.countries)){
   const w=byId.get(id);if(w&&nations.length)Object.assign(w,{nation:nations.join(' / '),nations,area:nations.join(' / ')});
  }
  for(const [id,tile,lat,lon,bbox,metres,parts] of overlay.mapped){
   const w=byId.get(id);
   if(!w||w.geometryFile)throw Error('Unrecognised route map');
   if(w.coordinateType==='approximate-start-locality')w.startArea={lat:w.lat,lon:w.lon};
   const fls=w.source==='Forestry and Land Scotland';
   Object.assign(w,{lat,lon,bbox,geometryFile:file(overlay.guideFiles[tile]),geometryId:id,
    geometryApproxKm:metres/1000,geometryLineCount:parts,geometryComplete:null,
    geometryStatus:parts===1?'single-line':'multi-line',coordinateType:'mapped-route-point',locationRole:'mapped-route-point',
    locationSource:(fls?'Forestry and Land Scotland':'OpenStreetMap')+' route line. The marked point may be partway along the walk.'});
  }
  for(const [id,tile,lat,lon,bbox,metres,nation,region,place,near,road,sight,feature,offset,featureId,loop,steps,spur] of overlay.ideas){
   const name=sight?(loop?sight+' loop':sight):((road||place)+' loop');
   const area='Near '+place+(place===region?'':' · '+region);
   routes.push({id,lat,lon,bbox,nation,area,name,place,road,near,sight,feature,offset,featureId,steps,spur,
    type:loop?'Circular':'Out and back',miles:metres/1609.344,km:metres/1000,idea:true,
    searchTags:feature?[feature]:[],source:'Ramble · OpenStreetMap',coordinateType:'suggested-start',
    geometryFile:file(overlay.ideaFiles[tile]),geometryComplete:null});
  }
  if(routes.length!==overlay.counts.total||new Set(routes.map(r=>r.id)).size!==routes.length)throw Error('Incomplete walk index');
  return {routes,meta:{...base.meta,paths:overlay.counts}};
 }
 function describe(w){
  const start=w.road?'Path junction at '+w.road:'Mapped path junction near '+w.place;
  const kind=w.type==='Circular'?(w.spur?'Follow the approach path, complete the loop and retrace the approach.':'Follow the loop back to the marked point.'):'Turn back at the gold marker and retrace the path. The distance includes the return.';
  const sight=w.sight?' The route passes within '+(w.offset<5?'5':Math.ceil(w.offset/5)*5)+' m of the map reference for '+w.sight+'.':'';
  return {...w,start,url:'https://www.openstreetmap.org/?mlat='+w.lat+'&mlon='+w.lon+'#map=16/'+w.lat+'/'+w.lon,
   summary:kind+sight+(w.steps?' The map shows steps.':''),
   warning:'Suggested from mapped paths. Check access and conditions before setting off. The start pin marks a path junction. Parking is unconfirmed.',
   lengthSource:'measured along the suggested path, including the return',
   locationSource:'Nearby place names are for orientation. The marked path junction is about '+(w.near<100?Math.round(w.near/10)*10+' m':(w.near/1609.344).toFixed(1)+' mi')+' from the mapped centre of '+w.place+'.'};
 }
 const alphabet='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
 function outline(code){
  if(!code||!/^[a-zA-Z0-9_.-]+$/.test(code))return '';
  const d=code.split('.').map(part=>{
   let s='';for(let i=0;i+1<part.length;i+=2)s+=(i?'L':'M')+alphabet.indexOf(part[i])+' '+alphabet.indexOf(part[i+1]);
   return s;
  }).join('');
  return '<div class="photo-placeholder outline"><svg viewBox="-5 -5 73 73" aria-hidden="true"><path d="'+d+'"/><circle cx="'+alphabet.indexOf(code[0])+'" cy="'+alphabet.indexOf(code[1])+'" r="2.1"/></svg></div>';
 }
 function addPublished(base,supplement){
  if(!supplement||supplement.version!==1||!Array.isArray(supplement.routes)||!Array.isArray(supplement.locations))throw Error('Published walks unavailable');
  const rows=supplement.locations.length?base.routes.map(w=>({...w})):base.routes.slice(),byId=new Map(rows.map(w=>[w.id,w]));
  for(const update of supplement.locations){
   const w=byId.get(update.id);
   if(!w)throw Error('Unknown updated walk');
   if(w.geometryFile){
    if(update.coordinateType==='publisher-start-grid'){
     w.startCoordinates={lat:update.lat,lon:update.lon};
     w.startSourceUrl=update.locationSourceUrl;
     w.startPrecisionMetres=update.coordinatePrecisionMetres;
    }
    continue;
   }
   Object.assign(w,update);
   if(update.coordinateType==='publisher-start-grid')w.startCoordinates={lat:update.lat,lon:update.lon};
  }
  for(const w of supplement.routes){
   if(byId.has(w.id)||!Number.isFinite(w.miles)||w.miles<1||!Number.isFinite(w.lat)||!Number.isFinite(w.lon))throw Error('Invalid added walk');
   rows.push({...w});byId.set(w.id,w);
  }
  const paths={...(base.meta.paths||{}),published:rows.filter(w=>!w.idea).length,
   publishedMapped:rows.filter(w=>!w.idea&&w.geometryFile).length,
   publishedLocated:rows.filter(w=>!w.idea&&Number.isFinite(w.lat)).length,
   total:rows.length};
  return {routes:rows,meta:{...base.meta,paths,publishedSupplement:{added:(base.meta.publishedSupplement?.added||0)+supplement.routes.length,updated:(base.meta.publishedSupplement?.updated||0)+supplement.locations.length}}};
 }
 const api={merge,addPublished,describe,outline};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RamblePaths=api;
})(globalThis);
