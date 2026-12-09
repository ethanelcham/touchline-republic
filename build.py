# build.py - Touchline Republic v2
# Writes:
#   index.html                 - the hosted game (loads lib/three.module.js as an ES module + lib/peerjs.min.js)
#   TouchlineRepublic_dev.html - same app without the module/peerjs tags (for file:// headless career tests)
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, 'src')
ORDER = ['util.js','data.js','audio.js','input.js','touch.js','world.js','sim.js','match.js','render.js','render3d.js',
         'matchui.js','career.js','careerui.js','store.js','cloud.js','mirror.js','net.js','online.js','onlineui.js','main.js']
css = open(os.path.join(src, 'style.css'), encoding='utf-8').read()
for extra in ['style3d.css', 'online.css', 'mobile.css']:
    p = os.path.join(src, extra)
    if os.path.exists(p): css += '\n' + open(p, encoding='utf-8').read()
js = []
for f in ORDER:
    p = os.path.join(src, f)
    if os.path.exists(p):
        js.append('/* ==== %s ==== */\n' % f + open(p, encoding='utf-8').read())
fbp = os.path.join(here, 'firebase-config.js')
if os.path.exists(fbp): js.insert(0, '/* ==== firebase-config.js ==== */\n' + open(fbp, encoding='utf-8').read())
code = '\n'.join(js).replace('</script', '<\\/script')
BODY = """<div id="title" class="title"></div>
<div id="app" style="display:none"><aside id="side"></aside><div id="main"><div id="topbar"></div><div id="view"></div></div></div>
<div id="matchLayer"></div><div id="toast"></div>"""
THREE_TAG = """<script type="module">
import * as THREE from './lib/three.module.js';
window.THREE = THREE; window.dispatchEvent(new Event('three-ready'));
</script>"""
def page(extra_head):
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<link rel="icon" href="data:,"><meta name="theme-color" content="#0d141c"><meta name="description" content="Touchline Republic: an original football manager with 3D matches and online careers with friends.">
<title>Touchline Republic</title><style>{css}</style>{extra_head}</head>
<body>
{BODY}
<script>
{code}
</script></body></html>"""
prod = page('\n<script src="lib/peerjs.min.js"></script>\n' + THREE_TAG)
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8', newline='\n').write(prod)
open(os.path.join(here, 'TouchlineRepublic_dev.html'), 'w', encoding='utf-8', newline='\n').write(page(''))
print('built index.html', len(prod)//1024, 'KB (+ lib/three.module.js, lib/peerjs.min.js)')
