const assert=require('node:assert/strict'),fs=require('node:fs');
const P=require('../walk-paths.js'),S=require('../route-services.js'),E=require('../catalogue-engine.js'),W=require('../weather-service.js');
const base=P.merge(require('../data/catalogue.json'),require('../data/paths/index.json'));
const extra=require('../data/published-walks.json'),audit=require('../data-audit/published-walks.json');
const result=P.addPublished(base,extra);
(async()=>{
 assert.equal(extra.routes.length,21);
 assert.equal(result.routes.length,29676);
 assert.equal(result.meta.paths.published,5910);
 assert.equal(result.meta.paths.publishedLocated,4593);
 assert.equal(new Set(result.routes.map(w=>w.id)).size,result.routes.length);
 for(const r of base.routes)assert.ok(result.routes.some(w=>w.id===r.id));
 assert.deepEqual(result.meta.aliases,base.meta.aliases);
 for(const r of extra.routes){
  assert.ok(r.miles>=1&&r.miles<=8&&r.km>0);
  assert.equal(new URL(r.url).hostname,'www.nationaltrust.org.uk');
  assert.ok(audit.sources.some(s=>s.url===r.url&&s.miles===r.miles&&/^[a-f0-9]{64}$/.test(s.sha256)));
  assert.ok(!r.geometryFile&&!r.geometry&&!r.idea);
  assert.ok(W.point(r));
  const google=S.googleMapsLinks(r);assert.equal(new URL(google.startURL).hostname,'www.google.com');
  if(r.coordinateType==='publisher-start-grid'){
   assert.ok(r.gridReference&&[1,10,100].includes(r.coordinatePrecisionMetres));
   assert.deepEqual(r.startCoordinates,{lat:r.lat,lon:r.lon});
  }
 }
 const oldFetch=global.fetch;global.fetch=async file=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(__dirname+'/../'+file))});
 try{
  const loc={lat:51.081075,lon:-4.058379},distances=await E.nearby(result.routes,loc,25,S);
  const rows=E.filter(result.routes,{location:loc,distances,radiusMiles:25,maxMiles:15});
  assert.equal(rows.length,282);assert.equal(rows.filter(w=>!w.idea).length,63);
  assert.equal(rows.filter(w=>w.id.startsWith('publisher-')).length,6);
  const croft=result.routes.find(w=>w.id==='aof-wm-1133');
  assert.ok(S.haversine(croft,{lat:52.284199,lon:-2.79835})<1000);
  const calke=extra.routes.find(w=>/Calke/.test(w.name));
  assert.ok(S.haversine(calke,{lat:52.80017,lon:-1.457846})<100);
  const wl=extra.routes.find(w=>/Woolacombe/.test(w.name));assert.ok(S.haversine(wl,{lat:51.1681,lon:-4.206944})<100);
  console.log('Passed 21 source-linked walks, unchanged legacy IDs, truthful missing geometry, grid precision, Google Maps links, 282 Barnstaple results and Calke/Croft/Woolacombe locations.');
 }finally{global.fetch=oldFetch;}
})().catch(e=>{console.error(e);process.exitCode=1});
