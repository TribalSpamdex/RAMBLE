# Bundled UK places and stops

The walking app searches a bundled, geographically tiled snapshot before making any optional live map request. This removes live Overpass availability from the normal stop-search flow.

## Current snapshot

Snapshot date: **12 December 2026**. The FSA bulk file was last modified at **02:26:26 GMT** that day. The OSM picnic extract has its own earlier snapshot, **14 September 2026**.

| Included source/category | Records |
| --- | ---: |
| FSA Restaurant/Cafe/Canteen | 122,505 |
| FSA Pub/bar/nightclub | 45,121 |
| FSA Takeaway/sandwich shop | 58,150 |
| FSA Retailers - other | 97,827 |
| FSA Retailers - supermarkets/hypermarkets | 14,361 |
| OSM picnic sites | 3,118 |
| GeoNames geographic features | 21,613 |
| **Total places** | **362,695** |

These are place records, not walking routes. The snapshot contains 749 spatial tiles, about 39 MB in total. A route loads the relevant tiles rather than the whole dataset.

## Sources and licences

1. **Food Standards Agency / participating local authorities.** [Official bulk-download page](https://ratings.food.gov.uk/open-data), [data-use terms](https://ratings.food.gov.uk/terms-and-conditions), [recommended bulk-data workflow](https://api.ratings.food.gov.uk/Help/BestPractices). The official complete CSV contains 616,580 businesses before this app's category and coordinate selection. The source covers the FHRS in England, Wales and Northern Ireland and FHIS in Scotland. Attribution: **Contains Food Standards Agency data and public sector information licensed under the Open Government Licence v3.0.**
2. **OpenStreetMap picnic sites, prepared by Draw on a Map.** [Dataset, preparation and snapshot details](https://drawonamap.com/datasets/uk-picnic-sites/). Source licence: [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Attribution: **© OpenStreetMap contributors. Picnic-site extract prepared by Draw on a Map.** The published download is 3,151 records; this app excludes explicit private/no-access records and coordinates outside the UK scope.
3. **GeoNames GB country extract.** [Bulk files](https://download.geonames.org/export/dump/), [schema and licence](https://download.geonames.org/export/dump/readme.txt). Source licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution: **Geographical feature data © GeoNames, CC BY 4.0. Selected feature classes and rounded coordinates.**

Exact download URLs, raw-file byte counts and SHA-256 checksums are stored in [poi-sources.json](poi-sources.json). The shipped `public/data/poi/index.json` repeats source attribution, coverage and category information. Preserve those notices when redistributing the data. The separate source identifiers and namespaces are retained in the tiles.

## What the import changes

`import_poi_data.py` selects FSA restaurants/cafes/canteens, pubs/bars/nightclubs, takeaways/sandwich shops, other food-registered retailers and supermarkets. It excludes records without usable coordinates, explicit withheld/private/home-address records and unrelated business categories. It omits full street addresses, hygiene ratings, inspection scores and replies. Locality/postcode, venue name, source category, public record ID and coordinates are retained.

The OSM layer retains source IDs, names, point positions and available opening/access/website fields. For line/area features, the upstream extract can use a bounding-box centre, which is not a confirmed entrance.

The GeoNames layer selects recorded waterfalls, beaches, peaks, hills, lakes, caves, springs, rivers, canals, cliffs and headlands. Coordinates are rounded to six decimal places in the shipped records; that precision does not imply corresponding source accuracy.

Records have independent `fsa`, `osm` and `geonames` namespaces. They are deduplicated by source and stable record ID. Different-source records are not assumed to be the same place merely because they are close together.

## Honest product labels

- FSA combines **Restaurant/Cafe/Canteen**. The app must preserve that combined label and must not infer that every record is a café.
- FSA combines **Pub/bar/nightclub**. Retain that scope.
- FSA **Retailers - other** includes businesses such as pharmacies or general retailers that are registered to sell food. The UI label is **Shop (registered food retailer)**; the underlying source category remains **Retailers - other**.
- An unnamed upstream value such as `Picnic site node/13128404601` becomes **Picnic spot** in the UI. Keep the OSM ID and source link as provenance.
- A source record does not prove current opening, current operation, unrestricted access or a precise entrance.
- A place within 150 m of the trail is **near the route**. Distance is to the mapped point/geometry, not a measured accessible walking detour. A river or other barrier can separate it from the trail.
- A GeoNames river/lake point is a representative geographic feature point, not the full watercourse/shoreline or a guaranteed photo viewpoint.
- An empty match means no matching records in these sources. It does not establish that no café, shop or waterfall exists.
- Mapped huts, viewpoints, non-food shops and some facilities remain coverage gaps in this snapshot. An explicit separate live-map lookup can supplement them; it is not required for the bundled food/picnic/scenery search.

## Reproduce the current build

Keep the three raw source files outside the Git checkout. Given an existing cache matching `poi-sources.json`:

```bash
python scripts/import_poi_data.py \
  --cache-dir /absolute/path/to/source-cache \
  --output-dir /absolute/path/to/rebuilt-poi \
  --snapshot 2026-12-12 \
  --verify-source-lock scripts/poi-sources.json
```

The command fails if any raw source differs from the pinned checksum. The published FSA and GeoNames URLs are updated by their publishers; a future download may therefore require a new snapshot rather than reproduce the old one.

## Refresh from the publishers

Check the publisher's actual source/update dates, then supply that verified date. Use a fresh output directory so a refresh cannot leave stale tiles in the deployment directory.

```bash
python scripts/import_poi_data.py \
  --cache-dir /absolute/path/outside-the-repository/source-cache \
  --output-dir /absolute/path/to/new-poi \
  --snapshot YYYY-MM-DD \
  --download \
  --write-source-lock /absolute/path/to/new-poi-sources.json
```

Review the resulting counts, source dates and omissions, then replace `public/data/poi` with the new output and update `scripts/poi-sources.json`. The picnic download is a pinned September 2026 extract: using a new FSA/GeoNames download date does not make that picnic source current. Discover a newer published picnic export separately if one becomes available.

No raw CSV/ZIP files need to be committed. The source downloader performs three bulk-file requests; it does not crawl business pages or use the live FSA API for nationwide harvesting.

## Runtime and checks

`AmbleServices.lookupPOIs(route)` loads same-origin tiles, matches points to real route segments and returns per-record source links. It retains source uncertainty and does not connect disconnected route parts. Very large/busy route queries ask for a shorter stage instead of silently truncating a supposed complete list.

`AmbleServices.lookupPOIs(route, {live: true})` is the separate explicit live-map option. Its cache and rate limits remain in force, and failure must not be presented as zero amenities.

Run:

```bash
node tests/route-services.cjs
```

The checks include geometry gaps, crossing rivers, representative source categories, publisher start coordinates, unnamed place display, correct provenance URLs and proof that a successful bundled lookup makes no Overpass request. Real integration on the 12 December snapshot found 117 records within 150 m of Barnstaple Heritage Trail; that is a source-proximity result, not a claim that every stop is open or accessible from the path.

## Searchable stops

Run `node scripts/build_stop_index.cjs` after changing bundled POIs or mapped routes. It projects source coordinates onto each actual polyline segment within 150 m. A middle-third match requires a single line with measured length within 10% of the published distance and no explicit incomplete flag. Out-and-back ideas include the return. Disconnected parts supply proximity only. Each category file stores a representative venue per walk, preferring a middle-third match. The phone downloads a category when selected. A named café, coffee or tea-room business is distinguished from broad restaurant/canteen registrations. Missing matches do not establish absence. Guide-only places can be displayed without assigning them a distance along the route.
