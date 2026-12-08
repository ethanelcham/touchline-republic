# build.py - inline src/* into one self-contained HTML file
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, 'src')
ORDER = ['util.js','data.js','audio.js','input.js','world.js','sim.js','match.js','render.js','matchui.js','career.js','careerui.js','main.js']
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'TouchlineRepublic_dev.html')
css = open(os.path.join(src, 'style.css'), encoding='utf-8').read()
js = []
for f in ORDER:
    p = os.path.join(src, f)
    if os.path.exists(p):
        js.append('/* ==== %s ==== */\n' % f + open(p, encoding='utf-8').read())
html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Touchline Republic</title><style>{css}</style></head>
<body>
<div id="title" class="title"></div>
<div id="app" style="display:none"><aside id="side"></aside><div id="main"><div id="topbar"></div><div id="view"></div></div></div>
<div id="matchLayer"></div><div id="toast"></div>
<script>
{chr(10).join(js)}
</script></body></html>"""
open(out, 'w', encoding='utf-8').write(html)
print('built', out, len(html)//1024, 'KB')
