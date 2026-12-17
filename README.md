# RAMBLE

UK walking discovery, designed for iPhone and hosted at https://tribalspamdex.github.io/RAMBLE/.

## Run

No build step, package installation, paid APIs or application server. Serve the repository with `python3 -m http.server 8080`, or enable GitHub Pages from the main branch / root folder. Run `npm test` for catalogue, filtering, geometry and route-service checks.

When a release changes how walkers use the app, update the relevant walkthrough screen in the same release. Keep the tour to five short screens.

## Features

Postcode/place/current-location search; walks from 1 mile with an optional upper limit; scenery, nation, route shape and map filters; saved walks with additive backup import; mapped route lines; route-matched stops; Google Maps links; optional live map features; private device photo attachments; a five-screen walkthrough; seven-day weather at each located walk.

## Data scope

The current directory contains 6,414 published entries including named stages. 3,948 have mapped lines and 5,106 have a location. A separate collection contains 98,311 suggested walks on mapped paths, split into 9,549 circuits and 88,762 out-and-back ideas. 362,695 bundled food venues, picnic sites and natural features are **places, not walks**. Coverage is incomplete. Source guides and attribution are retained. Geometry gaps are never joined into invented paths. Nationwide reference entries without reliable coordinates do not appear in nearby search. Ramble ideas are computed walks. They have no independent publisher or field inspection. Select Published to hide them.

See CATALOGUE_SOURCES.md, scripts/POI_DATA.md, data-audit/ and data-licence.txt for source dates, licences and reproduction evidence. The scripts accept explicit paths; downloaded source archives are not committed.

## Photos and saved walks

Photos are compressed on-device and stored in IndexedDB, with a limit of 12 per route and 300 total. They remain private to this browser/device. They are not community uploads or synced across devices. Clearing website data removes them. Bookmarks retain the legacy `amble-uk-saved-v1` storage key for compatibility and can be exported/imported. Bookmark backups do not contain photos. Existing data on the previous Sites origin does not automatically transfer to GitHub Pages; export/import saved walks there to migrate bookmarks.

Every walk has a photo area. Empty cards use an explicit placeholder, never an unrelated photo presented as the actual walk. The Explore landscape is AI-generated artwork. It never represents a particular walk. The previous Buttermere photograph retains its attribution in assets/image-credit.json.

## Hosting

All app assets use relative paths to work under /RAMBLE/. The web manifest also uses a relative start URL and scope. External geocoding, optional map features and base map tiles require a connection. The GitHub version deliberately has no Sites account API dependency. Photos can be added in a normal supported browser without signing in.

## Version 0.15.0

The new Explore screen puts Weather beside Settings. The search panel keeps access to your home area and the UK directory together. Scenery shortcuts and the expanded Walk filters sit below the search. Saved walks, completions and photos use the same storage keys and database as before.

The verified app cache includes the ridge artwork, contour pattern and local typefaces. Font licences are in [Inter-OFL.txt](assets/ui/Inter-OFL.txt) and [Barlow-OFL.txt](assets/ui/Barlow-OFL.txt). Run `node scripts/seal-release.cjs` after changing an app asset. The release script reads font preloads from the HTML and includes the CSS-only contour pattern explicitly.

## Version 0.14.0

