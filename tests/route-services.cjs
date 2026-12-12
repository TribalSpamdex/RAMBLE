const assert = require('node:assert/strict');
const loaded = require('../route-services.js');
const S = typeof loaded.haversine === 'function' ? loaded : globalThis.AmbleServices;
const line = coordinates => ({type:'LineString',coordinates});
const near = (a,b,tolerance=1) => assert.ok(Math.abs(a-b)<tolerance, `${a} was not within ${tolerance} of ${b}`);

async function main() {
  near(S.haversine([0,0],[0,1]),111195.08,.1);
  near(S.MILE_M,1609.344,.0001);
  assert.equal(S.validPoint([0,null]),false);
  assert.equal(S.validPoint(['0',51]),false);
  assert.equal(S.validPoint([181,51]),false);
  assert.equal(S.routeLengthM(null),0);
  const split={type:'MultiLineString',coordinates:[[[0,0],[.001,0]],[[10,0],[10.001,0]]]};
  near(S.routeLengthM(split),222.39016,.1);
  assert.equal(S.routeInfo(split).continuous,false);
  assert.ok(S.projectPoint([5,0],split).distanceM>500000, 'A gap must not become a connecting route');
  const broken=line([[0,0],[.001,0],null,[10,0],[10.001,0]]);
  near(S.routeLengthM(broken),222.39016,.1);
  assert.equal(S.routeLines(broken).length,2);
  const route=line([[-4,51],[-3.99,51],[-3.98,51]]);
  const p=S.projectPoint([-3.995,51.001],route);
  near(p.distanceM,111.195,.1);
  near(p.alongM,S.haversine([-4,51],[-3.995,51]),1);
  assert.equal(p.orderReliable,true);
  assert.equal(S.projectPoint([10.0005,0],split).partIndex,1);
  assert.equal(S.projectPoint([10.0005,0],split).orderReliable,false);
  assert.deepEqual(S.simplifyLine([[0,0],[.001,0],[.002,0]],1),[[0,0],[.002,0]]);

  const start=S.googleMapsLinks({name:'Trail',start:'Baggy Point National Trust Car Park, Croyde',lat:1,lon:2,coordinateType:'mapped-route-point'});
  assert.match(start.startURL,/travelmode=driving/);
  assert.match(new URL(start.startURL).searchParams.get('destination'),/Baggy Point/);
  assert.equal(new URL(S.googleMapsStart({lat:51,lon:-4,coordinateType:'mapped-route-point'})).pathname,'/maps/search/');
  assert.equal(S.googleMapsLinks({lat:51,lon:-4,coordinateType:'mapped-route-point'}).startLabel,'View mapped location');
  assert.equal(new URL(S.googleMapsStart({trailhead:{lat:51,lon:-4}})).searchParams.get('destination'),'51,-4');
  assert.equal(new URL(S.googleMapsStart({startCoordinates:{lat:51.135509,lon:-4.24184},start:'Baggy Point car park',lat:55,lon:0,coordinateType:'publisher-start-grid'})).searchParams.get('destination'),'51.135509,-4.24184','Publisher grid start must take precedence over ambiguous text and route-point coordinates');
  assert.match(new URL(S.googleMapsStart({startCoordinates:{lat:null,lon:null},start:'Baggy Point car park'})).searchParams.get('destination'),/Baggy Point/);
  assert.equal(new URL(S.googleMapsPlace({name:'Café & pub',lat:51,lon:-4})).searchParams.get('query'),'Café & pub 51,-4');
  assert.equal(S.safeWebsite('javascript:alert(1)'),null);
  assert.equal(S.safeWebsite('example.org'),'https://example.org/');
  assert.equal(S.classifyPOI({amenity:'cafe'}).category,'cafe');
  assert.equal(S.classifyPOI({tourism:'wilderness_hut'}).category,'hut');
  assert.equal(S.classifyPOI({tourism:'viewpoint'}).photo,true);
  const food=S.bundledElement(['fsa','123','Test venue',51,-4,'food',{}]);
  assert.equal(food.sourceURL,'https://ratings.food.gov.uk/business/123');
  assert.equal(food.presentation.label,'Restaurant / café / canteen');
  assert.equal(food.presentation.category,'food','Do not invent a specific cafe subtype from a combined source category');
  const shop=S.bundledElement(['fsa','124','Boots',51,-4,'shop',{}]);
  assert.equal(shop.presentation.label,'Shop (registered food retailer)');
  assert.equal(shop.sourceCategory,'Retailers - other');

  const elements=[
    {type:'node',id:1,lat:51.0002,lon:-3.999,tags:{amenity:'cafe',name:'Cafe A'}},
    {type:'node',id:2,lat:51.1,lon:-3.999,tags:{amenity:'pub',name:'Far away'}},
    {type:'node',id:3,lat:51.0001,lon:-3.995,tags:{amenity:'pub',name:'Private',access:'private'}},
    {type:'node',id:4,lat:51.0001,lon:-3.992,tags:{shop:'convenience',name:'Shop',opening_hours:'Mo-Fr 09:00-17:00'}},
    {type:'node',id:1,lat:51.0002,lon:-3.999,tags:{amenity:'cafe',name:'Cafe A'}},
    {type:'way',id:5,geometry:[{lat:50.99,lon:-3.991},{lat:51.01,lon:-3.991}],tags:{waterway:'river',name:'Crossing river'}},
    {type:'way',id:6,geometry:[{lat:51.001,lon:-4.02},{lat:51.001,lon:-3.96}],tags:{waterway:'canal',name:'Parallel canal'}}
  ];
  const items=S.analysePOIs(elements,route,{radiusM:150});
  assert.equal(items.length,4);
  assert.ok(items.every(x=>x.proximity==='near-route' && !x.accessVerified));
  assert.equal(items.find(x=>x.id==='node/1').openingStatus,'unknown');
  assert.equal(items.find(x=>x.id==='node/4').openingStatus,'unknown','Hours text alone cannot claim it is currently open');
  assert.equal(items.find(x=>x.id==='way/5').distanceM,0,'Crossing line must be found even if both endpoints are far away');
  near(items.find(x=>x.id==='way/6').distanceM,111,1);
  assert.equal(items.find(x=>x.id==='way/5').category,'water');
  const unnamed=S.analysePOIs([S.bundledElement(['osm','node/13128404601','Picnic site node/13128404601',51.0002,-3.999,'picnic',{}])],route,{radiusM:150})[0];
  assert.equal(unnamed.name,'Picnic spot');
  assert.equal(unnamed.sourceURL,'https://www.openstreetmap.org/node/13128404601');
  assert.equal(S.createPOIQuery(null).status,'no-geometry');
  assert.equal(S.createPOIQuery(line([[-4,51],[-3,51]])).status,'route-too-large');
  const query=S.createPOIQuery(route,150);
  assert.equal(query.status,'ready');
  assert.match(query.query,/around:170,51\.000000,-4\.000000/);
  assert.match(query.query,/\[shop\]/);
  assert.match(query.query,/wilderness_hut/);
  assert.match(query.query,/waterfall/);
  assert.ok(query.query.includes('out body center geom('));

  // A reasonably dense route and 500 surrounding features should not scan all vertex pairs.
  const dense=line(Array.from({length:3000},(_,i)=>[-4+i*.00001,51+Math.sin(i/30)*.00005]));
  const many=Array.from({length:500},(_,i)=>({type:'node',id:10000+i,lat:51.0002,lon:-4+(i%500)*.00005,tags:{amenity:'cafe'}}));
  const began=performance.now();
  assert.equal(S.analysePOIs(many,dense,{radiusM:150}).length,500);
  const elapsed=performance.now()-began;
  assert.ok(elapsed<3000,`Spatial matching took ${elapsed.toFixed(0)} ms`);

  const savedFetch=global.fetch,savedStorage=global.localStorage;
  const storage=new Map();global.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  let lookups=0,overpass=0,staticEnabled=false;
  global.fetch=async (url,options={})=>{
    url=String(url);
    if(url==='ni-places.json')return {ok:false,status:404};
    if(url.includes('/postcodes/EX311EA')){lookups++;return {ok:true,json:async()=>({status:200,result:{postcode:'EX31 1EA',latitude:51.081339,longitude:-4.065681,admin_district:'North Devon'}})};}
    if(url.includes('/places?'))return {ok:true,json:async()=>({status:200,result:[]})};
    if(url==='data/geometry-test.json')return {ok:true,json:async()=>({example:route})};
    if(url==='data/poi/index.json'&&staticEnabled)return {ok:true,json:async()=>({tileSize:.25,snapshot:'2026-12-12',tiles:{'204_-16':1}})};
    if(url==='data/poi/204_-16.json'&&staticEnabled)return {ok:true,json:async()=>[['fsa','123','Test venue',51.0002,-3.999,'food',{}]]};
    if(url.includes('overpass-api.de')){overpass++;return {ok:true,json:async()=>({elements:[]})};}
    throw new Error('Unexpected network request '+url);
  };
  try {
    const location=await S.geocode('ex31 1ea');assert.equal(location[0].lat,51.081339);
    await S.geocode('EX31 1EA');assert.equal(lookups,1,'Repeated location queries should be cached');
    const belfast=await S.geocode('Belfast');assert.equal(belfast[0].name,'Belfast');assert.match(belfast[0].source,/GeoNames/);
    assert.equal((await S.geocode('Londonderry'))[0].name,'Derry');
    assert.equal((await S.geocode('nowhere-not-a-real-place')).length,0);
    assert.deepEqual(await S.getGeometry({id:'example',geometryFile:'data/geometry-test.json'}),route);
    await assert.rejects(()=>S.getGeometry({id:'x',geometryFile:'https://evil.example/a.json'}),/Invalid/);
    const stops=await S.lookupPOIs({geometry:route},{live:true});assert.equal(stops.status,'no-mapped-stops');assert.match(stops.message,/does not mean/);
    assert.equal((await S.lookupPOIs({geometry:route},{live:true})).cached,true);assert.equal(overpass,1);
    assert.equal((await S.lookupPOIs({geometry:line([[-4,52],[-3.99,52]])},{live:true})).status,'rate-limited');assert.equal(overpass,1);
    staticEnabled=true;
    const bundled=await S.lookupPOIs({geometry:route});
    assert.equal(bundled.bundled,true);assert.equal(bundled.items.length,1);assert.equal(overpass,1,'Bundled lookup must not depend on the external API');
    assert.equal(bundled.items[0].sourceURL,'https://ratings.food.gov.uk/business/123');
    assert.equal(bundled.items[0].osmId,null);assert.equal(bundled.partialCoverage,true);
  } finally {global.fetch=savedFetch;global.localStorage=savedStorage;}
  console.log('Passed: route geometry, gaps, distances, actual POI proximity, crossings, 500-stop spatial matching, Google start semantics, geocoding/CORS-compatible service contract, caching and live-query limits. Spatial test '+elapsed.toFixed(0)+' ms.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
