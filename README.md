# 🎅 Secret Santa – Shared Christmas Draw

One shared Secret Santa draw for **Vinuk, Sanuthi, Ushara, Hashini and Saarya**. Everyone opens the same website on their own phone. Each person:

1. taps their own name,
2. presses **PICK MY SECRET SANTA** to privately see who they buy a gift for.

There are no PINs, passwords or logins for participants. See [Honest limits](#honest-limits) for what that means.

Every phone sees who has already picked, live.

Built with React, TypeScript, Tailwind CSS and Framer Motion, hosted on **Vercel**, with **Supabase** (Postgres + Realtime) as the shared database.

## How it stays fair and private

- **The draw is made once, on the server**, when the organiser presses *Start draw* (or *Reset draw*). Every draw is checked before it's published:
  - exactly one recipient each,
  - every person received exactly once (no duplicate recipients),
  - nobody gets themselves,
  - no two people get each other.

  Invalid draws are thrown away and redrawn. The database's own constraints also make duplicate recipients and self-assignments impossible.
- **Assignments never leave the database.** Row Level Security (RLS) blocks the website from reading the `assignments`, `participant_secrets` and `admin_config` tables. There is no results page or history. Picking a name returns **only that name's** recipient, and only once.
- **One draw per person, even with phones racing each other.** Each draw runs in one locked database transaction, so two phones can't draw at the same moment.
- **The settings password** is stored only as a bcrypt hash. After 5 wrong tries it is locked for 5 minutes. Start/Reset Draw checks it on the server.
- The website only ever uses the public **anon / publishable key**. The service-role key is never needed.

All server logic is in [`supabase/migrations/`](supabase/migrations/): `20261206000000_secret_santa.sql` (tables, rules, security) plus `20261207000000_remove_participant_pins.sql` (the no-PIN draw).

## Setup (about 10 minutes)

### 1. Create the database

1. Open your project at [supabase.com](https://supabase.com) → **SQL Editor** → **New query**.
2. Paste the **whole** contents of `supabase/migrations/20261206000000_secret_santa.sql` and press **Run**.
3. Then, in a new query, paste the whole contents of `supabase/migrations/20261207000000_remove_participant_pins.sql` and press **Run**. Both are safe to run again, but always run them in this order.
4. In a new query, set the settings password (skip this if you already did). It's stored only as a hash, never in this repo:

   ```sql
   select santa_private.set_settings_password('YOUR-SETTINGS-PASSWORD');
   ```

5. Optional check: **Database → Publications → supabase_realtime** should list `participants` and `draw_state`. The SQL adds them automatically.

### 2. Get the two public values

In Supabase, go to **Project Settings → API** (or **API Keys**) and copy:

- **Project URL**, e.g. `https://abcd1234.supabase.co`
- **Publishable key** (`sb_publishable_…`) or the legacy **anon public** key

⚠️ Never use the `service_role` / secret key in this app.

### 3. Run locally (optional)

```bash
cp .env.example .env.local    # then paste the two values into .env.local
npm install
npm run dev                   # http://localhost:5173
```

`.env.local` is git-ignored.

### 4. Deploy to Vercel

1. Vercel → your project → **Settings → Environment Variables**. Add both variables for **Production** and **Preview**:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your publishable / anon key
2. Push to GitHub, or press **Redeploy** in Vercel. Environment variables only take effect on a **new deploy**.

### 5. Start the draw

1. Open the site → ⚙ (bottom-left) → enter the settings password → **Start draw** → enter the password again.
2. Share the site link. Everyone taps **their own** name and picks.

**Reset draw** (password needed twice) makes a brand-new valid draw and clears who has picked.

## ✅ Before the real draw: two-phone test

Do this on your real Supabase project:

1. Start the draw.
2. Open the site on **two phones**. The status pill on both should say **● Live**, and the footer must show the **same** `DB …` id on both.
3. On phone 1, draw as one person. On phone 2, that name should get a green ✓ **within a second or two**, without refreshing.
4. On phone 2, tap that name → you should see "This participant has already picked!".
5. Then **Reset draw** before the real event, so nobody has seen a real result.

## If another phone doesn't show someone as picked

Check these in order:

1. **Same website.** Every phone must open the **production URL** (your Vercel domain). Links like `santa-abc123-yourname.vercel.app` point at one specific *older* deployment, which may be the old browser-only version. Pull to refresh after every new deploy.
2. **Same database.** The tiny footer at the bottom of the welcome screen shows `DB <project-id> · live|polling · synced <time>`. The project id must be **the same on every phone**, and the "synced" time should keep moving.
3. **Live updates.** The footer should say `live`.
   - If it says `polling`, phones still update every few seconds, but Realtime isn't connected.
   - In Supabase, check **Database → Publications → supabase_realtime** includes `participants` and `draw_state`. Re-running the migration SQL adds them.
4. **Shared state is saved.** In Supabase's **Table Editor**, `participants.completed_at` should be filled in for everyone who has drawn.

Phones re-read the status from the database:
- on load,
- when the app is reopened or comes back online,
- whenever Realtime reports a change (a database change, or a "changed" signal another phone sends after drawing),
- every 10 seconds as a safety net.

## Tests

```bash
npm test
```

The tests run both real migrations in PostgreSQL (PGlite, a dev-only dependency) as the public website role. They check:

- the assignment rules: 5 assignments, 5 unique recipients, no self, no reciprocal pairs, all 24 valid draws equally likely;
- the settings password check and lockout, one draw per person, safe retry after a dropped connection;
- that the PIN system is fully removed;
- that the public role cannot read or change assignments or the password hash.

> On Windows, run `npm test` from PowerShell or cmd (not Git Bash).

## Honest limits

- **⚠️ Nobody's identity is verified.** Without PINs, the app can't tell who is holding the phone. **Anyone can tap someone else's name before they do** and see that person's recipient. The real person would then find their name already ✓ picked, so it won't go unnoticed, but it can't be prevented or undone without resetting the whole draw. This works when everyone trusts each other, for example picking together in one room.
- **A mis-tap counts.** If someone taps the wrong name and picks, that person's turn is used up. The organiser's only fix is **Reset draw**, and then everyone picks again.
- **Database admins can read everything.** Anyone with access to the Supabase dashboard (SQL Editor / Table Editor) can see the `assignments` table. Keep dashboard access to people you trust.
