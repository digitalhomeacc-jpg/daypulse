# DayPulse

The 24-hour moment mapper, daily basics and recovery tracker, habit-reduction vault and
health & fuel OS that sits next to **PG 2027** (`neetpg-2027`). Plain ES modules, no build
step, no frameworks: open `index.html` from GitHub Pages and it runs, offline included.

## Tabs
- **Today**: Low-Battery day (win *The Floor* = 100%) or Full-Build day (Floor + personality reps),
  5-Min Get-Up Reset, 60-second Night Debrief that pins tomorrow's first move, daily edge, mood.
- **Map**: *Now* (live moment tiles, one tap to start/stop) and *24h Timeline*. PG27 pre-paints
  Apple Watch sleep, duty shifts and study sessions (badged PG27); Screen Time sessions fill in from
  the App automations; unmapped gaps are one tap to name.
- **Health**: Recovery Readiness 0–100 (sleep, HRV, RHR vs your 14-day baseline, PG27 duty load,
  yesterday's Floor), 10 Apple Watch metrics, hydration, 1-tap protein logger, 14-day weight trend,
  Apple Health `export.xml` / CSV / Health Connect JSON import.
- **Control**: Stealth watchlist with caps, price buttons (₹10 / ₹25), taper, 4-digit PIN vault,
  90-second Urge Shield, Hard Moment SOS, 24-hour slip radar, ₹ & hours reclaimed, Screen Time
  (iPhone + iPad added together), offline brown noise / rain.
- **Insights**: 30-day consistency heatmap, hours by moment, and correlations from your own data.

## Less logging (8.5)
DayPulse learns your usual day from the last four weeks and fills in what it can, so most of a day
is confirming rather than logging: unmapped hours come pre-filled from your usual days (one tap,
undo in the toast), each log gets its trigger from what was happening (a meal, the gang, after
duty, late night; fix any guess with a tap), "Out of bed" ticks itself once the day shows you're
up, a moment left running far past its usual length offers to end at its usual time, and the Night
Debrief is drafted from the day's numbers. New versions install themselves at the next quiet moment.

Everything (Floor items, zones, skincare steps, reps, moments, habits, foods, prompts, swaps, the
Action Button menu) is editable in the app: Settings → Customize.

## Cloud (same Supabase project as PG27)
1. Supabase → SQL Editor → run [`tools/daypulse_supabase.sql`](tools/daypulse_supabase.sql) once.
   It adds `daypulse_state`, `daypulse_inbox` and three key-checked functions, and never alters PG27's tables.
2. DayPulse → Settings → Cloud & PG27 → sign in with your PG27 account.
3. Settings → Shortcuts Studio: Back Tap, Action Button, Health automation, Screen Time, deep links.

DayPulse reads `pg27_state` and `pg27_health` read-only. Its Shortcut key is PG27's Health key, so
there is one secret for both apps.

## Deploy
Push to `main`; `.github/workflows/deploy.yml` publishes the repository root (Settings → Pages →
Source: GitHub Actions). Uploading files by hand instead? Upload everything else first and
`js/version.js` then `sw.js` last, and bump both (`APP_VERSION.v` and `VERSION`) on every change, so
phones fetch a complete new copy.
