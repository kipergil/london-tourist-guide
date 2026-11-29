# London Trip Planner

A personalised, thematic London guide for first-time visitors staying **4–6 days**.
Answer 9 quick questions and get:

- **Itinerary**: one neighbourhood per day, stops ordered by the shortest walking route, with times, a lunch break, an evening plan (a West End show or a night walk) and the seasonal events happening that day.
- **Explore**: 90 curated places (landmarks, museums, parks, viewpoints, architecture, shopping, vintage, food markets, theatres), sorted by how well each matches your answers.
- **Walks**: 9 classic walking routes drawn on the map.
- **Events**: seasonal events during your dates (Christmas markets, Trooping the Colour, the Proms, Notting Hill Carnival…).

## Run it

No build step. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Files

| File | What it is |
|---|---|
| `PROMPT.md` | **The generic, reusable prompt** for generating this kind of app for any city |
| `index.html` | Page shell (Leaflet + OpenStreetMap tiles) |
| `js/data.js` | Curated places, area clusters, walking routes, events |
| `js/app.js` | Questionnaire, scoring, itinerary engine, map & UI |
| `css/styles.css` | Styles (light/dark, mobile, print) |

## How the itinerary is built

1. Each place is scored on whether it's a must-see, how many of your themes it matches, family-friendliness, budget, and indoor vs outdoor preference.
2. Each neighbourhood is scored by its 5 best places. The planner tries every way of assigning neighbourhoods to your dates, skipping places closed on that weekday. It favours plans that cover all your themes and that hit special days, such as Portobello on Saturday or Columbia Road on Sunday.
3. Each day is filled up to your pace's hour budget, topped up from neighbouring areas, and ordered by shortest route.

> Opening hours, prices and event dates change every year. Check official sites and pre-book timed tickets for big attractions.

## Shareable version

A published version is at https://claude.ai/artifact/CZuWXKCAtpmNXRaHj3x4aQ.
It is built into one self-contained file with:

```bash
python3 tools/build-artifact.py > dist/london-trip-planner.html
```

The artifact viewer blocks external map tiles, so that build uses the built-in base map in `js/basemap.js` (the Thames, the parks and the neighbourhood names) instead of OpenStreetMap tiles.
