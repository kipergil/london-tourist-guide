/* London Trip Planner — itinerary engine (pure functions, no DOM). */
const Engine = (() => {
  "use strict";
  const byId = Object.fromEntries(PLACES.map((p) => [p.id, p]));
  const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  let answers = {};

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

  function buildPlanFor() {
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

  function buildPlan(a) {
    answers = { ...a, themes: a.themes || [] };
    return buildPlanFor();
  }

  return { buildPlan, scorePlace: (p, a) => { answers = a; return scorePlace(p); }, km, fmtTime, parseDate, todayISO, openOn, eventActive, travel, byId };
})();
