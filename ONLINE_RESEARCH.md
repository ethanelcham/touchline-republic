# Football Manager online/network play: mechanics research (FM20-FM24 era, some FM26 notes)

Confidence note: SI's official manual has little detail on network games. Most facts below come from community guides and forum posts. Items marked [UNVERIFIED] were not confirmed in any source I could read.

## 1. Hosting and joining
- Host starts a save and enables serving. Older versions: Preferences > Network Settings > "Run as server". FM22+: Online > "Start a New Online Game".
- Visibility (FM22 "Anyone / Friends Only / No"; FM26 Public / Private (invite only) / Offline). Host sets a server name and optional password.
- Join: Online > "Join Online Game", pick a lobby, enter password if needed. Lobby list can be filtered by creator or server name. Older versions: LAN "Local Servers" list or direct IP (ports 10093/10094).
- "Invite Friends" button on the Game Status screen sends direct invites. Steam and Epic cross-play from FM22.
- All players need the same game version, database and editor data. A mismatch is the most common join failure.
- Club choice: after joining, a player creates their manager and picks a club. Host can also use free choice, random draw, or a club/fantasy draft (humans pick players from a pool in turns; FM22+ "Create Draft": group+knockout, knockout, or league format).
- Mid-save takeover: yes. A save can allow human managers to take over clubs. A manager's profile can have a password so others cannot control it.
- Max players: no official cap found [UNVERIFIED]. Community leagues run about 20 humans.
- Host's machine processes everything. The host should be the strongest PC on a wired connection.

## 2. Time progression
- Pressing Continue only marks you as ready. The date advances when all humans are ready, so the slowest player sets the pace.
- "Processing Options" (Online Career pop-up, bottom right of setup): host sets timers or an auto-continue rule, e.g. continue once X% of humans have pressed Continue (example: 2 of 3). Called "Force continue" in older versions.
- Documented flaw: auto-continue during team selection auto-picks for players who were not done, so slow players lose their say (FM Scout thread, FM13 era).
- Transfer windows make the game stop more often because it waits for humans to negotiate and handle finances.
- While waiting, everyone sees the shared processing bar. I did not find a source describing a ready/not-ready list. The idea that FM shows who is holding the game up is [UNVERIFIED].
- Match days: each human plays their own match. Same-day fixtures are played around the same time, and anyone without a match waits and may watch the others. "Use Saturdays and Wednesdays Matchdays" (Matches section) forces all fixtures onto the same days so nobody idles. Older "Move Matches for TV" is best unticked.
- Match speed options per player: [UNVERIFIED]. Watching another human's match: not documented.
- Pause: allowed as a group rule only. Whether FM has a built-in pause request is not documented.
- Host options that cut stops: disable friendlies (assistant plays pre-season), force press conferences to the assistant, disable the first transfer window.

## 3. Holidays
- Home > My Profile > Go on Holiday (older: Manager > Options). Set a return date, or "indefinitely".
- The assistant takes over team selection, inbox, and basic decisions. Ticking "Use Current Match Tactics" and "Use Current Team Selection When Possible" stops the assistant changing your lineup.
- A holiday player no longer holds up Continue. Groups usually add their own rules on when holidays are allowed.
- Bug-tracker report: a host once had to take a 1-day holiday to unstick a save after a non-host left.

## 4. Human vs human transfers and loans
- No dedicated official documentation found. Community guides say deals between human managers are allowed and should be covered by group rules. [UNVERIFIED how the UI differs from AI deals]
- Observed behaviour per guides: the normal offer and negotiation flow, but the other side is a person, so the window slows while they respond. That is why windows pause the game more often.
- Restrictions: none built in that I could find. Leagues set their own (no deals, caps, etc.).
- Staff cannot be moved between teams; only players.

## 5. Human vs human matches
- Each human prepares their own tactics and team. Matches on the same day tend to run together.
- Whether both can make live subs/shouts: standard match controls apply per manager; I found nothing documenting a special rule.
- Disconnect during a match: no authoritative source. Reports show a joiner dropped into a match can only watch highlights, and disconnects before/during matches can stall the save (SI bug tracker r4509).
- After a non-host leaves (Alt-F4) and rejoins without pressing Continue, the save can stick on "processing". Fix: host saves and reloads.

## 6. Host powers, bans, options
- Host sets: server name/password, who can join, processing/auto-continue rules, matchdays, disable friendlies, press conferences to assistant.
- Anti-cheat toggles (FM22+): disable importing tactics, disable importing shortlists, disable following other human managers.
- Host settings apply to everyone. Guests cannot use the Live Editor; data streams from the host.
- Kick/ban/vote: no kick function found. Voting: none; only the percentage-continue rule.
- Time limit on match day decisions: only the processing timer. No per-decision limit found.

## 7. Leaving, rejoining, saves
- The save lives on the host's PC. If the host is offline, nobody plays. When the host saves, everyone's progress is saved.
- To leave: Go on Holiday (indefinitely), then Disconnect. To rejoin: click "not connected" next to the team name and confirm you resume control.
- A disconnected player's club is assistant-controlled while away (via holiday). Groups can hand the club to the AI or a new human.
- Host change: share a recent save copy with a backup host and agree the process in advance.

## 8. Chat and news
- In-game Manager Chat between humans (older versions). FM26 guide says use Discord. Most leagues require voice on Discord.
- Notifications about other humans: not documented beyond chat and normal inbox/news. Group "league" content is mostly external.

## Common complaints and better design
1. Slowest player blocks everyone. Fix: per-day deadline timers shown to all; auto-ready with sensible AI defaults.
2. Match days idle for non-playing humans. Fix: simultaneous fixtures on fixed slots; spectate any human match; show live scores.
3. Host-dependent saves; host quits and the league dies. Fix: server-side persistent world, any admin can run it.
4. Desync / stuck processing after leave/rejoin. Fix: authoritative server and a clean resume that does not need a Continue click.
5. Auto-continue silently picks teams for slow players, and no host moderation tools (no kick, no vote). Fix: auto-continue applies the player's saved default lineup/tactics, with a visible ready list, kick/ban, and vote-to-skip.
Also: join friction (version/database/firewall/ports). Fix: browser join by link.

## Sources
- https://www.fmscout.com/a-how-to-play-fm26-online.html
- https://www.fmscout.com/a-how-to-play-football-manager-online-without-hamachi.html
- https://thefmtoolkit.com/blog/football-manager-multiplayer-complete-guide
- https://steamcommunity.com/app/1569040/discussions/1/5358712989060494484 (FM22 developer pinned post)
- https://steamcommunity.com/app/2252570/discussions/0/3878222169793073488 (FM24 stuck processing)
- https://www.fmscout.com/q-9856-Network-game-force-continue-issue.html?p=132471
- https://www.fmscout.com/q-23760-Long-term-online-save.html
- https://www.fmscout.com/q-34389-Questions-Online-and-Manager-Moves.html
- https://support.sega.com/hc/en-gb/articles/39982911922577
- https://community.sigames.com/bugtracker/football-manager-2022-bugs-forum/571_create-a-club-fantasy-draft-onlinenetwork-games-workshop-dlc-and-achievements/network-game-repeatedly-disconnecting-from-server-during-or-just-before-matches-despite-no-network-issues-r4509/
- https://www.footballmanager.com/node/592 (Versus Mode guide, not read)
