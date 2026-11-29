# Generic Prompt — Thematic City Guide & Itinerary App

Copy the prompt below into any capable LLM / coding assistant. Replace the
`{{PLACEHOLDERS}}` (city, trip length, etc.). The London app in this repo was
built from this exact prompt with `{{CITY}} = London` and `{{MIN_DAYS}}–{{MAX_DAYS}} = 1–30`.

---

## The prompt

> You are a senior front-end developer **and** an experienced local travel
> curator for **{{CITY}}**. Build a simple, self-contained web application
> (plain HTML + CSS + vanilla JavaScript, no build step, Leaflet for the map,
> free OpenStreetMap/CARTO tiles) that acts as a **personalised, thematic
> tourist guide for a first-time visitor staying {{MIN_DAYS}}–{{MAX_DAYS}} days**.
>
> ### 1. Onboarding questionnaire (step-by-step wizard, one question per screen)
> Ask short, friendly questions with clickable option cards. Every answer must
> change the result. Ask about:
> 1. **Trip length** – {{MIN_DAYS}} … {{MAX_DAYS}} days.
> 2. **Start date** – used to work out weekdays (markets / closing days) and the
>    month (seasonal events).
> 3. **Themes** (multi-select, at least one): History & Royalty, Art & Museums,
>    Architecture, Parks & Nature, Shopping, Vintage & Antiques, Theatre & Shows,
>    Views & Photo spots, Food & Markets, Hidden Gems.
> 4. **Pace** – relaxed (~6 h/day), balanced (~8 h), packed (~10 h).
> 5. **Indoor vs outdoor** – indoor-leaning / mix / outdoor-leaning.
> 6. **Budget** – mostly free / mixed / treat myself.
> 7. **Evenings** – theatre & shows, views/pubs/night walks, or early nights.
> 8. **Travelling with** – solo, couple, friends, family with kids.
> 9. **Seasonal events** – include events happening during my dates? yes/no.
>
> Save answers in localStorage (wrapped in try/catch) and allow "Edit answers".
>
> ### 2. Curated dataset (embedded JS file, no API keys)
> Research and hand-curate **70–90 high-quality places** – broad coverage but
> never a dump of everything. Each record:
> `id, name, cat, area, lat, lng, indoor (true|false|"mix"), dur (hours),
> cost (0 free, 1 £, 2 ££, 3 £££), must (bool), themes[], family (bool),
> days[] (weekdays open, 0 = Sunday; omit if daily), best (e.g. "Sat"),
> desc (1 sentence), tip (1 practical sentence)`.
>
> Categories to cover (each with 6–12 entries): **iconic landmarks, museums &
> galleries, parks & gardens, viewpoints, architecture highlights, popular
> shopping streets & department stores, vintage / antique shopping, food
> markets, theatres & performance venues**. Mix indoor and outdoor, free and
> paid, famous and lesser-known.
>
> Also include:
> - **8 classic walking routes** (name, cluster, distance km, duration, theme
>   tags, ordered waypoint coordinates, short description) drawn as polylines.
> - **Seasonal events calendar** (name, recurring date window by month/day,
>   location, coords, description, "dates vary – check" note).
> - **Area clusters** (neighbourhoods that make one sensible day), each with a
>   lunch tip, an evening tip and a list of neighbouring clusters.
>
> ### 3. Itinerary engine (deterministic, explainable)
> 1. Score each place: must-see bonus + theme matches + family bonus; penalties
>    for budget mismatch and indoor/outdoor mismatch.
> 2. Score each area cluster by the sum of its top 5 place scores.
> 3. Pick the best clusters for N days and assign them to dates by trying all
>    permutations: drop places closed that weekday, add bonuses for "best day"
>    events (e.g. Saturday market, Sunday flower market); prefer the most iconic
>    area on day 1.
> 4. Fill each day up to the pace's hour budget from the main cluster, then top
>    up from neighbouring clusters.
> 5. Order stops with a nearest-neighbour route (try every start, keep the
>    shortest); compute times with walking (≈4.5 km/h) or transit estimates,
>    insert a lunch break and an evening slot (theatre on non-Sundays if chosen,
>    otherwise the cluster's evening tip).
> 6. Attach the matching walking route and any events active on that date.
> 7. Show a one-line "why" for each stop (which of your themes it matches).
>
> ### 4. UI
> - Two-pane layout: left = wizard / results, right = interactive map; stacks on
>   mobile (map on top, 16 px gutters, no horizontal scroll).
> - Result tabs: **Itinerary** (day cards with timeline, per-day "show on map"),
>   **Explore** (category chips, sorted by personal score, show top 8 then
>   "show all"), **Walks**, **Events**.
> - Map: colour-coded markers per category with a legend, numbered markers and
>   polyline for the selected day, popups with desc/tip/cost/duration.
> - Clicking any list item flies the map to it.
> - Print-friendly itinerary, light & dark theme via `prefers-color-scheme`.
> - Keep it uncluttered: max 4–7 stops per day, short copy, clear hierarchy.
>
> ### 5. Deliverables
> `index.html`, `css/styles.css`, `js/data.js`, `js/app.js`, `README.md`
> (how to run: open `index.html` or `python3 -m http.server`). Add a disclaimer
> that opening hours, prices and event dates change and must be verified.

---

## Tips for fine-tuning

- **Different city?** Change `{{CITY}}`, adjust themes (e.g. "Beaches",
  "Nightlife") and the walking-route count.
- **Longer trips?** Add a "day trips" category (e.g. Oxford, Bath, Windsor) and
  allow the engine to give one whole day to a day trip if days ≥ 6.
- **Live data?** Swap the embedded dataset for an API (Google Places,
  Foursquare, an events feed) while keeping the same record schema.
