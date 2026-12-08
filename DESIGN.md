# TOUCHLINE REPUBLIC - design decisions (JARVIS, 26 Nov 2026)

Name: "Touchline Republic" (web search found no existing football game with this name; "Gaffer's Pitch" rejected,
too close to existing "Gaffer's Desk"/"The Gaffer").

## Research takeaways (M0)
- Management depth comes from INTERLOCKING systems with constraints that bite (budget split between wages and
  transfers, scouting uncertainty: unscouted players show attribute ranges, not exact values), player condition
  with trade-offs (fitness, morale, form), and optional depth (you can ignore training/scouting and it still works).
- Seasons must move fast: "Continue" advances one week, everything else is optional.
- Arcade football feel: auto player switching to the player nearest the ball (with manual override), pass assist
  (pass goes to best teammate in the stick direction, leading the receiver), held shot power bar, sprint
  costs stamina, AI teammates mainly need to be in good positions (shape) so the human can act.
- Browser football engines: fixed-timestep simulation (60 Hz) separate from rendering, 2D physics with a
  ball height (z) for lobs/headers, steering-based player movement. Top-down 2D canvas is the smooth choice on
  an office laptop with no GPU (WebGL 3D rejected: integrated GPUs + locked-down browsers = risk).

## Setting (all fictional)
- Nation: the Republic of Valdora. Federation: VFA. Currency: Valdoran crowns (shown as "cr", K/M).
- 3 divisions x 16 clubs: Premier Division, First Division, Second Division. Double round robin = 30 matchdays.
  Top 2 promoted, bottom 2 relegated between each pair.
- Cup: the Crown Cup, all 48 clubs. Prelim round (32 Div1+Div2 clubs -> 16), then R32 with Premier clubs, R16, QF,
  SF, Final. Draws in cup go to a penalty shootout.
- Clubs, towns, stadiums and players are generated from invented syllable tables with a fixed seed (+ random
  new-game option), so no real club or player names.

## Player model
Attributes 1-99: Pace, Acceleration, Stamina, Strength, Passing, Vision, Shooting, Dribbling, Tackling, Marking,
Heading, Composure, Goalkeeping. Positions GK, CB, FB, DM, CM, AM, W, ST. Overall = position-weighted average.
Hidden: potential, injury proneness. Dynamic: fitness (0-100), morale (0-100), form (last 5 match ratings),
sharpness, injuries (weeks), cards/suspension, contract (years left, weekly wage), value.
In-match: speed from Pace/Acceleration (x fatigue), pass error from Passing/Vision/Composure, shot error
from Shooting/Composure, power by Shooting/Strength, tackle success Tackling vs Dribbling, GK reach/reaction
from Goalkeeping, aerial duels Heading+Strength. Fatigue drains by Stamina, faster when sprinting/pressing.

## Match (playable)
- 2D top-down canvas, pitch 105x68 m, camera follows the ball with lead; radar mini-map; broadcast-style HUD.
- Fixed 60 Hz sim. Ball has x,y,z + spin-less 3D physics (gravity, bounce, rolling friction, air drag).
- Controls (two schemes live at once):
  WASD move + Shift sprint + J pass / K shoot (hold = power) / L through ball / I lob-cross / U skill move / Q switch
  Arrows move + Shift sprint + Z pass / X shoot / C through / V lob / B skill / Space switch
  Defending: pass key = switch player, shoot key = slide tackle, through key = press/standing tackle (hold),
  Esc/P = pause menu (resume, subs, tactics, quit). Gamepad: A pass, B shoot, Y through, X lob, RB sprint,
  LB switch, RT skill, Start pause.
- Team AI: formation slots -> base positions shifted by ball position, phase (attack/defend), mentality,
  defensive line, width. Pressing intensity = how many chase and how far. Tempo/passing style shape the
  carrier's decision weights (risk, forwardness). Duties (Defend/Support/Attack) push slots back/forward and
  decide who makes runs in behind.
- Rules: kickoff, throw-ins, corners, goal kicks, fouls (slide timing/direction), free kicks, penalties,
  offside (checked at the moment of the pass), yellow/red cards, half-time, stoppage time.
- Match length selectable: 3/5/8/10 real minutes per half. Difficulty: Amateur/Pro/World Class (AI reaction,
  pass accuracy, user assist).
- Commentary ticker; WebAudio synthesised crowd (filtered noise with swell), kicks, whistle, goal roar.

## Career
- Pick any club (difficulty shown by expectations/budget). Weekly loop with Continue.
- Screens: Home (next match, board, news), Inbox, Squad, Tactics, Training, Fixtures, Tables (all divisions),
  Cup, Transfers (search/scouting/shortlist/offers), Finances, Club (board, youth, facilities), Stats.
- Match day: Play / Watch (engine AI vs AI, speed 1-4x) / Quick sim. All other matches quick-simmed.
- Quick sim engine: per-minute chance model from team attack/midfield/defence ratings (lineup, fitness, morale,
  tactics), home advantage; generates scorers, assists, ratings, cards, injuries.
- Transfers: two windows (pre-season weeks 1-5, January weeks 21-24). Bid -> club accepts/rejects/counters ->
  personal terms (wage, years). Loans. AI clubs bid for your players (inbox). AI-AI transfers.
- Finances: weekly gate (stadium x form x division), TV and sponsor money by division, wages, prize money.
  Board sets transfer and wage budget; you can move money between them.
- Youth intake once a season (week 30); youth facility level drives quality.
- Board expectations from reputation vs division; confidence moves with results; sacked below 10%.
- Season end: promotion/relegation, awards, aging/development (age, potential, minutes, training), retirements,
  contract expiries, regens, new fixtures.
- Save: localStorage autosave each week + export/import JSON file.

## Code layout
src/style.css, src/util.js (rng, helpers), src/data.js (name tables, generation), src/audio.js, src/input.js,
src/match.js (engine + render), src/sim.js (quick sim), src/career.js (world, calendar, transfers, season),
src/ui.js (screens), src/main.js (boot). build.py inlines all into one HTML (no CDN).
