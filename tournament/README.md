# ⚽ Tournament Live

Live football tournament site (Tournify-style) for one tournament. Viewers open a link and see scores update in real time — no app, no login.

## What viewers get
| Page | Shows |
|---|---|
| **Home** | Tournament info, announcement, live matches with running clock, up next, latest results, mini tables |
| **Matches** | All fixtures by day, filter by group / live / knockout / results |
| **Table** | Group standings (P W D L GF GA GD Pts + form), top 2 highlighted |
| **Bracket** | Knockout rounds, winners highlighted, penalties |
| **Scorers** | Top scorers, highest-scoring teams, cards |
| **Match page** | Score, goal timeline, **match stats** (possession, shots, corners…), **lineups on a pitch** + subs, WhatsApp share |
| **Team page** | Record, fixtures, scorers, **squad list** + default formation |

## What the admin gets (`/#/admin`)
- **Live control:** Kick off → Half time → 2nd half → Full time, `+ Goal` (scorer, minute, own goal), cards, quick "Set score", penalties
- **Fixtures:** auto-generate round-robin per group (single / home & away, multiple pitches, time slots), add knockout matches with placeholders ("Winner SF1")
- **Create new tournament wizard:** name, format (5s / 6s / 7s / 8s / 9s / 11s), half length, squad limit, points, venue, dates, referees
- **Tournament name:** edit box at the top of the admin page
- **Format & rules (Settings):** players per side, max squad size, rolling/limited subs — formations and lineup checks follow the format
- **Referees:** referee list in Settings, auto-rotated when fixtures are generated; change per match with the 🧑‍⚖️ Referee button; shown on match pages; viewers can filter matches by referee
- **Teams:** add, bulk add, colours, groups, church / parish, **squad** (number, name, position), **default lineup**
- **Lineups per match:** any formation (2-2, 2-3-1, 4-4-2…), pick starters per slot, subs, save as team default
- **Post-match stats:** possession (auto 100%), shots, on target, passes, corners, fouls, offsides, saves
- **Settings:** name, venue, dates, **group-stage and knockout half lengths** (plus a per-match override in Fixtures › Edit, e.g. a longer final), points, announcement, backup / restore / reset
- **Manual timings:** generate fixtures with no kickoff times, then type each match's time and pitch straight into the fixtures list

## Scoring modes
| Mode | Scorer gets |
|---|---|
| **Professional** | The full pad: clock, goals, assists, shots, saves, possession, fouls, cards, corners, offsides (fine-tune in Settings › Scorer settings) |
| **Lite** | Match clock, goals (incl. own goals), who scored, who assisted |

The default is set in **Settings › Scorer settings**; override it per match when giving it to a scorer (lobby "Give a match" + mode, or Live control › Scorer).

## Public match stats switch
Live control › **Stats public / Stats hidden** on each match (before, during or after). Hidden → the public match page says "Match stats for this match are not available"; goals, scorers and assists still show.

## Offsides rule
Settings › Format & rules › **Offsides: On / Off**. Off removes the Offside buttons from every score pad (organiser and scorers), the server refuses offside entries, and offsides leave the match stats.

## Offline scoring
If a scorer loses signal, every tap is saved on the phone, shown immediately, and sent in order when signal returns, with the real time it happened (minutes, clock, possession stay correct). Event ids are made on the phone, so a resend never duplicates. The app also reopens with no signal (service worker + last saved copy of the tournament). Anything no longer allowed by the time it's sent (e.g. match taken back) is dropped with a message.

## Two tournaments: Senior and U16
- **Senior** is at `/`, **U16** at `/u16`. Each has its own teams, fixtures, table, bracket, stats and photos, and its own share link.
- A "tap here" link at the top of each home page goes to the other tournament and shows how many of its matches are live.
- **Organiser:** one login. Admin shows which tournament you are editing (green bar) with a link to the other one's admin.
- **Scorers:** one shared lobby. A scorer joins once (from either page); give them a match in either tournament. If their only match is in the other tournament, their phone moves there by itself.
- Data: one row per tournament in `tournament_state` (`main` = Senior, `u16` = U16; created automatically). Live updates use channel `tournament-live` and `tournament-live-u16`.

## Format presets (Admin → Settings → Format)
| Preset | Plays |
|---|---|
| League + Final | everyone plays everyone once; 1st v 2nd in the final |
| League + Semi-finals + Final | semis 1st v 4th, 2nd v 3rd; winners in the final |
| 2 groups + Semi-finals + Final | groups A and B; semis 1st A v 2nd B, 1st B v 2nd A; final |
| League only | the table decides |

**Build fixtures** replaces all fixtures of that tournament (only before any match kicks off). Semi-final and final teams fill in by themselves when the league/groups (or semis) finish; ties are split by points, goal difference, goals scored, then name. You can still pick a team by hand in Fixtures; set it back to TBD to let it fill in again.

## Photo gallery
- Viewers: **Photos** in the bottom menu and a strip on the home page. Filter by tag, tap for full screen (swipe / arrows, share, download). Each photo has its own link (`#/gallery/<id>`).
- Organiser: Admin → **Photos**. Pick several photos at once; they are shrunk on the phone (1600 px + small thumbnail) before upload, so 12 MP camera shots upload fast. Edit caption/tag, delete.
- 8 drawn **sample pictures** (marked "SAMPLE PHOTO") show until you tap **Remove samples**.
- Storage: Postgres table `gallery_images` (created automatically) or `data/gallery/` locally. Images are cached by browsers and the CDN for a year.

