# Current catalogue — Ramble 0.5.0, 12 December 2026

**5,736 route records**, including **2,498 with source geometry** and **3,341 with recorded coordinates**. The update adds **105 routes** to the preserved 5,631-record base below. Every previous displayed ID and alias remains available.

| New source | Added records | With geometry |
| --- | ---: | ---: |
| Natural Resources Wales | 71 | 71 |
| Discover Brightwater | 10 | 10 |
| Adventure On Foot live registry | 24 | 0 |

Natural Resources Wales: [Forest Recreation Routes](https://datamap.gov.wales/layers/inspire-nrw:NRW_GB_RECREATION_ROUTES), OGL. Contains Natural Resources Wales information © Natural Resources Wales and Database Right. All rights Reserved. The 663-feature WFS snapshot includes several activities; import selects published walking features (`ROUTE_TYPE=1`, `STATUS=2`, `FOR_PUBLICATION=1`), then rejects generic or repeated names, known long-route segments, links, individual footpaths, multipart features, under-one-mile geometry and cross-source duplicate candidates. Distances are measured along the provided line, not inferred from straight-line endpoints. The recorded point is not a confirmed start. Source field codes are retained in each new row.

Discover Brightwater: [source dataset and licence](https://www.arcgis.com/sharing/rest/content/items/9e91a36cf18344cb82ba86b6c9071f20?f=pjson), OGL and Open Database Licence. Contains information supplied by Ordnance Survey, © Crown copyright and database rights 2024; Durham County Council copyright and database right 2024; © OpenStreetMap contributors 2024. Modified for Ramble. Ten of 15 features passed the mileage and duplicate checks. Uses publisher-reported approximate distances and source route-guide links, not copied guide prose.

Adventure On Foot: [live CSV](https://adventureonfoot.co.uk/registry/csv), ODbL. © OpenStreetMap contributors; Adventure On Foot. Snapshot contains 4,718 rows. Only 24 new entries of at least one mile were added after preserving selected-route omissions and aliases and excluding same-name duplicates. The live CSV does not include coordinates; these 24 entries remain unlocated, with no fabricated map line or forecast location.

`data-audit/expansion-sources.json` pins source URLs, byte counts, SHA-256 hashes, licences and credits. `data-audit/expansion-audit.json` records every reviewed candidate and reason. `scripts/expand_catalogue.py` verifies the inputs, adds stable IDs and geometry chunks, and recomputes the current counts. Existing source audits below describe the original baseline, not the expanded total. New chunks are `geometry-029.json` and `geometry-030.json`.

Norfolk's 249 circular-walk features were inspected but not imported because a clear reuse licence for that specific layer was not established. Gloucestershire's 1,586 promoted-route features are individual path sections of named routes, not 1,586 new walks. They were not counted. Live Overpass requests were unavailable. No substitute or synthetic routes were added for these sources.

The catalogue still does not contain tens of thousands of walks. Its source trail lines have not been independently field verified for completeness or current access.

---

# Amble/Ramble walking catalogue enrichment — 12 December 2026

## Deliverable

Copy the contents of `data/` to the application's `public/data/`. The single index is `data/catalogue.json`, with `{meta,routes}`. It preserves all 17 selected records and every existing registry ID, adds 819 OpenStreetMap route records and 110 official Forestry England routes, then merges four proven selected/registry duplicates. There are **5,631 displayed records**; all **4,706 legacy IDs** resolve through a canonical row or alias. Do not concatenate the old selected array again. The catalogue does not yet contain tens of thousands of walks.

The enrichment preserves live IDs and source-reported lengths. Named parent routes and genuine named stages may overlap; the count is catalogue records, not an independently field-verified count of every distinct possible UK walk. No arbitrary length variants or path combinations have been generated to inflate it.

## Counts

- 5,631 displayed catalogue records; all 4,706 prior IDs remain resolvable.
- 2,417 records have real source line geometry: 1,177 LineString and 1,240 MultiLineString.
- 838 further records have a matched **approximate start locality**, from the source's stated start and GeoNames.
- Seven selected National Trust walks have publisher-stated start grid references, converted to the centre of the 100 m cell. Two of these also have a source route line, so these categories overlap.
- 3,260 records have a coordinate; 2,371 remain unlocated reference records.
- 3,214 records have no route line, including the approximate localities and publisher starts. They must not receive invented en-route facilities.
- 29 lazy geometry files, `geometry-000.json` through `geometry-028.json`.
- No route or trailhead has been independently field verified by this project.

## Client data contract

Existing fields (`id`, `name`, `nation`, `nations`, `area`, `km`, `type`, `start`, `source`, `url`, `publisher`, `check`, etc.) are preserved.

`miles` and `km` are route lengths. `lengthSource` distinguishes publisher length, source map length and a measurement of simplified OpenStreetMap geometry.

`lat` and `lon` describe the location specified by `coordinateType`:

- `mapped-route-point`: a real vertex of the mapped trail, **not necessarily its start or a car park**.
- `approximate-start-locality`: an exact gazetteer name/alias match for a locality explicitly named in the source start text. Nation and region evidence disambiguate where available; ambiguous names are omitted. This coordinate is **not the trailhead**.
- `publisher-start-grid`: a National Trust published start grid reference with approximately 100 m source precision, retained in `gridReference`. `startCoordinates` supplies the same point explicitly.

For mapped records, `geometryFile` is a relative public path such as `data/geometry-000.json`. Fetch it once and use `chunk[route.geometryId]`. Each chunk is a JSON object mapping stable route IDs to ordinary GeoJSON geometry with WGS84 `[longitude, latitude]` coordinates. `geometryKey` is an alias for compatibility. `bbox` uses `[west,south,east,north]`. `routePoints` contains a small set of actual route vertices for approximate prefiltering; fetch the full geometry for precise proximity.

Do not join MultiLineString parts with straight lines. `connectedComponentCount` only checks exact source endpoints; it does not certify route accessibility or completeness. `geometryComplete` remains null. `geometryApproxKm` sums the provided line pieces and may disagree with an official full-route length.

`searchTags` are deliberately marked with `tagSource`. Most tags are name-keyword hints, **not verified evidence of a waterfall, café or other facility**. All Forestry additions are official woodland walking features; their Woodland tag uses the source category.

## Licensed sources and attribution

### Adventure On Foot registry

- Dataset: https://adventureonfoot.co.uk/registry/releases/aof-registry-2026-10.csv
- Release and counts: https://adventureonfoot.co.uk/registry/releases
- Usage: https://adventureonfoot.co.uk/data
- Field provenance: https://adventureonfoot.co.uk/registry/licence
- Release 2026-10, published 21 October 2026: 4,694 live records and 96 retired codes. Existing application intentionally omits five duplicates represented by selected IDs.
- ODbL 1.0. Credit **© OpenStreetMap contributors; Adventure On Foot**, link each shown source route to its Adventure On Foot page, and make derivative database contents available under ODbL.
- Its personal route-history prose is not included. Its API must not be crawled for every route when the bulk release exists. One documented example returned HTTP 500 during this work; the app should not require it for its bundled catalogue.

### OpenStreetMap geometry via Draw on a Map

- Source description: https://drawonamap.com/datasets/uk-named-hiking-routes/
- Download: https://drawonamap.com/library/uk-named-hiking-routes.57dc64b48930.geojson
- 2,432 source features, OSM snapshot 6 May 2026; prepared 15 September 2026.
- ODbL 1.0; credit **© OpenStreetMap contributors** and retain original OSM relation links.
- Geometry is simplified by the publisher up to 0.0001 degrees. Some source routes contain gaps or restricted sections.
- QA excluded 33 overseas or international parent-relation source candidates outside the UK scope; they were excluded. Together with identity/duplicate checks, 95 candidates were omitted. See `dedup-audit.json`.

### Forestry England

- Official catalogue: https://www.data.gov.uk/dataset/4009cf63-476d-4b9d-a1a3-feee67963491/forestry-england-recreation-routes
- Data: https://data-forestry.opendata.arcgis.com/datasets/c1b69c1180d1455b84409bcd8b0abeb3_0/explore
- Service: https://services2.arcgis.com/mHXjwgl3OARRqqD4/arcgis/rest/services/Forestry_England_Recreation_Routes/FeatureServer/0
- Snapshot 17 February 2026, OGL 3.0. Attribution: **Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2026 Ordnance Survey AC0000814847**.
- Query only `category='Walking' AND status='Permanent - Official'`, `outSR=4326`, GeoJSON. Returned 459 features. Features are not automatically independent walks: repeated names, segments, unnamed features, under-one-mile items and likely duplicates were excluded. 110 were added. See `forestry-audit.json`.

### GeoNames start localities

- Source: https://download.geonames.org/export/dump/GB.zip
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
- Attribution: **Geographical place data © GeoNames, licensed CC BY 4.0. Modified: selected UK geographic features and normalized name matches.**
- The committed, attributed `data-audit/start-locality-matches.json` stores reviewed matches to source-stated starts. Reproduction replays these matches and rejects changed start text; it does not require a large mutable gazetteer dump. See `data-audit/geocoding-audit.json`. A locality match never supplies a missing route line.

### Selected National Trust start references

Primary publisher route pages are preserved per row and in `publisher-starts.json`. These are factual grid-reference extractions, not copies of route prose or maps. The old Arlington source URL has been corrected to the current `/old-lake-walk` page. The OSGB36-to-WGS84 conversion has been checked against an independent OS National Grid worked point and retains the source's 100 m precision.

## Reproduction

The Python standard-library-only builder verifies the three input snapshots against `data-audit/source-manifest.json`, then runs four parameterized stages: enrichment, Forestry/locality matching, publisher starts and reviewed canonical deduplication. It reads the original `public/walking-registry.json` and `public/routes.js` as preservation inputs only; the app does not load these legacy snapshots.

```sh
python scripts/rebuild_catalogue.py --source-dir /tmp/amble-catalogue-sources --output-dir /tmp/amble-catalogue-build --download
```

Use `--install` as an additional argument to copy a successfully rebuilt catalogue into `public/data/` and its audits into `data-audit/`. Then run:

```sh
node tests/catalogue.cjs
```

No raw CSV, full GeoNames dump or third-party GeoJSON is required in the repository. URLs, exact SHA-256 checksums and sizes are committed. Keep downloaded pinned snapshots in a separate source cache. The Forestry service is mutable: a changed download deliberately fails checksum verification and requires a reviewed source update. Do not bypass that gate or silently accept a newer input under old counts.

A full rebuild from the verified snapshots was checked against the installed catalogue. The records and metadata reproduced identically; all 29 geometry chunks reproduced byte-for-byte.

## Canonical aliases and saved-walk compatibility

`meta.aliases` maps the four historical IDs below to their selected canonical IDs. Canonicals expose the same values in `aliasIds`. Normalize bookmarks, deep-link `walk` parameters and photo route references through this map; do not drop an old ID merely because it no longer has its own displayed row.

| Historical ID | Canonical ID |
| --- | --- |
| aof-sw-1136 | heddon |
| aof-sw-1183 | arlington |
| aof-wa-1088 | bosherston |
| aof-wa-1017 | stackpole |

Each merge was reviewed using the same official publisher URL and matching reported length. Heddon and Stackpole keep the existing lazy geometry, whose `geometryId` can remain the old source ID. Canonicals include `registryUrl` and `sourceLinks` so Adventure On Foot attribution remains accessible. `data-audit/canonical-alias-audit.json` records the evidence and `data-audit/legacy-route-ids.json` pins all 4,706 prior IDs.

Distinct short and long Valley of Rocks routes remain separate, as do the Causeway Coast Way and its shorter stage. Source equality alone does not prove two lengths are the same walk.

Use a publisher's `miles` value when available. Bosherston and Peppercombe are stated as 1 mile / 1.6 km; recalculating from rounded kilometres would wrongly exclude them from a one-mile minimum. One source row that reported zero miles is represented as an unknown distance, never a zero-length walk.

## Remaining catalogue target

No freely reusable bulk source establishing tens of thousands of distinct UK recreational walks was found. Slow Ways has reached more than 10,000 route options, but its current published GPX terms permit personal/non-commercial use, retain Crown/Ordnance Survey restrictions, and say an unrestricted open database release is planned. No permitted bulk export was established, so it was not silently copied. Rights-of-way datasets have hundreds of thousands of path segments; those are not complete walking outings and were not counted as walks.
