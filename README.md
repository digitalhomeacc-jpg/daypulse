# DayPulse — Personal Habit, 24h Mapper & Health PWA

A native-feeling, offline-first iPhone web app built with **Vite + React + TypeScript + compiled Tailwind CSS v4 + Zustand + Chart.js + `vite-plugin-pwa`**.

## Architecture

- **Thumb-First 5-Tab Mobile Shell:** `Today`, `Now` (Live Mapper + 24h Timeline via segmented pill), `Health`, `Control`, and lazy-mounted `Insights`.
- **Zero-Jank Rendering:** Compiled Tailwind CSS (zero CDN scripts), fine-grained Zustand selectors, in-place Chart.js updates (`chart.update('none')`), and slide-up iOS bottom sheets with safe-area insets.
- **Low-Battery vs. Full-Build Mode:** Defaults to Low-Battery (`The Floor` 7-item baseline + 5-Minute Get-Up Reset + 60-Second Night Debrief), with Personality Edge, 5-axis Radar, 30-day Consistency Heatmap, and Proof Badges in Full-Build.
- **Stealth-First Control:** Stealth Mode ON by default with optional 4-digit PIN lock, 90s Urge Shield, Hard Moment SOS (Physiological Sigh + Replacement Roulette), `-1 Cap` taper, and 24-hour Vulnerability Radar.

## Integrations

### 1. `neetpg-2027` (PG27) Companion Sync
- **Primary (Supabase — Built-In):** Pre-connected to the same Supabase project as PG27 (`supabase/daypulse.sql` once). Just open **Settings → Cloud & PG27 Sync** and sign in with your PG27 email and password — Duty Hours, Study Hours, Sleep, and Watch metrics sync automatically on open/focus.
- **Zero-Setup Same-Origin / Deep-Link Fallback:** Scans same-origin `localStorage` (`pg27.v1` and `daypulse_pg_bridge`) or ingests URL parameters:
  `?pg_date=YYYY-MM-DD&duty=6&study=3.5&sleep=7`

### 2. iPhone / Apple Watch Health Sync
- **Automated iPhone Shortcuts:**
  - *Silent Webhook (Recommended):* Sign in once, open **Health → iPhone Shortcut Guide**, tap **Turn On Auto Watch Sync**, and copy the pre-authorized Webhook URL (`?apikey=...` included — no custom headers needed) and your `k` key into an Apple Shortcut `Get Contents of URL (POST JSON)` action.
  - *Safari Link Automation:* `?health_sync=1&date=YYYY-MM-DD&move=680&exercise=45&stand=12&steps=9800&sleep=7.3&rhr=57&hrv=62&spo2=99`
- **File Import:** Supports Apple Health `export.xml`, Health Auto Export JSON, Google Health Connect JSON, and CSV.

## Local Development

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

## GitHub Pages Deployment

1. Merge into `main`.
2. In GitHub **Settings → Pages**, set **Source** to **GitHub Actions** (the workflow in `.github/workflows/deploy.yml` builds and publishes `./dist`).
3. *(Optional)* Add repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions → Variables** only if pointing at a different Supabase project than PG27.
