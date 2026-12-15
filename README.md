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

## Plans that happen (9.4)
- **Three kinds of to-do on Today.** *The Floor* (the basics: brushing, showering, the room, with
  2-minute versions on Low-Battery days), routines that bundle them (Morning routine 8:00, Night
  routine), then *To do*: what you planned, today's PG27 list folded into one row (tap to open it;
  ↗ opens PG27 right at that revision, lecture or block), and *This week*: laundry, room deep clean,
  bedsheets, groceries, haircut, gym days, as repeats you add in one tap.
- **First thing after waking.** Plan Sudarshan Kriya tonight as *☀️ first thing*. When you're up
  (the Watch's wake time, the end of the Sleep timer, or the first time you open DayPulse), its timer
  starts by itself and asks *Are you on it?* Up 45 min or more later than usual: a short version.
  *Not now* offers later today, tonight or tomorrow first thing, so nothing silently drops.
- **At a time, with an alarm before it.** A timed to-do starts its timer at that time and asks the
  same question. Its alarm (10 or 30 min before, or at the time) goes to the Clock app through the
  one-tap *DP Alarms* Shortcut, and also through PG27's alarm Shortcut. The morning nudge names the
  first-thing task; the hourly nudges name what's coming.
- **Auto-tracked habits.** Study (PG27 + timers), steps (Watch), protein and water (your logs),
  sleep (Watch), gym (Gym timer, Watch workout or the gym log) and duty (PG27 attendance) tick
  themselves with a progress bar.
- **PG27, both ways.** PG27's list for today shows in DayPulse; ticking one there marks it in PG27
  on its next sync (unticking takes it back, only if DayPulse wrote it). PG27's Today shows a
  DayPulse line: the Floor, to-dos, what's next.
- **Last logged, before you log again.** Every watchlist habit shows when you last logged it; a tap
  within 3 minutes of the last one asks before logging a second.

## Doctor mode and a widget you can tap (9.4)
- **Doctor mode.** Six things make the doctor you're building: duty (PG27 attendance), gym, fuel
  (protein against your goal), sleep, study and clean (the Floor). Today shows the week as a dot a day
  for each, this week's score against last week's, and what's still open today with where it stands.
- **The Scriptable widget is now a remote.** Tap a habit tile to log one (each tile has a live
  stopwatch since the last one, and asks first if that was under 10 minutes ago), 💧 for a glass, 🛡
  for an urge you beat, a Floor item to tick it, ▶ to start your next to-do's timer (or *I started 10
  min ago*), ✓ to finish it. Large: *Now* (next move with the Floor ring, next to-do with a countdown,
  one-tap logs, six rings for the week) and *Your week* (the dot grid, today's 24-hour bar, the Floor).
  Taps go to your Shortcut inbox and land in DayPulse when you open it. Stealth names only; the
  private habit is never on the widget, in its menu or loggable from a widget link. Re-copy the
  script from Settings → Widgets & Shortcuts, and run the server update once.

## Alone or with people, and a body to build (9.5)
- **Who with.** Evening Break · J asks *Alone · 2 of us · 3 · 4 · 5 or more* when you tap +, in the app
  and on the widget. Each one still counts once; the group size is mapped with it, and a shared one is
  tagged 👥 With friends. Its page splits the last 30 days into alone and with people (how often,
  usual time, usual group) and says so when alone sessions climb week on week. Any habit can do this:
  Edit → *Sometimes shared*. Shortcuts can log `joints:w1` (alone) or `joints:w3` (3 of you).
- **Targets from your body.** Height, age, activity and how fast to gain give calories (what you burn
  plus a surplus), protein at 2 g per kg, and carbs and fat. Fuel → *Targets from your body* → *Use*.
- **Fuel.** Calories, protein, carbs and fat against those targets, with what's left to eat. An Indian
  food library (mess thali, roti, rice, dal, rajma, eggs, milk, curd, soya, paneer, poha, idli, dosa,
  paratha, peanut butter, banana and more): tap to log a serving, ☆ to keep one in your foods.
- **Apple Health.** *Send* puts today's unsent food into Health as one entry (Dietary Energy, Protein,
  Carbohydrates, Total Fat) through the DP Food to Health Shortcut.
- **Weight.** Set a goal; the pace is fitted through every weigh-in over 3 weeks. Under 0.15 kg a week
  on a bulk, it says so and offers +250 kcal a day in one tap. Too fast, it offers less. BMI uses the
  Asian-Indian cut-offs.
- **Gym.** Upper A → Lower A → Upper B → Lower B (or full body), one tap to load the session. Each
  exercise shows last time and the next set: double progression (every set at the top of the range →
  add the smallest plate), 10% off after missing the bottom twice. ✓ logs the suggested set, ✎ any
  other. PRs by estimated 1-rep max, a rest clock, sets per muscle for the week (10–20 grows it), and a
  page per lift. Doctor mode's Gym counts logged sets; Fuel counts calories once you have a target.

