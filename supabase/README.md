# Supabase + PWA setup

This app keeps a copy in the browser (`localStorage`) **and** syncs the whole
state to one row in Supabase. That row is what makes the data appear on another
device (phone, tablet, another laptop).

## 1. Create the database table (once)

1. Open <https://supabase.com/dashboard> and create a project (free tier is fine).
2. Go to **SQL Editor → New query**.
3. Paste the contents of [`schema.sql`](./schema.sql) and click **Run**.

You should see `Success. No rows returned`. The table `public.tabuko_app_state`
now exists and allows the anon key to read/write it.

## 2. Get the URL and anon key

Supabase dashboard → **Project Settings → API**:

- **Project URL** → looks like `https://abcdefgh.supabase.co`
- **Project API anon key** → the long `eyJhbGciOi...` string

Never use the `service_role` key in this app; the anon key is the correct one.

## 3. Connect the app (choose one)

### Option A — `.env` file (best for deployment)

```bash
cp .env.example .env
```

Edit `.env`:

```env
VITE_SUPABASE_URL=https://abcdefgh.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_SUPABASE_WORKSPACE=tabuko-main-8f3k2p
```

Then restart `npm run dev` (Vite only reads `.env` at startup) and rebuild
before deploying.

When these variables are present the fields in **Cloud Sync** are locked and
every device that loads the deployed app connects automatically.

### Option B — in the app (quick test, one device at a time)

Footer → **Cloud Sync** → paste the URL, anon key and workspace id →
**Test Connection** → **Save & Sync**.

The values are stored in that browser's `localStorage`, so you must enter them
once per device. Use the **same Workspace ID** everywhere.

## 4. How syncing behaves

- On load, focus, reconnect, and every 20 seconds while visible, the app pulls
  the newest row from Supabase.
- When you add/edit/delete something, the change is pushed after a short debounce.
  If you close the tab within that moment, a `keepalive` request finishes the save.
- `updated_at` is set by a database trigger using the **server clock**, so two
  devices cannot fight over clock differences.
- The app is offline-first: if Supabase is unreachable, changes stay in the
  browser and are uploaded when the connection returns.
- The workspace is last-write-wins for the whole document. Do not edit the same
  item on two devices at the exact same moment.

## 5. Publish the PWA

```bash
npm run build
```

Upload the contents of `dist/` to any static host (Vercel, Netlify, Firebase
Hosting, GitHub Pages, etc.). The repo already includes:

- `vercel.json` — SPA rewrite + no-cache headers for `sw.js`
- `public/_redirects` and `public/_headers` — the Netlify equivalents (copied into `dist/` by Vite)

On the host's dashboard add the same `VITE_SUPABASE_*` environment variables if
you build there, or build locally with your `.env` and upload `dist/`.

> Service workers require **HTTPS** (or `localhost`). Any of the hosts above
> provide HTTPS automatically.

## 6. Install on the other device

1. Open the deployed URL on the phone/tablet **over HTTPS**.
2. Android Chrome: menu → **Install app** / **Add to Home screen**.
   iPhone Safari: Share → **Add to Home Screen**.
3. Open the installed app. It should show **Cloud Synced** in the footer and the
   same items/history as the computer.

The app also works offline after the first online open.

## Security note

The anon key is visible in the browser bundle, and the policy in `schema.sql`
lets anyone with the key read/write the row. For an internal inventory app this
is usually acceptable, but:

- Use a long random **Workspace ID** (for example `tabuko-main-8f3k2p`) instead
  of `default` so other projects cannot guess your row id.
- If you need real accounts/permissions later, replace the policy with
  Supabase Auth (`auth.uid()`) rules.
