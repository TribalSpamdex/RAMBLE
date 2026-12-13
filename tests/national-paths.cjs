const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const S=require('../route-services.js');
const directory=require('../data/council-returns.json');
async function run(){
 global.fetch=async file=>new Response(await fs.readFile(file));
 const ids=new Set();let worst=0;
 for(const chunk of directory.indexes){
  for(const [code,suffix,label,kind,lat,lon,metres,tile,outline] of require('../data/'+chunk)){
   const id='row-'+code+'-'+suffix;
   assert.ok(!ids.has(id)&&label&&outline&&directory.authorities[code].credit.length,id);
   ids.add(id);
   const type=kind===3?'Circular':'Out and back';
   const g=await S.getGeometry({id,type,idea:true,geometryFile:'data/paths/'+directory.files[tile]});
   assert.deepEqual(g.coordinates[0],[lon,lat]);
   assert.deepEqual(g.coordinates.at(-1),[lon,lat]);
   const error=Math.abs(S.routeLengthM(g)/metres-1);
   worst=Math.max(worst,error);
   assert.ok(metres>=1609 && error<.05,id);
  }
 }
 assert.equal(ids.size,73494);
 console.log(ids.size+' council walks passed map, source, unique ID and distance checks. Largest distance difference '+(worst*100).toFixed(2)+'%.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
