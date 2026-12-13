const assert = require('node:assert/strict');
const P = require('../walk-paths.js');
const E = require('../catalogue-engine.js');
const S = require('../route-services.js');
const supplement = require('../data/cornwall-guides.json');
const audit = require('../data-audit/cornwall-guides.json');
const base = P.addPublished(P.addPublished(P.merge(require('../data/catalogue.json'),
  require('../data/paths/index.json')), require('../data/published-walks.json')), require('../data/local-guides.json'));
const merged = P.addPublished(base, supplement);
const before = new Set(base.routes.map(w => w.id));
const evidence = new Map(audit.sources.map(item => [item.id, item]));
assert.equal(merged.routes.length, base.routes.length + supplement.routes.length);
assert.equal(merged.meta.paths.ideas, base.meta.paths.ideas);
assert.equal(merged.meta.paths.publishedMapped, base.meta.paths.publishedMapped);
assert.equal(new Set(merged.routes.map(w => w.id)).size, merged.routes.length);
assert.equal(new Set(supplement.routes.map(w => w.url)).size, supplement.routes.length);
assert.equal(new Set(supplement.locations.map(w => w.id)).size, supplement.locations.length);
for (const w of supplement.routes) {
  assert.ok(!before.has(w.id) && w.localGuide && !w.idea && !w.geometryFile && w.miles >= 1);
  assert.equal(new URL(w.url).protocol, 'https:');
  assert.match(evidence.get(w.id).sourceSha256, /^[a-f0-9]{64}$/);
  assert.ok(w.startCoordinates || w.coordinateType === 'publisher-location');
  assert.ok(w.lat >= 49.94 && w.lat <= 50.94 && w.lon >= -5.76 && w.lon <= -4.14);
  if (w.source === 'iWalk Cornwall') {
    assert.match(w.url, /iwalkcornwall\.co\.uk\/w\/\d+\?utm_source=Syndication/);
    assert.ok(w.summary.includes('paid'));
  }
}
for (const w of supplement.locations) assert.ok(before.has(w.id));
const riverside = supplement.routes.find(w => /Godolphin Riverside/i.test(w.name));
if (riverside) {
  assert.equal(riverside.coordinateType, 'publisher-location');
  assert.ok(S.haversine(riverside,{lat:50.138,lon:-5.359}) < 200);
  assert.equal(S.googleMapsLinks(riverside).preciseStart, false);
}
async function checkPostcodes() {
  const sites = [[50.1209, -5.5371, 150], [50.828, -4.546, 65], [50.471, -4.718, 150], [50.354, -4.454, 110]];
  for (const [lat, lon, minimum] of sites) {
    const location = {lat, lon};
    const distances = await E.nearby(supplement.routes, location, 25, S);
    const rows = E.filter(supplement.routes, { location, distances, radiusMiles: 25, localOnly: true });
    assert.ok(rows.length >= minimum, rows.length + ' at ' + lat + ',' + lon);
    assert.ok(rows.every(w => distances.get(w.id).miles <= 25));
  }
  console.log(supplement.routes.length + ' new Cornish guides and ' + supplement.locations.length + ' existing locations passed catalogue and postcode checks.');
}
checkPostcodes().catch(error => { console.error(error); process.exitCode = 1; });
