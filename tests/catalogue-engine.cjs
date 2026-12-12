const assert = require('node:assert/strict');
const E0 = require('../catalogue-engine.js');
const E = E0.filter ? E0 : globalThis.AmbleCatalogueEngine;
const S0 = require('../route-services.js');
const S = S0.projectPoint ? S0 : globalThis.AmbleServices;
const row = (id, fields = {}) => ({ id, name: id, miles: 2, nations: ['England'], type: 'Circular', ...fields });
const route = coordinates => ({ type: 'LineString', coordinates });

async function main() {
  const routes = [
    row('one-mile', { miles: 1, theme: 'Coast', selected: true }),
    row('too-short', { miles: 0.99 }),
    row('river', { miles: null, km: 8, summary: 'Follow a riverside path.', type: 'Linear', geometryFile: 'data/a.json' }),
    row('forest', { miles: 8, searchTags: ['Woodland'], nations: ['Wales'] }),
    row('view', { miles: 10, name: 'Panoramic ridge walk', theme: 'Hills & moorland' }),
    row('waterfall', { miles: 4, name: 'Waterfall trail', summary: 'A cafe is mentioned in the published guide.' }),
    row('unknown', { miles: null }),
    row('ultra', { miles: 630, type: 'Multi-day trail' }),
  ];
  const before = JSON.stringify(routes);
  assert.equal(E.filter(routes).length, 6);
  assert.deepEqual(E.filter(routes, { minMiles: 1, maxMiles: 1 }).map(x => x.id), ['one-mile']);
  assert.deepEqual(E.filter(routes, { minMiles: 9, maxMiles: 3 }), []);
  assert.ok(E.filter(routes, { maxMiles: null }).some(x => x.id === 'ultra'));
  assert.deepEqual(E.filter(routes, { scene: 'Rivers' }).map(x => x.id), ['river']);
  assert.deepEqual(E.filter(routes, { scene: 'Waterfalls' }).map(x => x.id), ['waterfall']);
  assert.deepEqual(E.filter(routes, { scene: 'Photo spots' }).map(x => x.id), ['view']);
  assert.deepEqual(E.filter(routes, { scene: 'Woodland', nation: 'Wales' }).map(x => x.id), ['forest']);
  assert.deepEqual(E.filter(routes, { scene: 'Hills' }).map(x => x.id), ['view']);
  assert.deepEqual(E.filter(routes, { keywords: 'café' }).map(x => x.id), ['waterfall']);
  assert.deepEqual(E.filter(routes, { keywords: 'pub' }), []); // The word published must not imply a pub.
  assert.deepEqual(E.filter(routes, { keywords: 'restaurant' }), []);
  assert.deepEqual(E.filter(routes, { mappedOnly: true, shape: 'Linear' }).map(x => x.id), ['river']);
  assert.equal(E.filter(routes, { sort: 'longest' })[0].id, 'ultra');
  assert.equal(E.filter(routes, { sort: 'distance' })[0].id, 'one-mile');
  const saved = new Set(['too-short', 'unknown', 'ultra']);
  assert.deepEqual(new Set(E.filter(routes, { view: 'saved', saved, minMiles: 1, maxMiles: 1, nation: 'Scotland', scene: 'Waterfalls', location: { lat: 51, lon: -4 }, mappedOnly: true }).map(x => x.id)), saved);
  assert.equal(saved.size, 3);
  assert.equal(JSON.stringify(routes), before, 'Filtering and sorting must not mutate source records.');
  const distances = new Map([['river', { miles: 1.5, kind: 'mapped-route' }], ['view', { miles: 0.2, kind: 'start' }]]);
  assert.deepEqual(E.filter(routes, { location: { lat: 51, lon: -4 }, radiusMiles: 1, distances }).map(x => x.id), ['view']);
  assert.deepEqual(E.filter(routes, { sort: 'nearest', distances }).slice(0, 2).map(x => x.id), ['view', 'river']);

  const geometry = {
    a: route([[-4.05, 51], [-3.95, 51]]),
    b: route([[-4.001, 51.002], [-3.999, 51.002]]),
    c: route([[-4.001, 51.003], [-3.999, 51.003]]),
    gap: { type: 'MultiLineString', coordinates: [[[-4.08, 51], [-4.05, 51]], [[-3.95, 51], [-3.92, 51]]] },
    far: route([[0, 55], [0.1, 55]]),
  };
  const candidates = [
    row('a', { geometryFile: 'data/first.json', bbox: [-4.05, 51, -3.95, 51], routePoints: [[-4.05, 51], [-3.95, 51]] }),
    row('b', { geometryFile: 'data/second.json', bbox: [-4.001, 51.002, -3.999, 51.002] }),
    row('c', { geometryFile: 'data/first.json', bbox: [-4.001, 51.003, -3.999, 51.003] }),
    row('gap', { geometryFile: 'data/third.json', bbox: [-4.08, 51, -3.92, 51] }),
    row('far', { geometryFile: 'data/far.json', bbox: [0, 55, 0.1, 55] }),
    row('start', { startCoordinates: { lat: 51, lon: -4 }, coordinateType: 'publisher-start-grid' }),
    row('locality', { lat: 51, lon: -4, coordinateType: 'approximate-start-locality' }),
    row('centroid', { lat: 51, lon: -4, coordinateType: 'county-centroid' }),
    row('unknown'),
    row('broken', { geometryFile: 'data/broken.json', bbox: [-4.001, 51, -3.999, 51] }),
  ];
  const loaded = [];
  const services = { projectPoint: S.projectPoint, async getGeometry(r, options) { loaded.push(r.id); assert.ok('signal' in options); if (r.id === 'broken') throw new Error('unavailable'); return geometry[r.id]; } };
  const nearby = await E.nearby(candidates, { lat: 51, lon: -4 }, 1, services);
  assert.equal(nearby.get('a').kind, 'mapped-route');
  assert.ok(nearby.get('a').miles < 0.0001, 'A real segment between distant sampled points crosses the search location.');
  assert.equal(nearby.get('start').kind, 'start');
  assert.equal(nearby.get('locality').kind, 'approximate-start-locality');
  for (const id of ['gap', 'far', 'centroid', 'unknown', 'broken']) assert.ok(!nearby.has(id), id + ' must not acquire an invented nearby route.');
  assert.deepEqual(loaded.slice(0, 3), ['a', 'c', 'b'], 'Process each geometry chunk together.');
  assert.ok(!loaded.includes('far'), 'Distant bounding boxes should not load route geometry.');
  assert.equal(nearby.failures.length, 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(E.nearby(candidates, { lat: 51, lon: -4 }, 1, services, { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(E.nearby(candidates, { lat: null, lon: -4 }, 1, services), /valid location/);
  await assert.rejects(E.nearby(candidates, { lat: 51, lon: -4 }, -1, services), /valid search radius/);
  console.log('Passed: source-based filters, inclusive custom mileage, saved-route preservation, sort stability, exact route proximity, disjoint gaps, truthful coordinate roles, chunk grouping, bbox pruning and cancellation.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
