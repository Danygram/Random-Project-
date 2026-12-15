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
- **Teams:** add, bulk add, colours, groups, **squad** (number, name, position), **default lineup**
- **Lineups per match:** any formation (2-2, 2-3-1, 4-4-2…), pick starters per slot, subs, save as team default
- **Post-match stats:** possession (auto 100%), shots, on target, passes, corners, fouls, offsides, saves
- **Settings:** name, venue, dates, half length, points, announcement, backup / restore / reset

## Team registration
Captains register their own team at `/#/register` (a "Register" card shows on the home page while it's open).

| Who | What |
|---|---|
| Organiser | Settings › **Team registration**: open/close, closing date, fee & how to pay, max teams, organiser WhatsApp, rules. Copy or WhatsApp the form link |
| Captain | Team name, church/parish, colour, captain name + WhatsApp, email (optional), players (min = format size, max = squad limit), notes, agree to rules → gets a reference code + "Message the organiser" |
| Organiser | Teams tab › **Registrations** (badge shows new ones live): call/WhatsApp captain, view players, **Fee paid** toggle, **Approve** into a group (team + squad created automatically) or Reject |

Phone numbers and emails are never sent to the public site. Duplicate team names are refused; 8 submissions per device per 15 minutes.

## Sideline scoring (Score pad)
One person per ground enters every action live from their phone.

| Step | Who | What |
|---|---|---|
| 1 | Organiser | Admin › **Scorers** › add a person → gets a 4-digit PIN |
| 2 | Organiser | Assign matches: "Give all matches on Pitch 1", or per match via **Scorer** in Live control |
| 3 | Organiser | Tap **Send** → WhatsApp message with link + PIN |
| 4 | Scorer | Opens `/#/score`, types PIN, sees only their matches |

**On the pad (both teams' players as big tiles):**
| Gesture | Records |
|---|---|
| Tap | Action menu: goal, shot, shot on target, save, interception, tackle, foul, cards, own goal |
| Double-tap | Shot (on a goalkeeper: Save) |
| Hold | Goal → pick who assisted |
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
