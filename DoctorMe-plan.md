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
| Every timer has a clock (running timer per task) | Today/Now/Timeline rows show their own clock while running | ✅ build 19: the running row counts up from when you really started, against its plan |
| Gym sets | Live Activity "+ Set" | ✅ build 19: Gym widget, set by set, + Set, rest countdown, Start the next plan |
| Mood / battery check-in | — | ✅ build 19: Battery widget, 1–5 in one tap (Home and Lock Screen), 7 days |
| Protein / kcal | Day large | ✅ build 19: Fuel widget, protein, kcal, water, the food that closes the gap |
| PG27 revision due / questions | PG27 widget | ✅ build 19: PG27 list widget, today's revisions and lectures, ✓ on the widget, tap opens it |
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
| Duty on the timer (place-started) didn't count | Only PG27's answer counted | Duty timer ≥ 60 min counts as attended when PG27 has no answer: score, Doctor week, Floor "Duty" |
| Score's screen part counted lectures and duty phone time | It used all Screen Time | Leisure screen time only; no Screen Time data = no screen part (was a free full mark) |
| Two good timers at once took drift minutes off twice | Overlaps not merged | Merged first |
| No sleep on a free Apple ID without the Watch Shortcut | Sleep timer nights were ignored | A Sleep timer night (2h+, ended before 4 pm) counts when there's no Watch night |
| Watch workouts never counted for gym | Workouts are text; the check read a number | Uses the workout count; one gym rule everywhere (20 min, a set, or a workout) |
| ₹ "typical price" skewed | Only priced logs were averaged | Every log at its price (plain + = the default) |
| Reclaimed money negative for a habit added later | Its baseline was zero | Left out until it has a baseline |
| Caps went back to defaults | A fresh copy's defaults beat the cloud | Fixed earlier (9.24.9), with a restore button |

## 5. Logic audit: still to go through

Checked in build 19: Floor auto-ticks, repeats due rules, score, Doctor mode week, pace, money,
sleep mapping, duty attendance (fixes above). Pace and repeats were right as they were.
Not checked yet: taper steps, PG27 revision spacing, backlog and forecast, sync merge for lists
and days, alarms sent to the phone.

## 6. The ideal day (asked for 16 Dec; building now, in this order)

Stealth names only; the private habit stays out of every widget, alarm and Live Activity.

**Schedule.** One wake time every day. Alarm 7:45 am 17–22 Dec, 7:15 am from 23 Dec; Sunday up
by 8:15. Lights out 1:00 am until 22 Dec, then 12:15 am. Naps 20 min at most, before 5:30 pm.

**Duty day.** 7:15 wake · 7:15–7:45 water, 10 min outside, brush, shower · 7:45 breakfast ·
8:10–8:35 revisions or 20 Q-bank · 9–5 duty (Sat to 1 pm), Q-bank sets of 10 in quiet stretches ·
1 pm lunch · 5:15 snack, optional 20-min rest · 6:00–7:50 block 1 (one lecture, two 50/10 sprints) ·
7:50–8:45 gym Mon/Wed/Fri, else a walk · 8:00 dinner order reminder, 8:45 dinner ·
9:30–10:45 block 2 (Q-bank, same subject, then revisions due) · 10:45–11:45 free hour ·
11:45 close the day (PG27 close, Night Debrief, tomorrow's rule) · 12:00 phone on the charger
starts Shutdown and Sleep.

**Sunday.** Study 9–11 and 12–1:30; the monthly grand test 9–12:30; review at 8:30 pm.
**Bad day.** Low-Battery mode: the win is wake on time, the 4 basics, block 1, lights out.

**Build order.**
1. Wake system: an alarm that rings through silent (AlarmKit), its time from the schedule
   (tomorrow's from tomorrow); I'm up ends Sleep, logs the wake and starts the 30-min morning.
   ✅ build 20 (web 9.26.1): Ideal day screen, wake times by date, Sunday, lights out, naps,
   I'm up on the alarm and its notification, Morning start routine made on first use.
2. Now widget (large) that changes through the day, duty and off-day versions, plus a Today strip
   (study against goal, the counted habit against its cap, the 4 basics, sleep).
   ✅ build 21 (web 9.26.2): Now medium and large. Parts of the day from `dayPhases` (duty from
   PG27's duty plan when linked, else Mon–Fri 9–5, Sat 9–1; gym Mon/Wed/Fri, else a walk; Sunday
   study 9–11 and 12–1:30, review 8:30 pm), a timeline entry at every change, one or two taps per
   part, the large one's inside view (morning checklist, duty clock, PG27 lecture or focus, protein,
   gym exercise), the Today strip. Low-Battery (mood ≤2) marks optional parts. Gaps under 30 min
   fold into the next part; "Head to duty" fills the walk in.
   ✅ build 22 (web 9.26.3, PG27 v124), asked for on the day: Timeline shows the time left till
   lights out ticking live, study planned, free time (running down live inside a free stretch) and
   when it is; new Exams widget (every exam ahead, days plus a ticking h:m:s, next GT, plan fit).
3. Study: Study block widget (next PG27 lecture, Start, sprint 1 of 2, questions against 200,
   revisions due); Quick study (10 questions, Recall, Log revision, Open lecture); 50/10 sprints with
   a break alarm; one running timer whose time goes to its topic, with Undo.
4. Widget pages: Duty and body (Duty, Fuel 140 g, Gym) · Control (habits, the 90 s urge shield) ·
   Night and week (Close the day, Shutdown, week dots, re-sign countdown).
5. Hospital and gym by location (Places already does duty; add the gym).
6. Focus filter: only the Now view while Doctor Focus is on.