104,725 UK entries. Adds 73,494 mapped suggestions from 131 rights-of-way authorities in England and Wales, including 2,317 circuits, plus 15 published Dorset routes. The index identifies each supplying authority and preserves the source attribution from its rowmaps GeoJSON export. Full geometry is loaded on opening a walk. The suggested start may require a separate approach. Sources include [rowmaps](https://www.rowmaps.com/jsons/), [Dorset Council Walkabouts](https://www.dorsetcouncil.gov.uk/w/sturminster-newton-walkabouts) and the [parish guide to Dorset walking books](https://www.yeoheadparishcouncil.gov.uk/community/yeohead-castleton-parish-council-15162/footpaths).

The Completed tab groups repeat outings by walk. Completions stay on the device and are included in Settings backups. Share app opens the device share sheet or copies the app address.

## Version 0.13.0

Adds 1,051 out-and-back ideas across 189 Cornish parishes from [Cornwall Council rights-of-way data via rowmaps](https://www.rowmaps.com/datasets/CN/). Each uses one continuous mapped footpath or bridleway and includes the return distance. Contains Cornwall Council and Ordnance Survey data © Crown copyright and database right 2026, licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Settings opens with the update controls. The app verifies release files before switching versions. After changing app assets, run `node scripts/seal-release.cjs` before publishing.

## Version 0.12.0

Adds 413 published Cornish walk guides and updates the location evidence on 39 existing entries. Local guides now includes 462 listings in Cornwall. Walk pages link to the publisher, including the iWalk Cornwall listing for paid GPS guidance.

## Version 0.11.0

Search fields, filters and walk cards adapt to the available phone width. Dialogs respect screen cutouts and the home indicator, and the five-step walkthrough uses a shorter layout in landscape. The App updates card at the top of Settings checks the published version and offers an in-place update. Bookmarks, postcode and photos stay on the same origin. For each release, match the version in package.json and the ramble-version meta tag and change the cache keys on updated assets.

## Version 0.10.0

The search panel opens with nearest location selected. Coffee & other stops can search the entire walk or its middle third. Today’s weather uses the active search area or saved postcode. The most recent photo becomes the device’s walk cover. The five-screen tour covers these controls. This release adds 16 Fal, Roseland, Falmouth and Helford guides, bringing the local collection to 76, including 49 in Cornwall.

## Version 0.9.0

Adds 60 locally documented walks, including 33 in Cornwall. Enable **Local guides** under **More filters** to see the selection for the active postcode or destination. The seven print-guide entries identify the book and show an approximate area. Online entries link to the original walking instructions.

## Version 0.8.1

The maximum walk length is empty by default. Long trails passing through the searched area remain visible, including the 180-mile Tarka Trail around Barnstaple. Length and search radius are independent. Cards identify the full trail distance. Where a mapped long route passes nearby, the detail map links to its nearest route point in Google Maps. It does not promise parking or create an unverified shorter stage. Set an optional upper walk length to narrow the results.

## Version 0.8.0

Adds 21 published walking routes from one to eight miles across coast, beaches, reservoirs, woodland, parkland and hills. Seven previously unlocated walks now appear in nearby search, with more precise starts supplied for additional entries. The catalogue now contains 5,910 published walks and 23,766 Ramble ideas. A 25-mile Barnstaple search with a 1–15 mile walk length returns 63 published walks and 219 ideas.

The selected factual records in `data/published-walks.json` retain original guides and source checks. Their location is a publisher start grid reference where available, or the publisher's approximate getting-here coordinate. No new route lines were copied or inferred. See `data-audit/published-walks.json` and `scripts/import_published_walks.py`. Admission and parking charges can apply. Check the source before travelling.

## Version 0.7.2

The destination search stays empty while the saved postcode supplies nearby results. Enter and search another destination to override the feed temporarily. Clearing the destination restores the saved area. The saved postcode remains in Settings.

## Version 0.7.0

Save a full UK postcode and preferred radius in Settings. The main feed automatically opens nearby, nearest first. Reset returns to the saved area. Search another town, use current location, or choose Explore whole UK for nationwide browsing. The walkthrough explains postcode setup in Settings. It contains no postcode form. Postcode coordinates stay on this device after validation with Postcodes.io. Without an area, the feed prompts for one. No extra catalogue records were added in this release.

## Version 0.6.1

The app starts loading the two catalogue files immediately, and optional web fonts no longer block the page. A timed-out or interrupted weather request gets one retry while the walk remains open. Closing the walk cancels the request. HTTP errors and offline responses still offer manual Refresh.

## Version 0.6.0

The 5,736-row base is unchanged. The additional index in `data/paths/index.json` supplies 153 new named walks, 1,297 additional route maps, nation filters for 819 existing OSM walks and a separate set of suggested walks. 1,071 of the existing entries now have a location for the first time. Route cards show the user's photo first and use a north-up line preview when available.

“Published” includes named routes from publishers and OpenStreetMap. “Ramble ideas” selects suggested walks. Near a location, the distance for each idea is measured to a path junction. Google Maps shows that pin without assuming that a car can stop there. Out-and-back maps mark the turn in gold. Mileage and GPX tracks include the return leg. Every idea supports weather, saved walks, private photos and stop search. If the extra index cannot be loaded, the original directory remains available and saved IDs are retained.

Use `npm test` for data checks and `npm run test:browser` with Playwright, Chromium and a running static server for UI checks. The browser tests read `RAMBLE_URL` and `CHROME_PATH`. See CATALOGUE_SOURCES.md for the build instructions, access caveats, snapshot and audit files.

## Version 0.5.0

Adds 105 source-backed walks: 71 Natural Resources Wales trails, 10 Discover Brightwater walks in County Durham, and 24 newer Adventure On Foot registry entries. 81 additions have actual mapped geometry. Saved IDs from the previous catalogue are retained. See `data-audit/expansion-audit.json` for every inclusion and exclusion.

The five-screen walkthrough opens on first use, supports Back, Next, Skip and keyboard arrows, and can be replayed in Settings. Uncheck “Do not show automatically again” to keep it appearing on future visits.

Open a located walk to see current temperature, feels-like temperature and wind plus seven days of high/low temperature, rain probability, rainfall and wind/gusts, with daylight times. Weather comes from Open-Meteo (CC BY 4.0), at the recorded route point or approximate start area. Forecasts require internet, use Celsius/mm/mph and UK time, cache for 30 minutes, and can be refreshed. Unlocated entries do not borrow the searched town’s weather. Fetches stop when the walk closes. No API key, subscription or background polling.

Reproduce the incremental catalogue update after building the original base:

```
python scripts/expand_catalogue.py --source-dir /tmp/ramble-expansion --download
```

The importer verifies pinned snapshot hashes and can be rerun without duplicating additions. Mutable sources may change; a different hash requires reviewing and pinning the new release. `npm test` includes weather service checks. Browser checks are `node tests/browser.cjs` and `node tests/features-browser.cjs`, with `RAMBLE_URL` set to the served `/RAMBLE/` URL. Playwright and Chromium must be available to run browser checks.
