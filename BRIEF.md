# Football manager + playable match game: brief from Ethan (26 Nov 2026)

Ethan wants an ORIGINAL browser game (single self-contained HTML file, works offline, so he can play it at work)
that combines:
- A deep football-management career mode: club management, squad, tactics, transfers, finances, training,
  youth, scouting, inbox/news, league table, fixtures, seasons. Think the depth and the clean data-dense
  menu-driven UI of the big management sims.
- Match days that you PLAY yourself as an arcade/sim action football game: you control the player nearest the
  ball (switch player), pass, through ball, shoot with power, tackle, sprint, skill moves, set pieces, AI
  teammates and opponents that follow the tactics you set in the management side, player ratings driving
  in-match ability, fatigue, substitutions and tactic changes at pause/half-time. Also offer "quick sim"
  for matches he doesn't want to play.
He lets JARVIS make all design decisions now; he will give feedback later. If it's good, it moves on later to a
deeper native build (Java or similar).

IMPORTANT legal/creative rule: this must be an original game in the genre. Do NOT use the names, logos, art,
UI look, music, or real licensed club/player/league names of FIFA / EA Sports FC / Football Manager or any real
club or player. Invent fictional leagues, clubs, players, kits and a fictional country/competition setup.
Own name for the game (pick one, e.g. something like "Touchline" or "Gaffer's Pitch"; check it isn't an
existing well-known football game).

Tech: single HTML file (inline JS/CSS, no CDN dependencies so it works on a locked-down work PC), canvas
rendering. Pick 2D top-down or 2.5D/isometric, or real-time 3D in WebGL if it can be done well and smoothly
on a modest office laptop with no GPU to speak of. Smooth framerate matters more than visual ambition.
Keyboard controls (and gamepad via the Gamepad API if possible), with an on-screen controls guide.
Save the career in localStorage, with export/import of the save file.
