/* Integrity of the published catalogue and its provenance; no simulated obsolete UI. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=relative=>JSON.parse(fs.readFileSync(path.join(root,relative),'utf8'));
const data=read('data/catalogue.json');
const rows=data.routes,meta=data.meta,counts=meta.counts;
const byId=new Map(rows.map(row=>[row.id,row]));
const aliases=meta.aliases||{};
const legacy=read('data-audit/legacy-route-ids.json');
const engineLoaded=require('../catalogue-engine.js');
const E=engineLoaded.filter?engineLoaded:globalThis.AmbleCatalogueEngine;
const servicesLoaded=require('../route-services.js');
const S=servicesLoaded.routeLengthM?servicesLoaded:globalThis.AmbleServices;
const safeURL=value=>{
  const parsed=new URL(value);
  assert.ok(['https:','http:'].includes(parsed.protocol),value);
  assert.ok(parsed.hostname&&!parsed.username&&!parsed.password,value);
};
const UK=[-9,49.8,2.5,61.3];
const inUK=point=>Array.isArray(point)&&point.length>=2&&Number.isFinite(point[0])&&Number.isFinite(point[1])&&point[0]>=UK[0]&&point[0]<=UK[2]&&point[1]>=UK[1]&&point[1]<=UK[3];
const resolve=id=>aliases[id]||id;

async function main(){
  assert.equal(rows.length,5736);
  assert.equal(byId.size,rows.length,'Duplicate display IDs');
  assert.equal(counts.distinctDisplayRecords,rows.length);
  assert.equal(counts.totalRecordsIncludingSelected,rows.length);
  assert.equal(legacy.count,4706);
  assert.equal(new Set(legacy.ids).size,4706);
  for(const id of legacy.ids)assert.ok(byId.has(resolve(id)),'Lost saved-walk ID '+id);
  const expectedAliases={'aof-sw-1136':'heddon','aof-sw-1183':'arlington','aof-wa-1088':'bosherston','aof-wa-1017':'stackpole'};
  assert.deepEqual(aliases,expectedAliases);
  for(const [old,canonical] of Object.entries(aliases)){
    assert.ok(!byId.has(old),'Alias must not create a duplicate result');
    assert.ok(byId.get(canonical).aliasIds.includes(old));
    assert.ok(!aliases[canonical],'Alias chain or cycle');
  }
  assert.equal(rows.filter(r=>r.selected).length,17);
  assert.equal(rows.filter(r=>r.name==='Heddon Valley coast walk').length,1);
  assert.ok(byId.get('heddon').geometryFile&&byId.get('stackpole').geometryFile,'Selected canonical walks keep source geometry');
  assert.notEqual(byId.get('valley').miles,byId.get('aof-sw-1331').miles,'Keep distinct short and long Valley of Rocks routes');
  assert.notEqual(byId.get('causeway-dunseverick').miles,byId.get('aof-ni-105').miles,'Keep a genuine stage distinct from its whole trail');

  const geometryFiles=fs.readdirSync(path.join(root,'data')).filter(name=>/^geometry-\d{3}\.json$/.test(name));
  assert.equal(geometryFiles.length,31);
  const chunks=new Map(geometryFiles.map(file=>['data/'+file,read('data/'+file)]));
  let mapped=0,located=0,approximate=0,publisher=0,multiple=0,single=0;
  const referencedGeometries=new Set();
  const roles=new Set(['mapped-route-point','approximate-start-locality','publisher-start-grid']);
  for(const r of rows){
    assert.match(r.id,/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/);
    assert.ok(r.name&&typeof r.name==='string');
    assert.ok(r.miles===null||Number.isFinite(r.miles)&&r.miles>0,r.id+' mileage');
    assert.ok(r.km===null||Number.isFinite(r.km)&&r.km>0,r.id+' kilometres');
    for(const field of ['url','publisher','registryUrl','locationSourceUrl','sourceFeatureUrl'])if(r[field])safeURL(r[field]);
    for(const source of r.sourceLinks||[])safeURL(source.url);
    assert.equal(r.geometryComplete,null,'Do not present source lines as independently complete');
    assert.ok(!r.coordinateType||roles.has(r.coordinateType),r.id+' coordinate role');
    if(r.lat!==undefined&&r.lat!==null){
      located++;assert.ok(inUK([r.lon,r.lat]),r.id+' location outside UK scope');assert.ok(r.coordinateType&&r.locationSource);
      if(r.coordinateType==='approximate-start-locality'){
        approximate++;assert.ok(r.start&&r.locationLabel&&/^https:\/\/www\.geonames\.org\/\d+$/.test(r.locationSourceUrl));
        assert.ok(!r.geometryFile,'A named start locality alone cannot become a mapped line');
      }
      if(r.coordinateType==='publisher-start-grid'){
        publisher++;assert.equal(r.coordinatePrecisionMetres,100);assert.deepEqual(r.startCoordinates,{lat:r.lat,lon:r.lon});assert.match(r.gridReference,/^(SS|SR)\d{6}$/);
      }
    }else assert.ok(!r.geometryFile,'Mapped geometry must expose a real route location');
    if(!r.geometryFile){assert.equal(r.geometryStatus,'unavailable');continue;}
    mapped++;
    assert.match(r.geometryFile,/^data\/geometry-\d{3}\.json$/);
    const chunk=chunks.get(r.geometryFile),key=r.geometryId||r.geometryKey||r.id;
    assert.ok(chunk&&Object.hasOwn(chunk,key),r.id+' lazy geometry missing');
    const uniqueKey=r.geometryFile+':'+key;assert.ok(!referencedGeometries.has(uniqueKey),'Duplicate geometry identity in displayed records');referencedGeometries.add(uniqueKey);
    const g=chunk[key];assert.ok(['LineString','MultiLineString'].includes(g.type));
    const parts=g.type==='LineString'?[g.coordinates]:g.coordinates;
    g.type==='LineString'?single++:multiple++;
    assert.equal(r.geometryLineCount,parts.length);
    assert.ok(parts.length&&parts.every(line=>line.length>=2&&line.every(inUK)),r.id+' invalid or foreign line');
    const pts=parts.flat();const bbox=[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
    assert.deepEqual(r.bbox,bbox,r.id+' wrong spatial-search bounds');
    const separateLength=parts.reduce((total,line)=>total+S.routeLengthM({type:'LineString',coordinates:line}),0);
    assert.ok(Math.abs(S.routeLengthM(g)-separateLength)<0.001,'Length must never include connectors between parts: '+r.id);
    assert.ok(r.connectedComponentCount>=1&&r.connectedComponentCount<=parts.length);
  }
  assert.equal(mapped,2498);assert.equal(mapped,counts.recordsWithGeometry);
  assert.equal(located,3341);assert.equal(located,counts.recordsWithCoordinates);
  assert.equal(rows.length-located,2395);assert.equal(rows.length-located,counts.recordsUnlocated);
  assert.equal(approximate,838);assert.equal(approximate,counts.approximateStartLocalities);
  assert.equal(publisher,7);assert.equal(publisher,counts.publisherStartCoordinates);
  assert.equal(single,1258);assert.equal(multiple,1240);
  assert.equal(rows.length-mapped,counts.recordsWithoutGeometry);
  assert.equal(counts.independentlyVerifiedCompleteGeometries,0);

  const exactOne=E.filter(rows,{minMiles:1,maxMiles:1});
  for(const id of ['bosherston','peppercombe']){
    const r=byId.get(id);assert.equal(r.km,1.6);assert.equal(r.miles,1);assert.ok(exactOne.some(x=>x.id===id),'Rounded km must not exclude a publisher-stated one-mile walk');
  }
  assert.ok(E.filter(rows,{minMiles:1,maxMiles:null}).some(r=>r.id==='swcp'),'No arbitrary long-walk ceiling');
  const foreign=read('data-audit/dedup-audit.json').filter(entry=>entry.reason==='outside UK geographic scope or international parent relation');
  assert.equal(foreign.length,33);
  for(const entry of foreign)assert.ok(!byId.has('osm-r'+entry.osm));
  assert.ok(!inUK([-5.7,-15.9])&&!inUK([-72.195,21.78]),'British overseas features are outside this UK catalogue');
  const forestry=rows.filter(r=>r.source==='Forestry England');
  assert.equal(forestry.length,110);
  assert.equal(new Set(forestry.map(r=>r.sourceFeatureId)).size,110);
  for(const r of forestry){
    assert.deepEqual(r.nations,['England']);assert.equal(r.geometryStatus,'single-line');assert.ok(r.miles>=1);assert.ok(!/^unknown$/i.test(r.name));
    assert.equal(new URL(r.sourceFeatureUrl).hostname,'services2.arcgis.com');assert.match(r.sourceFeatureUrl,/Forestry_England_Recreation_Routes/);
    assert.equal(r.licence,'OGL-3.0');assert.equal(r.check,'official mapped walking route');
  }
  const addedForestry=read('data-audit/forestry-audit.json').filter(entry=>entry.added);
  assert.deepEqual(new Set(addedForestry.map(entry=>entry.added)),new Set(forestry.map(r=>r.id)));
  const expansion=meta.expansion;assert.equal(expansion.addedRecords,105);assert.equal(expansion.addedMappedRecords,81);
  assert.deepEqual(expansion.countsBySource,{'Natural Resources Wales':71,'Discover Brightwater':10,'Adventure On Foot':24});
  for(const id of expansion.addedIds)assert.ok(byId.has(id));
  const december=rows.filter(r=>expansion.addedIds.includes(r.id));
  for(const r of december){assert.ok(r.miles>=1);if(r.source==='Natural Resources Wales'){assert.equal(r.sourceRouteType,1);assert.equal(r.sourceStatus,2);assert.equal(r.sourceForPublication,1);assert.equal(r.geometryLineCount,1);assert.ok(!/\b(link|links|pt|part|footpath|diversion|car park|other|access|geocache|tread|trot)\b/i.test(r.name));}}
  const newAudit=read('data-audit/expansion-audit.json');assert.equal(newAudit.filter(r=>r.added).length,105);
  assert.deepEqual(new Set(newAudit.filter(r=>r.added).map(r=>r.added)),new Set(expansion.addedIds));
  for(const src of read('data-audit/expansion-sources.json').sources){safeURL(src.url);assert.match(src.sha256,/^[0-9a-f]{64}$/);assert.ok(src.bytes>0&&src.credit&&src.licence);}
  const manifest=read('data-audit/source-manifest.json');assert.equal(manifest.sources.length,3);
  for(const source of manifest.sources){safeURL(source.url);assert.match(source.sha256,/^[0-9a-f]{64}$/);assert.ok(source.bytes>0);}
  assert.equal(meta.sha256,manifest.sources.find(x=>x.file==='aof-registry-2026-10.csv').sha256);
  assert.equal(meta.geometrySource.sha256,manifest.sources.find(x=>x.file==='uk-named-hiking-routes.geojson').sha256);
  assert.equal(meta.forestrySource.sha256,manifest.sources.find(x=>x.file==='forestry-walking.geojson').sha256);

  // Real lazy-loading contract after canonical merging: the key can retain the source's old ID.
  const oldFetch=global.fetch;
  global.fetch=async file=>({ok:true,status:200,json:async()=>chunks.get(file)});
  try{assert.deepEqual(await S.getGeometry(byId.get('heddon')),chunks.get(byId.get('heddon').geometryFile)[byId.get('heddon').geometryId]);}finally{global.fetch=oldFetch;}
  console.log('Passed: 5,736 distinct displayed records; all 4,706 legacy IDs resolve; true counts, aliases, source hashes/URLs, UK bounds, 2,498 real geometries, multipart gaps, Forestry selection and publisher one-mile boundaries.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
