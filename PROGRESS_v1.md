# PROGRESS - Touchline Republic
## Done
- M0 research + DESIGN.md (26 Nov 16:20)
## Next
- M1 playable match (src/util.js, data.js, audio.js, input.js, match.js, ui quick-match screen, build.py)
- src/util.js, data.js, audio.js, input.js written (16:35). Writing src/match.js (engine) + src/render.js next.
- M1 DONE (17:45): match engine (src/match.js), renderer (render.js), match UI (matchui.js: pause menu, subs, tactics, settings, half/full time, quick-sim rest, watch mode with speeds), quick sim (sim.js), world gen (world.js), title + quick match (main.js), build.py. Build 1 sent to Discord: TouchlineRepublic_build1.html
- Tests: tests/botmatch.js (AI v AI headless, prints dbg pass stats), tests/userbot.js (simulated human), tests/shot.js (screenshots + fps ~57)
## Next
- M2 career: src/career.js (state, calendar, fixtures, cup, transfers, finances, youth, board, season end, save) + src/careerui.js (screens)
- M2 DONE (19:05): src/career.js (state, calendar, fixtures, cup, transfers/loans/bids, scouting knowledge, finances, youth intake wk30, board + sacking + job offers, season end with promo/releg, awards, aging, retirements, contracts, save/export/import) + src/careerui.js (all screens, player/club modals, match day modal, new career). Build 2 sent: TouchlineRepublic_build2.html
- Tests: tests/career.js N (headless N seasons, quick-sim), tests/ui.js (click-through screenshots u_*.png), tests/simstat.js (sim balance: 2.6 gpg, H44 D25 A30)
## Next
- M3 polish: tutorial overlay, gamepad check, difficulty tuning via userbot, engine bugs/feel, perf, final TouchlineRepublic_v1.html
- M3 DONE (19:50): highlights mode, tutorial card, in-match controls strip, user error by difficulty, AI subs at restarts, GK rating fix, sim scorer balance, simRest stats, link styles. 5-season headless run clean (save ~1 MB). Final: TouchlineRepublic_v1.html sent to Discord.
## Open ideas (next)
- Human playtest feedback on match feel (pass speed, tackle rates, GK), user-controlled GK on penalties, set-piece aiming arrow for corners, better player sprites (Blender pre-renders), team talks, staff, multiple saves, extra time in cup ties, player ratings drift slightly down over 5+ seasons (tune regens).
