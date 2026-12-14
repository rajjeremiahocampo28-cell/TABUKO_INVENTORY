# TABUKO_INVENTORY

Inventory system for Tabuko Energy Network Corporation.

## Two ways to run it

### 1. React app (recommended) — one command starts everything

```bat
npm run dev
```

This starts **both** the database server (port 4173) and Vite (port 5173)
automatically. Open `http://127.0.0.1:5173`. Closing the terminal (Ctrl+C)
stops both. The header shows **Database** when connected, or **Browser only**
if the database server could not start.

### 2. Database app (keeps data in `tabuko.db`)

```bat
inventory\Inventory System\Start Inventory.bat
```

Opens `http://127.0.0.1:4173` and saves everything to
`inventory\Inventory System\data\tabuko.db` (SQLite).

> Only run one UI at a time (5173 or 4173). If two windows save at once,
> the app detects the conflict and reloads with the newest data.

## Cloud sync (Supabase) + PWA

**Live app:** <https://tabuko-inventory.vercel.app>

The deployed build already contains the Supabase connection, so it syncs
automatically on every device. Install it like an app:

- **Android / Chrome:** menu (⋮) → **Install app** (or *Add to Home screen*)
- **iPhone / Safari:** Share → **Add to Home Screen**

To use the same data on a phone/tablet/another computer, connect a free
Supabase project and install the app as a PWA:

1. Run `supabase/schema.sql` in the Supabase SQL Editor.
2. Put your project URL and anon key in `.env` (copy `.env.example`), or use
   **Cloud Sync** in the footer.
3. `npm run build` and upload `dist/` to Vercel/Netlify/any HTTPS host.
4. Open the HTTPS URL on the other device and choose **Install app**.

Full step-by-step: [`supabase/README.md`](supabase/README.md).

The app is offline-first — changes are saved in the browser, then synced to
Supabase when online. Closing the tab flushes the last pending change.

### Redeploying after code changes

The live site is a static build of `dist/`. After editing the code:

```bash
npm run build
npx vercel deploy --prod --yes dist
```

(The project was deployed from a linked folder named `tabuko-inventory`; ask
the assistant to redeploy if the link is missing on this machine.)

## Backup

Use **Export Backup (.json)** in the footer to save a copy of all data.
