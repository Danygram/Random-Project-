# Deploy: GitHub → Vercel + Supabase

**Time:** about 15 minutes, once. After that, every push to GitHub goes live automatically.

| Piece | Job | Free plan |
|---|---|---|
| **GitHub** | Holds the code | Free |
| **Vercel** | Website + API (serverless) | Hobby: free, **personal / non-commercial use only**. Paid client events need Pro ($20/mo) |
| **Supabase** | Database + live updates | Free: 500 MB. **Pauses after 7 days with no activity.** Open the dashboard once before the event. Pro ($25/mo) never pauses |

---

## Step 1: Supabase (database)
1. Go to **supabase.com** → **New project**.
2. Name: `tournament-live`. Set a database password and **save it**.
3. **Region: South Asia (Mumbai)**. It's closest to Bahrain and India and matches the Vercel region in `vercel.json`.
4. Wait about 2 minutes for it to start.

Nothing else to set up. The app creates its tables on first run and locks them so Supabase's public API can't read them.

## Step 2: Vercel (website)
1. Go to **vercel.com** → sign in with GitHub → **Add New… → Project**.
2. Import **`danygram/random-project-`**. If you don't see it, click "Adjust GitHub App permissions" and allow the repo.
3. Set these:

   | Setting | Value |
   |---|---|
   | **Root Directory** | `tournament` |
   | Framework Preset | Other (already handled by `vercel.json`) |

4. Open **Environment Variables** and add:

   | Name | Where to find it |
   |---|---|
   | `ADMIN_PASSWORD` | Your choice. This is the organiser login |
   | `DATABASE_URL` | Supabase → **Connect** → **Transaction pooler** → copy the URI (host `…pooler.supabase.com`, port **6543**). Replace `[YOUR-PASSWORD]` with your database password. **Not** the *Direct connection* (`db.….supabase.co:5432`): it is IPv6-only and Vercel can't reach it |
   | `SUPABASE_URL` | Supabase → Project Settings → **API** → Project URL |
   | `SUPABASE_ANON_KEY` | Same page → `anon` `public` key, **or** the new **Publishable key** (`sb_publishable_…`) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Same page → `service_role` key, **or** the new **Secret key** (`sb_secret_…`). Secret: only ever paste it into Vercel |

   **Shortcut:** Vercel → your project → **Storage / Integrations → Supabase → Connect**. This fills in `POSTGRES_URL` and the `SUPABASE_*` keys for you. The app accepts `POSTGRES_URL` in place of `DATABASE_URL`. You still add `ADMIN_PASSWORD` yourself.

5. Click **Deploy**.

## Step 3: Which branch goes live
Vercel publishes the repo's **default branch** (usually `main`). The app is currently on branch `claude/admiring-gauss-25tga2`. Pick one:
- **Merge it into `main`** (a pull request), or
- Vercel → Project → **Settings → Git → Production Branch** → `claude/admiring-gauss-25tga2`.

## Step 4: Check it
Open `https://<your-project>.vercel.app/health`. You should see:
```json
{"ok":true,"storage":"postgres","realtime":"supabase"}
```

| If you see | Fix |
|---|---|
| `Database not configured` | `DATABASE_URL` is missing. Add it in Vercel, then **Redeploy** |
| `Database unreachable` | Wrong password in `DATABASE_URL`, or the Supabase project is paused (open the Supabase dashboard to wake it) |
| `"realtime":"poll"` | The `SUPABASE_URL` / `SUPABASE_ANON_KEY` values are missing. The site still works, but phones refresh every 5 s instead of instantly |

Then:
1. Open `/#/admin` and log in with your `ADMIN_PASSWORD`.
2. Settings → **Create new tournament**.
3. Share the main link.

## Live updates: how they work
- After every change, the server sends a tiny "changed" ping through **Supabase Realtime**. Every open phone then loads the latest scores.
- **Scorer PINs never go through Realtime.**
- Vercel's CDN caches each version of the scores, so 1,000 phones loading the same update cost **one** database read.
- If Realtime is unreachable, phones check every 5 s on their own, so scores keep flowing.
- If live updates seem slow: Supabase → **Realtime → Settings** → make sure public channels are allowed.

## Region tip
`vercel.json` runs the API in **Tokyo (`hnd1`)**, matching this project's Supabase region (ap-northeast-1). If your Supabase project is somewhere else, change `"regions"` to the closest match:

| Supabase region | Vercel region |
|---|---|
| Mumbai | `bom1` |
| Frankfurt | `fra1` |
| Singapore | `sin1` |
| London | `lhr1` |

## Running locally (unchanged)
```bash
cd tournament && npm install
ADMIN_PASSWORD=yourpassword npm start            # JSON file storage, Socket.IO live updates
DATABASE_URL=postgres://… npm start              # same, but stored in Postgres/Supabase
```