## Every habit in depth, and Self-analysis (9.6)
- **Taps stay inside the habit.** On a habit's page, its bars, its log rows, its hours and its triggers
  open *that habit on that day* (every log with the gap before it, what set it off, who with, what you
  were doing on the map, and the day's sleep, duty, study, gym and screens), never the whole day. ‹ › move
  a day at a time. The whole day is still one row away (*Everything on …*).
- **One screen per aspect**, as tabs on every habit: Day · When (hour, weekday, the first and last one of
  the day, how soon after getting up) · Why (triggers, then vs now, what you were doing, alone or with
  people) · Context (each habit against a short night, getting up late, duty, gym, the gang, screens,
  study, food, the Floor, battery, the weekend, and the day before) · Costs (sleep that night, getting up,
  duty, study, battery, the Floor, gym and the day score after it; money a month and a year) · Gaps (time
  between them, back-to-back ones, chains with other habits, urges ridden out) · Progress (12 weeks) ·
  Reduce.
- **Reduce it.** A taper from where you really are (last week's average) to your goal, about 15% less each
  week; each new week offers the lower cap. The moves that fit you, each with the number behind it: own
  the danger window, answer the top trigger, the context that pushes it up, break the second one,
  uncouple it from another habit, push back the first one, company-only for J, ride out more urges, the
  money. Your own if-then rules, and a 7-day experiment in one tap.
- **What moves it, for anything.** The same context screen for study, sleep, the gym, protein, Screen
  Time, the Floor and each Floor item, duty attendance and the day score. Each factor opens its own screen
  with both sides' days listed.
- **Floor items:** each square of the 12-week grid opens that item on that day (done or missed, its
  steps, the day's context); a past day can be ticked there.
- **Self-analysis** (Insights, first row): a day score out of 100 (duty counts double, then study and the
  caps, then sleep, gym, fuel, the Floor, screens), today against your usual on every number, your score
  over 60 days and the part that pulls it down most, best days vs worst days, what makes a good day, 12
  weeks side by side, and **duty attendance**: missed days with the night before them, what comes before
  a missed day, and PG27's own reason.
- **Questions from the day's numbers** (a missed duty, a short night, a habit over cap, no study, no gym,
  the Floor undone, a low battery, a lot of screen, urges beaten, a strong day), answered with a tap and
  a line if you like; the Night Debrief links to them. *Your reasons* adds the answers up over 90 days.
  The words stay on the phone while private notes are local; never a question about the private habit.

**Share for analysis** (Settings → Data & Backup): one file with your logs, days, Map, health numbers and
PG27's days, for a deeper look with Claude. Habit names go out as their Stealth names and the private habit
only as its alias; its notes, your private notes, the PIN and keys stay on the phone.

Everything (Floor items, zones, skincare steps, reps, moments, habits, foods, prompts, swaps, the
Action Button menu) is editable in the app: Settings → Customize.

## A journal, plan against the clock, and an app that moves (9.7)

- **Journal** (Insights → Journal, Today → Journal, and the night card): a page a night. The first
  lines come from the day's own numbers (sleep, duty, study, gym, the caps); you add the win, what
  was hard, what goes first tomorrow, and a free page. Streak of nights written, look-backs (a week,
  a month, three months ago), and themes your words keep coming back to (tired, duty, missing
  someone, stress, proud…) set against your numbers on those days. In the morning, an unwritten
  yesterday shows on the Now card. Under Stealth your words are blurred in lists; with private notes
  local, they never leave the phone.
- **Plan against the clock**: each day's plan as two lanes (planned time and length vs the timers
  that ran), and every task on its own screen: how often it gets done, how long it really takes
  ("plan it as 45m"), whether you start it on time and by how much you're late (the gap an earlier
  alarm closes), which weekdays it slips, and every day it was on.
- **The task menu**: hold any task (or tap its ⋯) for start/stop, done (and how long it took),
  later, skip today, its length (chips or any number), its timer, edit, tomorrow first thing,
  history, remove. One-off tasks can be edited and moved to another day, keeping their history.
  Skipped tasks leave Today with a one-tap way back.
- **Repeats, fully editable**: icon, any every-N-days, any length, time with alarm, its Map timer,
  Floor items for routines; existing repeats save as you change them. Skip the next one, pause
  (3 days to until you resume, off Today, the widget and alarms meanwhile), duplicate, history.
- **Motion**: screens push and pop like iOS (the page underneath slides and dims), swipe back drags
  the real previous page, tabs fade in, cards rise in, ticks spring, and a won Floor, a fully done
  plan or a week of journal nights throws confetti. Reduced Motion turns it all off.

## Time blocks, a faster plan, and the duty balance (9.8)

