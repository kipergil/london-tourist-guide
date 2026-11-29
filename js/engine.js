/* London Trip Planner — itinerary engine (pure functions, no DOM).
 * Short stays (1–6 days): every ordering of the best neighbourhoods is tried.
 * Longer stays (7–30 days): days are planned one at a time, neighbourhoods can be
 * revisited for places not yet seen, day trips are spread through the stay, and
 * any days left once everything is seen become free days with ideas. */
const Engine = (() => {
  "use strict";
  const ALL = PLACES.concat(DAY_TRIPS);
  const byId = Object.fromEntries(ALL.map((p) => [p.id, p]));
  const MIN_DAYS = 1, MAX_DAYS = 30;
  const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  let answers = {};

  // ───────────── helpers ─────────────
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
  const clampDays = (n) => Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(Number(n) || 5)));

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

  // ───────────── scoring ─────────────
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

  // how many day trips a stay gets: none up to 6 days, then about one per 5 days
  const tripCount = (n) => (n < 7 ? 0 : Math.min(DAY_TRIPS.length, Math.floor(n / 5)));

  const PACE = {
    relaxed: { hours: 6, start: 10 * 60, maxStops: 5 },
    balanced: { hours: 8, start: 9.5 * 60, maxStops: 6 },
    packed: { hours: 10, start: 9 * 60, maxStops: 7 },
  };

  function buildPlanFor() {
    const nDays = clampDays(answers.days);
    const start = parseDate(answers.start || todayISO());
    const dates = Array.from({ length: nDays }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
    const wds = dates.map((d) => d.getDay());
    const pace = PACE[answers.pace] || PACE.balanced;

    const scored = ALL.map((p) => ({ ...p, ...scorePlace(p) }));
    const cityAll = scored.filter((p) => p.cat !== "theatre" && p.cat !== "daytrip");
    const liked = cityAll.filter((p) => p.score > 0);
    const clusters = Object.keys(CLUSTERS);
    const taken = new Set();

    // which picked themes a neighbourhood can strongly satisfy (2+ good places)
    const themeHits = Object.fromEntries(clusters.map((c) => {
      const set = new Set();
      for (const t of answers.themes) if (liked.filter((p) => p.area === c && p.themes.includes(t)).length >= 2) set.add(t);
      return [c, set];
    }));

    // value of a neighbourhood on a weekday, counting only places not yet planned
    const clusterValue = (c, wd, pool = liked) => {
      const ps = pool.filter((p) => p.area === c && !taken.has(p.id) && openOn(p, wd)).sort((a, b) => b.score - a.score).slice(0, 5);
      let v = ps.reduce((s, p) => s + Math.max(p.score, 1), 0);
      ps.forEach((p) => { if (p.best === wd) v += 4; });
      return { v, n: ps.length, hours: ps.reduce((s, p) => s + p.dur, 0) };
    };

    // ── day trips: best matches, spread evenly, never on day 1 or the last day
    const nTrips = tripCount(nDays);
    const trips = scored.filter((p) => p.cat === "daytrip").sort((a, b) => b.score - a.score).slice(0, nTrips);
    const tripSlots = new Map();
    trips.forEach((t, k) => {
      let i = Math.round(((k + 1) * nDays) / (nTrips + 1));
      i = Math.min(Math.max(i, 1), nDays - 2);
      // nudge to a day the place is open, avoiding clashes
      for (let shift = 0; shift < 4; shift++) {
        for (const j of [i + shift, i - shift]) {
          if (j >= 1 && j <= nDays - 2 && !tripSlots.has(j) && openOn(t, wds[j])) { tripSlots.set(j, t); return; }
        }
      }
    });

    // ── short stays: try every ordering of the best neighbourhoods
    let fixedOrder = null;
    if (nDays <= 6) {
      const memo = {};
      const val = (c, wd) => (memo[c + wd] ??= clusterValue(c, wd).v);
      const base = Object.fromEntries(clusters.map((c) => [c, Math.max(...[0, 1, 2, 3, 4, 5, 6].map((wd) => val(c, wd)))]));
      const candidates = clusters.slice().sort((a, b) => base[b] - base[a]).slice(0, Math.min(nDays + 2, 8));
      for (const t of answers.themes) {
        if (candidates.some((c) => themeHits[c].has(t))) continue;
        const c = clusters.filter((c) => themeHits[c].has(t)).sort((a, b) => base[b] - base[a])[0];
        if (c && candidates.length < 10) candidates.push(c);
      }
      let best = null;
      const used = new Set(), cur = [];
      (function permute(i, v) {
        if (i === nDays) {
          let bonus = cur[0] === "westminster" ? 3 : 0;
          for (const t of answers.themes) if (cur.some((c) => themeHits[c].has(t))) bonus += 8;
          if (!best || v + bonus > best.val) best = { val: v + bonus, order: [...cur] };
          return;
        }
        for (const c of candidates) {
          if (used.has(c)) continue;
          used.add(c); cur.push(c);
          permute(i + 1, v + val(c, wds[i]));
          used.delete(c); cur.pop();
        }
      })(0, 0);
      fixedOrder = best.order;
    }

    // ── long stays: choose each day's neighbourhood greedily
    const covered = new Set();
    const visits = {};
    const pickCluster = (i, prev) => {
      const wd = wds[i];
      for (const pool of [liked, cityAll]) {
        let best = null;
        for (const c of clusters) {
          const { v, n, hours } = clusterValue(c, wd, pool);
          if (n < 2 && hours < 2.5) continue;
          let s = v;
          for (const t of themeHits[c]) if (!covered.has(t)) s += 6;
          if (c === prev) s -= 12;
          s -= (visits[c] || 0) * 4;
          if (i === 0 && c === "westminster") s += 8;
          if (!best || s > best.s) best = { c, s, pool };
        }
        if (best) return best;
      }
      return null;
    };

    let theatreNights = 0;
    const maxTheatre = Math.ceil(nDays / 2);
    const theatres = scored.filter((p) => p.cat === "theatre").sort((a, b) => b.score - a.score);
    const usedTheatres = new Set(), usedWalks = new Set();

    const eveningFor = (i, date, wd, near, fallback) => {
      if (answers.evenings === "theatre" && theatreNights < maxTheatre && wd !== 0 && i % 2 === 0) {
        const month = date.getMonth() + 1;
        const th = theatres.filter((p) => !usedTheatres.has(p.id) && openOn(p, wd) && (!p.season || (month >= p.season[0] && month <= p.season[1])))
          .sort((a, b) => (b.score - km(near, b)) - (a.score - km(near, a)))[0];
        if (th) { usedTheatres.add(th.id); theatreNights++; return { type: "theatre", place: th }; }
      }
      if (answers.evenings !== "rest" && fallback) return { type: "tip", text: fallback };
      return { type: "tip", text: "A relaxed dinner near your hotel, then rest up for tomorrow." };
    };
    const eventsFor = (date, cluster) => answers.events === "yes"
      ? EVENTS.filter((e) => eventActive(e, date) && (e.cluster === cluster || (!e.yearRound && (e.cluster === null || (cluster && CLUSTERS[cluster].near.includes(e.cluster))))))
      : [];

    function cityDay(i, cluster, pool) {
      const date = dates[i], wd = wds[i];
      const pick = [];
      let hours = 0;
      const tryAdd = (list) => {
        for (const p of list) {
          if (pick.length >= pace.maxStops) break;
          if (taken.has(p.id) || !openOn(p, wd)) continue;
          if (hours + p.dur > pace.hours + 0.25) continue;
          pick.push(p); taken.add(p.id); hours += p.dur + 0.3;
        }
      };
      const ranked = (c, src) => src.filter((p) => p.area === c).sort((a, b) => (b.score + (b.best === wd ? 4 : 0)) - (a.score + (a.best === wd ? 4 : 0)));
      tryAdd(ranked(cluster, pool));
      for (const n of CLUSTERS[cluster].near) {
        if (hours >= pace.hours - 1.25) break;
        tryAdd(ranked(n, pool).filter((p) => p.score >= 6 || nDays > 6));
      }
      visits[cluster] = (visits[cluster] || 0) + 1;
      themeHits[cluster].forEach((t) => covered.add(t));

      const ordered = orderStops(pick);
      const timeline = [];
      let t = pace.start, lunchDone = false;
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

      const centre = ordered[ordered.length - 1] || byId.trafalgar;
      const evening = eveningFor(i, date, wd, centre, CLUSTERS[cluster].evening);
      const walk = WALKS.find((w) => w.cluster === cluster && !usedWalks.has(w.id) && (answers.pace !== "packed" || w.themes.some((x) => answers.themes.includes(x))));
      if (walk) usedWalks.add(walk.id);
      return { i, date, wd, kind: "city", cluster, title: CLUSTERS[cluster].name, stops: ordered, timeline, evening, walk, events: eventsFor(date, cluster) };
    }

    function tripDay(i, trip) {
      const date = dates[i], wd = wds[i];
      const leave = 8.5 * 60;
      const arrive = roundTo(leave + trip.travel + 20);
      const lunch = roundTo(arrive + Math.min(trip.dur, 3) * 60);
      const back = roundTo(arrive + trip.dur * 60 + 60);
      const timeline = [
        { type: "move", text: `Leave around ${fmtTime(leave)} from ${trip.from}, about ${trip.travel} min` },
        { type: "stop", time: arrive, place: trip },
        { type: "lunch", time: lunch, text: trip.lunch },
        { type: "move", text: `Head back to London around ${fmtTime(back)}` },
      ];
      return { i, date, wd, kind: "trip", cluster: null, title: `Day trip: ${trip.name}`, stops: [trip], timeline,
        evening: { type: "tip", text: "Back in London in the early evening. Keep dinner simple near your hotel." }, walk: null, events: [] };
    }

    function freeDay(i) {
      const date = dates[i], wd = wds[i];
      const ideas = [];
      const markets = { 0: "Columbia Road Flower Market and Brick Lane's Sunday Upmarket", 4: "antiques day at Old Spitalfields Market", 5: "vintage clothes at Portobello Road", 6: "antiques at Portobello Road and the Saturday food stalls at Borough Market" };
      if (markets[wd]) ideas.push(`Go back for ${markets[wd]}.`);
      const walk = WALKS.find((w) => !usedWalks.has(w.id));
      if (walk) { ideas.push(`Do the ${walk.name} walk (${walk.km} km).`); usedWalks.add(walk.id); }
      ideas.push("Revisit a favourite museum: the big ones are free and too large to see in one go.");
      ideas.push("Take a Thames Clipper river boat from Westminster to Greenwich and back.");
      ideas.push("Keep it slow: a long lunch, a park and an early night.");
      const evening = eveningFor(i, date, wd, byId.trafalgar, "Pick an evening from an earlier day you enjoyed, or catch a show with same-day tickets from the TKTS booth.");
      return { i, date, wd, kind: "free", cluster: null, title: "Free day", stops: [], timeline: [], ideas, evening, walk: null, events: eventsFor(date, null) };
    }

    const days = [];
    let prev = null;
    for (let i = 0; i < nDays; i++) {
      if (tripSlots.has(i)) { days.push(tripDay(i, tripSlots.get(i))); continue; }
      // long stays get one slower, free day each week
      if (nDays >= 12 && i % 7 === 6 && i < nDays - 1) { days.push(freeDay(i)); prev = null; continue; }
      if (fixedOrder) { const d = cityDay(i, fixedOrder[i], liked); days.push(d); prev = d.cluster; continue; }
      const choice = pickCluster(i, prev);
      if (!choice) { days.push(freeDay(i)); prev = null; continue; }
      const d = cityDay(i, choice.c, choice.pool);
      if (!d.stops.length) { days.push(freeDay(i)); prev = null; continue; }
      days.push(d); prev = d.cluster;
    }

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
    const r = best.route;
    if (r[r.length - 1].must && !r[0].must) r.reverse();
    return r;
  }

  function buildPlan(a) {
    answers = { ...a, themes: a.themes || [], days: clampDays(a.days) };
    return buildPlanFor();
  }

  return { buildPlan, km, fmtTime, parseDate, todayISO, openOn, eventActive, travel, byId, clampDays, tripCount, MIN_DAYS, MAX_DAYS };
})();
