// Build the mobile search index from the same route lines and POI snapshot as walk details.
const fs = require('node:fs');
const path = require('node:path');
const services = require('../route-services.js');
const paths = require('../walk-paths.js');
const root = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const radiusM = 150;
const cell = degrees => Math.floor(degrees * 200);
const cells = new Map();
const coffeeName = /\b(caf[eé]s?|caff[eè]|coffee|espresso|cappuccino|tea[ -]?(?:room|house|garden)s?|tearooms?|costa|starbucks)\b/iu;
const kinds = ['coffee', 'pub', 'food', 'shop', 'picnic'];
const groups = { pub: 'pub', food: 'food', takeaway: 'food', supermarket: 'shop', shop: 'shop', picnic: 'picnic' };

function loadPlaces(manifest) {
  for (const tile of Object.keys(manifest.tiles).sort()) {
    for (const row of read('data/poi/' + tile + '.json')) {
      const [, , name, lat, lon, category] = row;
      if (!groups[category]) continue;
      const key = cell(lon) + ',' + cell(lat);
      if (!cells.has(key)) cells.set(key, []);
      const tags = [kinds.indexOf(groups[category])];
      if (category !== 'picnic' && coffeeName.test(name.normalize('NFKD').replace(/\p{M}+/gu, ''))) tags.push(0);
      cells.get(key).push({ name, point: [lon, lat], tags });
    }
  }
}

function matchWalk(walk, geometry) {
  const lines = services.routeLines(geometry);
  const lengths = lines.map(line => line.slice(1).map((b,i) => services.haversine(line[i], b)));
  const length = lengths.reduce((sum, part) => sum + part.reduce((a,b) => a+b, 0), 0);
  const reported = walk.km * 1000;
  const ordered = lines.length === 1 && walk.geometryComplete !== false && reported > 0 && Math.abs(reported-length) <= reported * 0.1;
  const nearest = new Map();
  let along = 0;
  for (const [part, line] of lines.entries()) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i-1], b = line[i], metres = lengths[part][i-1];
      const dy = radiusM / 110500;
      const dx = dy / Math.cos(Math.max(a[1],b[1]) * Math.PI / 180);
      const xMax = cell(Math.max(a[0],b[0])+dx), yMax = cell(Math.max(a[1],b[1])+dy);
      for (let x = cell(Math.min(a[0],b[0])-dx); x <= xMax; x++) {
        for (let y = cell(Math.min(a[1],b[1])-dy); y <= yMax; y++) {
          for (const place of cells.get(x+','+y) || []) {
            const projection = services.segmentProjection(place.point, a, b);
            if (projection.distanceM > radiusM || projection.distanceM >= (nearest.get(place)?.offset ?? Infinity)) continue;
            const fraction = (along + projection.t * metres) / length;
            nearest.set(place, { place, offset: projection.distanceM, position: ordered ? Math.round(fraction * 1000) : -1 });
          }
        }
      }
      along += metres;
    }
  }
  // Prefer a middle-third example so one record can answer both versions of the filter.
  const best = new Map();
  for (const match of nearest.values()) {
    const rank = match.offset + (match.position >= 334 && match.position <= 666 ? 0 : radiusM + 1);
    for (const kind of match.place.tags) {
      if (rank < (best.get(kind)?.rank ?? Infinity)) best.set(kind, { ...match, rank });
    }
  }
  return best;
}

async function main() {
  const manifest = read('data/poi/index.json');
  loadPlaces(manifest);
  global.fetch = async file => ({ ok: true, json: async () => read(file) });
  const base = paths.merge(read('data/catalogue.json'), read('data/paths/index.json'));
  const walks = base.routes.filter(w => w.geometryFile).sort((a,b) => a.geometryFile.localeCompare(b.geometryFile) || a.id.localeCompare(b.id));
  const byKind = kinds.map(() => ({ places: [], placeIds: new Map(), matches: {} }));
  for (const walk of walks) {
    const best = matchWalk(walk, await services.getGeometry(walk));
    for (const [kind, {place, position, offset}] of best) {
      const index = byKind[kind];
      if (!index.placeIds.has(place)) {
        index.placeIds.set(place, index.places.length);
        const name = place.name.replace(/^Picnic site (?:node|way)\/\d+$/i, 'Picnic site');
        index.places.push([name, place.point[1], place.point[0]]);
      }
      index.matches[walk.id] = [index.placeIds.get(place), position, Math.round(offset)];
    }
  }
  const output = path.join(root, 'data/stops');
  fs.mkdirSync(output, { recursive: true });
  for (const [i, {places, matches}] of byKind.entries()) {
    const kind = kinds[i];
    const data = { version: 1, kind, snapshot: manifest.snapshot, radiusM, mappedWalks: walks.length, places, matches };
    fs.writeFileSync(path.join(output, kind+'.json'), JSON.stringify(data) + '\n');
    console.log(kind, Object.keys(matches).length, 'walks with recorded stops');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
