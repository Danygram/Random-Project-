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
| **Match / Team pages** | Goal timeline, scorers, share via WhatsApp / link |

## What the admin gets (`/#/admin`)
- **Live control:** Kick off → Half time → 2nd half → Full time, `+ Goal` (scorer, minute, own goal), cards, quick "Set score", penalties
- **Fixtures:** auto-generate round-robin per group (single / home & away, multiple pitches, time slots), add knockout matches with placeholders ("Winner SF1")
- **Teams:** add, bulk add, colours, groups
- **Settings:** name, venue, dates, half length, points, announcement, backup / restore / reset

## Run locally
```bash
cd tournament
npm install
ADMIN_PASSWORD=yourpassword npm start   # http://localhost:3000
```
First start loads demo data. Admin › Settings › **Start empty tournament** to clear it.

## Deploy (Render)
1. render.com → **New › Blueprint** → pick this repo → it reads `render.yaml` and creates `tournament-live`.
2. Enter `ADMIN_PASSWORD` when asked.
3. Share the `https://tournament-live-xxxx.onrender.com` link.

**Data warning:** Render's free plan wipes the disk on restart/redeploy and sleeps after 15 min idle (first visit then takes ~30s).
- During the tournament: **download a backup** after each round (Admin › Settings).
- Or use the Starter plan (~$7/mo) with the disk block in `render.yaml` for permanent storage.

| Env var | Default | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | `admin` | Admin login — **always set this** |
| `DATA_FILE` | `./data/tournament.json` | Where data is saved |
| `PORT` | `3000` | Server port |
