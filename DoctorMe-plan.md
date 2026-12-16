# DoctorMe: widget coverage plan, quick choices, and logic audit

For review. Kept on the working branch only (main feeds the public website). Stealth names
throughout; the private habit stays out of every widget, Control, menu and sample.

## 1. What iOS allows (sets the shape of the plan)

- A widget button does one thing. Long press on a Home Screen widget always opens iOS's own
  menu (Edit Widget, Remove), so a widget can't have its own long-press menu.
- What works instead: one button per choice (₹10 and ₹25 side by side), or a tap that opens a
  short choice row inside the widget for 90 seconds (the way Today asks "Starting now or
  Already done?").
- Controls (Control Center, Lock Screen buttons, Action button) do one thing each; picking what
  they do happens once, when you add them.
- Inside the app, long press and submenus are free to use everywhere.

## 2. Coverage: feature → where it's done without opening the app

Most useful first. ✅ done (build 17 or the next build), 🟡 planned, ⛔ left in the app.

| Feature | Widget / Lock Screen / Control | State |
|---|---|---|
| Running timer for any to-do | Today, Now: Start runs its timer + Lock Screen timer; Done stops it | ✅ |
| Routines step by step | Routine (Start, Done, Skip, countdown per step); Routine: next step Control | ✅ |
| Today in time order | Timeline (rail, now line, free time, Start/Done on the row now) | ✅ |
| Duty on/off | Places (auto, now pauses on leaving), Duty Control, Timers | ✅ |
| Study / Strength / other timers | Timers widget, Study Control, Log | ✅ |
| Habit count vs cap, pace, risky hours | Habit widget (₹10 / ₹25, Urge beaten, Gum instead) | ✅ |
| Urge beaten (per habit) | Log, Habit, Urge Lock Screen widget, Urge Control | ✅ |
| Water | Log, + Water Lock Screen, Water Control | ✅ |
| Meals / foods | Log (pick foods in Edit Widget) | ✅ |
| Floor items | Today, Log, Floor: next Control | ✅ |
| Shutdown / Sleep | Shutdown Lock Screen + Control, Sleep Control | ✅ |
| What to do now | Next move (top of Now, one-tap action) | ✅ |
| Score, plan vs actual | Day, At a glance | ✅ |
| PG27 focus, study today | PG27 widget, PG27 focus Control | ✅ |
| PG27 lectures at their times | Timeline + Today (named, no duplicates) | ✅ |
| Every timer has a clock (running timer per task) | Today/Now/Timeline rows show their own clock while running | 🟡 make the clock visible on every running row in Timeline, not only "now" |
| Gym sets | Live Activity "+ Set" | 🟡 Gym widget: next exercise, last weight × reps, + Set, rest countdown |
| Mood / battery check-in | — | 🟡 5 taps (1–5) on a small widget, writes mood |
| Protein / kcal | Day large | 🟡 Fuel widget: protein vs goal, last 3 foods as buttons |
| PG27 revision due / questions | PG27 widget | 🟡 Revisions widget: due count, Start the next one; Right/Wrong counter |
| Weekly review, Insights | — | ⛔ reading screens; the app is the right place |
| Editing lists, settings, plans | — | ⛔ needs typing |
| Journal | — | ⛔ needs typing |

## 3. Quick choices (fewer taps)

Widgets / Controls:
- ✅ Habit widget: ₹10 and ₹25 buttons (any habit with two or more prices).
- 🟡 Log widget: a priced habit tile opens a ₹10 / ₹25 / no price row inside the widget.
- 🟡 Water: +250 / +500 row on the Water widget.
- 🟡 Today row: tap → Starting now / Already done / +5 min / Skip today.
- 🟡 Routine: Done / Skip / +2 min on the step now.

In the app (long press or ⋯ menu):
- Tasks already have a long-press menu. 🟡 Add the same to: habit + buttons (price, share,
  "earlier today at…"), water (amount), timers (start earlier, stop at a time, switch), Floor
  items (skip today, move to tomorrow), meals (portion), PG27 blocks (move, pick lectures, split).

## 4. Logic audit: found and fixed so far

| Problem | Cause | Fix |
|---|---|---|
| Leaving for lunch ended Clinical Duty, nothing in the app said so | Leaving the hospital sent "stop" | Leaving pauses Duty; arriving carries on; Now card, Next move, and a "Places (automatic)" line in the Day view show every automatic change |
| Clinical Duty showed Start while on duty (1:19 pm) | It had been stopped by the lunch exit; an arrival iOS misses never started it | The pause fix, plus a check at launch for places you're already inside |
| Idle / Drift 7h 26m during duty | All Screen Time (iPhone + iPad, lectures included) counted as drift | Only phone time outside good timers (Duty, Study, Strength...) and outside study apps counts |
| "Urge beaten" didn't say which habit | One generic button | Per-habit everywhere; old buttons go to the likeliest habit |
| PG27 Plan it for me made nameless "New lectures" and duplicates in DayPulse | Only hand-planned lectures were used; both blocks and lectures were sent | Uses the day's lined-up lectures; sends each once at its time; picker to move lectures between blocks |
| Caps went back to defaults | A fresh copy's defaults beat the cloud | Fixed earlier (9.24.9), with a restore button |

## 5. Logic audit: still to go through

Not checked yet, in this order: Floor auto-ticks (steps, water, protein, sleep from names),
repeats due rules (every n days, weekdays), score and Doctor mode week, pace and taper, money,
sleep mapping (Shutdown → Sleep → wake), shift attendance against PG27, PG27 revision spacing,
backlog and forecast, sync merge for lists and days, alarms sent to the phone.
