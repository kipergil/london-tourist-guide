#!/usr/bin/env python3
"""Bundle the app into one self-contained HTML file for the claude.ai artifact viewer.

The viewer only allows scripts from a few CDNs and blocks external stylesheets,
images and map tiles, so this build inlines all CSS/JS, loads Leaflet from cdnjs,
and draws the built-in schematic base map (js/basemap.js) instead of map tiles.
Saving plans works (localStorage); offline mode and location need the full site.

Usage: python3 tools/build-artifact.py > dist/london-trip-planner.html
"""
import pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
read = lambda p: (root / p).read_text()

html = read("index.html")
body = html.split("<body>", 1)[1].split("<script", 1)[0]

print(f"""<title>London Trip Planner</title>
<meta name="description" content="A personalised, thematic London guide for first-time visitors.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
{read("vendor/leaflet.css")}
</style>
<style>
{read("css/styles.css")}
</style>
{body}
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
<script>window.LTG_ARTIFACT = true;</script>
<script>
{read("js/data.js")}
</script>
<script>
{read("js/basemap.js")}
</script>
<script>
{read("js/engine.js")}
</script>
<script>
{read("js/app.js")}
</script>
<script>window.LTG_STAYS_DATA = {read("data/stays.json").strip()};</script>
<script>
{read("js/stays-data.js")}
</script>
<script>
{read("js/stays.js")}
</script>""")
