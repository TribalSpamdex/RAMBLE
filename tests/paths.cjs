const fs=require('node:fs');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const base=require('../data/catalogue.json'),extra=require('../data/paths/index.json');
const P=require('../walk-paths.js'),S=require('../route-services.js'),E=require('../catalogue-engine.js');
const dir=__dirname+'/../';
const read=file=>JSON.parse(fs.readFileSync(dir+file,'utf8'));
const rawIds=new Set(base.routes.map(r=>r.id)),counts=extra.counts;
const {routes}=P.merge(base,extra);
const byId=new Map(routes.map(w=>[w.id,w]));
const outlines=read('data/paths/outlines.json');
const oldFetch=global.fetch;
async function main(){
 assert.equal(byId.size,routes.length);
 assert.equal(counts.total,29655);
 assert.equal(routes.filter(w=>w.idea).length,23766);
 assert.equal(routes.filter(w=>!w.idea).length,5889);
 assert.equal(routes.filter(w=>w.geometryFile&&!w.idea).length,3948);
 assert.equal(routes.filter(w=>Number.isFinite(w.lat)&&!w.idea).length,4565);
 assert.equal(extra.mapped.filter(m=>rawIds.has(m[0])).length,1297);
 assert.equal(extra.guides.length,153);
 for(const id of rawIds)assert.ok(byId.has(id));
 for(const id of Object.values(base.meta.aliases))assert.ok(byId.has(id));
 const hashes=new Set(),files=[...extra.guideFiles,...extra.ideaFiles];
 let tested=0,loops=0,returns=0,validOutlines=0;
 let chunk;
 global.fetch=async key=>({ok:true,json:async()=>chunk});
 for(const path of files){
  const file='data/paths/'+path;
  chunk=read(file);
  const sha=crypto.createHash('sha256').update(fs.readFileSync(dir+file)).digest('hex');
  assert.ok(path.endsWith(sha.slice(0,12)+'.json'));
  for(const id of Object.keys(chunk)){
   const w=byId.get(id);
   assert.ok(w&&w.geometryFile===file,id);
   const g=await S.getGeometry(w),info=S.routeInfo(g);
   assert.deepEqual(info.bbox,w.bbox,id);
   assert.deepEqual(info.first,[w.lon,w.lat],id);
   assert.ok(Math.abs(info.lengthM-(w.idea?w.km:w.geometryApproxKm)*1000)<.501,id+' length');
   assert.ok(info.bbox[0]>=-9&&info.bbox[1]>=49.8&&info.bbox[2]<=2.5&&info.bbox[3]<=61.3,id);
   if(outlines[id]){assert.match(P.outline(outlines[id]),/<svg/);validOutlines++;}
   if(w.idea){
    assert.ok(!hashes.has(chunk[id][0]),'Repeated path '+id);hashes.add(chunk[id][0]);
    assert.equal(info.parts,1);assert.deepEqual(info.first,info.last,id);
    assert.ok(w.miles>=1&&w.miles<=14&&outlines[id]);
    assert.ok(g.wayIds.length&&g.wayIds.every(x=>Number.isInteger(x)&&x>0));
    assert.equal(new URL(S.googleMapsLinks(P.describe(w)).startURL).searchParams.get('query'),w.lat+','+w.lon);
    if(w.type==='Circular'){loops++;assert.equal(g.turn,undefined);}
    else{
     returns++;assert.equal(w.type,'Out and back');assert.ok(w.sight&&w.featureId&&w.offset<=40);
     assert.deepEqual(g.turn,g.coordinates[(g.coordinates.length-1)/2]);
     assert.deepEqual(g.coordinates,g.coordinates.slice().reverse());
    }
   }
   tested++;
  }
 }
 assert.equal(tested,extra.mapped.length+extra.ideas.length);
 assert.equal(loops,7232);assert.equal(returns,16534);
 assert.equal(E.filter(routes,{collection:'published'}).some(w=>w.idea),false);
 assert.equal(E.filter(routes,{collection:'ideas'}).length,counts.ideas);
 assert.deepEqual(E.filter(routes,{view:'saved',collection:'published',saved:['idea-1238d57009f88428']}).map(w=>w.id),['idea-1238d57009f88428']);
 for(const [nation,count] of Object.entries(counts.ideasByNation))assert.equal(E.filter(routes,{nation,collection:'ideas'}).length,count);
 assert.ok(E.filter(routes,{collection:'ideas',scene:'Waterfalls',shape:'circular',keywords:'Venford'}).some(w=>w.id==='idea-fc925231d75cd6e1'));
 const loaded=new Set();
 global.fetch=async file=>{loaded.add(file);return {ok:true,json:async()=>read(file)}};
 const sample=[];
 for(const [name,lat,lon] of [['Barnstaple',51.081075,-4.058379],['Cardiff',51.48,-3.18],['Edinburgh',55.95,-3.19],['Belfast',54.597,-5.93]]){
  const location={lat,lon};const distances=await E.nearby(routes,location,25,S);
  assert.equal(distances.failures.length,0);
  const matched=E.filter(routes,{location,distances,maxMiles:15,radiusMiles:25,sort:'nearest'});
  const ideas=matched.filter(w=>w.idea);
  assert.ok(ideas.length&&matched.length>ideas.length);
  for(const w of ideas)assert.ok(S.haversine(w,location)<25*1609.344+.01);
  sample.push([name,matched.length-ideas.length,ideas.length]);
 }
 assert.equal([...loaded].some(path=>path.includes('ideas-')),false,'Idea geometry should stay lazy');
 // One unavailable map file must not trigger a separate failed download for every walk.
 const broken=Array.from({length:150},(_,i)=>({id:'bad'+i,geometryFile:'data/bad-file.json'}));
 let attempts=0;
 global.fetch=async()=>{attempts++;return {ok:false,status:503};};
 const missing=await E.nearby(broken,{lat:51,lon:-4},25,S);
 assert.equal(missing.failures.length,150);assert.equal(attempts,1);
 // Cancel and immediately reopen a walk sharing an in-flight tile.
 const ac=new AbortController();
 const walk={id:'test',geometryFile:'data/cancel.json'};
 global.fetch=(_,opts)=>new Promise((ok,fail)=>opts.signal.addEventListener('abort',()=>fail(new DOMException('Cancelled','AbortError'))));
 const first=S.getGeometry(walk,{signal:ac.signal});
 ac.abort();
 global.fetch=async()=>({ok:true,json:async()=>({test:{type:'LineString',coordinates:[[-4,51],[-4,51.01]]}})});
 const next=S.getGeometry(walk);
 await assert.rejects(first,{name:'AbortError'});assert.equal((await next).type,'LineString');
 console.log(JSON.stringify({tested,loops,returns,validOutlines,sample}));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{global.fetch=oldFetch});