## Sideline scoring (Score pad)
One volunteer per ground enters every action live from their phone.

| Step | Who | What |
|---|---|---|
| 1 | Organiser | Admin › **Scorers** › copy or WhatsApp the scorer link (`/#/score`) |
| 2 | Volunteer | Opens it, types **name + phone number**, waits in the **lobby** (sees live and upcoming matches) |
| 3 | Organiser | Sees them appear live (Online, "Waiting for a match") → **Give a match** (or every match on a pitch) |
| 4 | Volunteer | Phone buzzes "You've got a match" → **Score this match** |
| 5 | Organiser | Can **take a match back**, **Kick out**, **Block**, or **Remove** at any time |

Safety: joining with a number that's already in the lobby logs the old phone out, and the person can't score until the organiser taps **Allow** (so nobody can take over a match by typing someone's number). Phone numbers are never public. Events can only be recorded after **Kick off** (for everyone); the organiser can still correct events after full time.

**On the pad (both teams' players as big tiles):**
| Gesture | Records |
|---|---|
| **Hold a team's GOAL button 2 s** | Goal for that team → pick who scored (or **Own goal** → which opponent) → who assisted |
| **Hold a player ½ s** | Action menu: shot, shot on target, save, interception, tackle, foul, cards |
| **Hold Half time / Full time 3 s** | Sets HT / FT; an **Undo** button then stays on the pad (also undoes "Start 2nd half"). The clock carries on as if it never happened |
| Quick taps | Do nothing (no accidental entries) |

**Possession:** foul, card, corner, offside, missed shot, goal and own goal stop possession (dead ball); interception and tackle hand it to that team. If the ball is in play with nobody in possession for 20 s, the phone vibrates and asks who has it ("Game hasn't restarted yet" snoozes 10 s).
| Team buttons | Corner, Offside |
| "Who has the ball?" | Possession clock → possession % |

**Scorer settings** (Admin › Settings, or *Change* in the Scorers tab): the organiser decides what all scorers can enter — match clock, possession, goals, assists, own goals, shots, shots on target, corners, offsides, saves, interceptions, tackles, fouls, yellow/red cards. Presets: *Goals only*, *Goals + assists*, *Standard*, *Full stats*, *Possession only*. Turned-off controls vanish from the pad (gestures adapt) and are refused by the server. The organiser always has every control.

Every action shows an **Undo** for 5 seconds. Stats (shots, on target, saves, interceptions, tackles, fouls, corners, offsides, possession) build automatically; a keeper's save counts as a shot on target for the other team. The organiser sees every entry under **Events** and can delete it, or override any stat in **Stats**. New PIN = old one stops working instantly. PINs are never sent to the public site; scorers can only touch matches assigned to them.

## Run locally
```bash
cd tournament
npm install
ADMIN_PASSWORD=yourpassword npm start   # http://localhost:3000
```
First start loads demo data. Admin › Settings › **Start empty tournament** to clear it.

## Deploy
**Recommended: GitHub → Vercel + Supabase.** Follow **[DEPLOY.md](DEPLOY.md)** (about 15 minutes, once).

| Option | Hosting | Data | Live updates |
|---|---|---|---|
| **Vercel + Supabase** | Vercel serverless (`api/index.js`) | Supabase Postgres, row-locked writes | Supabase Realtime ping, with CDN-cached scores |
| Render / any server | `npm start` (`server.js`) | JSON file, or Postgres via `DATABASE_URL` | Socket.IO |

### Code layout
| File | Purpose |
|---|---|
| `lib/core.js` | All tournament rules and actions (no I/O) |
| `lib/store.js` | Storage: JSON file, or Postgres with `SELECT … FOR UPDATE` |
| `lib/app.js` | HTTP API shared by both hosts |
| `lib/realtime.js` | Supabase Realtime broadcast |
| `api/index.js` + `vercel.json` | Vercel entry point |
| `server.js` | Local / Render entry point (Socket.IO) |
| `public/` | The website (phone-first) |

## Database (permanent storage)
The whole tournament is stored as **one JSON document**.

| Mode | When | Survives restarts? |
|---|---|---|
| **Postgres** | `DATABASE_URL` is set | Yes, permanent |
| JSON file | no `DATABASE_URL` | Only on a persistent disk (Render free plan wipes it) |

**Free Postgres setup (5 min):**
1. Create a free project at **neon.tech** (or supabase.com) → copy the connection string (`postgres://…`).
2. Render → your service → Environment → add `DATABASE_URL` = that string → Save (auto-redeploys).
3. Check `https://your-site/health` → `"storage":"postgres"`.

The table `tournament_state` is created automatically. Backups (Admin › Settings) still work as an extra safety net.

| Env var | Default | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | `admin` | Admin login — **always set this** |
| `DATABASE_URL` / `POSTGRES_URL` | — | Postgres connection string (Supabase transaction pooler on Vercel) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | — | Supabase Realtime for instant updates on Vercel |
| `DATA_FILE` | `./data/tournament.json` | File storage when no database is set |
| `PORT` | `3000` | Server port |
