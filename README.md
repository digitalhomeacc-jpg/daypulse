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

## Quieter as you improve (8.6)
- **Hands-free logging.** Settings → Setup Assistant → Hands-free logging adds five Shortcuts for
  Personal Automations: arriving at / leaving the hospital starts and ends Duty, the same for the
  gym (Strength), and plugging in the charger between 10:30 pm and 4 am runs the Shutdown.
- **NEET PG first.** Today shows study hours this week against a target (Settings → Goals), whether
  you're ahead or behind pace, and what has moved your study on your own days (sleep, habits).
- **Built habits.** A Floor item done 21 days straight can leave the Floor for one quiet line at
  the bottom. Miss it 3 times in a week and it comes back on its own.
- **Honest Screen Time.** iOS sends "Is Closed" only when you leave an app, so a phone locked inside
  Instagram used to count up to 90 minutes. Now a session with no close counts as your usual session,
  opening DayPulse ends any open one, and typing Apple's number in the Night Debrief replaces the
  guess for that day and, after two nights, fits the caps to your real use (8.7).
- **The 24-hour rule.** A message written in SOS stays on this phone only; a day later DayPulse asks
  once more, and every one let go is counted.

## Simpler (8.8)
- **Study once, in PG27.** A Focus session or video timer running in PG27 shows on DayPulse's NOW
  card, Map and NEET PG card within seconds. DayPulse stops asking you to start study, and a Study
  block you started here ends by itself when PG27 takes over.
- **Calm Today.** NOW, NEET PG and the Floor. Each Floor row shows its streak; tap it for that
  habit's steps, streaks, Strength and last 12 weeks. A habit you just missed once gets a "don't
  miss twice" nudge. The mode is one pill; Daily edge shows on Full-Build days.
- **Silent app tracking (8.9).** DP Core no longer shows a banner when an automation logs an app
  opening or closing, or when a nudge has nothing to say. Add DP Core again once (tap Replace).

## App-like (9.0)
- **Tiles, not walls of text.** Health, Control and Insights are grids of tiles: one number and a
  small chart each. Tap a tile (or any row with a ›) and a full screen slides in with the detail:
  30-day charts, streaks, when and why, what it costs.
- **Screens link to each other.** Every screen ends with *Related*: Sleep → Readiness → Sleep vs
  slips; a habit → its danger hours → its triggers; NEET PG study → Habits vs study → Screen Time.
- **Back like iOS.** The back button, a swipe from the left edge, or tapping the tab again. Each tab
  keeps its own place, and an open screen survives the app being reloaded.
- **Screens:** NEET PG study, The Floor, each Floor habit, Personality reps, a day on the Map,
  Readiness, Sleep, Water, Protein & meals, Weight, any Watch metric, each watchlist habit (and all
  its logs), Screen Time, Danger hours, Triggers, Money & time, Sound, Consistency, Your week, each
  moment, Habits vs study, Under cap, Experiments and each pattern. `js/nav.js` holds the stack;
  `js/views/kit.js` the tiles, rows and charts.

## Sleep you can trust (9.1)
- **Every Watch night is kept.** PG27's Health table holds only the latest Shortcut delivery, so
  DayPulse now keeps each complete night from every delivery it reads (asleep minutes, when you fell
  asleep and woke, parts, the intervals). A newer delivery replaces a night (the Watch can sync late
  after you wake); an older one never does. Past nights stay even if PG27 isn't opened.
- **Watch first.** A PG27 check-in (the 5h–9h buttons) counts only on a night with no Watch data,
  marked `~` and "check-in". PG27 no longer offers those buttons once the Watch has sent the night.
- **Time in bed is not sleep.** On a night the Watch recorded, the rest of your Sleep moment
  (Shutdown → wake brief) shows on the Map as *In bed, awake*; phone use in bed shows as Screen.
- **Night by night.** Health → Sleep lists each night with its times and source, draws bedtime →
  wake for 14 nights (average times, how much bedtime moves), and *All nights* goes back 180 days.
  Tap a night to open that day on the Map.

## Same sleep in both apps (9.2)
- **One reader.** DayPulse reads the Health Shortcut's sleep samples with the same code as PG27
  (same date formats, same 6 pm → 6 pm night filed under the wake day, same refusal of bad
  deliveries), so a night shows the same minutes, bedtime and wake time in both apps and matches
  Health → Sleep → Time Asleep.
- **The night, not the calendar day.** Everywhere a single sleep number appears (Map legend, Your
  week, Sleep screen) it's the night's total, not sleep that happened to fall between midnights.
- **Shortcut check.** If the Shortcut only sends a day or two, or every night arrives as one
  unbroken block (the Awake/In Bed samples look filtered out), Health → Sleep and PG27 show what to
  change in the Shortcut.

## Every day has a page (9.3)
- **A page per day.** Tap a day anywhere (Today's *Your days* strip, *Yesterday*, a calendar cell, a
  chart bar, a log, a night) for the whole day: how much of it you did, sleep, study, duty, screens,
  water, protein, money and urges, the 24-hour bar, the Floor, each watchlist habit with its times and
  triggers, meals, weight, steps, mood and the night debrief, then hour by hour. Swipe the top of the
  page sideways, or use the week strip, to move between days. A missed Floor tick can be fixed there.
- **Charts you can touch.** Tap a bar (or a point on a line) to open that day; slide a finger along a
  chart to read each bar's date and value, then tap the bubble to open it. Hour charts open that hour.
- **New screens.** A calendar of every day (coloured by how much you did, dots for over-cap, study
  goal and duty), a page per week, a page per hour of the day (when slips land, which habit, what set
  it off) and a page per trigger (its plan, when it hits, the days). Private logs stay unlisted while
  the vault is locked.
- **Duty, as you answered it in PG27.** A shift you said yes to is on duty (the full shift, or just
  the hours you gave); one you missed or took leave for stays planned but isn't painted on the 24-hour
  bar. The Day page shows the answer and your days away against the 15-day limit. When a shift has
  started, PG27 has no answer and no Duty timer is on, NOW says *Get to duty*.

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
