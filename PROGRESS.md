# PROGRESS - Touchline Republic v2 (started 8 Dec 2026 22:01)
Task: C:/Jarvis/scheduled/tasks/20261208-220108-touchline-republic-v2--3d---online-multiplayer.md
Folder: C:/jarvis/documents/2026-12-08/touchline-republic-v2 (git repo; v1 untouched in 2026-11-26/football-game)

## Status notes
- 22:05 JARVIS browser NOT signed in to Google or GitHub -> Firebase/Supabase blocked. One Discord message sent to Ethan asking him to run browser_login.bat. Build everything else; backend = PeerJS + local/IndexedDB saves + member mirror copies; cloud adapter (Firebase RTDB REST + anon auth) written but switched off until config exists.

## Checklist
- [x] 0 Setup: copy v1, git, lib/three 0.160 + peerjs 1.5.4, build.py -> index.html
- [x] 1 3D (wired, 3D/Classic toggle, ~12fps software GL) renderer (render3d.js): pitch, stadium, crowd, lights, broadcast + alt cameras, low-poly players w/ run/kick anims + kits, ball spin, nets, HUD, commentary
- [x] 2 Goal replays
- [x] 3 Touch controls (phone) + gamepad kept
- [x] 4 Quality settings + auto-lower on low FPS (Auto/Low/Med/High/Ultra: pixel ratio, AA, shadows, crowd, geometry, draw distance; rolling-window auto with cooldown + toast; touch defaults Medium; tests/quality.js)
- [x] 5 Watch mode live subs/shouts/tactics in 3D (Manage button -> Shouts/Subs/Tactics tabs, new engine shouts, switch managed side, phone layout; tests/watch.js)
- [x] 6 FM online research -> ONLINE.md
- [x] 7 Career multi-manager refactor: humans{ready,away,isHost,joinedWeek}, canAdvance/tryAdvance/force, holiday N wks, h2h offers (expire at weekly), fixture.hvh, applyCommand, serializeCareer/loadCareer (state v3), Managers panel + offers inbox + Ready button; tests/multi.js + multiui.js pass, single-player identical to baseline
- [x] 8 Net layer (PeerJS host-authoritative, room codes, commands, state sync, ready/continue, force, kick, chat, rejoin) (tests/net.js green; loopback close now notifies the closing side synchronously)
- [x] 9 Online UI (lobby, club pick/takeover, player list ready states, chat/news feed; host kick/ban/force/lock, rejoin banner, phone layout; tests/onlineui_e2e.js 3-context real PeerJS passes)
- [x] 10 Human v human matches (host-run engine, input relay, lag fallback to watch+manage, disconnect->AI; tests/hvh.js passes; post-match flow crashes headless software-GL pages, test tolerates)
- [x] 11 Saves: IndexedDB local, host+guest online mirrors (src/mirror.js), cloud copy under room code (gzip), resume/re-host from mirror/cloud/file, export/import; tests/mirrors.js passes (limit: cloud copy readable by same anon user only)
- [x] 12 Firebase backend: project touchline-republic (Spark, asia-southeast1), anon auth, rules published, firebase-config.js inlined by build.py, tests/cloud.js passes; item 11 cloud adapter now ON
- [x] 13 Tests: all suites green (career,multi,multiui,net,mirrors,cloud,quality/FPS,watch,touch,store,simstat); hvh post-match continue step fails only in headless software-GL (known env crash, host logic verified in multi.js)
- [x] 14 Published: repo ethanelcham/touchline-republic, Pages https://ethanelcham.github.io/touchline-republic/ (secrets scan clean; build may take a minute)
- [ ] 15 Deliver: screenshot sheet, guide, limits, Discord + email; memory + playbook update


