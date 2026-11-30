#!/usr/bin/env node
/* Refreshes data/stays.json, the pool of good-value places to stay in London zones 1–6.
 *
 * Sources (both free, no key needed):
 *   - OpenStreetMap via the Overpass API: hotels, hostels, aparthotels with a brand tag
 *     (© OpenStreetMap contributors, ODbL)
 *   - Transport for London open data: Tube, DLR, Overground and Elizabeth line stations
 *     with fare zones (Powered by TfL Open Data)
 *
 * Only brands listed in tools/stay-brands.json are kept (no luxury, no unreliable budget),
 * and only properties within ~1.2 km of a zone 1–6 station.
 * Runs monthly from .github/workflows/update-stays.yml; run locally with:
 *   node tools/update-stays.mjs            (behind a proxy: NODE_USE_ENV_PROXY=1 node …)
 *   OSM_FILE=saved-overpass.json node tools/update-stays.mjs   (use a saved Overpass result)
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BBOX = "51.28,-0.51,51.70,0.33"; // Greater London
const MAX_ZONE = 6;
const MAX_STATION_KM = 1.2;
const OVERPASS = (process.env.OVERPASS_URLS || [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
].join(",")).split(",");
const UA = { "User-Agent": "london-trip-planner-stays-refresh/1.0 (+https://london-tourist-guide.vercel.app)" };

const km = (a, b) => {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

async function fetchJson(url, opts = {}, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...opts, headers: { ...UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 4000)); }
  }
  throw last;
}

async function overpass(query) {
  for (const url of OVERPASS) {
    try {
      const data = await fetchJson(url, { method: "POST", body: new URLSearchParams({ data: query }) }, 2);
      console.log(`  ✓ ${url}`);
      return data;
    } catch (e) { console.warn(`  ✗ ${url}: ${e.message}`); }
  }
  throw new Error("All Overpass servers failed");
}

function cleanStation(name) {
  return name.replace(/ (Underground|Rail|DLR|Overground|Elizabeth line) Station$/i, "").replace(/ Station$/i, "").replace(/ \(.*\)$/, "").trim();
}

async function stations() {
  const key = process.env.TFL_APP_KEY ? `?app_key=${process.env.TFL_APP_KEY}` : "";
  const d = await fetchJson(`https://api.tfl.gov.uk/StopPoint/Mode/tube,dlr,overground,elizabeth-line${key}`);
  const out = [];
  for (const s of d.stopPoints || []) {
    if (!["NaptanMetroStation", "NaptanRailStation"].includes(s.stopType)) continue;
    const z = (s.additionalProperties || []).find((p) => p.key === "Zone")?.value;
    const zones = String(z || "").split(/[+/]/).map(Number).filter((n) => n >= 1);
    if (!zones.length) continue;
    const zone = Math.min(...zones);
    if (zone > MAX_ZONE) continue;
    out.push({ name: cleanStation(s.commonName), lat: s.lat, lng: s.lon, zone });
  }
  return out;
}

async function main() {
  const { brands } = JSON.parse(await readFile(path.join(root, "tools/stay-brands.json"), "utf8"));
  const rules = brands.map((b) => ({ ...b, bRe: new RegExp(b.brand, "i"), nRe: b.name ? new RegExp(b.name, "i") : null }));

  console.log("Fetching TfL stations…");
  const st = await stations();
  console.log(`  ${st.length} stations in zones 1–${MAX_ZONE}`);

  let osm;
  if (process.env.OSM_FILE) {
    console.log(`Reading OpenStreetMap data from ${process.env.OSM_FILE}…`);
    osm = JSON.parse(await readFile(process.env.OSM_FILE, "utf8"));
  } else {
    console.log("Fetching OpenStreetMap accommodation…");
    osm = await overpass(`[out:json][timeout:150];nwr["tourism"~"^(hotel|hostel|guest_house|apartment|motel)$"]["brand"](${BBOX});out center tags;`);
  }

  const stays = [];
  for (const e of osm.elements || []) {
    const t = e.tags || {};
    if (t.disused || t["disused:tourism"] || t.abandoned) continue;
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (lat == null) continue;
    const rule = rules.find((r) => r.bRe.test(t.brand || "") && (!r.nRe || r.nRe.test(t.name || "")));
    if (!rule) continue;
    // nearest zone 1–6 station
    let near = null, best = Infinity;
    for (const s of st) { const d = km({ lat, lng }, s); if (d < best) { best = d; near = s; } }
    if (!near || best > MAX_STATION_KM) continue;
    let name = (t.name || rule.label).trim();
    // bare brand names ("Travelodge") get their area so they can be told apart
    if (name.toLowerCase() === rule.label.toLowerCase() || name.toLowerCase() === String(t.brand || "").toLowerCase()) name = `${name} (${near.name})`;
    // the same hotel is sometimes mapped twice (as a point and as a building)
    const key = name.toLowerCase();
    if (stays.some((x) => x.name.toLowerCase() === key && km(x, { lat, lng }) < 0.2)) continue;
    stays.push({
      id: `${e.type[0]}${e.id}`,
      name, brand: rule.key,
      lat: +lat.toFixed(5), lng: +lng.toFixed(5),
      zone: near.zone, station: near.name, walk: Math.max(1, Math.round((best * 1.3) / 4.8 * 60)),
      ...(t.website || t["contact:website"] ? { web: t.website || t["contact:website"] } : {}),
      ...(t.wheelchair ? { wheelchair: t.wheelchair } : {}),
      ...(t.stars ? { stars: t.stars } : {}),
    });
  }
  stays.sort((a, b) => a.zone - b.zone || a.name.localeCompare(b.name));

  const counts = stays.reduce((m, s) => ((m[s.brand] = (m[s.brand] || 0) + 1), m), {});
  console.log(`  kept ${stays.length} of ${osm.elements.length} places:`, counts);
  if (stays.length < 50) throw new Error(`Only ${stays.length} stays found; refusing to overwrite the pool`);

  const out = {
    updated: new Date().toISOString().slice(0, 10),
    attribution: "Accommodation © OpenStreetMap contributors (ODbL). Stations and zones: Powered by TfL Open Data.",
    brands: Object.fromEntries(brands.map(({ brand, name, ...b }) => [b.key, b])),
    stays,
  };
  await mkdir(path.join(root, "data"), { recursive: true });
  await writeFile(path.join(root, "data/stays.json"), JSON.stringify(out) + "\n");
  console.log(`Wrote data/stays.json (${stays.length} stays, updated ${out.updated})`);
}

main().catch((e) => { console.error(e); process.exit(1); });
