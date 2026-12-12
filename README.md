# RAMBLE

UK walking discovery, designed for iPhone and hosted at https://tribalspamdex.github.io/RAMBLE/.

## Run

No build step, package installation, paid APIs or application server. Serve the repository with `python3 -m http.server 8080`, or enable GitHub Pages from the main branch / root folder. Run `npm test` for catalogue, filtering, geometry and route-service checks.

## Features

Postcode/place/current-location search; walks from 1 mile with an optional upper limit; scenery, nation, route shape and map filters; saved walks with additive backup import; mapped route lines; route-matched stops; Google Maps links; optional live map features; private device photo attachments.

## Data scope

5,631 distinct source route entries, including published stages; 2,417 source geometries and 3,260 located entries. 362,695 bundled food venues, picnic sites and natural features are **places, not walks**. Coverage is incomplete. Source guides and attribution are retained. Geometry gaps are never joined into invented paths. Nationwide reference entries without reliable coordinates do not appear in nearby search. Tens of thousands of walks remains a future catalogue expansion goal.

See CATALOGUE_SOURCES.md, scripts/POI_DATA.md, data-audit/ and data-licence.txt for source dates, licences and reproduction evidence. The scripts accept explicit paths; downloaded source archives are not committed.

## Photos and saved walks

Photos are compressed on-device and stored in IndexedDB, with a limit of 12 per route and 300 total. They remain private to this browser/device. They are not community uploads or synced across devices. Clearing website data removes them. Bookmarks retain the legacy `amble-uk-saved-v1` storage key for compatibility and can be exported/imported. Bookmark backups do not contain photos. Existing data on the previous Sites origin does not automatically transfer to GitHub Pages; export/import saved walks there to migrate bookmarks.

Every walk has a photo area. Empty cards use an explicit placeholder, never an unrelated photo presented as the actual walk. The hero photograph is credited in the app and assets/image-credit.json.

## Hosting

All app assets use relative paths to work under /RAMBLE/. The web manifest also uses a relative start URL and scope. External geocoding, optional map features and base map tiles require a connection. The GitHub version deliberately has no Sites account API dependency. Photos can be added in a normal supported browser without signing in.
