/* London Tourist Guide — app logic (vanilla JS + Leaflet) */
(() => {
  "use strict";

  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WD_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAY_COLORS = ["#d1453b", "#1f6fd1", "#2e8b57", "#e08a00", "#7b4bc4", "#d63384"];
  const COST = ["Free", "£", "££", "£££"];
  const STORE_KEY = "ltg-answers-v1";
  const byId = Object.fromEntries(PLACES.map((p) => [p.id, p]));

  // ───────────────────────── Questions ─────────────────────────
  const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };

  const QUESTIONS = [
    { key: "days", title: "How many days will you spend in London?", type: "single",
      options: [{ v: 4, l: "4 days", d: "The essentials, well paced" }, { v: 5, l: "5 days", d: "Essentials + a neighbourhood or two" }, { v: 6, l: "6 days", d: "Room for Greenwich, Hampstead or Kew" }] },
    { key: "start", title: "When does your trip start?", sub: "We use it to plan around market days, closing days and seasonal events.", type: "date" },
    { key: "themes", title: "What are you most excited about?", sub: "Pick as many as you like.", type: "multi",
      options: Object.entries(THEMES).map(([v, t]) => ({ v, l: `${t.icon} ${t.label}` })) },
    { key: "pace", title: "What pace suits you?", type: "single",
      options: [{ v: "relaxed", l: "🐢 Relaxed", d: "~6 hours of sightseeing, long lunches" }, { v: "balanced", l: "🚶 Balanced", d: "~8 hours, a good mix" }, { v: "packed", l: "🏃 Packed", d: "~10 hours, see as much as possible" }] },
    { key: "setting", title: "Indoors or outdoors?", sub: "London weather is famously changeable — this just tilts the balance.", type: "single",
      options: [{ v: "indoor", l: "🏛️ Mostly indoors", d: "Museums, galleries, covered markets" }, { v: "mix", l: "⛅ A good mix", d: "Recommended" }, { v: "outdoor", l: "🌳 Mostly outdoors", d: "Parks, walks, street life" }] },
    { key: "budget", title: "What's your budget for attractions?", type: "single",
      options: [{ v: "free", l: "💷 Mostly free", d: "London's best museums are free!" }, { v: "mixed", l: "⚖️ Mixed", d: "A few paid highlights" }, { v: "splurge", l: "💎 Treat myself", d: "Cost is not a concern" }] },
    { key: "evenings", title: "How do you like to spend evenings?", type: "single",
      options: [{ v: "theatre", l: "🎭 Theatre & shows", d: "West End musicals, plays, opera" }, { v: "views", l: "🌆 Views, pubs & night walks", d: "Skyline, riverside, historic pubs" }, { v: "rest", l: "😴 Early nights", d: "Dinner and back to the hotel" }] },
    { key: "company", title: "Who are you travelling with?", type: "single",
      options: [{ v: "solo", l: "🧍 Solo" }, { v: "couple", l: "💑 Partner" }, { v: "friends", l: "👯 Friends" }, { v: "family", l: "👨‍👩‍👧 Family with kids" }] },
    { key: "events", title: "Include seasonal events happening during your trip?", type: "single",
      options: [{ v: "yes", l: "🎉 Yes please", d: "Festivals, Christmas markets, ceremonies…" }, { v: "no", l: "🙅 No thanks", d: "Just the places" }] },
  ];

  const DEFAULTS = { days: 5, start: todayISO(), themes: [], pace: "balanced", setting: "mix", budget: "mixed", evenings: "theatre", company: "couple", events: "yes" };

  let answers = { ...DEFAULTS };
  let step = 0;
  let plan = null;

  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved) answers = { ...DEFAULTS, ...saved };
  } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(answers)); } catch (e) {} };

  // ───────────────────────── Helpers ─────────────────────────
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const km = (a, b) => {
    const R = 6371, r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const fmtTime = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(Math.round(mins % 60)).padStart(2, "0")}`;
  const roundTo = (m, step = 15) => Math.ceil(m / step) * step;
  const parseDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const openOn = (p, wd) => !p.days || p.days.includes(wd);

  function travel(a, b) {
    const d = km(a, b);
    if (d <= 1.8) return { mins: Math.max(5, Math.round((d * 1.3) / 4.5 * 60)), mode: "walk", d };
    return { mins: Math.round(12 + d * 3.5), mode: "transit", d };
  }

  function eventActive(ev, date) {
    if (ev.yearRound) return true;
    const md = (date.getMonth() + 1) * 100 + date.getDate();
    const f = ev.from[0] * 100 + ev.from[1], t = ev.to[0] * 100 + ev.to[1];
    return f <= t ? md >= f && md <= t : md >= f || md <= t;
  }

  // ───────────────────────── Scoring ─────────────────────────
  function scorePlace(p) {
    const themes = answers.themes.length ? answers.themes : Object.keys(THEMES);
    const matches = p.themes.filter((t) => themes.includes(t));
    let s = (p.must ? 4 : 0) + Math.min(matches.length, 3) * 3;
    if (!matches.length && !p.must) s -= 3;
    if (answers.company === "family" && p.family) s += 2;
    if (answers.budget === "free" && p.cost >= 2) s -= p.must ? 2 : 4;
    if (answers.budget === "free" && p.cost === 0) s += 1;
    if (answers.budget === "splurge" && p.cost >= 2) s += 1;
    if (answers.setting === "indoor") s += p.indoor === true ? 2 : p.indoor === false ? -2 : 0;
    if (answers.setting === "outdoor") s += p.indoor === false ? 2 : p.indoor === true ? -1 : 0;
    return { score: s, matches };
  }

  // ───────────────────────── Itinerary engine ─────────────────────────
  const PACE = { relaxed: { hours: 6, start: 10 * 60, maxStops: 5 }, balanced: { hours: 8, start: 9.5 * 60, maxStops: 6 }, packed: { hours: 10, start: 9 * 60, maxStops: 7 } };

  function buildPlan() {
    const nDays = Number(answers.days);
    const start = parseDate(answers.start || todayISO());
    const dates = Array.from({ length: nDays }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });

    const scored = PLACES.map((p) => ({ ...p, ...scorePlace(p) }));
    const sights = scored.filter((p) => p.cat !== "theatre" && p.score > 0);

    // value of a cluster on a given weekday
    const clusterValue = (c, wd) => {
      const ps = sights.filter((p) => p.area === c && openOn(p, wd)).sort((a, b) => b.score - a.score).slice(0, 5);
      let v = ps.reduce((s, p) => s + p.score, 0);
      ps.forEach((p) => { if (p.best === wd) v += 4; });
      return v;
    };
    const baseValue = Object.fromEntries(Object.keys(CLUSTERS).map((c) => [c, Math.max(...[0, 1, 2, 3, 4, 5, 6].map((wd) => clusterValue(c, wd)))]));
    const candidates = Object.keys(CLUSTERS).sort((a, b) => baseValue[b] - baseValue[a]).slice(0, Math.min(nDays + 2, 8));

    // which picked themes each cluster can strongly satisfy (2+ good places)
    const themeHits = Object.fromEntries(Object.keys(CLUSTERS).map((c) => {
      const set = new Set();
      for (const t of answers.themes) if (sights.filter((p) => p.area === c && p.themes.includes(t)).length >= 2) set.add(t);
      return [c, set];
    }));
    // best assignment of clusters to dates (permutations of candidates)
    for (const t of answers.themes) {
      if (candidates.some((c) => themeHits[c].has(t))) continue;
      const c = Object.keys(CLUSTERS).filter((c) => themeHits[c].has(t)).sort((a, b) => baseValue[b] - baseValue[a])[0];
      if (c) candidates.push(c);
    }
    let best = null;
    const wds = dates.map((d) => d.getDay());
    const used = new Set();
    const cur = [];
    (function permute(i, val) {
      if (i === nDays) {
        let bonus = cur[0] === "westminster" ? 3 : 0;
        // reward plans that cover every theme the visitor picked
        for (const t of answers.themes) if (cur.some((c) => themeHits[c].has(t))) bonus += 8;
        if (!best || val + bonus > best.val) best = { val: val + bonus, order: [...cur] };
        return;
      }
      for (const c of candidates) {
        if (used.has(c)) continue;
        used.add(c); cur.push(c);
        permute(i + 1, val + clusterValue(c, wds[i]));
        used.delete(c); cur.pop();
      }
    })(0, 0);

    const pace = PACE[answers.pace];
    const taken = new Set();
    const primaries = new Set(best.order);
    let theatreNights = 0;
    const maxTheatre = Math.ceil(nDays / 2);
    const theatres = scored.filter((p) => p.cat === "theatre").sort((a, b) => b.score - a.score);
    const usedTheatres = new Set();

    const days = best.order.map((cluster, i) => {
      const date = dates[i], wd = date.getDay();
      const budget = pace.hours;
      const pick = [];
      let hours = 0;
      const tryAdd = (pool) => {
        for (const p of pool) {
          if (pick.length >= pace.maxStops) break;
          if (taken.has(p.id) || !openOn(p, wd)) continue;
          if (hours + p.dur > budget + 0.25) continue;
          pick.push(p); taken.add(p.id); hours += p.dur + 0.3;
        }
      };
      const ranked = (c) => sights.filter((p) => p.area === c).sort((a, b) => (b.score + (b.best === wd ? 4 : 0)) - (a.score + (a.best === wd ? 4 : 0)));
      tryAdd(ranked(cluster));
      for (const n of CLUSTERS[cluster].near) {
        if (hours >= budget - 1.25) break;
        tryAdd(ranked(n).filter((p) => !primaries.has(n) || p.score >= 8));
      }

      const ordered = orderStops(pick);
      const timeline = [];
      let t = pace.start;
      let lunchDone = false;
      ordered.forEach((p, idx) => {
        if (idx > 0) {
          const tr = travel(ordered[idx - 1], p);
          timeline.push({ type: "move", text: tr.mode === "walk" ? `Walk ~${tr.mins} min (${tr.d.toFixed(1)} km)` : `Tube / bus ~${tr.mins} min` });
          t += tr.mins;
        }
        if (!lunchDone && t >= 12.5 * 60) {
          t = roundTo(t);
          timeline.push({ type: "lunch", time: t, text: CLUSTERS[p.area].lunch });
          t += answers.pace === "relaxed" ? 75 : 60; lunchDone = true;
        }
        t = roundTo(t);
        timeline.push({ type: "stop", time: t, place: p });
        t += p.dur * 60;
      });
      if (!lunchDone && ordered.length) timeline.splice(Math.min(3, timeline.length), 0, { type: "lunch", time: null, text: CLUSTERS[cluster].lunch });

      // evening
      let evening = null;
      if (answers.evenings === "theatre" && theatreNights < maxTheatre && wd !== 0 && i % 2 === 0) {
        const centre = ordered[ordered.length - 1] || byId.trafalgar;
        const month = date.getMonth() + 1;
        const th = theatres.filter((p) => !usedTheatres.has(p.id) && openOn(p, wd) && (!p.season || (month >= p.season[0] && month <= p.season[1])))
          .sort((a, b) => (b.score - km(centre, b)) - (a.score - km(centre, a)))[0];
        if (th) { usedTheatres.add(th.id); theatreNights++; evening = { type: "theatre", place: th }; }
      }
      if (!evening && answers.evenings !== "rest") evening = { type: "tip", text: CLUSTERS[cluster].evening };
      if (!evening) evening = { type: "tip", text: "Relaxed dinner near your hotel — rest up for tomorrow." };

      const walk = WALKS.find((w) => w.cluster === cluster && (answers.pace !== "packed" || w.themes.some((t) => answers.themes.includes(t))));
      const events = answers.events === "yes" ? EVENTS.filter((e) => eventActive(e, date) && (e.cluster === cluster || !e.yearRound && (e.cluster === null || CLUSTERS[cluster].near.includes(e.cluster)))) : [];

      return { i, date, wd, cluster, stops: ordered, timeline, evening, walk, events, end: t };
    });

    const tripEvents = answers.events === "yes" ? EVENTS.filter((e) => !e.yearRound && dates.some((d) => eventActive(e, d))) : [];
    return { days, scored, tripEvents, dates };
  }

  function orderStops(ps) {
    if (ps.length < 3) return ps;
    let best = null;
    for (const s of ps) {
      const route = [s], rest = ps.filter((p) => p !== s);
      let len = 0;
      while (rest.length) {
        const last = route[route.length - 1];
        rest.sort((a, b) => km(last, a) - km(last, b));
        len += km(last, rest[0]);
        route.push(rest.shift());
      }
      if (!best || len < best.len) best = { len, route };
    }
    // start with an early-opening "must" if it is at either end
    const r = best.route;
    if (r[r.length - 1].must && !r[0].must) r.reverse();
    return r;
  }

  // ───────────────────────── Map ─────────────────────────
  const OFFLINE = !!window.LTG_ARTIFACT;
  const map = L.map("map", { zoomControl: true, maxZoom: 18 }).setView([51.507, -0.13], 12);
  map.getContainer().classList.add(OFFLINE ? "basemap-only" : "with-tiles");

  // built-in base map (always drawn; visible where tiles are unavailable)
  if (typeof BASEMAP !== "undefined") {
    Object.entries(BASEMAP.parks).forEach(([name, ring]) => {
      const poly = L.polygon(ring, { className: "bm-park", weight: 0, interactive: OFFLINE }).addTo(map);
      if (OFFLINE) poly.bindTooltip(name, { sticky: true });
    });
    const river = L.polyline(BASEMAP.thames, { className: "bm-water", interactive: false, lineJoin: "round", lineCap: "round" }).addTo(map);
    const setRiverWidth = () => {
      const z = map.getZoom();
      const mpp = 156543.03 * Math.cos(51.5 * Math.PI / 180) / 2 ** z; // metres per pixel
      river.setStyle({ weight: Math.max(3, 220 / mpp) });
    };
    const setZoomClass = () => map.getContainer().classList.toggle("z-low", map.getZoom() < 13);
    map.on("zoomend", () => { setRiverWidth(); setZoomClass(); }); setRiverWidth(); setZoomClass();
    if (OFFLINE) {
      Object.entries(CLUSTERS).forEach(([k, c]) => {
        const ps = PLACES.filter((p) => p.area === k);
        if (!ps.length) return;
        const lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length, lng = ps.reduce((s, p) => s + p.lng, 0) / ps.length;
        L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "area-label", html: `<span>${c.name.split(/,| &/)[0]}</span>`, iconSize: [120, 16], iconAnchor: [60, -10] }) }).addTo(map);
      });
      map.attributionControl.addAttribution("Schematic base map · use “Open in Google Maps” for street detail");
    }
  }
  if (!OFFLINE) {
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, className: "osm-tiles",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
  }

  const layer = L.layerGroup().addTo(map);
  const markers = {};

  function popupHtml(p) {
    return `<div class="pop"><strong>${esc(p.name)}</strong>
      <div class="pop-meta">${esc(CATEGORIES[p.cat].label)} · ${COST[p.cost]} · ~${p.dur} h${p.days ? ` · ${p.days.length < 7 ? "Open " + p.days.map((d) => WD[d]).join(", ") : ""}` : ""}</div>
      <p>${esc(p.desc)}</p><p class="pop-tip">💡 ${esc(p.tip)}</p>
      <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + " London")}">Open in Google Maps ↗</a></div>`;
  }

  function showPlaces(list, fit = true) {
    layer.clearLayers();
    for (const k in markers) delete markers[k];
    list.forEach((p) => {
      const m = L.circleMarker([p.lat, p.lng], { radius: p.must ? 8 : 6, color: "#fff", weight: 1.5, fillColor: CATEGORIES[p.cat].color, fillOpacity: 0.95 })
        .bindPopup(popupHtml(p)).bindTooltip(p.name);
      m.addTo(layer); markers[p.id] = m;
    });
    if (fit && list.length) map.fitBounds(L.latLngBounds(list.map((p) => [p.lat, p.lng])).pad(0.1));
  }

  function showDay(day) {
    layer.clearLayers();
    for (const k in markers) delete markers[k];
    const color = DAY_COLORS[day.i % DAY_COLORS.length];
    const pts = day.stops.map((p) => [p.lat, p.lng]);
    if (day.walk) L.polyline(day.walk.path, { color, weight: 3, opacity: 0.35, dashArray: "2 8" }).addTo(layer);
    if (pts.length > 1) L.polyline(pts, { color, weight: 4, opacity: 0.8 }).addTo(layer);
    day.stops.forEach((p, n) => {
      const icon = L.divIcon({ className: "num-marker", html: `<span style="background:${color}">${n + 1}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
      markers[p.id] = L.marker([p.lat, p.lng], { icon }).bindPopup(popupHtml(p)).bindTooltip(p.name).addTo(layer);
    });
    if (day.evening.place) {
      const p = day.evening.place;
      const icon = L.divIcon({ className: "num-marker", html: `<span style="background:${CATEGORIES.theatre.color}">🎭</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
      markers[p.id] = L.marker([p.lat, p.lng], { icon }).bindPopup(popupHtml(p)).addTo(layer);
      pts.push([p.lat, p.lng]);
    }
    day.events.forEach((e) => {
      L.marker([e.lat, e.lng], { icon: L.divIcon({ className: "num-marker", html: `<span class="ev">★</span>`, iconSize: [24, 24], iconAnchor: [12, 12] }) })
        .bindPopup(`<strong>${esc(e.name)}</strong><p>${esc(e.desc)}</p>`).addTo(layer);
    });
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.2));
  }

  function showWalk(w) {
    layer.clearLayers();
    L.polyline(w.path, { color: "#2e8b57", weight: 5, opacity: 0.85 }).addTo(layer);
    L.circleMarker(w.path[0], { radius: 7, color: "#fff", fillColor: "#2e8b57", fillOpacity: 1 }).bindTooltip("Start").addTo(layer);
    L.circleMarker(w.path[w.path.length - 1], { radius: 7, color: "#fff", fillColor: "#d1453b", fillOpacity: 1 }).bindTooltip("Finish").addTo(layer);
    PLACES.filter((p) => w.path.some(([la, ln]) => km(p, { lat: la, lng: ln }) < 0.15)).forEach((p) => {
      markers[p.id] = L.circleMarker([p.lat, p.lng], { radius: 6, color: "#fff", weight: 1.5, fillColor: CATEGORIES[p.cat].color, fillOpacity: 0.95 }).bindPopup(popupHtml(p)).addTo(layer);
    });
    map.fitBounds(L.latLngBounds(w.path).pad(0.2));
  }

  function focusPlace(id) {
    const p = byId[id];
    if (!markers[id]) showPlaces([p], false);
    map.flyTo([p.lat, p.lng], 16, { duration: 0.6 });
    setTimeout(() => markers[id] && markers[id].openPopup(), 650);
    if (window.innerWidth < 900) $("#map").scrollIntoView({ behavior: "smooth" });
  }

  // legend
  const legend = L.control({ position: "bottomleft" });
  legend.onAdd = () => {
    const d = L.DomUtil.create("div", "legend");
    d.innerHTML = Object.values(CATEGORIES).map((c) => `<span><i style="background:${c.color}"></i>${c.label}</span>`).join("");
    return d;
  };
  legend.addTo(map);

  // ───────────────────────── Wizard ─────────────────────────
  const panel = $("#panel");
  const KOFI_URL = "https://ko-fi.com/kipergil";
  const kofiBox = () => `
    <aside class="kofi" aria-label="Support this app">
      <svg class="kofi-cup" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M3 8h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8z" fill="currentColor"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 15.2l-2.3-2.1a1.4 1.4 0 0 1 2-2l.3.3.3-.3a1.4 1.4 0 0 1 2 2L10 15.2z" fill="var(--kofi-heart)"/></svg>
      <div class="kofi-text"><b>Enjoying the planner?</b><span>It's free to use. If it helped your trip, you can buy me a coffee.</span></div>
      <a class="kofi-btn" href="${KOFI_URL}" target="_blank" rel="noopener">Support on Ko-fi</a>
    </aside>`;

  function renderWizard() {
    const q = QUESTIONS[step];
    const val = answers[q.key];
    let body = "";
    if (q.type === "date") {
      body = `<input type="date" id="dateInput" class="date" value="${esc(val || todayISO())}">`;
    } else {
      body = `<div class="opts ${q.type === "multi" ? "multi" : ""}">` + q.options.map((o) => {
        const on = q.type === "multi" ? (val || []).includes(o.v) : val === o.v;
        return `<button class="opt ${on ? "on" : ""}" data-v="${esc(o.v)}" aria-pressed="${on}">
          <span class="opt-l">${esc(o.l)}</span>${o.d ? `<span class="opt-d">${esc(o.d)}</span>` : ""}</button>`;
      }).join("") + `</div>`;
    }
    const canNext = q.type !== "multi" || (val && val.length);
    panel.innerHTML = `
      <div class="wizard">
        <div class="progress"><div style="width:${((step + 1) / QUESTIONS.length) * 100}%"></div></div>
        <p class="stepno">Question ${step + 1} of ${QUESTIONS.length}</p>
        <h2>${esc(q.title)}</h2>${q.sub ? `<p class="sub">${esc(q.sub)}</p>` : ""}
        ${body}
        <div class="nav">
          <button class="btn ghost" id="back" ${step === 0 ? "disabled" : ""}>Back</button>
          <button class="btn primary" id="next" ${canNext ? "" : "disabled"}>${step === QUESTIONS.length - 1 ? "Build my guide ✨" : "Next"}</button>
        </div>
      </div>${kofiBox()}`;

    panel.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
      const raw = b.dataset.v;
      const opt = q.options.find((o) => String(o.v) === raw);
      if (q.type === "multi") {
        const set = new Set(answers[q.key] || []);
        set.has(opt.v) ? set.delete(opt.v) : set.add(opt.v);
        answers[q.key] = [...set];
        renderWizard();
      } else {
        answers[q.key] = opt.v;
        save();
        next();
      }
    }));
    const di = $("#dateInput");
    if (di) di.addEventListener("change", () => { answers.start = di.value || todayISO(); });
    $("#back").addEventListener("click", () => { step = Math.max(0, step - 1); renderWizard(); });
    $("#next").addEventListener("click", next);
  }

  function next() {
    const di = $("#dateInput");
    if (di) answers.start = di.value || todayISO();
    save();
    if (step < QUESTIONS.length - 1) { step++; renderWizard(); }
    else { plan = buildPlan(); renderResults("itinerary"); }
  }

  // ───────────────────────── Results ─────────────────────────
  let exploreCat = "all";
  let exploreAll = false;

  function summaryChips() {
    const th = answers.themes.map((t) => THEMES[t].icon + " " + THEMES[t].label).join(" · ");
    const d = parseDate(answers.start);
    return `${answers.days} days from ${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} · ${answers.pace} pace<br><span class="muted">${esc(th)}</span>`;
  }

  function renderResults(tab) {
    panel.innerHTML = `
      <div class="results">
        <div class="res-head">
          <div><h2>Your London guide</h2><p class="summary">${summaryChips()}</p></div>
          <div class="res-actions">
            <button class="btn ghost small" id="edit">Edit answers</button>
            ${window.LTG_ARTIFACT ? "" : '<button class="btn ghost small" id="print">Print</button>'}
          </div>
        </div>
        <nav class="tabs" role="tablist">
          ${["itinerary", "explore", "walks", "events"].map((t) => `<button role="tab" class="tab ${t === tab ? "on" : ""}" data-t="${t}" aria-selected="${t === tab}">${{ itinerary: "Itinerary", explore: "Explore", walks: "Walks", events: "Events" }[t]}</button>`).join("")}
        </nav>
        <div id="tabBody"></div>
      </div>${kofiBox()}`;
    panel.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => renderResults(b.dataset.t)));
    $("#edit").addEventListener("click", () => { step = 0; renderWizard(); showPlaces(PLACES); });
    if ($("#print")) $("#print").addEventListener("click", () => { if (tab !== "itinerary") renderResults("itinerary"); setTimeout(() => window.print(), 100); });
    ({ itinerary: renderItinerary, explore: renderExplore, walks: renderWalks, events: renderEvents })[tab]();
  }

  function whyLine(p) {
    if (!p.matches || !p.matches.length) return p.must ? "Iconic must-see" : "";
    return (p.must ? "Must-see · " : "") + p.matches.map((t) => THEMES[t].label).join(", ");
  }

  function renderItinerary() {
    const body = $("#tabBody");
    body.innerHTML = plan.days.map((day) => {
      const color = DAY_COLORS[day.i % DAY_COLORS.length];
      const dateStr = day.date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
      const tl = day.timeline.map((e) => {
        if (e.type === "move") return `<li class="move">${esc(e.text)}</li>`;
        if (e.type === "lunch") return `<li class="lunch"><span class="time">${e.time ? fmtTime(e.time) : ""}</span><span>🍽️ <b>Lunch</b> — ${esc(e.text)}</span></li>`;
        const p = e.place;
        return `<li class="stop"><span class="time">${fmtTime(e.time)}</span>
          <button class="stop-btn" data-id="${p.id}"><span class="dot" style="background:${CATEGORIES[p.cat].color}"></span>
          <span class="stop-main"><span><b>${esc(p.name)}</b> <span class="muted small">· ~${p.dur} h · ${COST[p.cost]}</span></span>
          <span class="why">${esc(whyLine(p))}</span><span class="tip">💡 ${esc(p.tip)}</span></span></button></li>`;
      }).join("");
      const ev = day.evening.type === "theatre"
        ? `🎭 <b>Evening show:</b> <button class="linkish" data-id="${day.evening.place.id}">${esc(day.evening.place.name)}</button> — ${esc(day.evening.place.desc)} <span class="muted">${esc(day.evening.place.tip)}</span>`
        : `🌙 <b>Evening:</b> ${esc(day.evening.text)}`;
      return `<article class="day" style="--day:${color}">
        <header><div><span class="daynum">Day ${day.i + 1}</span><h3>${esc(CLUSTERS[day.cluster].name)}</h3><p class="muted">${esc(dateStr)}</p></div>
          <button class="btn small" data-day="${day.i}">Show on map</button></header>
        ${day.events.length ? `<div class="evchips">${day.events.map((e) => `<span class="evchip">★ ${esc(e.name)}</span>`).join("")}</div>` : ""}
        <ol class="timeline">${tl}</ol>
        <p class="evening">${ev}</p>
        ${day.walk ? `<p class="walknote">🚶 <b>Walk it:</b> <button class="linkish" data-walk="${day.walk.id}">${esc(day.walk.name)}</button> (${day.walk.km} km) links several of today's stops.</p>` : ""}
      </article>`;
    }).join("") + `<p class="disclaimer">Times are estimates. Opening hours, prices and event dates change — always check official websites and pre-book timed tickets for big attractions. Get around with contactless/Oyster; a daily fare cap applies.</p>`;

    body.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => { showDay(plan.days[+b.dataset.day]); if (window.innerWidth < 900) $("#map").scrollIntoView({ behavior: "smooth" }); }));
    bindFocus(body);
    body.querySelectorAll("[data-walk]").forEach((b) => b.addEventListener("click", () => showWalk(WALKS.find((w) => w.id === b.dataset.walk))));
    if (plan.days[0]) showDay(plan.days[0]);
  }

  function bindFocus(root) {
    root.querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", () => focusPlace(b.dataset.id)));
  }

  function renderExplore() {
    const body = $("#tabBody");
    const list = plan.scored.filter((p) => exploreCat === "all" || p.cat === exploreCat).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const LIMIT = 10;
    const shown = exploreAll ? list : list.slice(0, LIMIT);
    body.innerHTML = `
      <div class="chips">
        <button class="chip ${exploreCat === "all" ? "on" : ""}" data-c="all">All (${PLACES.length})</button>
        ${Object.entries(CATEGORIES).map(([k, c]) => `<button class="chip ${exploreCat === k ? "on" : ""}" data-c="${k}"><i style="background:${c.color}"></i>${c.label}</button>`).join("")}
      </div>
      <p class="muted small">Sorted by how well each place matches your answers.</p>
      <ul class="plist">${shown.map((p) => `
        <li><button class="pitem" data-id="${p.id}"><span class="dot" style="background:${CATEGORIES[p.cat].color}"></span>
          <span><span><b>${esc(p.name)}</b>${p.must ? ' <span class="badge">Must-see</span>' : ""}</span>
          <span class="muted small">${esc(CLUSTERS[p.area].name)} · ${COST[p.cost]} · ${p.indoor === true ? "Indoor" : p.indoor === false ? "Outdoor" : "In & out"}</span>
          <span class="desc">${esc(p.desc)}</span></span></button></li>`).join("")}
      </ul>
      ${list.length > LIMIT ? `<button class="btn ghost small" id="more">${exploreAll ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}`;
    body.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { exploreCat = b.dataset.c; exploreAll = false; renderExplore(); }));
    const more = $("#more");
    if (more) more.addEventListener("click", () => { exploreAll = !exploreAll; renderExplore(); });
    bindFocus(body);
    showPlaces(list);
  }

  function renderWalks() {
    const body = $("#tabBody");
    const ranked = [...WALKS].sort((a, b) => b.themes.filter((t) => answers.themes.includes(t)).length - a.themes.filter((t) => answers.themes.includes(t)).length);
    body.innerHTML = `<ul class="plist">${ranked.map((w) => `
      <li><button class="pitem" data-walk="${w.id}"><span class="dot" style="background:#2e8b57"></span>
        <span><b>${esc(w.name)}</b><span class="muted small">${w.km} km · ${esc(w.time)} · ${esc(CLUSTERS[w.cluster].name)}</span>
        <span class="desc">${esc(w.desc)}</span>
        <span class="small muted">${w.themes.map((t) => THEMES[t].icon + " " + THEMES[t].label).join(" · ")}</span></span></button></li>`).join("")}</ul>`;
    body.querySelectorAll("[data-walk]").forEach((b) => b.addEventListener("click", () => { showWalk(WALKS.find((w) => w.id === b.dataset.walk)); if (window.innerWidth < 900) $("#map").scrollIntoView({ behavior: "smooth" }); }));
    showWalk(ranked[0]);
  }

  function renderEvents() {
    const body = $("#tabBody");
    const md = (a) => new Date(2000, a[0] - 1, a[1]).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    const during = plan.tripEvents;
    const others = EVENTS.filter((e) => !e.yearRound && !during.includes(e));
    const item = (e) => `<li><div class="pitem static"><span class="dot" style="background:#e08a00"></span><span><b>${esc(e.name)}</b>
      <span class="muted small">${md(e.from)} – ${md(e.to)}</span><span class="desc">${esc(e.desc)}</span></span></div></li>`;
    body.innerHTML = `
      <h4>During your trip</h4>
      ${during.length ? `<ul class="plist">${during.map(item).join("")}</ul>` : `<p class="muted">No major seasonal events match your dates — but the Changing of the Guard runs year-round.</p>`}
      <details><summary>The rest of the year (${others.length})</summary><ul class="plist">${others.map(item).join("")}</ul></details>
      <p class="disclaimer">Event windows are typical dates and shift each year — check before you go.</p>`;
    layer.clearLayers();
    const pts = during.map((e) => [e.lat, e.lng]);
    during.forEach((e) => L.marker([e.lat, e.lng], { icon: L.divIcon({ className: "num-marker", html: `<span class="ev">★</span>`, iconSize: [24, 24], iconAnchor: [12, 12] }) }).bindPopup(`<strong>${esc(e.name)}</strong><p>${esc(e.desc)}</p>`).addTo(layer));
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.3));
  }

  // ───────────────────────── Boot ─────────────────────────
  showPlaces(PLACES);
  renderWizard();
  window.__ltg = { buildPlan: () => buildPlan(), setAnswers: (a) => { answers = { ...DEFAULTS, ...a }; } };
})();
