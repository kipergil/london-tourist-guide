#!/usr/bin/env python3
"""Bundle the app into one self-contained HTML file for the claude.ai artifact viewer.

The viewer only allows scripts from a few CDNs (Leaflet JS from cdnjs is fine) and
blocks external stylesheets and images, so Leaflet's CSS is inlined and the map
uses the built-in schematic base map instead of OpenStreetMap tiles.

Usage: python3 tools/build-artifact.py [leaflet.css path] > dist/london-trip-planner.html
"""
import pathlib, sys, urllib.request

root = pathlib.Path(__file__).resolve().parent.parent
LEAFLET = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css"
leaflet_css = pathlib.Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else urllib.request.urlopen(LEAFLET).read().decode()
read = lambda p: (root / p).read_text()

print(f"""<title>London Trip Planner</title>
<meta name="description" content="A personalised, thematic London guide for first-time visitors.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
{leaflet_css}
</style>
<style>
{read("css/styles.css")}
</style>
<header class="top">
  <div class="brand"><span class="logo" aria-hidden="true">◉</span> London Trip Planner</div>
  <p class="tag">A themed guide &amp; itinerary for your first 4–6 days in London</p>
</header>
<main class="layout">
  <section id="panel" class="panel" aria-live="polite"></section>
  <section class="mapwrap"><div id="map" aria-label="Map of London places"></div></section>
</main>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
<script>window.LTG_ARTIFACT = true;</script>
<script>
{read("js/data.js")}
</script>
<script>
{read("js/basemap.js")}
</script>
<script>
{read("js/app.js")}
</script>""")
