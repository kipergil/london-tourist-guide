# London Trip Planner

A personalised, thematic London guide for first-time visitors staying **1 to 30 days**.
Live at **https://london-tourist-guide.vercel.app**

Answer 9 quick questions in a step-by-step wizard and get:

- **Day by day**: one neighbourhood per day, stops ordered by the shortest walking route, with times, lunch, an evening plan (a West End show or a night walk), seasonal events on that date, and walking directions for each stop.
- **Explore**: 90 hand-picked places (landmarks, museums, parks, viewpoints, architecture, shopping, vintage, food markets, theatres), sorted by how well each matches your answers.
- **Walks**: 9 classic walking routes drawn on the map.
- **Events**: seasonal events during your dates.
- **Long stays**: from 7 days, day trips out of London (Windsor, Hampton Court, Oxford, Cambridge, Bath, Brighton, Canterbury, Stonehenge) are spread through the stay. From 12 days there's a free day each week, and once every place has been seen, the remaining days become free days with ideas.

New here? Read the **[how-to-use guide](HOW-TO-USE.md)**. It's also in the app under the **Guide** tab.

### Places to stay (separate module)

A second wizard (the **Stays** tab) finds good-value accommodation in **zones 1–6**:

- Asks about dates, guests, type of place (hotel, aparthotel, hostel private room, pub with rooms, Airbnb), budget per night (up to £100 / £150 / £200), area (zone 1, zones 1–2, zones 2–3, zones 1–6), a nearby airport or station, and must-haves (breakfast, kitchen, family rooms, step-free, close to a station).
- Shows a ranked shortlist (10 at a time, at most 3 of one brand) with zone, nearest station and walk time, typical price range, features, and links to check live prices and the official site. Results are on their own map.
- **Save and share searches**: save a stay search (it shows in the Saved tab next to trip plans) or share it by link, WhatsApp, email or as text. Share links carry only the answers (`#stay&ci=…&n=…&g=…`), and the shortlist is rebuilt when a friend opens it.
- **Airbnb**: Airbnb has no public listings API, so the app suggests proven neighbourhoods and opens Airbnb with the dates, guests and price cap already set.
- **The pool** (`data/stays.json`) holds only approved good-value brands from `tools/stay-brands.json`, with no luxury hotels and no unreliable budget chains. It's rebuilt from OpenStreetMap and TfL open data by `tools/update-stays.mjs`, which runs **monthly** in GitHub Actions (`.github/workflows/update-stays.yml`, 1st of each month, or "Run workflow" by hand). The commit to `main` makes Vercel redeploy.

### Features

- **Saved trips**: save any plan in the browser, start a new plan with different choices, and switch between them. Plans are stored in `localStorage` on the device.
- **Print**: a paper layout of the whole trip (cover page, day overview, QR code to the plan) or one day, with a checklist, a sketch map and a QR code for each day's walking route. Ctrl+P on a plan prints the same layout.
- **Share with friends**: share a plan by the system share menu, link, WhatsApp, email or as text. The link carries only the answers (`#plan&d=5&s=2026-12-04&t=art,royal&…`), and the plan is rebuilt from them when a friend opens it.
- **Detailed map**: [OpenFreeMap](https://openfreemap.org) vector maps with roads, parks, the Thames and stations. The layers button switches between *detailed* and *simple*, and dark mode gets a dark map.
- **Your location on demand**: the target button shows and follows your position, with the distance to the nearest stop of the selected day.
- **Works offline**: a service worker caches the app. **Save map offline** downloads the map around your plan, and every map area you view is cached too.
- **Installable** (PWA) and phone-first: on phones a bottom tab bar (Plan, Stays, Saved, Guide) moves between sections, and plans show as full-screen List and Map views.

## Run it

No build step, but use a local server (the service worker needs `http://`):

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Files

| File | What it is |
|---|---|
| `PROMPT.md` | The generic, reusable prompt for generating this kind of app for any city |
| `index.html` | Page shell |
| `js/data.js` | Curated places, neighbourhoods, walking routes, events |
| `js/engine.js` | Scoring and itinerary planner (no DOM), for stays of 1–30 days |
| `js/app.js` | Wizard, saved trips, results, map, location, offline download |
| `js/stays.js`, `js/stays-data.js` | Places-to-stay module and its curated Airbnb neighbourhoods and travel hubs |
| `data/stays.json` | Accommodation pool, refreshed monthly by `tools/update-stays.mjs` |
| `tools/stay-brands.json` | Approved brands with tier, typical price range and features |
| `js/basemap.js` | Simplified base map (the Thames and parks) for the shareable single-file build |
| `css/styles.css` | Styles (light/dark, phone layout, print) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and install |
| `vendor/` | Leaflet 1.9.4, MapLibre GL 5.6.0, maplibre-gl-leaflet 0.1.2 and qrcode-generator 1.4.4, served locally so they work offline (licences included) |

## How the itinerary is built

1. Each place is scored on whether it's a must-see, how many of your themes it matches, family-friendliness, budget, and indoor vs outdoor preference.
2. Each neighbourhood is scored by its 5 best places. The planner tries every way of assigning neighbourhoods to your dates, skipping places closed on that weekday. It favours plans that cover all your themes and that hit special days, such as Portobello on Saturday or Columbia Road on Sunday.
3. For 1–6 days the planner tries every ordering of the best neighbourhoods. For 7–30 days it plans one day at a time and lets a neighbourhood come back for places not yet seen, so long stays don't repeat anything.
4. Each day is filled up to your pace's hour budget, topped up from neighbouring areas, and ordered by shortest route.

## Shareable single-file version

https://claude.ai/artifact/CZuWXKCAtpmNXRaHj3x4aQ is built with:

```bash
python3 tools/build-artifact.py > dist/london-trip-planner.html
```

The artifact viewer blocks external map tiles, location and service workers, so that build uses the simplified base map and links to the full site.

> Opening hours, prices and event dates change every year. Check official sites and pre-book timed tickets for big attractions.
