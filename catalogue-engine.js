(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.AmbleCatalogueEngine = engine;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const MILE_M = 1609.344, EARTH_M = 6371008.8;
  const scenes = {
    coast: /\b(coast|coastal|beach|beaches|bay|headland|headlands|seaside|clifftop|clifftops|shore|shoreline|sea)\b/,
    waterfalls: /\b(waterfall|waterfalls|falls|cascade|cascades)\b/,
    rivers: /\b(river|rivers|riverbank|riverside|lake|lakes|lakeside|loch|lochs|canal|canals|waterside|reservoir|estuary)\b/,
    woodland: /\b(wood|woods|woodland|woodlands|forest|forests)\b/,
    hills: /\b(hill|hills|moor|moors|moorland|mountain|mountains|summit|summits|peak|peaks|ridge|ridges|fell|fells)\b/,
    'photo spots': /\b(viewpoint|viewpoints|panorama|panoramic|photography|photographic|photo|photos|scenic|view|views)\b/,
  };
  const folded = new WeakMap();
  function fold(value) { return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function text(route) {
    if (!folded.has(route)) folded.set(route, fold([route.name, route.road, route.theme, ...(route.searchTags || []), route.summary, route.area, route.region, route.nation, route.start, route.finish, route.kind, route.type, route.localGuide && route.source, route.book].filter(Boolean).join(' ')));
    return folded.get(route);
  }
  function miles(route) {
    if (typeof route.miles === 'number' && Number.isFinite(route.miles) && route.miles > 0) return route.miles;
    if (typeof route.km === 'number' && Number.isFinite(route.km) && route.km > 0) return route.km / 1.609344;
    return null;
  }
  function hasGeometry(route) { return Boolean(route.geometryFile || route.geometry || ['LineString', 'MultiLineString'].includes(route.type)); }
  function distanceValue(value) { return typeof value === 'number' ? value : value?.miles; }
  function filter(routes, opts = {}) {
    const saved = opts.saved instanceof Set ? opts.saved : new Set(opts.saved || []);
    const onlySaved = opts.view === 'saved';
    const minimum = Number.isFinite(Number(opts.minMiles)) && opts.minMiles !== null ? Math.max(1, Number(opts.minMiles)) : 1;
    const maximum = opts.maxMiles == null || opts.maxMiles === '' ? Infinity : Number(opts.maxMiles);
    const words = fold(opts.keywords).split(' ').filter(Boolean), scene = fold(opts.scene || 'all');
    const shape = fold(opts.shape || 'all'), nation = fold(opts.nation || 'all');
    const radius = opts.radiusMiles == null ? Infinity : Number(opts.radiusMiles);
    const distances = opts.distances instanceof Map ? opts.distances : new Map();
    const rows = routes.filter(route => {
      if (onlySaved) return saved.has(route.id);
      if (opts.collection === 'ideas' && !route.idea || opts.collection === 'published' && route.idea) return false;
      const length = miles(route);
      if (length == null || length + 1e-9 < minimum || !(maximum >= minimum) || length - 1e-9 > maximum) return false;
      if (opts.localOnly && !route.localGuide) return false;
      if (opts.mappedOnly && !hasGeometry(route)) return false;
      if (nation !== 'all' && nation && !(route.nations || [route.nation]).some(value => fold(value) === nation)) return false;
      if (shape !== 'all' && shape && fold(route.type || route.shape) !== shape) return false;
      if (opts.location) { const distance = distanceValue(distances.get(route.id)); if (!Number.isFinite(distance) || distance > radius) return false; }
      if (!words.length && (!scene || scene === 'all')) return true;
      const haystack = text(route);
      if (words.length) { const tokens = new Set(haystack.split(' ')); if (words.some(word => !tokens.has(word))) return false; }
      if (scene !== 'all' && scene && !(scenes[scene]?.test(haystack) || fold(route.theme) === scene || (route.searchTags || []).some(tag => fold(tag) === scene))) return false;
      return true;
    });
    const near = route => { const value = distanceValue(distances.get(route.id)); return Number.isFinite(value) ? value : Infinity; };
    const length = route => miles(route) ?? Infinity;
    const sourceRank = route => route.idea ? 0 : (route.selected ? 4 : 0) + (route.check === 'checked' ? 2 : 0) + (hasGeometry(route) ? 1 : 0);
    switch (opts.sort || 'recommended') {
      case 'distance': rows.sort((a, b) => length(a) - length(b)); break;
      case 'longest': rows.sort((a, b) => (miles(b) ?? -1) - (miles(a) ?? -1)); break;
      case 'nearest': rows.sort(distances.size ? (a, b) => near(a) - near(b) : (a, b) => sourceRank(b) - sourceRank(a)); break;
      case 'name': rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'en-GB')); break;
      default: rows.sort((a, b) => (opts.location ? near(a) - near(b) : 0) || sourceRank(b) - sourceRank(a));
    }
    return rows;
  }
  function point(value) {
    const p = Array.isArray(value) ? value : value && [value.lon ?? value.longitude, value.lat ?? value.latitude];
    return p && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 ? p : null;
  }
  function haversine(a, b) {
    const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
    return EARTH_M * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, s))));
  }
  function searchBounds(p, radiusM) {
    if (!Number.isFinite(radiusM)) return null;
    const a = radiusM / EARTH_M, degrees = 180 / Math.PI, lat = p[1] / degrees;
    if (a >= Math.PI / 2 || Math.abs(lat) + a >= Math.PI / 2) return null;
    const lonDelta = Math.asin(Math.min(1, Math.sin(a) / Math.cos(lat))) * degrees;
    const bounds = [p[0] - lonDelta, p[1] - a * degrees, p[0] + lonDelta, p[1] + a * degrees];
    return bounds[0] < -180 || bounds[2] > 180 ? null : bounds;
  }
  function bboxOverlaps(bbox, bounds) {
    if (!bounds || !Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite) || bbox[0] > bbox[2] || bbox[1] > bbox[3]) return true;
    return bbox[2] >= bounds[0] && bbox[0] <= bounds[2] && bbox[3] >= bounds[1] && bbox[1] <= bounds[3];
  }
  function abortIfNeeded(signal) {
    if (signal?.aborted) { const error = new Error('Nearby search cancelled.'); error.name = 'AbortError'; throw error; }
  }
  function startPoint(route) {
    if (route.idea) return { point: point(route), kind: 'suggested-start' };
    if (point(route.startCoordinates)) return { point: point(route.startCoordinates), kind: 'start' };
    if (route.startArea) return { point: point(route.startArea), kind: 'approximate-start-locality' };
    if(route.coordinateType==='publisher-location')return {point:point(route),kind:'approximate-start-locality'};
    const role = route.coordinateType || route.locationRole;
    if (role === 'approximate-start-locality') return { point: point(route), kind: role };
    if (point(route.startCoordinates)) return { point: point(route.startCoordinates), kind: 'start' };
    if (['publisher-start-grid', 'publisher-start', 'verified-start', 'start', 'trailhead'].includes(role)) return { point: point(route), kind: 'start' };
    return null;
  }
  async function nearby(routes, location, radiusMiles = 25, services, options = {}) {
    const origin = point(location);
    if (!origin) throw new Error('A valid location is needed to find nearby walks.');
    if (!services?.getGeometry || !services?.projectPoint) throw new Error('Route geometry services are unavailable.');
    const radius = Number(radiusMiles);
    if (!(radius >= 0)) throw new Error('Choose a valid search radius.');
    const radiusM = radius * MILE_M, bounds = searchBounds(origin, radiusM), result = new Map(), groups = new Map();
    result.failures = [];
    const addStart = route => {
      const start = startPoint(route);
      if (!start?.point) return;
      const distance = haversine(origin, start.point);
      if (distance <= radiusM + 0.01) result.set(route.id, { miles: distance / MILE_M, kind: start.kind });
    };
    for (const route of routes) {
      abortIfNeeded(options.signal);
      // Each suggestion has a fixed entry junction. Use that point for a nearby search,
      // leaving the full network geometry on demand even for a UK-wide search.
      if (route.idea) { addStart(route); continue; }
      if (hasGeometry(route)) {
        if (!bboxOverlaps(route.bbox, bounds)) { addStart(route); continue; }
        const group = route.geometryFile || '__inline__';
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(route);
      } else addStart(route);
    }
    let processed = 0;
    // Keep each file together and cap simultaneous downloads on mobile.
    const pending = groups.values();
    async function worker() {
      for (const group of pending) {
        let tileFailed=false;
        for (const route of group) {
          abortIfNeeded(options.signal);
          if(tileFailed){
            result.failures.push({id:route.id,message:'Route map tile unavailable.'});
            addStart(route);
            continue;
          }
          try {
            const geometry = await services.getGeometry(route, { signal: options.signal });
            abortIfNeeded(options.signal);
            const projected = geometry ? services.projectPoint(origin, geometry) : null;
            if (projected && Number.isFinite(projected.distanceM) && projected.distanceM <= radiusM + 0.01) result.set(route.id, { miles: projected.distanceM / MILE_M, kind: 'mapped-route' });
            else addStart(route);
          } catch (error) {
            if (options.signal?.aborted || error.name === 'AbortError') throw error;
            if(services.concurrentTiles&&route.geometryFile&&error.tileFailed)tileFailed=true;
            result.failures.push({ id: route.id, message: 'Route geometry could not be loaded.' });
            addStart(route);
          }
          if (++processed % 40 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
    }
    await Promise.all(Array.from({ length: services.concurrentTiles ? 3 : 1 }, worker));
    abortIfNeeded(options.signal);
    return result;
  }
  return Object.freeze({ filter, nearby, miles, hasGeometry, fold });
});