- **Time blocks** (🗓 on Today's To do, Insights → Time blocks): the day as a full-screen timeline.
  Each planned task with a time is a block where it's meant to happen, PG27 duty is a band behind
  them, a thin rail shows when timers really ran, and a red line is now. Tap a block: **on time**,
  **late** (by how much, or the time you started) or **missed**. A timer you start answers for you;
  a timer that started by itself waits for you. "Mark n blocks" walks through the ones that have
  passed; untimed tasks sit in a tray until you give them a time; a repeat can move for one day
  only. Two weeks of on-time % underneath, and an evening card when blocks are still unmarked.
- **Add in one line**: "Gym 6:30pm 75m tomorrow", "Anki 1h30 first thing !", "Laundry sat 45 min".
  What it understood shows under the box ("keep as typed" turns it off). Return saves. Any day, not
  just today and tomorrow.
- **Tasks**: ⭐ important (goes to the top), a note, a checklist (steps tick inside the task; ticking
  the last one offers to tick the task), duplicate, move to any day. Swipe a row right to tick it,
  left for Later. **Focus mode**: the running task full screen with a ring toward its planned length
  and its steps. **Just 2 minutes**: a two-minute ring, then keep going or stop.
- **Templates and copy yesterday**: save a day's plan ("🩺 Duty day", "🏖 Off day"), put it on any day;
  copy yesterday's plan in one tap.
- **Plan vs your day**: Today shows how much is still planned against how much of your day is left
  (bedtime = shutdown + 30 min), and warns when it's overplanned. A greeting with the day's progress.
- **Duty balance** (from PG27, its v109 rule): allowed leaves against the limit, missed days, the
  projected last day of internship, finish-by. The Doctor pill, Duty attendance, "Get to duty" (what
  missing today moves the last day to) and a night-before card that sets an "Up for duty" alarm.
- **Search** (🔍 on Today): tasks, journal pages, repeats, the Floor, habits and timers by the name you
  see, templates and screens. Under Stealth journal lines stay blurred and private names stay aliases.
- **Achievements**, **Your year** (a year of day scores, the weekly trend, your best study hour,
  your protein streak), **Writing & mood** (mood chart, words a night, export to a text file),
  tonight's question on the journal page.
- **Repeats**: Weekdays / Weekends chips, an end date, and each repeat's done % over 4 weeks.
- **Feel**: numbers count up, taps press in, one tip at a time, an accent colour, a badge on the app
  icon with what's left today (Settings), and a "What's new" card on Today until you open or dismiss it (never a pop-up).

### Zoom and planned vs took in Flow (9.24)

- **Zoom.** Flow has − / ＋ (or pinch the list): Compact, Normal, Detailed, Hour by hour. From Detailed up a pill's height follows its length and free time is drawn to scale; duty stays short so the rest fits.
- **Planned vs took, in colour.** Each pill is the time you planned; it fills with its timer colour up to how long it really took, and a red tail hangs below for the minutes over. The line under the name says "took 50m (+20m)": green when within 10% of the plan, amber up to 25% over, red beyond. PG27's blocks fill with the minutes you studied in them.

### Order ahead, and one day in both apps (9.23)

- **Order ahead.** A meal at a time (Dinner, Lunch, anything named like food, or any task you set it on) has "I order it in": No / 20 / 30 / 45 / 60 min or your own. At that time an alarm goes to the Clock app (DP Alarms, or PG27's alarm Shortcut) labelled "Order Dinner now (9p)", NOW shows "Order dinner now" with **Ordered** and **In 10 min**, Today's row says "🛵 order by 8:15p", and Flow shows a Time to order box. Ordered late, it says when the food will arrive. The Dinner preset (9 pm, 30 min, order 45 min before) is in Repeats.
- **The same day in both Flows.** DayPulse sends its Flow (every task at a time and every first-thing one, with its colour, done or not, when it really started, how long it took, food to order) with its synced row; PG27's Flow shows them between your study blocks, and PG27's study blocks (kind, subject, what's in them, minutes done) show in DayPulse's Flow and link to that block in PG27. Private items are never sent.
- **Tick in either app.** Ticking or marking Ordered in PG27 shows there at once and reaches DayPulse with PG27's next sync (once each; DayPulse's state wins after it has taken it in). PG27's Plan it for me plans study around your DayPulse tasks.

### Quit plans, nicotine gum and a deeper Control (9.22)

- **Quit plans (Control, or a habit's page → Start a quit plan).** A ladder of stages per habit. Starts to pick from:
  *Quiet taper with gum* (not with people → taper alone → gum + cigarettes → gum only → gum down → quit, about 20
  weeks), *Quit day + gum*, *Taper alone, no gum*; for J's, *Stop socially, switch, then taper alone* (alone only →
  darts instead → taper → quit) and *One week alone only, then stop*. Numbers start from your own last 2 weeks.
- **Everything editable.** Each stage: its kind, name, weeks (or until you move on), the allowance for the first and
  last week (a straight line between), alone only or not, nicotine gum pieces a day (first → last week), and a lighter
  one to have instead. Stages can be skipped, moved, deleted or added; the plan counts per day or per week.
- **It runs itself.** A per-day plan sets the habit's cap; each Monday NOW offers the next step (*Lower it* / *Hold a
  week*), and when a stage's weeks are up, *Next stage* / *One more week*. An "alone only" stage acts as a rule for
  today: on the Today card, on the "who with?" sheet (cigarettes ask who with during it) and a log with people asks
  first, with Undo.
- **Nicotine gum.** *＋ Gum* on the plan card logs a piece (2 or 4 mg, price optional) against the stage's allowance;
  over 24 a day asks first. The plan screen reads your mornings: first one within 30 minutes of waking → 4 mg.
- **Quiet.** For having told people you've quit while tapering alone: the habit stays off the widget, the Watch and
  the weekly image, NOW says "your plan" without its name, and the card shows when you told people.
- **What works (Control → What works for quitting).** Cutting down vs a quit day (Cochrane 2019; Lindson-Hawley 2016),
  nicotine replacement (Cochrane 2018), gum strength, chewing and the 12-week schedule, withdrawal, weight (BMJ 2012),
  cannabis withdrawal, medicines, slips. Information, not a prescription.
- **Control, deeper.** Plan cards on top with today's or this week's allowance, gum, "alone only" and the next step;
  *This week vs last* (Monday to today against the same days last week) for every habit; *Go deeper* links.

### Rules for tomorrow, and Back that goes one step (9.21)

- **Rules for tomorrow (Insights → Rules for tomorrow, Shutdown, or Today after 8 pm).** Write down what you
  decided at night ("No J's with people, only darts"): it starts tomorrow (or today), for one day, 3, 7 or until
  you stop it. Presets come from your own habits and timers; the private habit can never be picked or named.
- **It's in front of you the next day.** The rule is the first card on Today ("Decided last night · Day 2 of 7"),
  a NOW move in the morning (so on the widget too), and a NOW move again while a gang or poker timer runs.
- **Checked against what you log.** A rule can watch a habit (any log, or only *with people*: 2 or more of you,
  or during a gang / poker timer; alone stays allowed) or a timer (none at all, or up to 30 min / 1 h / 2 h).
  Today shows *✓ Kept so far* or *⚠ Evening Break · J at 9:40p · 3 of you*.
- **Asked before it sticks.** The "who with?" sheet shows the rule before you pick. A tap that logs something
  breaking today's rule opens *That breaks today's rule* with **Undo that log** (exactly that tap) or
  *It happened · keep it logged*. Logs from Shortcuts or the widget show on the card instead.
- **Kept or broken, counted.** A rule with nothing to watch gets *Kept ✓ / Broke it* on Today from 8 pm; a watched
  one counts itself. The Rules screen keeps each rule's record and the total.
- **Back goes one step.** Screens opened from Settings (Change history, Good and bad habits and the rest) now open
  on top of it, and Back returns to Settings instead of dropping you on Today. Sheets opened from Settings
  (Data check, What's new) and the rule from Shutdown get a *‹ Settings* / *‹ Shutdown* back button.

### The whole change history, and good vs bad habits (9.20)

- **Change history (Settings → Change history).** Every change is kept on this phone, not just the last 15 taps of a session: taps, Shortcut and link logs, Apple Health data, timers that start themselves and syncs from your other device. Each entry says when, how (a tap, a Shortcut, the other device…) and exactly what changed, before → after ("+ Water 250 ml · 9:10p", "Brush teeth: ticked", "Timers · Social: daily allowance 2h 00m → 1h 00m"). Grouped by day, with filters (Taps, Shortcuts, Automatic, Other device, Undone). Up to the last 1,500 changes (about 600 KB at most); Clear history needs two taps.
- **Undo any change you made, any time.** Open an entry → *Undo this change*, even days later and after closing the app. Undo puts back only what that change did, and only where nothing has changed it since; the rest is left alone and the message says so. Undoing an undo (*Put it back*) restores the change. Changes from the other device are listed but undone on that device. The private habit shows only its stealth alias, and its notes never appear.
- **Undo that answers at once.** The toast's Undo hides and gives its tap feedback immediately; the undo runs a frame later. Each change now keeps only the records it touched, not two copies of all your data, and saving builds the JSON once for both saving and comparing (with 9,000 logs: about 11 ms a tap, 13 ms an undo in testing). An action's own toast Undo is recorded as the undo of that change.
- **Good and bad habits (Insights → Good and bad habits, or Settings).** Every timer is *good*, *neutral* or a *time sink*, your choice, with a daily allowance for time sinks (0 to 3 h). Your existing timers were set once: the gang (1 h a day is fine) and poker (30 min) as time sinks, duty, study, gym, guitar and routine good, sleep neutral, Screen Time a time sink with its own cap; timers you added stay neutral until you choose. The screen shows good time and time sinks today, time sinks a day over 2 weeks, days past an allowance and your day score on those days against days with none, then Good / Time sinks / Bad habits (counted against a cap) / Neutral. Tap a timer to change it and see what it does to your day score. Also editable in Settings → Lists → Moments.
- **Where it counts.** The day score has a *Time sinks* part (weight 1): full within the allowances, falling to zero once the time past them equals their total (at least 1 h); Screen Time keeps its own part. *What makes a good day* tags each line *good habit*, *bad habit* or *time sink*, and adds *Past a time-sink allowance*, *Time sinks the day before*, and a line for each of your other timers (*Time on Game Night*, …). The Map's 24h view shows good time against time sinks for the day.

### Shortcut taps, the widget and insight (9.19)

- **Widget and app agree.** The widget counts what the cloud copy holds plus Shortcut taps the app hasn't picked up yet. Taps the app had already applied also stayed in that list, so a log you deleted or moved in the app was still counted on the widget. Once this phone's copy is in the cloud (nothing left to send), DayPulse now deletes the taps it has applied. Nothing is counted twice, and deletions show up on the widget too.
- **You can see when taps can't arrive.** If this phone is signed out, sync fails, or the inbox hasn't been checked for 3 minutes while the app is open, a banner at the top of every tab and screen says so, with Sign in / Try again. Before this, being signed out was silent: taps waited in the cloud (and on the widget) but never reached the app.
- **Tested against your real data, end to end.** Every Shortcut kind your setup produces goes through the real inbox path in the test: habit buttons at each price, J, water, gum, moments, Shutdown, Floor, meals, hospital and gym arrive/leave, app open/close (iPhone and iPad), the wake brief and the Action Button menu. Each lands once, at the time of the tap. A row seen twice is applied once, and a bad row can't block the ones after it.
- **The widget updates itself.** The script you copy into Scriptable is now a small loader with the widget built in. At most every 3 hours it fetches `widget/daypulse-widget.js` from this site and runs it if it is newer (`WIDGET_V` in `js/views/widgets.js`; raise it whenever the widget changes). If the newer one fails, or you're offline, the built-in copy draws. Copy the script once more; after that no re-copying is needed.
- **A large widget that tells you something.** It shows:
  - **You against your usual by this time of day:** your average running total at this half hour over your last 28 tracked days, with ▲ more / ▼ fewer.
  - **Pace,** worked out live on the widget with the app's own formula: "next after 10:55 pm" with a countdown, "one now is on pace", or "cap reached".
  - **Screens against the cap,** study today and this week.
  - **Your main habit's last 7 days** as bars against the cap, with the money today and this month.
  - **The NOW move and the next to-do** still lead the widget. The private habit is never in any of it.

### Apple Watch: one-tap timers (9.18)

A web app can't run on the Watch, so DayPulse uses a Watch Shortcut, **DP Watch** (Settings → Widgets & Shortcuts → ⌚ Apple Watch; it comes ready-signed).

- **On the watch face:** add DP Watch as a Shortcuts complication, with Apple's Timer complication next to it.
- **One tap:** today's list, as DayPulse last synced it: your open tasks with their planned length and time, and, when something is running, "✓ Done" and "⏸ Stop" for it at the top. The header line says what's running and since when.
- **Pick one:** DayPulse's own timer starts, counted from the moment of the tap even if the iPhone hears about it later (within 15 s while DayPulse is open, otherwise as soon as you open it). An Apple countdown for the planned minutes starts on the Watch (25 minutes when there's no estimate).
- **Done / Stop:** they act on whatever is running when the iPhone gets them, timed to the tap. Done ticks the task with its real minutes; Stop pauses it without ticking.
- **Limits:** the Watch needs the iPhone nearby or Wi-Fi. If you finish on the iPhone, dismiss the Watch countdown yourself: DayPulse can't reach Apple's timer. The private habit's timers never appear in the list.
- **How it works:** the menu travels in the widget snapshot DayPulse already syncs (`wl` labels, `wm` label → `kind|key|minutes`, `wh` header), and taps go through the same inbox as every other Shortcut. No server update is needed.

### Sheet audit fixes (9.17.2)

A second pass tapped every button inside sheets (two levels deep: Settings and its pages, every Floor item, the task menu, block sheets, Urge Shield, Hard moment, list editors and more) and the rest of each tab.

- Actions that run after a sheet slides away are now undoable like any other tap: Start, Done, Tomorrow, Focus, 2-minute start, Drop, Duplicate and Delete from the task menu; Focus from a block; Start wind-down; Next up after a routine. Each shows in Settings → Undo history.
- **Later → In 30 min / 1 hour / 2 hours** saved the new time as display text ("2:30p"), which the app read as 2 am (or not at all, crashing the alarm list for "3p"). It now saves 14:30, the toast says "back at 2:30p", and any bad value already saved is cleared on the next start, so the task goes back to its own time.
- "Tomorrow, first thing" and "Skipped today" toasts keep their Undo button (it used to be replaced 50 ms later by a toast without one). Skip's Undo now restores everything the tap changed.
- List editors: Move up on the first row and Move down on the last are greyed out instead of doing nothing.

### Tap audit fixes (9.17.1)

Every button on every screen (371 taps over 89 screens, run on a copy of real data) was tapped and checked: what it opened, whether it changed data, whether Undo put it back exactly, and page errors. No errors, no tap slower than 0.9 s, and every change made by a tap undoes. Fixed from it:

- Switching tabs no longer dips through black: the new tab starts two-thirds visible and its sections rise in.
- "Undo last" on a Control habit now says which log went and what's left ("Removed the 3:12p one · Cigarettes · 3 today"), with Undo on the toast.
- People starts with one-tap presets (Mom every 2 days, Dad every 3, a sibling, best friend, a batchmate in person, grandparents), each opening a filled-in card to check before saving.
- What helped counts only days with something logged when it decides there's enough to compare.

### Clean starts, updates, Siri, What helped, backups, text size (9.17)
- **Start-up**: a start screen (the icon, a thin progress line) until the first page is drawn, then it
  fades into the page. If the app's code can't load (an update caught half-way), it clears the
  offline copy and reloads once by itself; if that fails, **Update & restart** / **Try again**.
  Data lives in localStorage and is never touched.
- **Updates**: a new version downloads in full (each file asked for by version) and waits. The pill
  **New version ready · Update** appears at the top; Settings → **Check for updates** does the same. It also
  takes over while DayPulse is in the background or after a quiet minute on a main tab. The app never
  runs old and new files mixed (the cause of the black screen).
- **Siri** (Widgets & Shortcuts): "Start morning routine" and "Start wind-down" shortcuts open
  `#play?r=morning|wind`: the player starts the routine (or today's next things, back to back). The live
  widget shows the routine's current step, n of N, and the step's countdown.
- **What helped** (Insights): factors you act on (top 3, a call, an if-then plan, the shutdown the night
  before, gym, study, protein, the Floor, screen time) against day score, study, slips, battery and
  screen time, over 60 days; only clear gaps with 3+ days on each side.
- **Backup**: Settings → Data → Save a backup to Files (share sheet, or a download). Now reminds you at
  7 days (30 with cloud sync), 6–11 pm.
- **Text size**: Settings → Standard / Large / Larger.
- Fixed: tapping the chart tooltip could miss (the press effect moved it).

### People, room & laundry, wind-down (9.16)
- **People** (Insights → People): who you want to hear from and how often (presets: Mom every 2 days,
  Dad every 3, a sibling or best friend weekly). Logged on the day: Talked, Texted or Met, today or
  yesterday; tap again to clear. With a phone number the sheet has a one-tap call (calling doesn't log it).
  When someone is overdue, NOW shows **Call Mom** from noon to 10 pm with **Talked ✓**; the Day page
  shows who you were in touch with.
- **Room & laundry** (Insights → Room, laundry & nights): Laundry every 4 days, bedsheets weekly and a
  10-minute room reset at 9:45 pm (your room Floor items as its steps), one tap each or all three.
  Each shows when it was last done and how often it really happens; tap one to edit it.
- **Wind-down**: half an hour before your shutdown time (12 am for a 12:30 shutdown): your night Floor
  items, brush, alarm and phone on the charger, lights down. NOW offers it at its time and the
  Shutdown sheet offers it first; the player runs it, and finishing logs the shutdown (once a night,
  undoable). The screen compares on-time shutdowns on nights with and without it.

### Getting started: top 3, if-then plans, rescue, focus score, Sunday plan, weekly image (9.15)
- **Top 3**: in the morning NOW asks for today's top 3 (60 seconds): tap three of today's tasks in order, or add one. They sit at the top of To do with **Start** (a 2-minute start), and from 1 pm NOW keeps the next one in front of you. A fourth is refused; tap again to unpick.
- **If-then plans** (Insights › If-then plans): "if duty ends, then shower, eat, one sprint". Triggers: duty, the gym or a study block ending, waking up, or a time. When it happens, NOW shows the plan with **Done ✓** / **Not today**, and the screen counts how often it holds over 30 days.
- **Two-minute rescue**: a repeat missed on its last two due days comes back as "Just 2 minutes of …" (after its time, 7 am–10 pm), starting the 2-minute focus ring.
- **Focus score** (🎯 on To do from noon; Insights › Focus score): 0–100 from how much of the plan got done (40), the top 3 (25), on time where you answered (15) and the phone (20: full under 2 h, none at 6 h). Parts with no data that day are left out. 14 days of it and what made today's.
- **Sunday plan**: Sunday from 5 pm NOW asks for next week's three goals and gym days. They show on the week screen; on a gym day with no gym by 4 pm, NOW reminds you.
- **Weekly image** (a week's screen › Share as an image): study, duty days, gym days, the Floor, focus score, study by day, and each counted habit against its cap over the tracked days, by its alias only; the private habit never.

### NEET PG: questions, sprints, tests, revisions (9.14, with PG27 v112)
- **Questions a day**: set the goal in PG27 (Settings › Questions a day). Q-bank and PYQ sessions in PG27 ask how many you did, and how many right, when they end. Insights › NEET PG study shows today against the goal, % right, the last 7 days, and buttons that open PG27's Focus straight at **50/10 sprints**, Q-bank or PYQs. From 6 pm, NOW says how many are left and suggests the subject losing you the most marks.
- **50/10 sprints** (PG27 Focus): 50 minutes, a 10-minute break with its own countdown, then the next sprint. Sprints of 45 minutes or more are counted for the day.
- **Tests**: your last test's score against the average of the 3 before it, the trend across your last 12, and **where the marks go**: the subjects losing the most to wrong answers in your last 5 tests with a breakdown (each wrong answer costs 5: the 4 not won plus the 1 taken away).
- **Revisions due**: how many are due today, how many overdue, and about how long they take, with **Open** to PG27's revisions list. With 3 or more overdue, NOW brings it up (not while you're studying, at the gym or on duty).

### Duty: countdown, kit, on call, rotations (9.13)
- **Internship countdown** (top of Insights → Duty attendance, and a 🎓 pill in Doctor mode): days to your last day, how far through you are (day 258 of 370), the days already added and why, and where the end goes if the last 30 days' miss rate holds (each future miss adds a day, and those days can be missed too). It also says what the next missed day would make your last day, and that an approved leave costs nothing while you have some left. The start date comes from PG27's internship start.
- **Duty kit**: a packing list (stethoscope, ID, apron, pens, pen torch, phone charged, water, lunch; add or remove your own). NOW brings it up after 7 pm before a duty day and in the 3 hours before a shift, until everything is packed. Flow's Duty block has a 🎒 Kit button before the shift starts. Ticks are kept per duty day.
- **On call**: a shift of 12 hours or more, or one that runs past midnight, counts as on call (mark any shift yourself on the Duty screen's "Next 7 days"; tap again to go back to automatic). During it, NOW shows only essentials: duty, food and water, the Shield and slips, plus one line about eating, drinking and a 20-minute nap. The next morning is **post-call**: NOW asks for sleep first (Start a nap starts the Sleep timer) and suggests a light day.
- **Rotations** (Duty attendance → Rotations): your postings with dates, from common names with usual lengths (your college's dates win). Shows the current posting (day 45 of 60, days left, attendance in it: on duty, missed, on leave, unanswered), all postings with their attendance, an overlap warning, and a NOW card 3 days before a posting changes (or asks for the next one). The posting shows on Flow's Duty block and the next-7-days list.
- Every one of these taps can be undone (toast or Settings › Undo history).

### Accuracy: undo, "did you?", screen time, switching habits (9.12.2)
- **Undo for every tap**: any tap or edit that changes your data shows what it did with an **Undo** button (on the toast it already had, or a short "Saved · …" one). **Settings › Undo history** keeps the last 15 changes and undoes the newest from there. Undo puts back only what is still as that tap left it, so a later change is never wiped, and it syncs like any other edit. The private habit's name never appears in the history.
- **Passed tasks**: on To do, a timed task whose time and length have passed, with no answer or timer, says **passed: did you?**; tap to mark done, late or missed. Missed shows ✗. The header counts tasks ticked without a timer at their estimate, and the fit line counts only what is still ahead ("2 passed: did you?" links to them).
- **Screen time in Flow**: grey rows show phone stretches of 5 minutes or more (sessions under 3 minutes apart merged), with time, apps and device, in time order; the summary adds the total on screens.
- **Switch to a lighter habit** (a habit's screen → Switch to something lighter): pick the habit you're moving to (or create one, e.g. 🎯 Darts). The old habit gets a weekly cap that steps down about a quarter each week from your own weekly average, to zero. Logging the new one counts as a swap (also from the old habit's screen and the tag bar), and the card shows this week's count against the cap, swaps, and the steps ahead. NOW warns when the cap is close. Stopping asks first.

### Duty in Flow, as it really went (9.12.1)
- Flow's Duty block follows your answer in PG27. **✗ missed** shows the internship's new last day, and its hours count as free again; on leave it's dimmed; ✓ on duty.
- Unanswered and more than 10 minutes into the shift: the block turns red with how long ago it started, what missing it does to your last day, **I'm there now** (starts the Duty timer: going late still counts as a day) and **I missed it** (opens PG27 straight at attendance).
- On duty now, the now line sits on the Duty block with the time left, not below it. A missed shift that's still running offers to use its hours (Study in PG27, Plan the rest).
- Free time is counted correctly: from the last thing you actually have, up to bedtime, however long it is. Each gap shows the time it starts. Time blocks marks a missed shift on its band too.

### Getting clean: pace, taper, money jar, window plans, calendar, reasons (9.12)
- **Pace** (a habit's screen, the watchlist): today's cap spread evenly from your last one (or from waking) to bedtime, and never closer together than your own usual gap. "Next one after 9:32a" shows on the habit and the watchlist. Tap + before then and it asks once (tap again within 8 s to log anyway, or Shield). Each log remembers how many minutes early it was, and the card says how many of the last 7 days' logs were on pace. It also projects when the cap runs out at your usual gap ("the 10 run out by 3:28p, with 9 hours to go"). On by default for counted habits with a cap of 3 or more; never for the private habit; Turn off on the card.
- **Taper, weekly**: once a taper is started (Reduce it), Monday's NOW card lowers the cap in one tap, or **Hold a week** if last week ran above the cap. With no taper, a Monday card offers one (about 15% less a week).
- **Money jar** (Control → Money): pick a goal (whey, gym shoes, bands, a test series, or your own). Your usual day on habits (from the days before it started, editable) is the baseline; every rupee under it goes in. Progress, today so far, when it's full at this week's pace, and **Bought it** (with confetti; anything over carries into the next jar). NOW says when it's full.
- **Window plans** (Control → Danger hours): for each danger window, what you'll do instead (a study block, a walk, a cold shower, push-ups, a call, a meal, or your own). NOW shows it 45 minutes before with **Start** (a study plan starts the timer). After the window closes it counts that day's logs against the usual and says whether the plan held, or offers to change it. The Danger screen shows the effect since the plan began.
- **Clean-days calendar** (a habit's screen → Calendar, or the Calendar tab of its deep dive): a month grid of clean, under-cap, at-cap and over days, with today outlined. It shows your current and best clean runs, current and best under-cap runs, and your hardest weekday. Tap a day for its detail. The private habit's calendar is locked behind the vault.
- **Why I'm stopping** (a habit's screen): your reasons, up to six, with ideas to start from. One comes back on NOW right after a log, and all of them in the Shield. Under Stealth they're blurred on the habit screen and kept off NOW; the private habit's show only in the Shield while the vault is open.

### Building the body: rest, combos, supplements, shopping, tape and photos (9.11)
- **Rest timer.** Logging a set starts a countdown above the tabs: 2½ min for heavy compounds (5–6 reps), 2 min for other compounds, 75 s for arms, shoulders and core. It buzzes and dings when it's up and shows the next set (weight × reps). −15 / +30 changes it and that exercise remembers. Worked out from the clock, so leaving the app doesn't lose it.
- **Meal combos** (Fuel): log your usual meal once, "Save today's", and it's one tap from then on (Edit removes one).
- **Supplements** (Fuel): pick from creatine, vitamin D3, fish oil, multivitamin, whey, iron + folic or your own; tick daily with a streak. Whey also logs a scoop (24 g protein); unticking takes it back. An evening nudge protects a creatine streak.
- **Protein shopping** (Fuel → Protein shopping): the week's protein gap from days logged in full (or 3 mess meals assumed until there are 3), filled from what you buy in your order: eggs, soya chunks, peanuts, chana, milk, curd, paneer, whey. Rough cost, tick as you buy, share the list. A weekend nudge when you're 70 g+ short.
- **Measurements** (Weight): arm, chest, waist, thigh in cm, once a week; change since the first, and a verdict (muscle going on, or waist growing too fast: eat a little less). A Sunday nudge.
- **Progress photos** (Weight): shrunk to ~100 KB and kept in this phone's storage only: never synced, never in an export, blurred under Stealth; first vs latest side by side.

### Routines that play themselves, and Flow (9.10)
- **The player.** Start a routine (or "Start" on the To do card for what's next, back to back) and it plays one step at a time: a ring counts down each step's minutes, **Next** ticks the step, its Floor item and its twin task, and starts the next one. Back, Skip, Pause, End here. Leaving keeps it running: a bar above the tabs shows the step, time left and Next. It lives on the day, so closing the app doesn't lose it.
- **The schedule marks itself.** A step with a time is marked on time (within 10 minutes) or late by how much the moment it starts; Time blocks and Flow show it.
- **Steps with minutes.** A routine's steps are editable in Routines & repeats: minutes each (− / +), order, remove, add a plain step ("Drink water"). The minutes you really take are remembered for next time.
- **Make it a routine.** After playing tasks you planned one by one (Brush, Up for duty, Shower), one tap saves them as a daily routine in that order, first thing after waking or at the first one's time.
- **Flow** (🌊 on To do): the day top to bottom, each task a coloured pill as tall as it is long, free time between them (tap to add there), duty from PG27, a red now line that moves. What's on now opens up: Start (or Start, then the next ones) and **Done · next**, which ticks it and starts what's next if it's due within 30 minutes.
- The Now card offers the morning's Start first; timers that start themselves at a task's time never cut into a routine that's playing.

### Fill in a day, your own routines, nudges from your data (9.9)

- **Fill in a day in 20 seconds** (✍️): meals (your own foods, tap counts), gym and study (minutes),
  water (glasses) and the Floor for one day. Offered at night when today is thin, the next morning for
  yesterday, and on every day page. It only adds; each log is marked as a recap. Cigarettes and J's stay
  out: a guessed time would bend the danger hours. With PG27 linked, study comes from PG27 as before.
- **Your own gym routines** (⭐, Gym): a name and exercises with sets × reps (and a starting weight if
  you know it), reordered with ↑ ↓. Start one: every exercise lands on today with its target, the gym
  timer starts, each card shows "Set 2 of 3", and the weight goes up once every set reaches the reps.
  Your routines rotate in your order ahead of the built-in plans. "Save as a routine" turns a finished
  session into one.
- **Nudges built from your own data** (Today → NOW):
  - Gum before the first cigarette, when it usually comes within 30 min of getting up.
  - 12 app opens in 30 minutes brings up a 25-minute block.
  - Gym in the evening: this week against 4, and today's routine in one tap.
  - Protein: what's left and exactly which of your foods close it (mess meals still to come first).

### From real use (9.8.1)

Built from a real three-day export, read on this machine only:

- **Data check** (Today, Insights, Settings): finds a Shortcut test run (6+ Shortcut logs of 5+ kinds,
  each within 30 s of the last) and timers kept at the 1-minute floor. Nothing goes until you tap
  Remove; "They're real" hides a group for good. The private habit shows only its alias there.
- **Mis-tapped timers**: a Map timer stopped within a minute says so, with Remove.
- **App opens**: the App Opened automation can't send which app it was, so Screen Time counts opens
  a day, by hour, and joins back-to-back opens into one stretch instead of a list of "App".
- **Floor twins**: a planned "Brush" and the Floor's "Brush teeth" are one thing; ticking either
  counts for both.
- **Fixes**: the greeting no longer says "wind down" in the morning when the day's first open was
  after midnight; the What's new card shows for everyone who used the app before.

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
