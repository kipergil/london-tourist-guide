/* London Trip Planner — interface (vanilla JS + Leaflet + MapLibre vector tiles) */
(() => {
  "use strict";

  const { buildPlan, km, fmtTime, parseDate, todayISO, byId, clampDays, tripCount, MIN_DAYS, MAX_DAYS } = Engine;
  const ARTIFACT = !!window.LTG_ARTIFACT;
  const DAY_COLORS = ["#c8102e", "#1f5fbf", "#2b8a57", "#d07a00", "#7445b8", "#c2337a"];
  const COST = ["Free", "£", "££", "£££"];
  const K = { last: "ltg-answers-v1", trips: "ltg-trips-v1", style: "ltg-map-style", offline: "ltg-offline-map" };

  // ───────────── storage (always guarded) ─────────────
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  // ───────────── helpers ─────────────
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (d, opts = { weekday: "short", day: "numeric", month: "short" }) => d.toLocaleDateString("en-GB", opts);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const areaName = (p) => (p.cat === "daytrip" ? `Day trip · ${p.travel} min by train` : CLUSTERS[p.area].name);
  const fmtDist = (k) => (k < 1 ? `${Math.round(k * 1000 / 10) * 10} m` : `${k.toFixed(1)} km`);
  const isMobile = () => window.matchMedia("(max-width: 899px)").matches;
  const darkMode = () => {
    const t = document.documentElement.dataset.theme;
    return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  };

  const ICONS = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    next: '<path d="M9 18l6-6-6-6"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    locate: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    layers: '<path d="M12 2l10 6-10 6L2 8z"/><path d="M2 16l10 6 10-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    map: '<path d="M9 3L3 6v15l6-3 6 3 6-3V3l-6 3z"/><path d="M9 3v15M15 6v15"/>',
    lunch: '<path d="M4 3v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 13v8M17 21V3c-2 0-4 2-4 6v5h4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M9 20l3-6 3 3v5M7 12l3-4 4 1 3 3"/>',
    star: '<path d="M12 2l3 7 7 .6-5.3 4.6L18.2 22 12 18.3 5.8 22l1.5-7.8L2 9.6 9 9z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l-2-4M15 21l2-4M9 14h.01M15 14h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  };
  const icon = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

  // ───────────── questions ─────────────
  const QUESTIONS = [
    { key: "days", title: "How many days will you have in London?", sub: "Anything from 1 to 30 days.", type: "days" },
    { key: "start", title: "When does your trip start?", sub: "Dates decide market days, closing days and seasonal events.", type: "date" },
    { key: "themes", title: "What are you most excited about?", sub: "Pick as many as you like. Each one gets time in your plan.", type: "multi",
      options: Object.entries(THEMES).map(([v, t]) => ({ v, l: t.label })) },
    { key: "pace", title: "What pace suits you?", type: "single",
      options: [{ v: "relaxed", l: "Relaxed", d: "About 6 hours a day, long lunches" }, { v: "balanced", l: "Balanced", d: "About 8 hours, a good mix" }, { v: "packed", l: "Packed", d: "About 10 hours, see as much as possible" }] },
    { key: "setting", title: "Indoors or outdoors?", sub: "London weather changes fast. This tilts the balance.", type: "single",
      options: [{ v: "indoor", l: "Mostly indoors", d: "Museums, galleries, covered markets" }, { v: "mix", l: "A mix of both", d: "Recommended for most trips" }, { v: "outdoor", l: "Mostly outdoors", d: "Parks, walks and street life" }] },
    { key: "budget", title: "What's your budget for attractions?", type: "single",
      options: [{ v: "free", l: "Mostly free", d: "Many of London's best museums cost nothing" }, { v: "mixed", l: "Mixed", d: "A few paid highlights" }, { v: "splurge", l: "Treat myself", d: "Cost isn't a concern" }] },
    { key: "evenings", title: "How do you like to spend evenings?", type: "single",
      options: [{ v: "theatre", l: "Theatre and shows", d: "West End musicals, plays, opera" }, { v: "views", l: "Views, pubs and night walks", d: "Skyline, riverside, historic pubs" }, { v: "rest", l: "Early nights", d: "Dinner, then back to the hotel" }] },
    { key: "company", title: "Who are you travelling with?", type: "single", cols: 2,
      options: [{ v: "solo", l: "Just me" }, { v: "couple", l: "My partner" }, { v: "friends", l: "Friends" }, { v: "family", l: "Family with kids" }] },
    { key: "events", title: "Include seasonal events during your dates?", type: "single", cols: 2,
      options: [{ v: "yes", l: "Yes, include them", d: "Festivals, Christmas markets, ceremonies" }, { v: "no", l: "No, just places" }] },
  ];
  const DEFAULTS = { days: 5, start: todayISO(), themes: [], pace: "balanced", setting: "mix", budget: "mixed", evenings: "theatre", company: "couple", events: "yes" };
  const optLabel = (key, v) => {
    if (key === "start") return fmtDate(parseDate(v), { weekday: "short", day: "numeric", month: "long", year: "numeric" });
    if (key === "themes") return v.map((t) => THEMES[t].label).join(", ") || "None";
    if (key === "days") return plural(Number(v), "day");
    const q = QUESTIONS.find((q) => q.key === key);
    return (q.options.find((o) => String(o.v) === String(v)) || {}).l || v;
  };

  // ───────────── state ─────────────
  const S = {
    screen: "home", step: 0,
    answers: { ...DEFAULTS, ...store.get(K.last, {}) },
    tripId: null, plan: null, tab: "plan", day: 0,
    exploreCat: "all", exploreAll: false, mobileView: "list",
  };
  if (S.answers.start < todayISO()) S.answers.start = todayISO();
  S.answers.days = clampDays(S.answers.days);
  const daysHint = (n) => {
    const t = tripCount(n);
    if (n === 1) return "One full day of the biggest sights.";
    if (n <= 3) return "A short break: the essentials, one neighbourhood a day.";
    if (n <= 6) return "The classic first visit, one neighbourhood a day.";
    if (n < 12) return `Time for quieter neighbourhoods, plus ${plural(t, "day trip")} out of London.`;
    return `A long stay: every neighbourhood, ${plural(t, "day trip")} and a free day each week.`;
  };
  const trips = () => store.get(K.trips, []);
  const setTrips = (t) => store.set(K.trips, t);
  const currentTrip = () => trips().find((t) => t.id === S.tripId) || null;
  const autoName = (a) => `London, ${fmtDate(parseDate(a.start), { day: "numeric", month: "short" })} · ${plural(Number(a.days), "day")}`;
  const sameAnswers = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const flow = $("#flow"), results = $("#results"), pane = $("#pane");

  function show(screen) {
    if (screen !== "results") clearPrint();
    if (screen === "guide") S.lastScreen = S.screen;
    S.screen = screen;
    flow.hidden = screen === "results" || screen === "stays";
    results.hidden = screen !== "results";
    $("#mobileSwitch").hidden = screen !== "results";
    $("#staysView").hidden = screen !== "stays";
    $("#staysSwitch").hidden = screen !== "stays";
    document.body.dataset.screen = screen;
    updateNav();
    window.scrollTo(0, 0);
  }

  // ───────────── toast ─────────────
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3600);
  }

  // ═════════════ HOME ═════════════
  function renderHome() {
    show("home");
    const list = trips();
    const hasLast = !!store.get(K.last, null) && S.answers.themes.length;
    flow.innerHTML = `
      <div class="flow-inner">
        <section class="card hero">
          <p class="eyebrow">First visit · 1 to 30 days</p>
          <h1>Plan your London days around what you love</h1>
          <p class="lede">Answer nine quick questions. You'll get a route for each day on a map, with walks, markets, shows and seasonal events that fit your dates.</p>
          <div class="row-actions">
            <button class="btn primary lg" id="startBtn">${icon("plus")}Start a new plan</button>
            ${hasLast ? `<button class="btn lg" id="resumeBtn">Continue last plan</button>` : ""}
            <button class="btn ghost lg" id="guideLink">${icon("help")}How to use</button>
          </div>
          <ul class="hero-facts">
            <li><b>${PLACES.length}</b> hand-picked places</li>
            <li><b>${WALKS.length}</b> walking routes</li>
            <li><b>${Object.keys(CLUSTERS).length}</b> neighbourhoods</li>
            <li><b>${DAY_TRIPS.length}</b> day trips</li>
          </ul>
        </section>
        <section class="card stays-promo">
          <div class="sp-ic">${icon("bed")}</div>
          <div class="sp-text"><h2>Find a place to stay</h2><p class="muted">Good-value hotels, aparthotels and Airbnb neighbourhoods in zones 1–6, matched to your budget and dates.</p></div>
          <button class="btn" id="staysStart">Find a stay${icon("next")}</button>
        </section>
        ${list.length ? `
        <section class="saved">
          <h2>Saved trips <span class="count">${list.length}</span></h2>
          <ul class="trip-list">${list.map(tripCard).join("")}</ul>
        </section>` : `
        <p class="hint center">Plans you save appear here, so you can compare different choices.</p>`}
        ${kofiBox()}
      </div>`;
    $("#startBtn").onclick = () => { S.answers = { ...DEFAULTS }; S.tripId = null; S.step = 0; renderWizard(); };
    $("#guideLink").onclick = renderGuide;
    $("#staysStart").onclick = () => window.LTGStays && window.LTGStays.startNew();
    const r = $("#resumeBtn");
    if (r) r.onclick = () => { S.tripId = null; openResults(); };
    bindTripList(flow);
  }

  function tripSummary(a) {
    const s = parseDate(a.start), e = new Date(s); e.setDate(e.getDate() + Number(a.days) - 1);
    return `${fmtDate(s, { day: "numeric", month: "short" })} – ${fmtDate(e, { day: "numeric", month: "short" })} · ${plural(Number(a.days), "day")} · ${optLabel("pace", a.pace)} pace`;
  }
  function tripCard(t, withDate = false) {
    return `<li class="trip" data-id="${t.id}">
      <button class="trip-open" data-open="${t.id}">
        <span class="trip-name">${esc(t.name)}</span>
        <span class="trip-meta">${esc(tripSummary(t.answers))}${withDate && t.savedAt ? ` · saved ${fmtDate(new Date(t.savedAt), { day: "numeric", month: "short" })}` : ""}</span>
        <span class="tags">${t.answers.themes.map((x) => `<span class="tag">${esc(THEMES[x].label)}</span>`).join("")}</span>
      </button>
      <button class="icon-btn danger" data-del="${t.id}" aria-label="Delete ${esc(t.name)}" title="Delete">${icon("trash")}</button>
    </li>`;
  }
  function bindTripList(root) {
    $$("[data-open]", root).forEach((b) => b.onclick = () => {
      const t = trips().find((x) => x.id === b.dataset.open);
      if (!t) return;
      S.answers = { ...DEFAULTS, ...t.answers }; S.tripId = t.id; openResults();
    });
    $$("[data-del]", root).forEach((b) => b.onclick = () => {
      if (b.dataset.armed) {
        setTrips(trips().filter((x) => x.id !== b.dataset.del));
        if (S.tripId === b.dataset.del) S.tripId = null;
        toast("Trip deleted");
        updateSavedCount();
        if (S.screen === "saved") renderSaved(); else renderHome();
        if (S.screen === "results") renderHeaderActions();
      } else {
        b.dataset.armed = "1"; b.classList.add("armed"); b.innerHTML = "Delete?";
        setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.classList.remove("armed"); b.innerHTML = icon("trash"); } }, 3000);
      }
    });
  }

  // ═════════════ HOW TO USE ═════════════
  function renderGuide() {
    if (watchId !== null) stopLocate();
    show("guide");
    const steps = [
      ["plus", "Plan your trip", `Tap <b>Start a new plan</b> and answer nine short questions: how many days (1 to 30), your arrival date, what you enjoy, your pace and budget. Check your answers on the last screen, then tap <b>Build my plan</b>.`],
      ["list", "Follow your days", `Each day has its own tab. Stops are in walking order with rough times, a lunch idea and an evening plan. Tap a place name to see it on the map, or <b>Directions</b> for walking directions. Stays of a week or more include day trips out of London and a free day each week.`],
      ["map", "Use the map", `On a phone, switch between <b>List</b> and <b>Map</b> just under the title. Numbered pins follow the day's order. The layers button switches between a detailed and a simple map, and <b>Key</b> explains the colours.`],
      ["locate", "See where you are", `Tap the target button on the map and allow location when asked. A blue dot follows you, and the bar at the top shows how far you are from the nearest stop. Tap <b>Stop</b> to turn it off. Your location stays on your phone.`],
      ["bookmark", "Save, compare and share", `Tap <b>Save this plan</b> and give it a name. Start another plan from the <b>Plan</b> tab to try different answers, and open any saved plan from the <b>Saved</b> tab. Plans are kept in this browser on this device. Tap <b>Share</b> to send a plan to friends by link, WhatsApp or email: they see the same plan and map and can save their own copy. Tap <b>Print</b> for a paper copy with a checklist, sketch map and route QR code for each day.`],
      ["download", "Use it without internet", `Open the app once while online and it keeps working offline. Before you travel, open your plan and tap <b>Save map offline</b> so the map of your stops is stored too. To add it to your home screen: on iPhone tap Share, then <b>Add to Home Screen</b>; on Android open the browser menu and tap <b>Install app</b>.`],
      ["bed", "Find a place to stay", `Tap the <b>Stays</b> tab (or <b>Find a stay</b> on the home screen). Answer a few questions about dates, guests, budget and location, and get good-value hotels and aparthotels in zones 1–6 plus Airbnb neighbourhoods to search, each with links to check live prices. Tap <b>Save this search</b> to keep it in the <b>Saved</b> tab, or <b>Share</b> to send the same shortlist to friends.`],
      ["star", "Explore more", `<b>Explore</b> lists every place, best matches first, with filters by type. <b>Walks</b> has classic walking routes, and <b>Events</b> shows what's on during your dates.`],
    ];
    flow.innerHTML = `
      <div class="flow-inner">
        <section class="card guide">
          <p class="eyebrow">How to use</p>
          <h1>Your London plan in eight steps</h1>
          <ol class="guide-steps">${steps.map(([ic, t, b], i) => `
            <li><span class="g-ic">${icon(ic)}</span><div><h2><span class="g-num">${i + 1}.</span> ${t}</h2><p>${b}</p></div></li>`).join("")}
          </ol>
          <div class="guide-tips">
            <h2>Good to know</h2>
            <ul>
              <li>Times are estimates. Opening hours, prices and event dates change, so check official websites and book timed tickets for big attractions.</li>
              <li>Pay for buses and the Tube by tapping a contactless card or phone. A daily cap limits what you spend.</li>
              <li>Many of the biggest museums are free. Choose <b>Mostly free</b> for budget to favour them.</li>
            </ul>
          </div>
          <div class="row-actions">
            <button class="btn primary lg" id="guideStart">${icon("plus")}Start a new plan</button>
            <button class="btn lg" id="guideBack">${icon("back")}Back</button>
          </div>
        </section>
      </div>`;
    $("#guideStart").onclick = () => { S.answers = { ...DEFAULTS }; S.tripId = null; S.step = 0; renderWizard(); };
    $("#guideBack").onclick = () => (S.plan && S.lastScreen === "results" ? (show("results"), setMobileView("list"), renderPane()) : renderHome());
  }

  // ═════════════ WIZARD ═════════════
  function renderWizard() {
    show("wizard");
    const total = QUESTIONS.length;
    const review = S.step >= total;
    const q = QUESTIONS[S.step];
    const val = q && S.answers[q.key];
    const segs = Array.from({ length: total + 1 }, (_, i) => `<span class="${i < S.step ? "done" : i === S.step ? "now" : ""}"></span>`).join("");
    let body = "", canNext = true;

    if (review) {
      body = `<dl class="review">${QUESTIONS.map((qq, i) => `
        <div class="review-row"><dt>${esc(qq.title.replace(/\?$/, ""))}</dt>
        <dd>${esc(optLabel(qq.key, S.answers[qq.key]))}</dd>
        <button class="link-btn" data-goto="${i}">Change</button></div>`).join("")}</dl>`;
    } else if (q.type === "days") {
      const n = clampDays(val);
      body = `<div class="days-pick">
          <div class="stepper">
            <button class="step-btn" data-d="-1" aria-label="One day fewer" ${n <= MIN_DAYS ? "disabled" : ""}>−</button>
            <output id="daysOut" aria-live="polite"><b>${n}</b><span>${n === 1 ? "day" : "days"}</span></output>
            <button class="step-btn" data-d="1" aria-label="One day more" ${n >= MAX_DAYS ? "disabled" : ""}>+</button>
          </div>
          <input type="range" id="daysRange" min="${MIN_DAYS}" max="${MAX_DAYS}" value="${n}" aria-label="Number of days">
          <div class="range-ends"><span>1</span><span>30</span></div>
          <div class="quick" role="group" aria-label="Quick picks">${[2, 3, 5, 7, 10, 14, 21, 30].map((d) => `<button class="quick-btn ${d === n ? "on" : ""}" data-q="${d}">${d}</button>`).join("")}</div>
          <p class="hint center" id="daysHint">${esc(daysHint(n))}</p>
        </div>`;
    } else if (q.type === "date") {
      const s = parseDate(val || todayISO()), e = new Date(s); e.setDate(e.getDate() + Number(S.answers.days) - 1);
      body = `<label class="field"><span>Arrival date</span><input type="date" id="dateInput" min="${todayISO()}" value="${esc(val || todayISO())}"></label>
        <p class="hint" id="dateHint">Your plan runs ${fmtDate(s, { weekday: "long", day: "numeric", month: "long" })} to ${fmtDate(e, { weekday: "long", day: "numeric", month: "long" })}.</p>`;
    } else if (q.type === "multi") {
      canNext = (val || []).length > 0;
      body = `<div class="chip-grid" role="group" aria-label="${esc(q.title)}">${q.options.map((o) => {
        const on = (val || []).includes(o.v);
        return `<button class="pick ${on ? "on" : ""}" data-v="${esc(o.v)}" aria-pressed="${on}">${icon("check", "tick")}<span>${esc(o.l)}</span></button>`;
      }).join("")}</div>
      <p class="hint" id="multiHint">${canNext ? `${val.length} selected` : "Choose at least one"}</p>`;
    } else {
      body = `<div class="opts cols-${q.cols || 1}" role="radiogroup" aria-label="${esc(q.title)}">${q.options.map((o) => {
        const on = String(val) === String(o.v);
        return `<button class="opt ${on ? "on" : ""}" role="radio" aria-checked="${on}" data-v="${esc(o.v)}">
          <span class="radio" aria-hidden="true"></span>
          <span class="opt-text"><span class="opt-l">${esc(o.l)}</span>${o.d ? `<span class="opt-d">${esc(o.d)}</span>` : ""}</span></button>`;
      }).join("")}</div>`;
    }

    flow.innerHTML = `
      <div class="flow-inner narrow">
        <section class="card wizard" aria-labelledby="qTitle">
          <div class="wiz-top">
            <span class="step-label">${review ? "Review your answers" : `Question ${S.step + 1} of ${total}`}</span>
            <button class="icon-btn" id="wizClose" aria-label="Close and go home" title="Close">${icon("close")}</button>
          </div>
          <div class="segments" aria-hidden="true">${segs}</div>
          <h2 id="qTitle">${review ? "Ready to build your plan?" : esc(q.title)}</h2>
          ${review ? `<p class="sub">Check your answers. You can change any of them.</p>` : q.sub ? `<p class="sub">${esc(q.sub)}</p>` : ""}
          <div class="wiz-body">${body}</div>
          <div class="wiz-nav">
            <button class="btn" id="wizBack" ${S.step === 0 ? "disabled" : ""}>${icon("back")}Back</button>
            <button class="btn primary" id="wizNext" ${canNext ? "" : "disabled"}>${review ? "Build my plan" : "Next"}${review ? "" : icon("next")}</button>
          </div>
        </section>
      </div>`;

    $("#wizClose").onclick = renderHome;
    $("#wizBack").onclick = () => { S.step = Math.max(0, S.step - 1); renderWizard(); };
    $("#wizNext").onclick = wizNext;
    $$("[data-goto]").forEach((b) => b.onclick = () => { S.step = +b.dataset.goto; renderWizard(); });

    const setDays = (n) => {
      n = clampDays(n); S.answers.days = n;
      $("#daysOut").innerHTML = `<b>${n}</b><span>${n === 1 ? "day" : "days"}</span>`;
      $("#daysRange").value = n;
      $("#daysHint").textContent = daysHint(n);
      $$(".step-btn").forEach((b) => { b.disabled = (+b.dataset.d < 0 && n <= MIN_DAYS) || (+b.dataset.d > 0 && n >= MAX_DAYS); });
      $$(".quick-btn").forEach((b) => b.classList.toggle("on", +b.dataset.q === n));
    };
    $$(".step-btn").forEach((b) => b.onclick = () => setDays(S.answers.days + +b.dataset.d));
    $$(".quick-btn").forEach((b) => b.onclick = () => setDays(+b.dataset.q));
    const dr = $("#daysRange"); if (dr) dr.oninput = () => setDays(+dr.value);

    const di = $("#dateInput");
    if (di) di.oninput = () => {
      if (!di.value) return;
      S.answers.start = di.value;
      const s = parseDate(di.value), e = new Date(s); e.setDate(e.getDate() + Number(S.answers.days) - 1);
      $("#dateHint").textContent = `Your plan runs ${fmtDate(s, { weekday: "long", day: "numeric", month: "long" })} to ${fmtDate(e, { weekday: "long", day: "numeric", month: "long" })}.`;
    };
    $$(".pick").forEach((b) => b.onclick = () => {
      const set = new Set(S.answers.themes);
      set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v);
      S.answers.themes = Object.keys(THEMES).filter((t) => set.has(t));
      const on = set.has(b.dataset.v);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
      $("#wizNext").disabled = !set.size;
      $("#multiHint").textContent = set.size ? `${set.size} selected` : "Choose at least one";
    });
    $$(".opt").forEach((b) => b.onclick = () => {
      const opt = q.options.find((o) => String(o.v) === b.dataset.v);
      S.answers[q.key] = opt.v;
      $$(".opt").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
      setTimeout(wizNext, 180);
    });
    const focusEl = $(".opt.on") || $(".opt") || $(".pick") || di || dr || $("#wizNext");
    if (focusEl && !isMobile()) focusEl.focus({ preventScroll: true });
  }

  function wizNext() {
    store.set(K.last, S.answers);
    if (S.step < QUESTIONS.length) { S.step++; renderWizard(); }
    else { showLoader(Number(S.answers.days)); openResults(); }
  }

  // ═════════════ LOADING SCREEN ═════════════
  // A short, playful "building your plan" screen (3–5 s) shown after the wizard.
  // The real plan and map render underneath it, so they're ready when it fades.
  const L_RED = "#c8102e", L_NAVY = "#14284b", L_GOLD = "#e3a812", L_BLUE = "#4b8fd1", L_DARK = "#1f1d1a", L_SKIN = "#f2c9a0", L_WIN = "#dff0fb";
  const LONDON_ICONS = [
    ["Big Ben", `<rect x="25" y="20" width="14" height="36" fill="${L_NAVY}"/><path d="M25 20 L32 4 L39 20z" fill="${L_NAVY}"/><rect x="23" y="17" width="18" height="4" rx="1" fill="${L_GOLD}"/><circle cx="32" cy="29" r="5" fill="${L_GOLD}"/><path d="M32 26v3l2 1.5" stroke="${L_NAVY}" stroke-width="1.4" fill="none" stroke-linecap="round"/><rect x="29" y="38" width="6" height="7" rx="3" fill="${L_WIN}"/><rect x="20" y="55" width="24" height="5" rx="1" fill="${L_NAVY}"/>`],
    ["Double-decker bus", `<rect x="6" y="12" width="52" height="38" rx="7" fill="${L_RED}"/><rect x="11" y="17" width="42" height="9" rx="2" fill="${L_WIN}"/><rect x="11" y="31" width="30" height="9" rx="2" fill="${L_WIN}"/><rect x="45" y="31" width="8" height="15" rx="1.5" fill="${L_WIN}"/><rect x="6" y="27.5" width="52" height="2" fill="#a00c24"/><circle cx="18" cy="50" r="5.5" fill="${L_DARK}"/><circle cx="46" cy="50" r="5.5" fill="${L_DARK}"/><circle cx="18" cy="50" r="2" fill="#bbb"/><circle cx="46" cy="50" r="2" fill="#bbb"/>`],
    ["Red phone box", `<rect x="19" y="5" width="26" height="6" rx="3" fill="${L_RED}"/><rect x="21" y="10" width="22" height="48" rx="1.5" fill="${L_RED}"/><rect x="24" y="13" width="16" height="4" fill="${L_DARK}"/><rect x="25" y="20" width="14" height="27" fill="${L_WIN}"/><path d="M29.7 20v27M34.3 20v27M25 26.7h14M25 33.4h14M25 40.1h14" stroke="${L_RED}" stroke-width="1.4"/><rect x="18" y="57" width="28" height="3" rx="1" fill="#8a0a1f"/>`],
    ["Tower Bridge", `<path d="M2 52c5 0 5 3 10 3s5-3 10-3 5 3 10 3 5-3 10-3 5 3 10 3 5-3 10-3" stroke="${L_BLUE}" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="14" y="16" width="10" height="34" fill="#8a96a8"/><rect x="40" y="16" width="10" height="34" fill="#8a96a8"/><path d="M13 16l6-9 6 9zM39 16l6-9 6 9z" fill="${L_NAVY}"/><rect x="24" y="19" width="16" height="4" fill="${L_NAVY}"/><rect x="2" y="38" width="60" height="4" fill="${L_NAVY}"/><rect x="17" y="24" width="4" height="6" rx="2" fill="${L_WIN}"/><rect x="43" y="24" width="4" height="6" rx="2" fill="${L_WIN}"/><path d="M2 36q6-10 12-14M62 36q-6-10-12-14" stroke="${L_NAVY}" stroke-width="2" fill="none"/>`],
    ["London Eye", `<circle cx="32" cy="27" r="20" fill="none" stroke="${L_NAVY}" stroke-width="2.5"/><path d="M32 7v40M12 27h40M17.9 12.9l28.2 28.2M46.1 12.9L17.9 41.1" stroke="${L_NAVY}" stroke-width="1" opacity=".55"/><g fill="${L_BLUE}"><circle cx="32" cy="7" r="2.6"/><circle cx="52" cy="27" r="2.6"/><circle cx="32" cy="47" r="2.6"/><circle cx="12" cy="27" r="2.6"/><circle cx="46.1" cy="12.9" r="2.6"/><circle cx="46.1" cy="41.1" r="2.6"/><circle cx="17.9" cy="41.1" r="2.6"/><circle cx="17.9" cy="12.9" r="2.6"/></g><path d="M32 27L22 59M32 27l10 32" stroke="${L_NAVY}" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="27" r="3" fill="${L_RED}"/>`],
    ["Black cab", `<path d="M8 44v-9c0-3 2-5 5-6l6-11c1-2 3-3 5-3h16c2 0 4 1 5 3l6 11c3 1 5 3 5 6v9z" fill="${L_DARK}"/><path d="M21 27l4-8h6v8zM35 19h5l4 8h-9z" fill="${L_WIN}"/><rect x="27" y="11" width="10" height="4" rx="1.5" fill="${L_GOLD}"/><circle cx="18" cy="45" r="6" fill="#3a3733"/><circle cx="46" cy="45" r="6" fill="#3a3733"/><circle cx="18" cy="45" r="2.4" fill="#bbb"/><circle cx="46" cy="45" r="2.4" fill="#bbb"/><rect x="52" y="34" width="5" height="3" rx="1" fill="${L_GOLD}"/>`],
    ["Royal guard", `<path d="M20 28c0-14 5-22 12-22s12 8 12 22z" fill="${L_DARK}"/><rect x="24" y="27" width="16" height="13" rx="6" fill="${L_SKIN}"/><path d="M24 34q8 7 16 0" stroke="${L_GOLD}" stroke-width="1.6" fill="none"/><path d="M18 60v-12c0-5 6-8 14-8s14 3 14 8v12z" fill="${L_RED}"/><path d="M32 41v19" stroke="${L_GOLD}" stroke-width="1.5" stroke-dasharray="1.5 3"/><rect x="18" y="51" width="28" height="3" fill="#f5f5f5"/>`],
    ["Crown", `<path d="M10 46l-3-26 13 11 12-19 12 19 13-11-3 26z" fill="${L_GOLD}"/><rect x="10" y="46" width="44" height="8" rx="2" fill="#c98f0a"/><circle cx="32" cy="12" r="3" fill="${L_GOLD}"/><circle cx="7" cy="20" r="2.6" fill="${L_GOLD}"/><circle cx="57" cy="20" r="2.6" fill="${L_GOLD}"/><circle cx="32" cy="36" r="4" fill="${L_RED}"/><circle cx="20" cy="39" r="2.6" fill="${L_BLUE}"/><circle cx="44" cy="39" r="2.6" fill="${L_BLUE}"/><circle cx="21" cy="50" r="1.8" fill="#fff"/><circle cx="32" cy="50" r="1.8" fill="#fff"/><circle cx="43" cy="50" r="1.8" fill="#fff"/>`],
    ["Cup of tea", `<path d="M14 26h30v12c0 9-7 15-15 15s-15-6-15-15z" fill="#fff" stroke="${L_NAVY}" stroke-width="2.5"/><path d="M44 30h3a6 6 0 0 1 0 12h-4" fill="none" stroke="${L_NAVY}" stroke-width="2.5"/><ellipse cx="29" cy="56" rx="22" ry="3.5" fill="${L_NAVY}"/><rect x="14" y="30" width="30" height="4" fill="${L_BLUE}" opacity=".6"/><path d="M22 20c-3-3 3-5 0-9M30 20c-3-3 3-5 0-9M38 20c-3-3 3-5 0-9" stroke="#9aa3ad" stroke-width="2" fill="none" stroke-linecap="round"/>`],
    ["Umbrella", `<path d="M6 32a26 22 0 0 1 52 0c-4-3-9-3-13 0-4-3-9-3-13 0-4-3-9-3-13 0-4-3-9-3-13 0z" fill="${L_NAVY}"/><path d="M32 10v-3" stroke="${L_NAVY}" stroke-width="2.5" stroke-linecap="round"/><path d="M32 32v20a5 5 0 0 1-10 0" fill="none" stroke="${L_DARK}" stroke-width="3" stroke-linecap="round"/><g fill="${L_BLUE}"><path d="M12 44l-2 5a2 2 0 0 0 4 0z"/><path d="M48 48l-2 5a2 2 0 0 0 4 0z"/><path d="M56 40l-2 5a2 2 0 0 0 4 0z"/></g>`],
  ];
  const LOADING_LINES = [
    "Minding the gap", "Polishing the Crown Jewels", "Brewing a proper cuppa", "Counting red buses",
    "Asking a Beefeater for directions", "Timing the Changing of the Guard", "Queueing very politely",
    "Charting the Thames", "Checking the weather (bring a brolly)", "Winding up Big Ben",
    "Shooing pigeons from Trafalgar Square", "Saving you a seat in the West End", "Folding the Tube map",
    "Finding the cosiest pubs", "Hailing a black cab", "Plotting your walking routes", "Raising Tower Bridge",
    "Warming up the scones", "Spinning the London Eye", "Checking which markets are open",
  ];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function showLoader(arg) {
    const o = typeof arg === "number"
      ? { count: arg, unit: "day", verb: "Planned", title: "Building your London plan", lines: LOADING_LINES, done: "Your plan is ready" }
      : arg;
    const nDays = o.count;
    const total = 2350 + Math.random() * 2000;                  // + 0.65 s finish = 3–5 seconds on screen
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // uneven progress: random pauses and bursts, ending exactly at 100%
    const marks = [[0, 0]];
    const n = 4 + Math.floor(Math.random() * 3);
    const times = Array.from({ length: n }, () => 0.08 + Math.random() * 0.8).sort((a, b) => a - b);
    let acc = 0;
    times.forEach((t) => { acc += (100 - acc) * (0.18 + Math.random() * 0.32); marks.push([t, Math.min(acc, 96)]); });
    marks.push([0.94, 97 + Math.random() * 2], [1, 100]);
    const progressAt = (f) => {
      for (let i = 1; i < marks.length; i++) {
        if (f <= marks[i][0]) {
          const [t0, p0] = marks[i - 1], [t1, p1] = marks[i];
          const k = (f - t0) / (t1 - t0 || 1);
          return p0 + (p1 - p0) * (1 - (1 - k) ** 3);
        }
      }
      return 100;
    };

    const el = document.createElement("div");
    el.className = "loader";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.innerHTML = `
      <div class="loader-card">
        <div class="medallion"><svg class="l-icon" viewBox="0 0 64 64" aria-hidden="true"></svg></div>
        <h2>${esc(o.title)}</h2>
        <p class="l-line"><span></span></p>
        <div class="l-bar" aria-hidden="true"><i></i></div>
        <p class="l-meta"><span class="l-days"></span><span class="l-pct">0%</span></p>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add("loading");
    const svg = $(".l-icon", el), line = $(".l-line span", el), bar = $(".l-bar i", el), pct = $(".l-pct", el), daysEl = $(".l-days", el);

    let icons = shuffle(LONDON_ICONS), ii = 0;
    const nextIcon = () => {
      if (ii >= icons.length) { const last = icons[icons.length - 1]; icons = shuffle(LONDON_ICONS); if (icons[0] === last) icons.push(icons.shift()); ii = 0; }
      const [name, art] = icons[ii++];
      svg.innerHTML = art; svg.setAttribute("aria-label", name);
      if (!reduce) { svg.classList.remove("pop"); void svg.offsetWidth; svg.classList.add("pop"); }
    };
    let lines = shuffle(o.lines), li = 0;
    const nextLine = () => {
      line.textContent = lines[li++ % lines.length] + "…";
      if (!reduce) { line.classList.remove("in"); void line.offsetWidth; line.classList.add("in"); }
    };
    nextIcon(); nextLine();

    let iconTimer, lineTimer;
    const loopIcon = () => { iconTimer = setTimeout(() => { nextIcon(); loopIcon(); }, 550 + Math.random() * 350); };
    const loopLine = () => { lineTimer = setTimeout(() => { nextLine(); loopLine(); }, 850 + Math.random() * 450); };
    loopIcon(); loopLine();

    const t0 = performance.now();
    const tick = (now) => {
      const f = Math.min(1, (now - t0) / total);
      const p = progressAt(f);
      bar.style.width = p.toFixed(1) + "%";
      pct.textContent = Math.floor(p) + "%";
      daysEl.textContent = `${o.verb} ${Math.min(nDays, Math.floor((p / 100) * nDays + 0.0001))} of ${plural(nDays, o.unit)}`;
      if (f < 1) { requestAnimationFrame(tick); return; }
      clearTimeout(iconTimer); clearTimeout(lineTimer);
      line.textContent = o.done;
      setTimeout(() => {
        el.classList.add("out");
        setTimeout(() => { el.remove(); document.body.classList.remove("loading"); if (map) map.invalidateSize(); }, reduce ? 0 : 350);
      }, 300);
    };
    requestAnimationFrame(tick);
  }

  // ═════════════ RESULTS ═════════════
  function openResults(shared = false) {
    S.shared = shared;
    S.plan = buildPlan(S.answers);
    store.set(K.last, S.answers);
    S.tab = "plan"; S.day = 0; S.exploreCat = "all"; S.exploreAll = false;
    show("results");
    initMap();
    setMobileView("list");
    renderPane();
  }

  function renderPane() {
    const a = S.answers;
    const t = currentTrip();
    pane.innerHTML = `
      <header class="trip-head">
        <p class="eyebrow">${t ? "Saved trip" : S.shared ? "Shared with you" : "Your plan"}</p>
        <h1 class="trip-title">${esc(planName())}</h1>
        <p class="trip-meta">${esc(tripSummary(a))}</p>
        <div class="tags">${a.themes.map((x) => `<span class="tag">${esc(THEMES[x].label)}</span>`).join("")}</div>
        <div class="row-actions" id="headActions"></div>
      </header>
      <nav class="tabs" role="tablist">
        ${[["plan", "Day by day"], ["explore", "Explore"], ["walks", "Walks"], ["events", "Events"]].map(([k, l]) =>
          `<button role="tab" class="tab ${S.tab === k ? "on" : ""}" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join("")}
      </nav>
      <div id="tabBody" class="tab-body"></div>
      ${kofiBox()}`;
    renderHeaderActions();
    $$("[data-tab]", pane).forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; renderPane(); });
    ({ plan: renderPlan, explore: renderExplore, walks: renderWalks, events: renderEvents })[S.tab]();
  }

  function renderHeaderActions() {
    const box = $("#headActions");
    if (!box) return;
    const t = currentTrip();
    const saved = t && sameAnswers(t.answers, S.answers);
    box.innerHTML = `
      <button class="btn ${saved ? "" : "primary"}" id="saveBtn" ${saved ? "disabled" : ""}>${icon(saved ? "check" : "bookmark")}${saved ? "Saved" : t ? "Save changes" : "Save this plan"}</button>
      <button class="btn" id="shareBtn">${icon("share")}Share</button>
      ${ARTIFACT ? "" : `<button class="btn" id="printBtn">${icon("print")}Print</button>`}
      <button class="btn" id="editBtn">${icon("edit")}Change answers</button>`;
    $("#shareBtn").onclick = openShare;
    const pb = $("#printBtn"); if (pb) pb.onclick = openPrintDialog;
    $("#saveBtn").onclick = () => {
      if (t && !saved) {
        setTrips(trips().map((x) => x.id === t.id ? { ...x, answers: { ...S.answers }, savedAt: Date.now() } : x));
        toast("Changes saved"); renderPane(); updateSavedCount();
      } else openSaveDialog();
    };
    $("#editBtn").onclick = () => { S.step = QUESTIONS.length; renderWizard(); };
  }

  // ── sharing: a link carries the answers; the plan is rebuilt from them on open
  const SITE = "https://london-tourist-guide.vercel.app/";
  const planName = () => { const t = currentTrip(); return t ? t.name : S.shared && S.sharedName ? S.sharedName : autoName(S.answers); };
  const SHARE_KEYS = { days: "d", start: "s", themes: "t", pace: "p", setting: "in", budget: "b", evenings: "e", company: "c", events: "ev" };

  function shareUrl() {
    const a = S.answers;
    const q = new URLSearchParams();
    Object.entries(SHARE_KEYS).forEach(([k, short]) => q.set(short, k === "themes" ? a.themes.join(",") : String(a[k])));
    const name = planName();
    if (name !== autoName(a)) q.set("n", name.slice(0, 60));
    const base = ARTIFACT || !location.protocol.startsWith("http") ? SITE : location.origin + location.pathname;
    return `${base}#plan&${q.toString()}`;
  }

  // read a shared link; returns answers (validated) or null
  function readSharedLink() {
    if (!location.hash.startsWith("#plan&")) return null;
    const q = new URLSearchParams(location.hash.slice(6));
    const a = { ...DEFAULTS };
    const allowed = (key, v) => { const qq = QUESTIONS.find((x) => x.key === key); return qq.options.some((o) => String(o.v) === v); };
    a.days = clampDays(q.get("d"));
    const st = q.get("s");
    if (st && /^\d{4}-\d{2}-\d{2}$/.test(st) && !isNaN(parseDate(st))) a.start = st;
    a.themes = (q.get("t") || "").split(",").filter((t) => t in THEMES);
    [["pace", "p"], ["setting", "in"], ["budget", "b"], ["evenings", "e"], ["company", "c"], ["events", "ev"]].forEach(([k, sh]) => { const v = q.get(sh); if (v && allowed(k, v)) a[k] = v; });
    const name = (q.get("n") || "").trim().slice(0, 60);
    return { answers: a, name };
  }

  function shareSummary() {
    const lines = [`${planName()} (${tripSummary(S.answers)})`, ""];
    S.plan.days.forEach((d) => {
      const when = fmtDate(d.date, { weekday: "short", day: "numeric", month: "short" });
      const what = d.kind === "free" ? "Free day" : d.stops.map((p) => p.name).join(", ");
      lines.push(`Day ${d.i + 1}, ${when}: ${d.kind === "city" ? d.title + " – " : ""}${what}${d.evening.place ? `. Evening: ${d.evening.place.name}` : ""}`);
    });
    lines.push("", `Open it with the map: ${shareUrl()}`);
    return lines.join("\n");
  }

  async function copyText(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg); }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove();
      toast(ok ? okMsg : "Couldn't copy. Select the link above and copy it yourself.");
    }
  }

  function openShare() {
    openShareDialog({
      title: "Share this plan", url: shareUrl(), short: `My London trip plan: ${planName()}. Have a look:`,
      subject: `London trip plan: ${planName()}`, text: shareSummary(),
      note: "Friends see the same plan and map, and can save their own copy. Saved plans and your location are never included.",
      linkLabel: "Link to this plan",
    });
  }
  // the share dialog, used by trip plans and stay searches
  function openShareDialog({ title, url, short, subject, text, note, linkLabel }) {
    const canNative = !!navigator.share && !ARTIFACT;
    $("#shareTitle").textContent = title;
    $("#shareBody").innerHTML = `
      <p class="muted small">${esc(note)}</p>
      <label class="field"><span>${esc(linkLabel)}</span><input id="shareLink" readonly value="${esc(url)}"></label>
      <div class="share-grid">
        ${canNative ? `<button class="share-opt" id="shNative">${icon("share")}<span>Share…</span></button>` : ""}
        <button class="share-opt" id="shCopy">${icon("link")}<span>Copy link</span></button>
        <a class="share-opt" id="shWa" href="https://wa.me/?text=${encodeURIComponent(short + " " + url)}" target="_blank" rel="noopener">${icon("chat")}<span>WhatsApp</span></a>
        <a class="share-opt" id="shMail" href="mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}">${icon("mail")}<span>Email</span></a>
        <button class="share-opt" id="shText">${icon("copy")}<span>Copy as text</span></button>
      </div>`;
    const dlg = $("#shareDialog");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    $("#shareLink").onclick = (e) => e.target.select();
    $("#shCopy").onclick = () => copyText(url, "Link copied. Paste it to your friends.");
    $("#shText").onclick = () => copyText(text, "Copied as text.");
    const n = $("#shNative");
    if (n) n.onclick = async () => {
      try { await navigator.share({ title: subject, text: short, url }); dlg.close(); }
      catch (e) { if (e && e.name !== "AbortError") toast("Sharing didn't work here. Copy the link instead."); }
    };
  }
  $("#shareClose").onclick = () => $("#shareDialog").close();

  // ── printing: a separate paper layout of the whole trip (or one day)
  const printView = $("#printView");
  function clearPrint() { printView.innerHTML = ""; document.body.classList.remove("print-ready"); }

  function qrSvg(text) {
    if (typeof qrcode !== "function") return "";
    try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); }
    catch (e) { return ""; }
  }
  function routeUrl(day) {
    const st = day.stops;
    if (!st.length) return "";
    const ll = (p) => `${p.lat},${p.lng}`;
    if (day.kind === "trip") return `https://www.google.com/maps/dir/?api=1&destination=${ll(st[0])}&travelmode=transit`;
    if (st.length === 1) return `https://www.google.com/maps/dir/?api=1&destination=${ll(st[0])}&travelmode=walking`;
    const mid = st.slice(1, -1).slice(0, 8).map(ll).join("|");
    return `https://www.google.com/maps/dir/?api=1&origin=${ll(st[0])}&destination=${ll(st[st.length - 1])}${mid ? `&waypoints=${encodeURIComponent(mid)}` : ""}&travelmode=walking`;
  }

  // small paper map: stops in order over the Thames and parks
  function miniMap(stops, color) {
    if (!stops.length || typeof BASEMAP === "undefined") return "";
    const W = 240, H = 170, pad = 22, cos = Math.cos(51.5 * Math.PI / 180);
    const xs = stops.map((p) => p.lng * cos), ys = stops.map((p) => p.lat);
    const span = 0.012;
    let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (x1 - x0 < span) { const m = (x0 + x1) / 2; x0 = m - span / 2; x1 = m + span / 2; }
    if (y1 - y0 < span * 0.7) { const m = (y0 + y1) / 2; y0 = m - span * 0.35; y1 = m + span * 0.35; }
    const k = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0));
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const P = (lat, lng) => [(W / 2 + (lng * cos - mx) * k).toFixed(1), (H / 2 - (lat - my) * k).toFixed(1)];
    const path = (pts) => pts.map(([la, ln], i) => (i ? "L" : "M") + P(la, ln).join(" ")).join("");
    const parks = Object.values(BASEMAP.parks).map((r) => `<path d="${path(r)}Z" fill="#cfe5c0"/>`).join("");
    const river = `<path d="${path(BASEMAP.thames)}" fill="none" stroke="#a9cbe6" stroke-width="${Math.max(3, 0.002 * k).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    const pts = stops.map((p) => P(p.lat, p.lng));
    const line = pts.length > 1 ? `<path d="M${pts.map((q) => q.join(" ")).join("L")}" fill="none" stroke="${color}" stroke-width="2.2"/>` : "";
    const dots = pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${color}" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${(+y + 3.6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="Inter,Arial,sans-serif">${i + 1}</text>`).join("");
    return `<svg class="pv-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sketch map of the day's stops"><rect width="${W}" height="${H}" fill="#f6f1e8"/>${parks}${river}${line}${dots}</svg>`;
  }

  function renderPrint({ scope = "all", newPage = false, tips = true } = {}) {
    const days = scope === "day" ? [S.plan.days[S.day]] : S.plan.days;
    const a = S.answers;
    const box = '<span class="pv-box" aria-hidden="true"></span>';
    const dayHtml = (day) => {
      const color = DAY_COLORS[day.i % DAY_COLORS.length];
      const idx = new Map(day.stops.map((p, i) => [p.id, i + 1]));
      const rows = day.timeline.map((e) => {
        if (e.type === "move") return `<tr class="pv-mv"><td></td><td></td><td>↳ ${esc(e.text)}</td></tr>`;
        if (e.type === "lunch") return `<tr class="pv-lunch"><td></td><td class="pv-time">${e.time ? fmtTime(e.time) : ""}</td><td><b>Lunch.</b> ${esc(e.text)}</td></tr>`;
        const p = e.place;
        return `<tr><td>${box}</td><td class="pv-time">${fmtTime(e.time)}</td><td><span class="pv-num" style="background:${color}">${idx.get(p.id)}</span><b>${esc(p.name)}</b>
          <span class="pv-meta">${esc(CATEGORIES[p.cat].label)} · about ${p.dur} h · ${COST[p.cost]}</span>${tips ? `<div class="pv-tip">${esc(p.tip)}</div>` : ""}</td></tr>`;
      }).join("");
      const url = routeUrl(day);
      const qr = url ? qrSvg(url) : "";
      const side = day.kind === "free" ? "" : `<aside class="pv-side">${day.kind === "city" ? miniMap(day.stops, color) : ""}
        ${qr ? `<div class="pv-qr-row"><div class="pv-qr">${qr}</div><span>Scan for ${day.kind === "trip" ? "train and transport directions" : "the day's walking route"} in Google Maps</span></div>` : ""}</aside>`;
      const evening = day.evening.type === "theatre" ? `<b>Evening show:</b> ${esc(day.evening.place.name)}. ${esc(day.evening.place.tip)}` : `<b>Evening:</b> ${esc(day.evening.text)}`;
      return `<section class="pv-day${newPage ? " pv-break" : ""}" style="--c:${color}">
        <header class="pv-dh"><p class="pv-eyebrow">Day ${day.i + 1} · ${fmtDate(day.date, { weekday: "long", day: "numeric", month: "long" })}</p><h2>${esc(day.title)}</h2></header>
        ${day.events.length ? `<p class="pv-events">★ On today: ${day.events.map((e) => esc(e.name)).join(" · ")}</p>` : ""}
        <div class="pv-body${side ? "" : " full"}">
          <div>${day.kind === "free"
            ? `<ul class="pv-ideas">${day.ideas.map((x) => `<li>${box}<span>${esc(x)}</span></li>`).join("")}</ul>`
            : `<table class="pv-tl"><tbody>${rows}</tbody></table>`}
            <p class="pv-foot">${evening}</p>
            ${day.walk ? `<p class="pv-foot"><b>Walk it:</b> ${esc(day.walk.name)} (${day.walk.km} km), linking several of today's stops.</p>` : ""}
          </div>
          ${side}
        </div>
      </section>`;
    };
    const overview = S.plan.days.map((d) => `<tr><td><b>${d.i + 1}</b></td><td>${fmtDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</td><td>${esc(d.title)}</td><td class="pv-c">${d.kind === "free" ? "–" : d.stops.length}</td></tr>`).join("");
    const shareQr = qrSvg(shareUrl());
    printView.innerHTML = `
      <div class="pv">
        ${scope === "all" ? `
        <section class="pv-cover">
          <p class="pv-brand"><span class="pv-logo">LT</span>London Trip Planner</p>
          <h1>${esc(planName())}</h1>
          <p class="pv-summary">${esc(tripSummary(a))}</p>
          <p class="pv-themes">${a.themes.map((t) => esc(THEMES[t].label)).join(" · ")}</p>
          <div class="pv-cover-grid">
            <table class="pv-overview"><thead><tr><th>Day</th><th>Date</th><th>Plan</th><th class="pv-c">Stops</th></tr></thead><tbody>${overview}</tbody></table>
            ${shareQr ? `<div class="pv-share"><div class="pv-qr big">${shareQr}</div><p>Scan to open this plan with the live map on your phone.</p></div>` : ""}
          </div>
          <div class="pv-good"><b>Good to know</b>
            <ul><li>Tick the boxes as you go. Times are estimates, so move things around as you like.</li>
            <li>Opening hours, prices and event dates change. Check official websites and book timed tickets for big attractions.</li>
            <li>Tap a contactless card or phone on buses and the Tube; a daily cap limits what you spend.</li>
            <li>In an emergency call 999. For non-urgent medical help call 111.</li></ul></div>
        </section>` : ""}
        ${days.map(dayHtml).join("")}
        <p class="pv-end">Printed ${fmtDate(new Date(), { day: "numeric", month: "long", year: "numeric" })} from london-tourist-guide.vercel.app</p>
      </div>`;
    document.body.classList.add("print-ready");
  }

  function openPrintDialog() {
    const dlg = $("#printDialog");
    $("#printDayLabel").textContent = `Just day ${S.day + 1} (${fmtDate(S.plan.days[S.day].date, { weekday: "short", day: "numeric", month: "short" })})`;
    $("#printAllLabel").textContent = `Whole trip (${plural(S.plan.days.length, "day")}) with a cover page`;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  $("#printForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    renderPrint({ scope: f.scope.value, newPage: f.newPage.checked, tips: f.tips.checked });
    $("#printDialog").close();
    setTimeout(() => window.print(), 60);
  });
  $("#printCancel").onclick = () => $("#printDialog").close();
  // Ctrl+P / browser menu on a plan prints the whole trip too
  // (only when nothing was prepared by the Print button; cleared once printing is done)
  window.addEventListener("beforeprint", () => { if (!printView.innerHTML && S.screen === "results" && S.plan) renderPrint(); });
  window.addEventListener("afterprint", () => setTimeout(clearPrint, 500));

  // ── save dialog
  // a small "name it and save" dialog, shared by trip plans and stay searches
  let onNamed = null;
  function askName(title, defaultName, cb) {
    const dlg = $("#saveDialog"), input = $("#tripName");
    $("#saveTitle").textContent = title;
    input.value = defaultName;
    onNamed = cb;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    input.select();
  }
  function openSaveDialog() {
    askName("Save this plan", planName(), (typed) => {
      const name = typed || autoName(S.answers);
      const id = "t" + Date.now().toString(36);
      const ok = setTrips([{ id, name, answers: { ...S.answers }, savedAt: Date.now() }, ...trips()]);
      if (!ok) { toast("Couldn't save: this browser is blocking storage."); return; }
      S.tripId = id; toast(`Saved "${name}"`); renderPane(); updateSavedCount();
    });
  }
  $("#saveForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#tripName").value.trim();
    $("#saveDialog").close();
    const cb = onNamed; onNamed = null;
    if (cb) cb(name);
  });
  $("#saveCancel").onclick = () => $("#saveDialog").close();

  // ── Saved trips page (the Saved tab)
  function renderSaved() {
    show("saved");
    const list = [...trips()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    const stays = window.LTGStays ? window.LTGStays.savedList() : [];
    const total = list.length + stays.length;
    const stayCard = (x) => `<li class="trip" data-id="${x.id}">
      <button class="trip-open" data-sopen="${x.id}">
        <span class="trip-name">${esc(x.name)}</span>
        <span class="trip-meta">${esc(x.summary)}${x.savedAt ? ` · saved ${fmtDate(new Date(x.savedAt), { day: "numeric", month: "short" })}` : ""}</span>
      </button>
      <button class="icon-btn danger" data-sdel="${x.id}" aria-label="Delete ${esc(x.name)}" title="Delete">${icon("trash")}</button>
    </li>`;
    flow.innerHTML = `
      <div class="flow-inner">
        <header class="page-head">
          <p class="eyebrow">Saved</p>
          <h1>${total ? `Your saved plans and stays <span class="count">${total}</span>` : "Nothing saved yet"}</h1>
          <p class="muted">Kept in this browser on this device. Open one to see it on the map or share it.</p>
        </header>
        ${total ? `
          <section class="saved-group" aria-labelledby="svTrips">
            <h2 id="svTrips">${icon("map")}Trip plans <span class="muted small">${list.length}</span></h2>
            ${list.length ? `<ul class="trip-list">${list.map((t) => tripCard(t, true)).join("")}</ul>` : `<p class="hint">No saved plans yet.</p>`}
            <div class="row-actions"><button class="btn" id="savedNew">${icon("plus")}Start a new plan</button></div>
          </section>
          <section class="saved-group" aria-labelledby="svStays">
            <h2 id="svStays">${icon("bed")}Stay searches <span class="muted small">${stays.length}</span></h2>
            ${stays.length ? `<ul class="trip-list">${stays.map(stayCard).join("")}</ul>` : `<p class="hint">No saved stay searches yet.</p>`}
            <div class="row-actions"><button class="btn" id="savedStay">${icon("bed")}Find a place to stay</button></div>
          </section>` : `
          <section class="card empty-state">
            <span class="es-ic">${icon("bookmark")}</span>
            <h2>Save plans and stays to find them here</h2>
            <p class="muted">Build a plan and tap <b>Save this plan</b>, or find a place to stay and tap <b>Save this search</b>. Save a few with different answers to compare them.</p>
            <div class="row-actions">
              <button class="btn primary lg" id="savedNew">${icon("plus")}Start a new plan</button>
              <button class="btn lg" id="savedStay">${icon("bed")}Find a place to stay</button>
            </div>
          </section>`}
        ${kofiBox()}
      </div>`;
    $("#savedNew").onclick = () => { S.answers = { ...DEFAULTS }; S.tripId = null; S.step = 0; renderWizard(); };
    $("#savedStay").onclick = () => window.LTGStays && window.LTGStays.startNew();
    bindTripList(flow);
    $$("[data-sopen]", flow).forEach((b) => b.onclick = () => window.LTGStays.openSaved(b.dataset.sopen));
    $$("[data-sdel]", flow).forEach((b) => b.onclick = () => {
      if (b.dataset.armed) { window.LTGStays.deleteSaved(b.dataset.sdel); toast("Stay search deleted"); updateSavedCount(); renderSaved(); return; }
      b.dataset.armed = "1"; b.classList.add("armed"); b.innerHTML = "Delete?";
      setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.classList.remove("armed"); b.innerHTML = icon("trash"); } }, 3000);
    });
  }
  function updateSavedCount() {
    const n = trips().length + (window.LTGStays ? window.LTGStays.savedList().length : 0);
    const c = $("#savedCount"); c.textContent = n; c.hidden = !n;
  }

  // ── Day by day
  function renderPlan() {
    const body = $("#tabBody");
    const day = S.plan.days[S.day];
    const color = DAY_COLORS[S.day % DAY_COLORS.length];
    const offline = store.get(K.offline, null);
    const stopIdx = new Map(day.stops.map((p, i) => [p.id, i + 1]));

    const tl = day.timeline.map((e) => {
      if (e.type === "move") return `<li class="tl-move">${icon(e.text.startsWith("Walk") ? "walk" : day.kind === "trip" ? "train" : "route")}${esc(e.text)}</li>`;
      if (e.type === "lunch") return `<li class="tl-item tl-note"><span class="tl-time">${e.time ? fmtTime(e.time) : ""}</span><span class="tl-mark note">${icon("lunch")}</span>
        <div class="tl-main"><b>Lunch</b><span class="muted">${esc(e.text)}</span></div></li>`;
      const p = e.place;
      return `<li class="tl-item"><span class="tl-time">${fmtTime(e.time)}</span><span class="tl-mark" style="--c:${color}">${stopIdx.get(p.id)}</span>
        <div class="tl-main">
          <button class="place-link" data-focus="${p.id}">${esc(p.name)}</button>
          <span class="meta">${esc(CATEGORIES[p.cat].label)} · about ${p.dur} h · ${COST[p.cost]}</span>
          ${whyLine(p) ? `<span class="why">${esc(whyLine(p))}</span>` : ""}
          <span class="tip">${esc(p.tip)}</span>
          <a class="dir-link" href="${dirUrl(p)}" target="_blank" rel="noopener">Directions ${icon("next")}</a>
        </div></li>`;
    }).join("");

    const ev = day.evening.type === "theatre"
      ? `<b>Evening show</b><span><button class="place-link inline" data-focus="${day.evening.place.id}">${esc(day.evening.place.name)}</button>. ${esc(day.evening.place.tip)}</span>`
      : `<b>Evening</b><span>${esc(day.evening.text)}</span>`;

    body.innerHTML = `
      <div class="daybar" role="tablist" aria-label="Days">
        ${S.plan.days.map((d, i) => `<button class="daychip ${i === S.day ? "on" : ""}" style="--c:${DAY_COLORS[i % DAY_COLORS.length]}" data-day="${i}" role="tab" aria-selected="${i === S.day}" title="${esc(d.title)}">
          <span class="dc-num">Day ${i + 1}${d.kind === "trip" ? " · Trip" : d.kind === "free" ? " · Free" : ""}</span><span class="dc-date">${fmtDate(d.date, { weekday: "short", day: "numeric" })}</span></button>`).join("")}
      </div>
      <article class="day" style="--c:${color}">
        <header class="day-head">
          <div>
            <p class="eyebrow" style="color:${color}">Day ${S.day + 1} · ${fmtDate(day.date, { weekday: "long", day: "numeric", month: "long" })}</p>
            <h2>${esc(day.title)}</h2>
            <p class="muted small">${day.kind === "trip" ? `Out of London · ${esc(day.stops[0].from)}` : day.kind === "free" ? "No fixed plan, just ideas" : `${plural(day.stops.length, "stop")}${day.walk ? ` · ${esc(day.walk.name)} walk` : ""}`}</p>
          </div>
          ${day.stops.length ? `<button class="btn sm only-mobile" id="dayOnMap">${icon("map")}Map</button>` : ""}
        </header>
        ${day.events.length ? `<div class="ev-row">${day.events.map((e) => `<span class="ev-chip">${icon("star")}${esc(e.name)}</span>`).join("")}</div>` : ""}
        ${day.kind === "free" ? `<ul class="ideas">${day.ideas.map((x) => `<li>${icon("sun")}<span>${esc(x)}</span></li>`).join("")}</ul>` : `<ol class="timeline">${tl}</ol>`}
        <div class="day-foot">
          <div class="foot-row">${icon("moon")}<div>${ev}</div></div>
          ${day.walk ? `<div class="foot-row">${icon("walk")}<div><b>Walk it</b><span><button class="place-link inline" data-walk="${day.walk.id}">${esc(day.walk.name)}</button> (${day.walk.km} km) links several of today's stops.</span></div></div>` : ""}
        </div>
      </article>
      <div class="day-nav">
        <button class="btn" data-step="-1" ${S.day === 0 ? "disabled" : ""}>${icon("back")}Previous day</button>
        <button class="btn" data-step="1" ${S.day === S.plan.days.length - 1 ? "disabled" : ""}>Next day${icon("next")}</button>
      </div>
      ${ARTIFACT ? `
      <section class="panel">
        <div><b>Full street map, location and offline use</b><p class="muted small">This shared copy shows a simplified map. Open the full version for detailed streets, your live location and offline use.</p></div>
        <a class="btn" href="https://london-tourist-guide.vercel.app" target="_blank" rel="noopener">Open full version${icon("next")}</a>
      </section>` : `
      <section class="panel offline-panel">
        <div><b>Use it offline</b><p class="muted small">${offline ? `Map saved for offline use on ${fmtDate(new Date(offline.at), { day: "numeric", month: "short" })} (${offline.count} map pieces).` : "Save the map around your plan so it works without internet. The app itself already works offline once loaded."}</p></div>
        <button class="btn" id="offlineBtn">${icon("download")}${offline ? "Update offline map" : "Save map offline"}</button>
      </section>`}
      <p class="disclaimer">Times are estimates. Opening hours, prices and event dates change, so check official websites and book timed tickets for big attractions. Contactless cards work on all buses and the Tube, with a daily fare cap.</p>`;

    $$("[data-day]", body).forEach((b) => b.onclick = () => { S.day = +b.dataset.day; renderPlan(); scrollPaneTop(); });
    $$("[data-step]", body).forEach((b) => b.onclick = () => { S.day += +b.dataset.step; renderPlan(); scrollPaneTop(); });
    const dm = $("#dayOnMap"); if (dm) dm.onclick = () => setMobileView("map");
    bindFocus(body);
    $$("[data-walk]", body).forEach((b) => b.onclick = () => { setMobileView("map"); showWalk(WALKS.find((w) => w.id === b.dataset.walk)); });
    const ob = $("#offlineBtn"); if (ob) ob.onclick = () => downloadOffline(ob);
    const chip = $(".daychip.on", body); if (chip) chip.scrollIntoView({ block: "nearest", inline: "center" });
    showDay(day);
  }
  function scrollPaneTop() { const bar = $(".daybar", pane); if (bar) bar.scrollIntoView({ block: "start" }); }

  function whyLine(p) {
    if (!p.matches || !p.matches.length) return p.must ? "Iconic must-see" : "";
    return (p.must ? "Must-see · " : "") + p.matches.map((t) => THEMES[t].label).join(", ");
  }
  const dirUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=${p.cat === "daytrip" ? "transit" : "walking"}`;

  function bindFocus(root) {
    $$("[data-focus]", root).forEach((b) => b.onclick = () => focusPlace(b.dataset.focus));
  }

  // ── Explore
  function renderExplore() {
    const body = $("#tabBody");
    const list = S.plan.scored.filter((p) => S.exploreCat === "all" || p.cat === S.exploreCat).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const LIMIT = 10;
    const shown = S.exploreAll ? list : list.slice(0, LIMIT);
    body.innerHTML = `
      <div class="filter-row" role="group" aria-label="Filter by type">
        <button class="filter ${S.exploreCat === "all" ? "on" : ""}" data-c="all">All</button>
        ${Object.entries(CATEGORIES).map(([k, c]) => `<button class="filter ${S.exploreCat === k ? "on" : ""}" data-c="${k}"><i style="background:${c.color}"></i>${c.label}</button>`).join("")}
      </div>
      <p class="muted small">${list.length} places, best matches first.</p>
      <ul class="plist">${shown.map((p) => `
        <li><button class="pitem" data-focus="${p.id}"><i class="dot" style="background:${CATEGORIES[p.cat].color}"></i>
          <span class="pitem-main"><span class="pitem-title">${esc(p.name)}${p.must ? '<span class="badge">Must-see</span>' : ""}</span>
          <span class="meta">${esc(areaName(p))} · ${COST[p.cost]} · ${p.indoor === true ? "Indoors" : p.indoor === false ? "Outdoors" : "Indoors and out"}</span>
          <span class="desc">${esc(p.desc)}</span></span></button></li>`).join("")}
      </ul>
      ${list.length > LIMIT ? `<button class="btn block" id="more">${S.exploreAll ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}`;
    $$(".filter", body).forEach((b) => b.onclick = () => { S.exploreCat = b.dataset.c; S.exploreAll = false; renderExplore(); });
    const more = $("#more"); if (more) more.onclick = () => { S.exploreAll = !S.exploreAll; renderExplore(); };
    bindFocus(body);
    showPlaces(list);
  }

  // ── Walks
  function renderWalks() {
    const body = $("#tabBody");
    const score = (w) => w.themes.filter((t) => S.answers.themes.includes(t)).length;
    const ranked = [...WALKS].sort((a, b) => score(b) - score(a));
    body.innerHTML = `<p class="muted small">Classic routes, best matches first. Tap one to see it on the map.</p>
      <ul class="plist">${ranked.map((w) => `
      <li><button class="pitem" data-walk="${w.id}"><span class="walk-ic">${icon("walk")}</span>
        <span class="pitem-main"><span class="pitem-title">${esc(w.name)}</span>
        <span class="meta">${w.km} km · ${esc(w.time)} · ${esc(CLUSTERS[w.cluster].name)}</span>
        <span class="desc">${esc(w.desc)}</span></span></button></li>`).join("")}</ul>`;
    $$("[data-walk]", body).forEach((b) => b.onclick = () => { setMobileView("map"); showWalk(WALKS.find((w) => w.id === b.dataset.walk)); });
    showWalk(ranked[0]);
  }

  // ── Events
  function renderEvents() {
    const body = $("#tabBody");
    const md = (a) => fmtDate(new Date(2000, a[0] - 1, a[1]), { day: "numeric", month: "short" });
    const during = S.answers.events === "yes" ? S.plan.tripEvents : EVENTS.filter((e) => !e.yearRound && S.plan.dates.some((d) => Engine.eventActive(e, d)));
    const others = EVENTS.filter((e) => !e.yearRound && !during.includes(e));
    const item = (e) => `<li><div class="pitem static"><span class="walk-ic ev">${icon("star")}</span><span class="pitem-main"><span class="pitem-title">${esc(e.name)}</span>
      <span class="meta">Usually ${md(e.from)} – ${md(e.to)}</span><span class="desc">${esc(e.desc)}</span></span></div></li>`;
    body.innerHTML = `
      <h3 class="sec-title">During your trip</h3>
      ${during.length ? `<ul class="plist">${during.map(item).join("")}</ul>` : `<p class="muted">No big seasonal events fall on your dates. The Changing of the Guard runs all year.</p>`}
      <details class="more-events"><summary>Rest of the year (${others.length})</summary><ul class="plist">${others.map(item).join("")}</ul></details>
      <p class="disclaimer">Dates shown are typical and shift each year. Check before you go.</p>`;
    clearOverlay();
    const pts = during.map((e) => [e.lat, e.lng]);
    during.forEach((e) => L.marker([e.lat, e.lng], { icon: pinIcon(icon("star"), "#d07a00") }).bindPopup(`<div class="pop"><strong>${esc(e.name)}</strong><p>${esc(e.desc)}</p></div>`).addTo(overlay));
    if (pts.length) fit(pts, 0.3);
  }

  // ── mobile list/map switch
  function setMobileView(v) {
    S.mobileView = v;
    results.classList.toggle("show-map", v === "map");
    $$("#mobileSwitch button").forEach((b) => { const on = b.dataset.view === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    if (map) requestAnimationFrame(() => { map.invalidateSize(); if (pendingFit) { const f = pendingFit; pendingFit = null; fit(...f); } });
  }
  $$("#mobileSwitch button").forEach((b) => b.onclick = () => setMobileView(b.dataset.view));

  // ═════════════ MAP ═════════════
  let map, base, overlay, markers = {}, pendingFit = null;
  const hasGL = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } })();
  const styleUrl = () => {
    const simple = store.get(K.style, "detailed") === "simple";
    return `https://tiles.openfreemap.org/styles/${darkMode() ? (simple ? "dark" : "fiord") : (simple ? "positron" : "bright")}`;
  };

  function initMap() {
    if (map) return;
    map = L.map("map", { zoomControl: false, maxZoom: 19, minZoom: 9 }).setView([51.507, -0.13], 12);
    L.control.zoom({ position: "topright" }).addTo(map);
    map.attributionControl.setPrefix(false);
    setBase();
    overlay = L.layerGroup().addTo(map);

    const ctl = L.control({ position: "topright" });
    ctl.onAdd = () => {
      const d = L.DomUtil.create("div", "map-ctl");
      d.innerHTML = `
        <button id="locBtn" title="Show my location" aria-label="Show my location">${icon("locate")}</button>
        ${ARTIFACT ? "" : `<button id="styleBtn" title="Switch map detail" aria-label="Switch map detail">${icon("layers")}</button>`}`;
      L.DomEvent.disableClickPropagation(d);
      return d;
    };
    ctl.addTo(map);
    $("#locBtn").onclick = toggleLocate;
    const sb = $("#styleBtn");
    if (sb) sb.onclick = () => {
      const next = store.get(K.style, "detailed") === "simple" ? "detailed" : "simple";
      store.set(K.style, next); setBase(); toast(next === "simple" ? "Simple map" : "Detailed map");
    };

    const legend = L.control({ position: "bottomleft" });
    legend.onAdd = () => {
      const d = L.DomUtil.create("details", "legend");
      d.innerHTML = `<summary>Key</summary><div>${Object.values(CATEGORIES).map((c) => `<span><i style="background:${c.color}"></i>${c.label}</span>`).join("")}</div>`;
      L.DomEvent.disableClickPropagation(d);
      return d;
    };
    legend.addTo(map);
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", setBase);
  }

  function setBase() {
    if (base) { map.removeLayer(base); base = null; }
    base = addBaseLayer(map);
  }
  // street map for any Leaflet map (the simplified drawing inside the claude.ai viewer)
  function addBaseLayer(m) {
    if (ARTIFACT) { drawSchematic(m); return null; }
    if (hasGL && L.maplibreGL) {
      const layer = L.maplibreGL({ style: styleUrl(), attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
      // keep rail and Tube stations, drop the dense bus-stop icons
      const gl = layer.getMaplibreMap();
      gl.on("load", () => { if (gl.getLayer("poi_transit")) gl.setFilter("poi_transit", ["match", ["get", "class"], ["rail"], true, false]); });
      return layer;
    }
    return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
  }

  // schematic base (artifact viewer blocks external map tiles)
  function drawSchematic(m = map) {
    if (m._ltgSchematic || typeof BASEMAP === "undefined") return;
    m._ltgSchematic = true;
    m.getContainer().classList.add("schematic");
    Object.entries(BASEMAP.parks).forEach(([name, ring]) => L.polygon(ring, { className: "bm-park", weight: 0 }).bindTooltip(name, { sticky: true }).addTo(m));
    const river = L.polyline(BASEMAP.thames, { className: "bm-water", interactive: false, lineJoin: "round", lineCap: "round" }).addTo(m);
    const w = () => { const mpp = 156543.03 * Math.cos(51.5 * Math.PI / 180) / 2 ** m.getZoom(); river.setStyle({ weight: Math.max(3, 220 / mpp) }); m.getContainer().classList.toggle("z-low", m.getZoom() < 13); };
    m.on("zoomend", w); w();
    if (m !== map) { m.attributionControl.addAttribution("Simplified map · use Directions for street detail"); return; }
    Object.entries(CLUSTERS).forEach(([k, c]) => {
      const ps = PLACES.filter((p) => p.area === k);
      const lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length, lng = ps.reduce((s, p) => s + p.lng, 0) / ps.length;
      L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "area-label", html: `<span>${c.name.split(/,| &/)[0]}</span>`, iconSize: [120, 16], iconAnchor: [60, -10] }) }).addTo(map);
    });
    map.attributionControl.addAttribution("Simplified map · use Directions for street detail");
  }

  function clearOverlay() { overlay.clearLayers(); markers = {}; }
  function fit(pts, pad = 0.15) {
    if (!pts.length) return;
    if (isMobile() && S.mobileView !== "map") { pendingFit = [pts, pad]; return; }
    const b = L.latLngBounds(pts).pad(pad);
    map.fitBounds(b, { maxZoom: 16, paddingTopLeft: [10, 10], paddingBottomRight: [10, 40] });
  }
  const pinIcon = (html, color, cls = "") => L.divIcon({ className: "pin " + cls, html: `<span style="--c:${color}">${html}</span>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });

  function popupHtml(p) {
    return `<div class="pop"><strong>${esc(p.name)}</strong>
      <span class="pop-meta">${esc(CATEGORIES[p.cat].label)} · ${COST[p.cost]} · about ${p.dur} h${p.days && p.days.length < 7 ? ` · Open ${p.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}` : ""}</span>
      <p>${esc(p.desc)}</p><p class="pop-tip">${esc(p.tip)}</p>
      <a href="${dirUrl(p)}" target="_blank" rel="noopener">Directions</a></div>`;
  }

  function showPlaces(list) {
    clearOverlay();
    list.forEach((p) => {
      markers[p.id] = L.circleMarker([p.lat, p.lng], { radius: p.must ? 8 : 6, color: "#fff", weight: 2, fillColor: CATEGORIES[p.cat].color, fillOpacity: 1 })
        .bindPopup(popupHtml(p)).bindTooltip(p.name).addTo(overlay);
    });
    fit(list.map((p) => [p.lat, p.lng]), 0.08);
  }

  function showDay(day) {
    clearOverlay();
    const color = DAY_COLORS[day.i % DAY_COLORS.length];
    const pts = day.stops.map((p) => [p.lat, p.lng]);
    if (day.walk) L.polyline(day.walk.path, { color, weight: 3, opacity: 0.45, dashArray: "2 8", interactive: false }).addTo(overlay);
    if (pts.length > 1) L.polyline(pts, { color, weight: 4, opacity: 0.85, interactive: false }).addTo(overlay);
    day.stops.forEach((p, n) => { markers[p.id] = L.marker([p.lat, p.lng], { icon: pinIcon(n + 1, color) }).bindPopup(popupHtml(p)).bindTooltip(p.name).addTo(overlay); });
    if (day.evening.place) {
      const p = day.evening.place;
      markers[p.id] = L.marker([p.lat, p.lng], { icon: pinIcon(icon("moon"), "#1d2a44") }).bindPopup(popupHtml(p)).addTo(overlay);
      pts.push([p.lat, p.lng]);
    }
    day.events.filter((e) => !e.yearRound).forEach((e) => L.marker([e.lat, e.lng], { icon: pinIcon(icon("star"), "#d07a00", "small") }).bindPopup(`<div class="pop"><strong>${esc(e.name)}</strong><p>${esc(e.desc)}</p></div>`).addTo(overlay));
    if (pts.length) fit(pts, 0.2);
    else fit([[51.53, -0.2], [51.48, -0.05]], 0);
  }

  function showWalk(w) {
    clearOverlay();
    L.polyline(w.path, { color: "#2b8a57", weight: 5, opacity: 0.9 }).addTo(overlay);
    L.marker(w.path[0], { icon: pinIcon("A", "#2b8a57") }).bindTooltip("Start").addTo(overlay);
    L.marker(w.path[w.path.length - 1], { icon: pinIcon("B", "#c8102e") }).bindTooltip("Finish").addTo(overlay);
    PLACES.filter((p) => w.path.some(([la, ln]) => km(p, { lat: la, lng: ln }) < 0.15)).forEach((p) => {
      markers[p.id] = L.circleMarker([p.lat, p.lng], { radius: 6, color: "#fff", weight: 2, fillColor: CATEGORIES[p.cat].color, fillOpacity: 1 }).bindPopup(popupHtml(p)).addTo(overlay);
    });
    fit(w.path, 0.2);
  }

  function focusPlace(id) {
    const p = byId[id];
    if (!markers[id]) markers[id] = L.circleMarker([p.lat, p.lng], { radius: 8, color: "#fff", weight: 2, fillColor: CATEGORIES[p.cat].color, fillOpacity: 1 }).bindPopup(popupHtml(p)).addTo(overlay);
    setMobileView("map");
    requestAnimationFrame(() => {
      map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 16), { duration: 0.5 });
      setTimeout(() => markers[id] && markers[id].openPopup(), 550);
    });
  }

  // ── location on demand
  let watchId = null, youMarker = null, youCircle = null, firstFix = false, lastPos = null;
  function toggleLocate() {
    if (watchId !== null) { stopLocate(); return; }
    if (!("geolocation" in navigator)) { toast("This browser can't share your location."); return; }
    $("#locBtn").classList.add("busy");
    firstFix = true;
    try {
      watchId = navigator.geolocation.watchPosition(onPos, onPosErr, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    } catch (e) { onPosErr({ code: 0 }); }
  }
  function stopLocate() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    if (youMarker) { map.removeLayer(youMarker); map.removeLayer(youCircle); youMarker = youCircle = null; }
    $("#locBtn").classList.remove("busy", "on");
    $("#locChip").hidden = true;
  }
  function onPos(pos) {
    const ll = [pos.coords.latitude, pos.coords.longitude];
    lastPos = { lat: ll[0], lng: ll[1] };
    const btn = $("#locBtn"); btn.classList.remove("busy"); btn.classList.add("on");
    if (!youMarker) {
      youCircle = L.circle(ll, { radius: pos.coords.accuracy, className: "you-acc", interactive: false }).addTo(map);
      youMarker = L.marker(ll, { icon: L.divIcon({ className: "you", html: "<span></span>", iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000, keyboard: false }).bindTooltip("You are here").addTo(map);
    } else { youMarker.setLatLng(ll); youCircle.setLatLng(ll).setRadius(pos.coords.accuracy); }
    if (firstFix) { firstFix = false; setMobileView("map"); map.flyTo(ll, Math.max(map.getZoom(), 15), { duration: 0.6 }); }
    updateLocChip(pos.coords.accuracy);
  }
  function updateLocChip(acc) {
    if (!lastPos) return;
    const chip = $("#locChip");
    const centre = { lat: 51.5074, lng: -0.1278 };
    let text;
    const dayTrip = S.plan && S.plan.days[S.day].kind === "trip" ? S.plan.days[S.day].stops[0] : null;
    if (dayTrip && km(lastPos, dayTrip) < 40) text = km(lastPos, dayTrip) < 1 ? `You're in ${dayTrip.name}` : `${fmtDist(km(lastPos, dayTrip))} to ${dayTrip.name}`;
    else if (km(lastPos, centre) > 40) text = `You're ${Math.round(km(lastPos, centre))} km from central London`;
    else {
      const dayStops = S.tab === "plan" && S.plan ? S.plan.days[S.day].stops.filter((p) => p.cat !== "daytrip" || km(lastPos, p) < 40) : [];
      const pool = dayStops.length ? dayStops : PLACES;
      const near = pool.map((p) => ({ p, d: km(lastPos, p) })).sort((a, b) => a.d - b.d)[0];
      text = !near ? "Location found" : near.d < 0.06 ? `You're at ${near.p.name}` : `${fmtDist(near.d)} to ${near.p.name}`;
    }
    $("#locText").textContent = text;
    $("#locAcc").textContent = acc ? `±${Math.round(acc)} m` : "";
    chip.hidden = false;
  }
  function onPosErr(err) {
    stopLocate();
    toast(err.code === 1 ? "Location is blocked. Allow location for this site in your browser settings, then try again." : "Couldn't find your location. Check that location services are on.");
  }
  $("#locCenter").onclick = () => { if (lastPos) map.flyTo([lastPos.lat, lastPos.lng], Math.max(map.getZoom(), 16), { duration: 0.5 }); };
  $("#locStop").onclick = stopLocate;

  // ── offline map download
  async function downloadOffline(btn) {
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
      toast("Offline maps need the installed site. Reload the page once, then try again."); return;
    }
    if (!navigator.onLine) { toast("You're offline. Connect to the internet to save the map."); return; }
    const pts = S.plan.days.flatMap((d) => d.stops.concat(d.evening.place ? [d.evening.place] : [])).filter((p) => p.cat !== "daytrip");
    if (!pts.length) pts.push(byId.trafalgar, byId.tower, byId.va);
    const lat = pts.map((p) => p.lat), lng = pts.map((p) => p.lng);
    const bb = { s: Math.min(...lat) - 0.01, n: Math.max(...lat) + 0.01, w: Math.min(...lng) - 0.015, e: Math.max(...lng) + 0.015 };
    const t2x = (lo, z) => Math.floor((lo + 180) / 360 * 2 ** z);
    const t2y = (la, z) => { const r = la * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
    btn.disabled = true;
    const label = btn.innerHTML;
    try {
      const style = await (await fetch(styleUrl())).json();
      const srcUrl = Object.values(style.sources).find((s) => s.type === "vector" && s.url).url;
      const tmpl = (await (await fetch(srcUrl)).json()).tiles[0];
      const urls = [];
      for (let z = 10; z <= 14; z++)
        for (let x = t2x(bb.w, z); x <= t2x(bb.e, z); x++)
          for (let y = t2y(bb.n, z); y <= t2y(bb.s, z); y++) urls.push(tmpl.replace("{z}", z).replace("{x}", x).replace("{y}", y));
      const stacks = new Set();
      style.layers.forEach((l) => { const f = l.layout && l.layout["text-font"]; if (Array.isArray(f) && f.every((s) => typeof s === "string")) stacks.add(f.join(",")); });
      stacks.forEach((s) => ["0-255", "256-511", "8192-8447"].forEach((r) => urls.push(style.glyphs.replace("{fontstack}", encodeURIComponent(s)).replace("{range}", r))));
      [].concat(style.sprite || []).forEach((sp) => { const u = typeof sp === "string" ? sp : sp.url; ["", "@2x"].forEach((s) => urls.push(`${u}${s}.json`, `${u}${s}.png`)); });
      let done = 0, failed = 0;
      const queue = [...urls];
      const worker = async () => {
        while (queue.length) {
          const u = queue.shift();
          try { const r = await fetch(u); if (!r.ok) failed++; } catch (e) { failed++; }
          done++;
          if (done % 5 === 0 || done === urls.length) btn.innerHTML = `${icon("download")}Saving map… ${Math.round(done / urls.length * 100)}%`;
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      store.set(K.offline, { at: Date.now(), count: urls.length - failed });
      toast(failed ? `Map saved, but ${failed} pieces failed. Try again on a better connection.` : "Map saved. It will work without internet.");
    } catch (e) {
      toast("Couldn't save the map. Check your connection and try again.");
    }
    btn.disabled = false; btn.innerHTML = label;
    if (S.tab === "plan") renderPlan();
  }

  // ── Ko-fi
  function kofiBox() {
    return `<aside class="kofi" aria-label="Support this app">
      <svg class="kofi-cup" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M3 8h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8z" fill="currentColor"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 15.2l-2.3-2.1a1.4 1.4 0 0 1 2-2l.3.3.3-.3a1.4 1.4 0 0 1 2 2L10 15.2z" fill="var(--kofi-heart)"/></svg>
      <div class="kofi-text"><b>Enjoying the planner?</b><span>It's free to use. If it helped your trip, you can buy me a coffee.</span></div>
      <a class="kofi-btn" href="https://ko-fi.com/kipergil" target="_blank" rel="noopener">Support on Ko-fi</a>
    </aside>`;
  }

  // ═════════════ app bar, connectivity, boot ═════════════
  // the logo is a real link to the main page; inside the claude.ai viewer it redraws home instead
  $("#homeBtn").onclick = (e) => {
    if (ARTIFACT || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) { if (ARTIFACT) { e.preventDefault(); if (watchId !== null) stopLocate(); renderHome(); } return; }
  };
  // main navigation: bottom tab bar on phones, top bar on wider screens
  function updateNav() {
    const current = { home: "plan", wizard: "plan", results: "plan", saved: "saved", guide: "guide", "stays-wizard": "stays", stays: "stays" }[S.screen];
    $$("#mainNav [data-nav]").forEach((b) => { if (b.dataset.nav === current) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $("#headShare").hidden = S.screen !== "results";
  }
  const NAV = {
    plan: () => renderHome(),
    stays: () => window.LTGStays && window.LTGStays.resume(),
    saved: () => renderSaved(),
    guide: () => renderGuide(),
  };
  $$("#mainNav [data-nav]").forEach((b) => b.onclick = () => { if (watchId !== null) stopLocate(); NAV[b.dataset.nav](); });
  $("#headShare").onclick = () => openShare();
  updateSavedCount();

  const setOnline = () => { $("#offlineBar").hidden = navigator.onLine; };
  window.addEventListener("online", setOnline); window.addEventListener("offline", setOnline); setOnline();

  if (!ARTIFACT && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  window.__ltg = { S, buildPlan, renderHome, openResults };
  // shared helpers for the separate Stays module (js/stays.js)
  window.LTG = { ARTIFACT, $, $$, esc, icon, toast, show, store, fmtDate, plural, parseDate, todayISO, km, isMobile, showLoader, kofiBox, addBaseLayer, renderHome,
    askName, openShareDialog, renderSaved, updateSavedCount, SITE,
    stopLocate: () => { if (watchId !== null) stopLocate(); }, screen: () => S.screen };
  const shared = ARTIFACT ? null : readSharedLink();
  if (shared) {
    S.answers = shared.answers; S.tripId = null; S.sharedName = shared.name;
    history.replaceState(null, "", location.pathname + location.search);
    openResults(true);
    toast("A friend shared this plan with you. Save it to keep it.");
  } else renderHome();
})();
