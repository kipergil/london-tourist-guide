/* London Trip Planner — Places to stay (a separate module from the trip plans).
 * A short wizard finds good-value hotels and aparthotels in zones 1–6 from the
 * monthly-refreshed pool (data/stays.json) and suggests Airbnb neighbourhoods. */
(() => {
  "use strict";
  const { ARTIFACT, $, $$, esc, icon, toast, show, store, fmtDate, plural, parseDate, todayISO, km, isMobile, showLoader, kofiBox, addBaseLayer,
    askName, openShareDialog, updateSavedCount, SITE } = window.LTG;
  const KEY = "ltg-stays-v1";
  const SAVED_KEY = "ltg-stays-saved-v1";
  const CENTRE = { lat: 51.5074, lng: -0.1278 };
  const TYPE_LABEL = { hotel: "Hotel", aparthotel: "Aparthotel", hostel: "Hostel (private rooms)", inn: "Pub with rooms" };
  const TYPE_COLOR = { hotel: "#14284b", aparthotel: "#0f766e", hostel: "#d07a00", inn: "#7445b8" };

  const QUESTIONS = [
    { key: "dates", title: "When are you staying?", sub: "We use your dates to open live prices and availability.", type: "dates" },
    { key: "guests", title: "Who's staying?", type: "single", cols: 2,
      options: [{ v: "solo", l: "Just me" }, { v: "couple", l: "Two adults" }, { v: "friends", l: "Friends, 3–4 people" }, { v: "family", l: "Family with kids" }] },
    { key: "type", title: "What kind of place?", type: "single",
      options: [{ v: "any", l: "Best value, any type", d: "Hotels, aparthotels, hostels and pubs with rooms" }, { v: "hotel", l: "Hotel", d: "Reliable chains with 24-hour reception" },
        { v: "aparthotel", l: "Apartment with a kitchen", d: "Aparthotels and serviced apartments" }, { v: "hostel", l: "Hostel private room", d: "Your own room, cheaper than a hotel" },
        { v: "inn", l: "Pub with rooms", d: "Characterful rooms above a London pub" }, { v: "airbnb", l: "Airbnb", d: "We suggest neighbourhoods and open Airbnb with your filters" }] },
    { key: "budget", title: "What's your budget per night?", sub: "For the whole room or place, not per person. We leave out luxury hotels and very basic places.", type: "single",
      options: [{ v: 100, l: "Up to £100", d: "Budget chains, hostel private rooms" }, { v: 150, l: "Up to £150", d: "Most good-value hotels and aparthotels" }, { v: 200, l: "Up to £200", d: "Roomier rooms, aparthotels, prime spots" }] },
    { key: "area", title: "Where would you like to be?", type: "single",
      options: [{ v: "central", l: "In the centre (zone 1)", d: "Walk to the big sights; pricier" }, { v: "inner", l: "Central or close by (zones 1–2)", d: "The best balance for most visitors" },
        { v: "value", l: "A short Tube ride out (zones 2–3)", d: "More space and better prices" }, { v: "any", l: "Anywhere in zones 1–6", d: "The cheapest good places, further out" }] },
    { key: "hub", title: "Do you need to be near an airport or station?", type: "single",
      options: [{ v: "none", l: "No" }].concat(Object.entries(STAY_HUBS).map(([v, h]) => ({ v, l: h.label, d: h.note }))) },
    { key: "needs", title: "Anything you can't do without?", sub: "Optional. Leave it empty if nothing is essential.", type: "multi",
      options: [{ v: "breakfast", l: "Breakfast included" }, { v: "kitchen", l: "A kitchen" }, { v: "family", l: "Family rooms" }, { v: "access", l: "Step-free / accessible" }, { v: "near", l: "Under 5 min walk to a station" }] },
  ];
  const DEFAULTS = { checkin: todayISO(), nights: 4, guests: "couple", type: "any", budget: 150, area: "inner", hub: "none", needs: [] };
  const NEED_LABEL = { breakfast: "breakfast included", kitchen: "a kitchen", family: "family rooms", access: "step-free access", near: "under 5 min to a station" };

  const SS = { step: 0, answers: { ...DEFAULTS, ...store.get(KEY, {}) }, data: null, tab: "stays", sort: "best", showAll: false, view: "list", relaxed: [],
    savedId: null, shared: false, sharedName: "" };
  if (!SS.answers.checkin || SS.answers.checkin < todayISO()) SS.answers.checkin = todayISO();
  const flow = $("#flow"), pane = $("#staysPane");

  // ── data
  async function loadData() {
    if (SS.data) return SS.data;
    if (window.LTG_STAYS_DATA) return (SS.data = window.LTG_STAYS_DATA);
    const res = await fetch("data/stays.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    return (SS.data = await res.json());
  }

  // ── helpers
  const checkout = (a) => { const d = parseDate(a.checkin); d.setDate(d.getDate() + Number(a.nights)); return d; };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const party = (g) => ({ solo: { adults: 1, kids: 0 }, couple: { adults: 2, kids: 0 }, friends: { adults: 3, kids: 0 }, family: { adults: 2, kids: 2 } }[g]);
  const zoneRange = (area) => ({ central: [1, 1], inner: [1, 2], value: [2, 3], any: [1, 6] }[area]);
  const optLabel = (q, v) => (q.options.find((o) => String(o.v) === String(v)) || {}).l || v;
  const answerText = (key, a) => {
    if (key === "dates") return `${plural(Number(a.nights), "night")} from ${fmtDate(parseDate(a.checkin), { weekday: "short", day: "numeric", month: "short" })}`;
    if (key === "needs") return a.needs.map((n) => NEED_LABEL[n]).join(", ") || "Nothing essential";
    return optLabel(QUESTIONS.find((q) => q.key === key), a[key]);
  };
  const priceText = (b) => `£${b.price[0]}–£${b.price[1]}`;
  const hubDist = (p, hub) => { const h = STAY_HUBS[hub]; if (!h) return null; return Math.min(...(h.points || [[h.lat, h.lng]]).map(([la, ln]) => km(p, { lat: la, lng: ln }))); };

  function bookingUrl(s, a) {
    const p = party(a.guests);
    const q = new URLSearchParams({ ss: `${s.name}, London`, checkin: a.checkin, checkout: iso(checkout(a)), group_adults: p.adults, group_children: p.kids, no_rooms: 1 });
    let url = `https://www.booking.com/searchresults.en-gb.html?${q}`;
    for (let i = 0; i < p.kids; i++) url += "&age=8";
    return url;
  }
  function airbnbUrl(area, a) {
    const p = party(a.guests);
    const q = new URLSearchParams({ checkin: a.checkin, checkout: iso(checkout(a)), adults: p.adults, children: p.kids, price_max: a.budget });
    let url = `https://www.airbnb.co.uk/s/${encodeURIComponent(area.q.replace(/, /g, "--").replace(/ /g, "-"))}/homes?${q}`;
    if (!(a.guests === "solo" && a.budget <= 100)) url += "&room_types%5B%5D=Entire%20home%2Fapt";
    return url;
  }

  // ── matching
  function match(a, data) {
    const [zMin, zMax] = zoneRange(a.area);
    const fam = a.guests === "family";
    const typeOk = (b) => a.type === "any" ? true : a.type === "airbnb" ? b.kitchen : b.type === a.type;
    const needOk = {
      breakfast: (s, b) => b.breakfast === "included",
      kitchen: (s, b) => b.kitchen,
      family: (s, b) => b.family,
      access: (s, b) => s.wheelchair === "yes" || (s.wheelchair !== "no" && b.type === "hotel" && b.tier !== "Budget"),
      near: (s) => s.walk <= 5,
    };
    // a chosen airport or station also brings in places within 5 km of it, whatever the zone
    const nearHub = (s) => a.hub !== "none" && hubDist(s, a.hub) <= 5;
    const base = data.stays.map((s) => ({ s, b: data.brands[s.brand] })).filter(({ s, b }) =>
      b && ((s.zone >= zMin && s.zone <= zMax) || nearHub(s)) && b.price[0] <= a.budget && typeOk(b) && !(fam && b.type === "hostel" && !b.family));

    // apply must-haves; if too few match, relax them from the last one picked
    let needs = [...a.needs], list = [];
    const relaxed = [];
    for (;;) {
      list = base.filter(({ s, b }) => needs.every((n) => needOk[n](s, b)));
      if (list.length >= 3 || !needs.length) break;
      relaxed.push(needs.pop());
    }
    SS.relaxed = relaxed;

    list.forEach((x) => {
      const { s, b } = x;
      const mid = (b.price[0] + b.price[1]) / 2;
      const dCentre = km(s, CENTRE);
      let sc = b.price[1] <= a.budget ? 8 : mid <= a.budget ? 5 : 1;
      sc += { Value: 3, Budget: a.budget <= 100 ? 3 : 1, "Upper value": a.budget >= 200 ? 2 : 0 }[b.tier] || 0;
      sc -= s.walk * 0.35;
      sc -= dCentre * (a.hub !== "none" ? 0.1 : a.area === "central" || a.area === "inner" ? 0.6 : 0.25);
      if (a.area === "any" || a.area === "value") sc += (200 - b.price[0]) / 40;
      if (fam && b.family) sc += 3;
      if ((a.guests === "couple" || fam) && b.type === "hostel") sc -= 2;
      if (a.guests === "solo" && (b.type === "hostel" || b.type === "inn")) sc += 1;
      if (s.wheelchair === "yes" && a.needs.includes("access")) sc += 2;
      a.needs.forEach((n) => { if (needOk[n](s, b)) sc += 1.5; });
      const hd = hubDist(s, a.hub);
      if (hd != null) sc += Math.max(0, 16 - hd * 1.4);
      Object.assign(x, { score: sc, dCentre, hub: hd });
    });
    return list;
  }

  function sorted(list) {
    const by = {
      best: (x, y) => y.score - x.score,
      price: (x, y) => x.b.price[0] - y.b.price[0] || y.score - x.score,
      centre: (x, y) => x.dCentre - y.dCentre,
      station: (x, y) => x.s.walk - y.s.walk || y.score - x.score,
    }[SS.sort];
    const out = [...list].sort(by);
    if (SS.sort !== "best") return out;
    // keep the shortlist varied: at most 3 of one brand in the first 10
    const top = [], rest = [], per = {};
    out.forEach((x) => { if (top.length < 10 && (per[x.s.brand] || 0) < 3) { top.push(x); per[x.s.brand] = (per[x.s.brand] || 0) + 1; } else rest.push(x); });
    return top.concat(rest);
  }

  function rankAreas(a) {
    const [, zMax] = zoneRange(a.area);
    const lvl = a.budget <= 100 ? 1 : a.budget <= 150 ? 2 : 3;
    return STAY_AREAS.filter((x) => x.zone <= Math.max(zMax, a.area === "central" ? 1 : 2))
      .map((x) => {
        let sc = x.good.includes(a.guests) ? 4 : 0;
        sc -= Math.max(0, x.price - lvl) * 3;
        if (a.area === "central") sc -= (x.zone - 1) * 3;
        const hd = hubDist(x, a.hub);
        if (hd != null) sc += Math.max(0, 8 - hd * 0.8);
        return { ...x, score: sc, hub: hd };
      })
      .sort((p, q) => q.score - p.score);
  }

  // ═════════════ SAVED SEARCHES & SHARING ═════════════
  const savedAll = () => store.get(SAVED_KEY, []);
  const setSavedAll = (v) => store.set(SAVED_KEY, v);
  const currentSaved = () => savedAll().find((x) => x.id === SS.savedId) || null;
  const autoName = (a) => `Stay from ${fmtDate(parseDate(a.checkin), { day: "numeric", month: "short" })} · ${plural(Number(a.nights), "night")}`;
  const stayName = () => { const c = currentSaved(); return c ? c.name : SS.shared && SS.sharedName ? SS.sharedName : autoName(SS.answers); };
  const summary = (a) => {
    const [zMin, zMax] = zoneRange(a.area);
    return `${plural(Number(a.nights), "night")} from ${fmtDate(parseDate(a.checkin), { day: "numeric", month: "short" })} · ${answerText("guests", a)} · up to £${a.budget} · zone${zMin === zMax ? ` ${zMin}` : `s ${zMin}–${zMax}`}`;
  };
  function savedList() {
    return savedAll().sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0)).map((x) => ({ id: x.id, name: x.name, savedAt: x.savedAt, summary: summary({ ...DEFAULTS, ...x.answers }) }));
  }
  function deleteSaved(id) { setSavedAll(savedAll().filter((x) => x.id !== id)); if (SS.savedId === id) SS.savedId = null; }
  async function openSaved(id) {
    const x = savedAll().find((y) => y.id === id);
    if (!x) return;
    try { await loadData(); } catch (e) { toast("Couldn't load the list of places. Check your connection and try again."); return; }
    SS.answers = { ...DEFAULTS, ...x.answers }; SS.savedId = id;
    openResults();
  }
  function saveSearch() {
    const c = currentSaved();
    if (c) {
      setSavedAll(savedAll().map((x) => x.id === c.id ? { ...x, answers: { ...SS.answers }, savedAt: Date.now() } : x));
      toast("Changes saved"); renderPane(); updateSavedCount(); return;
    }
    askName("Save this stay search", stayName(), (typed) => {
      const name = typed || autoName(SS.answers);
      const id = "s" + Date.now().toString(36);
      if (!setSavedAll([{ id, name, answers: { ...SS.answers }, savedAt: Date.now() }, ...savedAll()])) { toast("Couldn't save: this browser is blocking storage."); return; }
      SS.savedId = id; SS.shared = false;
      toast(`Saved "${name}"`); renderPane(); updateSavedCount();
    });
  }

  // a share link carries only the answers; the shortlist is rebuilt from them
  const SHARE_KEYS = { checkin: "ci", nights: "n", guests: "g", type: "ty", budget: "b", area: "a", hub: "h", needs: "nd" };
  function shareUrl() {
    const a = SS.answers, q = new URLSearchParams();
    Object.entries(SHARE_KEYS).forEach(([k, sh]) => q.set(sh, k === "needs" ? a.needs.join(",") : String(a[k])));
    const name = stayName();
    if (name !== autoName(a)) q.set("nm", name.slice(0, 60));
    const base = ARTIFACT || !location.protocol.startsWith("http") ? SITE : location.origin + location.pathname;
    return `${base}#stay&${q.toString()}`;
  }
  function readSharedLink() {
    if (!location.hash.startsWith("#stay&")) return null;
    const q = new URLSearchParams(location.hash.slice(6));
    const a = { ...DEFAULTS };
    const ok = (key, v) => QUESTIONS.find((x) => x.key === key).options.some((o) => String(o.v) === v);
    const ci = q.get("ci");
    if (ci && /^\d{4}-\d{2}-\d{2}$/.test(ci) && !isNaN(parseDate(ci))) a.checkin = ci < todayISO() ? todayISO() : ci;
    const n = Number(q.get("n")); if (n >= 1 && n <= 30) a.nights = Math.round(n);
    ["guests", "type", "area", "hub"].forEach((k) => { const v = q.get(SHARE_KEYS[k]); if (v && ok(k, v)) a[k] = v; });
    const b = Number(q.get("b")); if ([100, 150, 200].includes(b)) a.budget = b;
    const allowed = QUESTIONS.find((x) => x.key === "needs").options.map((o) => o.v);
    a.needs = (q.get("nd") || "").split(",").filter((x) => allowed.includes(x));
    return { answers: a, name: (q.get("nm") || "").trim().slice(0, 60) };
  }
  function shareText() {
    const a = SS.answers;
    const top = sorted(SS.list).slice(0, 5).map((x, i) => `${i + 1}. ${x.s.name} – zone ${x.s.zone}, ${x.s.walk} min walk to ${x.s.station}, typically ${priceText(x.b)} a night`);
    const areas = SS.areas.slice(0, 3).map((x) => x.name).join(", ");
    return [`${stayName()} (${summary(a)})`, "", top.length ? "Top picks:" : "No hotels matched; try the Airbnb areas.", ...top, "", `Airbnb areas to search: ${areas}`, "", `See them all on the map: ${shareUrl()}`].join("\n");
  }
  function openShare() {
    openShareDialog({
      title: "Share this stay search", url: shareUrl(), short: `Places to stay in London: ${stayName()}. Have a look:`,
      subject: `London places to stay: ${stayName()}`, text: shareText(),
      note: "Friends see the same shortlist and Airbnb areas for these dates, and can save their own copy. Your saved searches are never included.",
      linkLabel: "Link to this search",
    });
  }

  // ═════════════ WIZARD ═════════════
  function start() {
    SS.step = 0;
    renderWizard();
    loadData().catch(() => {});
  }

  function renderWizard() {
    show("stays-wizard");
    const total = QUESTIONS.length;
    const review = SS.step >= total;
    const q = QUESTIONS[SS.step];
    const a = SS.answers;
    const segs = Array.from({ length: total + 1 }, (_, i) => `<span class="${i < SS.step ? "done" : i === SS.step ? "now" : ""}"></span>`).join("");
    let body = "", canNext = true;
    if (review) {
      body = `<dl class="review">${QUESTIONS.map((qq, i) => `<div class="review-row"><dt>${esc(qq.title.replace(/\?$/, ""))}</dt><dd>${esc(answerText(qq.key, a))}</dd><button class="link-btn" data-goto="${i}">Change</button></div>`).join("")}</dl>`;
    } else if (q.type === "dates") {
      body = `<div class="dates-pick">
          <label class="field"><span>Check-in</span><input type="date" id="ciInput" min="${todayISO()}" value="${esc(a.checkin)}"></label>
          <div class="field"><span>Nights</span>
            <div class="stepper small"><button class="step-btn" data-n="-1" aria-label="One night fewer">−</button>
            <output id="nightsOut"><b>${a.nights}</b><span>${a.nights === 1 ? "night" : "nights"}</span></output>
            <button class="step-btn" data-n="1" aria-label="One night more">+</button></div></div>
        </div>
        <p class="hint" id="coHint">Check out ${fmtDate(checkout(a), { weekday: "long", day: "numeric", month: "long" })}.</p>`;
    } else if (q.type === "multi") {
      body = `<div class="chip-grid">${q.options.map((o) => { const on = a.needs.includes(o.v); return `<button class="pick ${on ? "on" : ""}" data-v="${o.v}" aria-pressed="${on}">${icon("check", "tick")}<span>${esc(o.l)}</span></button>`; }).join("")}</div>`;
    } else {
      body = `<div class="opts cols-${q.cols || 1}" role="radiogroup">${q.options.map((o) => {
        const on = String(a[q.key]) === String(o.v);
        return `<button class="opt ${on ? "on" : ""}" role="radio" aria-checked="${on}" data-v="${esc(o.v)}"><span class="radio" aria-hidden="true"></span><span class="opt-text"><span class="opt-l">${esc(o.l)}</span>${o.d ? `<span class="opt-d">${esc(o.d)}</span>` : ""}</span></button>`;
      }).join("")}</div>`;
    }
    flow.innerHTML = `
      <div class="flow-inner narrow">
        <section class="card wizard stays-wizard" aria-labelledby="sqTitle">
          <div class="wiz-top"><span class="step-label"><span class="module-tag">${icon("bed")}Places to stay</span> ${review ? "Review" : `Question ${SS.step + 1} of ${total}`}</span>
            <button class="icon-btn" id="sClose" aria-label="Close" title="Close">${icon("close")}</button></div>
          <div class="segments" aria-hidden="true">${segs}</div>
          <h2 id="sqTitle">${review ? "Ready to find your stay?" : esc(q.title)}</h2>
          ${review ? `<p class="sub">Check your answers. You can change any of them.</p>` : q.sub ? `<p class="sub">${esc(q.sub)}</p>` : ""}
          <div class="wiz-body">${body}</div>
          <div class="wiz-nav">
            <button class="btn" id="sBack" ${SS.step === 0 ? "disabled" : ""}>${icon("back")}Back</button>
            <button class="btn primary" id="sNext" ${canNext ? "" : "disabled"}>${review ? "Find places to stay" : q && q.type === "multi" && !a.needs.length ? "Skip" : "Next"}${review ? "" : icon("next")}</button>
          </div>
        </section>
      </div>`;
    $("#sClose").onclick = () => window.LTG.renderHome();
    $("#sBack").onclick = () => { SS.step = Math.max(0, SS.step - 1); renderWizard(); };
    $("#sNext").onclick = next;
    $$("[data-goto]").forEach((b) => b.onclick = () => { SS.step = +b.dataset.goto; renderWizard(); });
    const ci = $("#ciInput");
    const coHint = () => { $("#coHint").textContent = `Check out ${fmtDate(checkout(a), { weekday: "long", day: "numeric", month: "long" })}.`; };
    if (ci) ci.oninput = () => { if (ci.value) { a.checkin = ci.value; coHint(); } };
    $$("[data-n]").forEach((b) => b.onclick = () => {
      a.nights = Math.min(30, Math.max(1, a.nights + +b.dataset.n));
      $("#nightsOut").innerHTML = `<b>${a.nights}</b><span>${a.nights === 1 ? "night" : "nights"}</span>`; coHint();
    });
    $$(".pick").forEach((b) => b.onclick = () => {
      const set = new Set(a.needs); set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v);
      a.needs = q.options.map((o) => o.v).filter((v) => set.has(v));
      b.classList.toggle("on", set.has(b.dataset.v)); b.setAttribute("aria-pressed", set.has(b.dataset.v));
      $("#sNext").innerHTML = (a.needs.length ? "Next" : "Skip") + icon("next");
    });
    $$(".opt").forEach((b) => b.onclick = () => {
      const o = q.options.find((x) => String(x.v) === b.dataset.v);
      a[q.key] = o.v;
      $$(".opt").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
      setTimeout(next, 180);
    });
  }

  async function next() {
    store.set(KEY, SS.answers);
    if (SS.step < QUESTIONS.length) { SS.step++; renderWizard(); return; }
    let data;
    try { data = await loadData(); }
    catch (e) { toast("Couldn't load the list of places. Check your connection and try again."); return; }
    showLoader({ count: data.stays.length, unit: "place", verb: "Checked", title: "Finding your place to stay", done: "Your shortlist is ready",
      lines: ["Fluffing the pillows", "Checking the kettles", "Measuring the walk to the Tube", "Comparing breakfasts", "Skipping the five-star palaces",
        "Reading the small print", "Testing the showers", "Asking the night porter", "Looking for blackout curtains", "Steering clear of the dodgy ones",
        "Checking the fare zones", "Counting stops on the Piccadilly line"] });
    openResults();
  }

  // ═════════════ RESULTS ═════════════
  let smap, layer;
  function openResults() {
    const a = SS.answers;
    SS.list = match(a, SS.data);
    SS.areas = rankAreas(a);
    SS.tab = a.type === "airbnb" ? "airbnb" : "stays";
    SS.sort = "best"; SS.showAll = false;
    show("stays");
    initMap();
    setView("list");
    renderPane();
  }

  function renderPane() {
    const a = SS.answers, d = SS.data;
    const [zMin, zMax] = zoneRange(a.area);
    const p = party(a.guests);
    pane.innerHTML = `
      <header class="trip-head">
        <p class="eyebrow">${icon("bed")} ${currentSaved() ? "Saved stay search" : SS.shared ? "Shared with you" : "Places to stay"}</p>
        <h1 class="trip-title">${esc(currentSaved() || (SS.shared && SS.sharedName) ? stayName() : `${plural(Number(a.nights), "night")} from ${fmtDate(parseDate(a.checkin), { weekday: "short", day: "numeric", month: "short" })}`)}</h1>
        <p class="trip-meta">${plural(p.adults, "adult")}${p.kids ? ` + ${p.kids === 1 ? "1 child" : `${p.kids} children`}` : ""} · up to £${a.budget} a night · zone${zMin === zMax ? ` ${zMin}` : `s ${zMin}–${zMax}`}${a.hub !== "none" ? ` · near ${esc(STAY_HUBS[a.hub].label)}` : ""}</p>
        <div class="row-actions">
          ${(() => { const c = currentSaved(); const same = c && JSON.stringify(c.answers) === JSON.stringify(a);
            return `<button class="btn ${same ? "" : "primary"}" id="sSave" ${same ? "disabled" : ""}>${icon(same ? "check" : "bookmark")}${same ? "Saved" : c ? "Save changes" : "Save this search"}</button>`; })()}
          <button class="btn" id="sShare">${icon("share")}Share</button>
          <button class="btn" id="sEdit">${icon("edit")}Change answers</button>
          <button class="btn" id="sNew">${icon("plus")}New search</button>
        </div>
      </header>
      <nav class="tabs" role="tablist">
        ${[["stays", `Hotels & aparthotels (${SS.list.length})`], ["airbnb", `Airbnb areas (${SS.areas.length})`], ["tips", "Tips"]].map(([k, l]) =>
          `<button role="tab" class="tab ${SS.tab === k ? "on" : ""}" aria-selected="${SS.tab === k}" data-stab="${k}">${l}</button>`).join("")}
      </nav>
      <div id="sBody" class="tab-body"></div>
      <p class="disclaimer">Pool of ${d.stays.length} well-known, good-value places in zones 1–6, refreshed monthly (last update ${fmtDate(parseDate(d.updated), { day: "numeric", month: "long", year: "numeric" })}). Prices are typical ranges, not quotes: always check the live price. ${esc(d.attribution)}</p>
      ${kofiBox()}`;
    $("#sSave").onclick = saveSearch;
    $("#sShare").onclick = openShare;
    $("#sEdit").onclick = () => { SS.step = QUESTIONS.length; renderWizard(); };
    $("#sNew").onclick = startNew;
    $$("[data-stab]", pane).forEach((b) => b.onclick = () => { SS.tab = b.dataset.stab; renderPane(); });
    ({ stays: renderStays, airbnb: renderAreas, tips: renderTips })[SS.tab]();
  }

  function feature(b, s) {
    const f = [];
    if (b.breakfast === "included") f.push("Breakfast included"); else if (b.breakfast === "available") f.push("Breakfast available");
    if (b.kitchen) f.push("Kitchen");
    if (b.family) f.push("Family rooms");
    if (s.wheelchair === "yes") f.push("Wheelchair accessible");
    return f;
  }

  function renderStays() {
    const a = SS.answers, body = $("#sBody");
    const all = sorted(SS.list);
    const LIMIT = 10, MAX = 25;
    const shown = all.slice(0, SS.showAll ? MAX : LIMIT);
    if (!all.length) {
      body.innerHTML = `<div class="panel"><div><b>No hotels match all of that</b><p class="muted small">Try a higher budget, a wider area or another type of place. The Airbnb areas tab may also help.</p></div>
        <button class="btn" id="sWiden">${icon("edit")}Change answers</button></div>`;
      $("#sWiden").onclick = () => { SS.step = QUESTIONS.length; renderWizard(); };
      showOnMap([]);
      return;
    }
    body.innerHTML = `
      ${SS.relaxed.length ? `<p class="notice">Few places had ${SS.relaxed.map((n) => NEED_LABEL[n]).join(" and ")}, so those aren't required in this list.</p>` : ""}
      <div class="sort-row"><label for="sSort" class="muted small">Sort by</label>
        <select id="sSort" class="select">
          ${[["best", "Best match"], ["price", "Lowest price"], ["centre", "Closest to the centre"], ["station", "Closest to a station"]].map(([v, l]) => `<option value="${v}" ${SS.sort === v ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <span class="muted small">${all.length} found, showing ${shown.length}</span></div>
      <ol class="stay-list">${shown.map((x, i) => {
        const { s, b } = x;
        return `<li class="stay">
          <div class="stay-head"><span class="stay-num" style="background:${TYPE_COLOR[b.type]}">${i + 1}</span>
            <div><h3>${esc(s.name)}</h3>
            <p class="meta">${esc(TYPE_LABEL[b.type])} · <span class="tier">${esc(b.tier)}</span> · Zone ${s.zone} · ${s.walk} min walk to ${esc(s.station)}${x.hub != null ? ` · ${x.hub.toFixed(1)} km to ${esc(STAY_HUBS[a.hub].label.split(" (")[0])}` : ""}</p></div></div>
          <p class="stay-price"><b>${priceText(b)}</b> <span class="muted small">typical per night</span></p>
          <div class="tags">${feature(b, s).map((f) => `<span class="tag">${esc(f)}</span>`).join("")}</div>
          <p class="desc">${esc(b.desc)}</p>
          <div class="row-actions">
            <a class="btn sm primary" href="${bookingUrl(s, a)}" target="_blank" rel="noopener">Check prices${icon("next")}</a>
            ${s.web ? `<a class="btn sm" href="${esc(s.web)}" target="_blank" rel="noopener">Official site</a>` : ""}
            <button class="btn sm" data-sfocus="${i}">${icon("map")}Map</button>
          </div>
        </li>`;
      }).join("")}</ol>
      ${all.length > LIMIT ? `<button class="btn block" id="sMore">${SS.showAll ? "Show fewer" : `Show ${Math.min(all.length, MAX) - LIMIT} more`}</button>` : ""}`;
    $("#sSort").onchange = (e) => { SS.sort = e.target.value; renderStays(); };
    const more = $("#sMore"); if (more) more.onclick = () => { SS.showAll = !SS.showAll; renderStays(); };
    $$("[data-sfocus]", body).forEach((btn) => btn.onclick = () => focus(+btn.dataset.sfocus));
    showOnMap(shown.map((x, i) => ({ lat: x.s.lat, lng: x.s.lng, n: i + 1, color: TYPE_COLOR[x.b.type], html: `<strong>${esc(x.s.name)}</strong><span class="pop-meta">${esc(TYPE_LABEL[x.b.type])} · Zone ${x.s.zone} · ${x.s.walk} min to ${esc(x.s.station)}</span><p>${priceText(x.b)} typical per night</p><a href="${bookingUrl(x.s, a)}" target="_blank" rel="noopener">Check prices</a>` })));
  }

  function renderAreas() {
    const a = SS.answers, body = $("#sBody");
    const lvl = ["", "£", "££", "£££"];
    body.innerHTML = `
      <p class="notice">Airbnb listings change every day, so instead of a stale list we suggest proven neighbourhoods. Each button opens Airbnb with your dates, guests and a £${a.budget} nightly cap already set${a.guests === "solo" && a.budget <= 100 ? "" : ", showing entire places only"}.</p>
      <ol class="stay-list">${SS.areas.map((x, i) => `
        <li class="stay">
          <div class="stay-head"><span class="stay-num" style="background:#e0565b">${i + 1}</span>
            <div><h3>${esc(x.name)}</h3><p class="meta">Zone ${x.zone} · near ${esc(x.station)} · ${lvl[x.price]} for London${x.hub != null ? ` · ${x.hub.toFixed(1)} km to ${esc(STAY_HUBS[a.hub].label.split(" (")[0])}` : ""}</p></div></div>
          <p class="desc">${esc(x.vibe)}</p>
          <div class="tags">${x.good.map((g) => `<span class="tag">Good for ${{ solo: "solo trips", couple: "couples", friends: "friends", family: "families" }[g]}</span>`).join("")}</div>
          <div class="row-actions">
            <a class="btn sm primary" href="${airbnbUrl(x, a)}" target="_blank" rel="noopener">Search Airbnb${icon("next")}</a>
            <button class="btn sm" data-afocus="${i}">${icon("map")}Map</button>
          </div>
        </li>`).join("")}</ol>`;
    $$("[data-afocus]", body).forEach((btn) => btn.onclick = () => focus(+btn.dataset.afocus));
    showOnMap(SS.areas.map((x, i) => ({ lat: x.lat, lng: x.lng, n: i + 1, color: "#e0565b", html: `<strong>${esc(x.name)}</strong><span class="pop-meta">Zone ${x.zone} · near ${esc(x.station)}</span><p>${esc(x.vibe)}</p><a href="${airbnbUrl(x, a)}" target="_blank" rel="noopener">Search Airbnb</a>` })));
  }

  function renderTips() {
    $("#sBody").innerHTML = `
      <ul class="tips-list">
        <li><b>Stay near a Tube station.</b> Ten minutes' walk to a station matters more than the zone. Zones 2–3 on a fast line (Victoria, Jubilee, Elizabeth) can be quicker than parts of zone 1.</li>
        <li><b>Compare the total price.</b> Booking sites and Airbnb add cleaning and service fees; compare the final total for your dates, not the headline rate.</li>
        <li><b>Book free cancellation.</b> London prices move a lot; a cancellable rate lets you rebook if prices drop.</li>
        <li><b>Book direct for perks.</b> Chains such as Premier Inn, Travelodge and Hilton often have their lowest rates and flexible tickets on their own sites.</li>
        <li><b>Check room sizes.</b> Central "compact" rooms can be very small: fine for sleeping, cramped for families or long stays.</li>
        <li><b>For Airbnb</b>, choose listings with many recent reviews and a high rating, read where exactly the flat is, and check the check-in arrangements. Entire homes in London can only be let for 90 nights a year, so very long stays are better in an aparthotel.</li>
        <li><b>Weekends cost more</b> near the centre; Sunday nights are often the cheapest.</li>
      </ul>`;
    showOnMap([]);
  }

  // ── map
  function initMap() {
    if (smap) { requestAnimationFrame(() => smap.invalidateSize()); return; }
    smap = L.map("staysMap", { zoomControl: false, maxZoom: 18, minZoom: 9 }).setView([51.507, -0.13], 11);
    L.control.zoom({ position: "topright" }).addTo(smap);
    smap.attributionControl.setPrefix(false);
    addBaseLayer(smap);
    layer = L.layerGroup().addTo(smap);
  }
  let pendingFit = null;
  function showOnMap(items) {
    layer.clearLayers();
    SS.markers = items.map((it) => L.marker([it.lat, it.lng], { icon: L.divIcon({ className: "pin", html: `<span style="--c:${it.color}">${it.n}</span>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] }) })
      .bindPopup(`<div class="pop">${it.html}</div>`).addTo(layer));
    const hub = STAY_HUBS[SS.answers.hub];
    const pts = items.map((it) => [it.lat, it.lng]);
    if (hub) {
      (hub.points || [[hub.lat, hub.lng]]).forEach(([la, ln]) => L.marker([la, ln], { icon: L.divIcon({ className: "pin", html: `<span style="--c:#1d2a44">${icon("route")}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }) }).bindTooltip(hub.label).addTo(layer));
    }
    if (!pts.length) return;
    if (isMobile() && SS.view !== "map") { pendingFit = pts; return; }
    smap.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 15 });
  }
  function focus(i) {
    setView("map");
    requestAnimationFrame(() => {
      const m = SS.markers[i];
      if (!m) return;
      smap.flyTo(m.getLatLng(), Math.max(smap.getZoom(), 15), { duration: 0.5 });
      setTimeout(() => m.openPopup(), 550);
    });
  }
  function setView(v) {
    SS.view = v;
    $("#staysView").classList.toggle("show-map", v === "map");
    $$("#staysSwitch button").forEach((b) => { const on = b.dataset.view === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    if (smap) requestAnimationFrame(() => { smap.invalidateSize(); if (pendingFit && v === "map") { smap.fitBounds(L.latLngBounds(pendingFit).pad(0.15), { maxZoom: 15 }); pendingFit = null; } });
  }
  $$("#staysSwitch button").forEach((b) => b.onclick = () => setView(b.dataset.view));

  // the Stays tab reopens the last results, or starts the wizard
  function startNew() { SS.answers = { ...DEFAULTS, checkin: todayISO() }; SS.savedId = null; SS.shared = false; start(); }

  function resume() {
    if (SS.list && SS.data) { show("stays"); initMap(); setView("list"); renderPane(); }
    else start();
  }

  window.LTGStays = { start, startNew, resume, match, SS, savedList, openSaved, deleteSaved };
  updateSavedCount();

  // open a shared stay link (#stay&…)
  const shared = ARTIFACT ? null : readSharedLink();
  if (shared) {
    history.replaceState(null, "", location.pathname + location.search);
    loadData().then(() => {
      SS.answers = shared.answers; SS.savedId = null; SS.shared = true; SS.sharedName = shared.name;
      openResults();
      toast("A friend shared these places to stay with you. Save the search to keep it.");
    }).catch(() => toast("Couldn't load the list of places. Check your connection and try again."));
  }
})();
