const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const routes = require('../route-services.js');
const catalogue = require('../data/cornwall-paths.json');

async function run() {
  global.fetch = async file => new Response(await fs.readFile(file));
  const ids = new Set();
  for (const [id, parish, ref, kind, lat, lon, metres, tile] of catalogue.rows) {
    assert.ok(!ids.has(id) && parish && ref && ['Footpath','Bridleway'].includes(kind));
    ids.add(id);
    const geometry = await routes.getGeometry({id, idea:true, type:'Out and back', geometryFile:'data/paths/'+catalogue.files[tile]});
    assert.deepEqual(geometry.coordinates[0], [lon, lat]);
    assert.deepEqual(geometry.coordinates.at(-1), [lon, lat]);
    assert.ok(metres >= 1609 && Math.abs(routes.routeLengthM(geometry)/metres-1)<0.03, id);
  }
  console.log(ids.size+' Cornwall paths passed map, start, return and distance checks.');
}
run().catch(error => {console.error(error);process.exitCode=1;});
