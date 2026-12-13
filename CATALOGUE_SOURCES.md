# Fal and Roseland walking guides · version 0.10.0

## Cornwall guide directory, 13 December 2026

The Cornwall supplement adds 413 published walks. All exceed or meet the one-mile minimum. The source ledger in `data-audit/cornwall-guides.json` links every entry to its guide and records its checked source file checksum. The 39 location updates keep the original walk IDs. No additional generated walks or day stages are counted in this release.

| Publisher | New entries | Location evidence |
| --- | ---: | --- |
| iWalk Cornwall | 291 | Individual publisher pages identify the walk start. The Atom feed supplies the title, distance and required link to the walk. |
| West Cornwall Footpaths Preservation Society | 86 | Start of the society’s GPX track in the public Platinum Jubilee Walk Book. Links open the folder with the original guide. |
| National Trust | 31 | Start grid reference or approximate getting-here point. Godolphin’s two conflicting start grids were excluded in favour of the estate point. |
| Cornwall Council | 4 | Start grid on the council’s circular walks page. Perranporth to St Agnes is listed as a one-way walk. |
| Tamar Valley National Landscape | 1 | Gunnislake Station grid and mileage in the Hingston Down leaflet. |

iWalk Cornwall offers [an Atom feed for walk listings](https://www.iwalkcornwall.co.uk/embedding.html) and [publishes its linking terms](https://www.iwalkcornwall.co.uk/terms.html). Each entry retains the syndication link, including its tracking parameters. GPS guidance is a paid service from the publisher. See the [footpath society archive](https://www.tidelinepz.com/), [National Trust](https://www.nationaltrust.org.uk/visit/cornwall/walking), [Cornwall Council](https://www.cornwall.gov.uk/environment/countryside/circular-walks/) and [Tamar Valley National Landscape](https://www.tamarvalley-nl.org.uk/walk/the-tamar-valley-hingston-down/) for the other collections.

Possible matches were held back using publisher URLs, names, proximity and distance. The society’s existing Penwith Landscape Partnership entries were excluded, and near-identical tracks were checked in both directions. The app links to original directions, photos and track files on the publishers’ sites.


Sixteen walkitcornwall guides contribute published distances, starting grids and links to Paul Simmons’s original walking directions. The routes extend coverage around the Roseland, Helford River, Falmouth, Truro and the Fal Estuary. The ledger records the source PDF and checksum for each entry. Guide-listed stops retain a venue or local tourism source. They carry no estimated halfway position.

# Local walking guides · version 0.9.0

The curated records in `data/local-guides.json` include 33 Cornish walks and 27 walks elsewhere, with 22 new results within 25 miles of central Barnstaple. Each record retains its source link, walking distance, location source and an original description. See `data-audit/local-guides.json` for source checks and decisions on potential duplicates or conflicting facts.

Cornish sources include Penwith Landscape Partnership, Calstock Footpath Society, Cornwall Wildlife Trust, St Neot village, Visit Bude and Mark Camp’s walking books. Other sources include Chawleigh Parish Council, Pinns UK, Stan Lester’s Exmoor guides, the Blaenavon World Heritage Site and Crailing, Eckford and Nisbet Community Council.

Grid references are converted at their recorded precision. Place and postcode centres are used for approximate area searches. For the Bodmin Moor pocket guide the named parish is the only available location. Book details give access to publication information. Maps, directions and photographs remain with their authors.

# Published route additions · 13 December 2026

This release adds 21 published walks and makes seven previously unlocated entries searchable nearby. It also refines approximate starting areas and adds published start grid references to several mapped walks. The updated total is 5,910 published walks, of which 4,593 have recorded coordinates, plus 23,766 suggested walks.

A reviewed selection of 50 National Trust walking pages supplies route names, distances, starting places and geographic facts. The included records cover one to eight miles. Existing publisher URLs and similar names/distances were checked before inclusion. Raw page prose, photographs, route maps and step-by-step instructions are omitted. The original walking guide is linked from every entry.

`data/published-walks.json` is an additive supplement. Existing route IDs, mapped lines, aliases and saved photo associations remain intact. The app can load the original catalogue if the supplement is temporarily unavailable. A refresh control is displayed when extra records fail to load.

The source audit records URL, retrieved page SHA-256, size, published mileage and any start grid reference. Grid coordinates are converted from OSGB36 to WGS84 at the source grid-cell centre with the existing Helmert transform. Precision remains one, ten or 100 metres according to the original reference. An otherwise available publisher getting-here point is labelled an approximate area. It is never assigned a route line or confirmed trailhead. One Calke page supplies a positive longitude in its getting-here field. Its explicit SK366226 start grid reference takes priority and places the walk at Calke Abbey.

To reproduce, retain the reviewed HTML files outside the repository and pass their folder to `python scripts/import_published_walks.py /absolute/cache`. Compare the new audit with the saved SHA-256 records before accepting a refresh. Hosted pages can change. Existing start coordinates remain attached to mapped routes without moving the line's weather point. No source map geometry is included in this supplement.

The following sections describe earlier catalogue versions.

---

# Ramble 0.6.0 catalogue · 12 December 2026

The UK directory has two separate collections.

| Collection | Entries | With a line | Located |
| --- | ---: | ---: | ---: |
| Published, including named stages | 5,889 | 3,948 | 4,565 |
| Ramble ideas | 23,766 | 23,766 | 23,766 |

Ramble ideas consist of 7,232 circuits and 16,534 return walks. “Published” means a named record from a walking publisher, public body or OpenStreetMap. Coverage, completeness, public access and current conditions have not been field verified. Some walks share sections of trail. The 1,324 published records without coordinates remain available in the directory and cannot appear in nearby search or receive a forecast.

## Published additions and recovered lines

The base and every previous ID remain available. An additive index maps 1,297 existing records through their original OSM relation IDs, including 1,071 previously unlocated entries. It also adds 94 named OSM walks or stages and 59 Forestry and Land Scotland walks. All 819 formerly UK-only OSM records have a nation filter based on sampled line vertices. A boundary-spanning line can appear under multiple nations.

The importer reads dated regional [Geofabrik downloads](https://download.geofabrik.de/europe/united-kingdom.html) and checks for missing members, known restrictions, non-walking routes, out-of-scope geometry and discrepancies with existing mileage or starting areas. Publisher distances are retained. The importer only merges line ends with the same OSM node identity and coordinates. It leaves separate components separate. Imported publisher lines are lightly simplified for display. Where a previous start area is available the nearby filter can still use it. The map point for weather is on the actual newly matched line.

[Forestry and Land Scotland Recreation Routes](https://www.arcgis.com/home/item.html?id=ec0710139a764ed4b46fc802f07308b5) is an older GIS snapshot, last modified in 2022. Its [item metadata](https://www.arcgis.com/sharing/rest/content/items/ec0710139a764ed4b46fc802f07308b5?f=pjson) gives OGL v3.0. Of 1,599 features the importer considers permanent official forest, heritage, nature and education walking trails marked for publication with no end date. It rejects repeated names, links, ambiguous segments, distances under one mile, multipart geometry, cross-source duplicate candidates and inconsistent lengths. The source links and GlobalIDs are retained. The national visitor site and source record are provided for checking. Operating status can change.

## How suggested walks are made

The graph uses the same licensed OSM snapshot, retaining original node IDs and way vertices. An intersection in a drawing creates no connection by itself. It uses pedestrian, footway, path, bridleway and steps data. Tracks and cycleways need explicit foot permission or a qualifying public designation. The build excludes mapped access restrictions, certain barriers, rail crossings, major road junctions, fords, construction, seasonal and tidal flags, and difficult trail tags. Access tags can be incomplete. A mapped path may be closed, unsafe, or require permission. The start pin is a junction with a minor road or a parking aisle. No parking or vehicle access is promised.

A bounded shortest-path search from these junctions finds circuits or out-and-back walks towards named features. It stops at other road junctions. A return walk ends on the path, within 40 metres of a mapped feature point. There is no connector to the feature. Circuits allow a limited shared approach. Selection suppresses closely spaced starts, substantial path overlap within each region, repeated local labels, similar published tracks and other unsuitable candidates. Labels such as woodland or waterfall are based on proximity to a mapped record. They do not guarantee a view or direct access. Suggestions cover 1–14 miles. The upper filter on published walks remains open-ended.

The final check compared 1,875,501 segments in 24,470 candidate outings with the filtered way data across all 50 extracts. The publish step omitted 704 further candidates. Full counts and reasons are in `data-audit/paths-counts.json`. `data-audit/path-review.json` records decisions about named routes. These tests establish data consistency only.

## Data and rebuild

© OpenStreetMap contributors, ODbL 1.0. Contains Forestry and Land Scotland information under the Open Government Licence v3.0. The derivative walking data is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See data-licence.txt.

The 0.5.0 data remains the base for `walk-paths.js`. The extra guide rows, map assignments and suggested-walk columns live in `data/paths/index.json`. Full lines are loaded by tile. Guide tiles store an array of encoded line strings per ID. Idea tiles store the encoded path and the underlying OSM way IDs. Paths use signed variable-length coordinate deltas in millionths of a degree, longitude first. The browser mirrors a return walk for the full GPX. The optional outlines file contains small north-up previews and never replaces the route line for distance or stop calculations.

For a reproducible build, supply a local source cache matching the 54 file names, lengths and SHA-256 hashes in `data-audit/paths-sources.json`. The two individual OSM ways complete offshore boundary data for classifying Scotland. Dated extracts may expire and hosted metadata may change. Preserve source caches outside the repository. The importer rejects changed inputs. Run on the existing 0.5.0 base with Python 3.12 and a new scratch directory.

```sh
python -m pip install -r scripts/paths/requirements.txt
python scripts/paths/build.py /absolute/cache /absolute/new-work-directory
npm test
```

The following sections describe earlier baselines and source reviews.

---

# Base catalogue — Ramble 0.5.0, 12 December 2026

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
