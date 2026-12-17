# DoctorMe for iPhone

DayPulse and PG27 in one real iPhone app, for your own phone. It gives you:

- **Ten Home Screen widgets**, each a different job (see "Adding the widgets"): Today, Now, Log,
  Timers, Day, PG27, Habit, Next move, Routine, Timeline, Gym, Fuel, Battery, PG27 list and Exams. Today and Now are built on what you planned against what it really took:
  tap a to-do or Floor item and it asks "Starting now" (its timer runs) or "Already done" (ticks it).
- **Lock Screen widgets**: Now, At a glance, Day, PG27, Habit, Next move, and one-tap **+ Water**,
  **Urge beaten** (for a habit you pick, named on the widget) and **Shutdown**.
- **Lock Screen and Dynamic Island timers** (Live Activities) for every timer in both apps, each
  with its own icon, colour and name (stealth names; the private habit never shows). DayPulse is on
  the left of the Island and PG27 on the right when both run. Sleep is left out, and a DayPulse
  Study timer that only mirrors a running PG27 session shows once.
  - Progress where there's a target: a to-do's planned minutes, the focus goal, the 50-minute
    sprint, the lecture's runtime, the duty shift's end, and the Gang (60 min) and Poker (30 min)
    allowances, which turn amber near the end and red past it.
  - Buttons: Stop or Done everywhere; Pause/Resume and Finish for PG27 focus; Right and Wrong with
    live accuracy for Q-bank and PYQs (Finish then logs those numbers); Watched for a lecture;
    Off duty now for Duty; + Set (repeats your last set) with a 90-second rest for Gym; +5 min for
    a to-do.
  - Short cards of their own: the Urge Shield's 90 seconds (I beat it logs an urge beaten), a
    routine's current step (n of N, Next step), and "Order dinner now" (Ordered).
  - What must switch at a set minute comes as a reminder with a button: Start break at the end of
    a sprint, Start sprint when the break is over, Start for a study block or a timed to-do, Stop
    when an allowance is used up, Ordered for the dinner order. (A free Apple ID can't receive
    pushes, so a card can't change by itself while the app is closed.)
  - PG27 has no test timer (tests are entered after you sit them), so there's no test card.
- **Controls** for Control Center, the Lock Screen's bottom buttons and the Action button: Quick log,
  + Water, Urge beaten, Shutdown, Sleep, Duty, Floor: next, Study timer and PG27 focus.
- **Reminders as notifications**: timed to-dos, the dinner order, study blocks and duty, from
  both apps. On iOS 26 they can also ring like a Clock alarm.
- **Its own Settings screen**, which does what the Shortcuts did (see below).

The widgets, timer and Controls log straight into the app's data. A tap counts at the moment you
made it. The app takes it in the next time it opens, or at once if it's already open, and only
once. Every widget tap goes into the change history, so you can undo it like any other change.

Inside, the app runs the same DayPulse and PG27 as the Home Screen versions, loaded from the same
site, so every update reaches it with no reinstall. **The Safari / Home Screen versions are not
changed**: friends who use PG27 in Safari see exactly what they saw before.

## Why one app, not two

A free Apple ID can have only **3 sideloaded apps at a time**, and a limited number of app IDs a
week. Each widget extension is an extra part to sign. Two separate apps, each with its own widget
part, would be four. One app holding both DayPulse and PG27 is two, so it fits easily.

Inside, both are always there:

- A link from one to the other switches instantly (for example DayPulse's PG27 links, or the
  DayPulse card in PG27).
- A long press on the app icon gives **DayPulse** and **PG27** shortcuts.

## Install (Windows, free Apple ID)

1. **Get the app file.** Open the repository's Releases page on GitHub and download
   **DoctorMe.ipa** from the release called **ios-latest**. A new one is built automatically
   whenever the app's code changes.
2. **Install Sideloadly** on the Windows laptop. Also install iTunes and iCloud, the versions
   downloaded from Apple's website, not the Microsoft Store versions. Sideloadly needs them to
   talk to the iPhone.
3. **Connect the iPhone** by cable and tap Trust on the phone.
4. In Sideloadly:
   1. Drag in DoctorMe.ipa.
   2. Enter your Apple ID.
   3. Press Start. Use a spare Apple ID if you prefer; it only signs the app.
5. **On the iPhone:**
   1. Settings → General → VPN & Device Management → your Apple ID → Trust.
   2. Settings → Privacy & Security → Developer Mode → On. The phone restarts, then asks you to
      confirm.
6. Open **DoctorMe**:
   1. Sign in on DayPulse's Settings, with the same email and password as before. Your data comes
      down from the cloud, and PG27 links up the same way.
   2. Allow notifications when asked.

### Every 7 days

A free Apple ID's signature lasts 7 days. After that the app won't open until it is re-signed.

- Sideloadly can re-sign it automatically while the laptop and phone are on the same Wi-Fi: turn on
  its auto-refresh.
- Or plug the phone in and run it again with the same file.

Re-signing keeps everything in the app. Only deleting the app removes its data, and the cloud copy
brings it back when you sign in.

## Moving your data in

The app keeps its own copy of each app's data, separate from Safari's.

- **Signing in** brings everything that syncs: DayPulse's whole state, and PG27's.
- **Private notes** kept only on the phone (the "Keep private notes on this phone" setting) don't
  sync. To bring them over, use DayPulse's backup:
  1. In the Home Screen DayPulse: Settings → Data & Backup → Save a backup to Files.
  2. In the app: Settings → Data & Backup → Import backup.

## Adding the widgets

- **Home Screen:** long press the Home Screen → Edit → Add Widget → DoctorMe. Pick:
  - **Today** (medium, large): your to-dos and PG27's list for the day in one list (the Floor and
    the goals that tick themselves stay in the app). Each row shows what you
    planned (or what it usually takes you, "~25m"), and once done what it took, with +7m or "on
    plan". Tap a row: **Starting now** starts its timer and the Lock Screen timer, **Already done**
    ticks it. The running one sits on top with its clock, a bar that fills to its plan, and Done.
    Large adds how far over plan you usually run (last 4 weeks).
  - **Now** (small): the one running, its clock against its plan, and Done. Nothing running: the
    next one, with Start and Done. **Medium and large: the ideal day as it happens.** The part of the
    day you're in (Morning, Breakfast, Head to duty, Duty, Snack, Block 1, Gym or a walk, Dinner,
    Block 2, Free hour, Close the day, Shutdown), duty days, off days and Sundays each their own;
    how far into it you are, what's next, one or two taps for it (I'm up, Start sprint 1, the next
    PG27 lecture, + Set, Phone on the charger), and the Today strip: study against goal, the counted
    habit against its cap, the basics, last night's sleep. The large one also shows what's happening
    inside the part: the morning routine crossing itself off, the duty clock, the PG27 lecture or
    focus timer, protein so far, the gym exercise. The timeline holds an entry for each change, so it
    turns by itself. On a Low-Battery day the optional parts say so. Data: the snapshot's `idl`.
  - **Log** (small 4 buttons, medium 8): one tap each, with today's count. Long press → Edit Widget
    → Buttons picks them: water, your counters, urge beaten for each habit, gum instead, foods,
    Floor items, timers, Shutdown.
  - **Timers** (small, medium, large): tap to start or stop. Edit Widget → App picks DayPulse or
    PG27, and Timers picks which.
  - **Day** (medium, large): your score, how much is done, planned against what it took today,
    and how far over plan you usually run. Large adds the Doctor mode week.
  - **PG27** (small, medium): study today and the focus timer.
  - **Habit** (small, medium; Lock Screen round or wide): one habit, picked in Edit Widget. Today
    against its cap, when the next one fits your pace (it turns to "on pace" by itself at that
    time), its risky hours, the last one, urges beaten, money today and 7 days of bars. Buttons:
    **+1**, **Urge beaten** for that habit, and **Gum instead** if gum is one of your swaps.
  - **Next move** (small, medium, large; Lock Screen wide): the top of DayPulse's Now list (a slip
    just now, a risky hour, the next to-do, a meal, water), with its one-tap action. Worked out
    when the app last saved; after 3 hours it asks you to open DoctorMe.
  - **Routine** (small, medium, large; Lock Screen round or wide): a routine as a timeline of its
    steps, each with its minutes and clock time. Running: the step now counts down with a bar,
    done steps are crossed off, **Done** and **Skip** move it on, and the end time moves with
    you. Not started: **Start** (from its time, or now). Edit Widget picks the routine; left
    empty it shows the one playing, else the next one due today.
  - **Timeline** (medium, large; Lock Screen wide): everything today that has a time (to-dos,
    routines, PG27 lectures and blocks, duty) on one rail, with free time between and a line at
    now. The row now fills as it goes; done rows are crossed off; the one now or next has Start
    and Done (a routine: Start). On top: the time left till lights out (the Ideal day's, else half
    an hour after Shutdown), ticking live; the study still planned (PG27 lectures and the Ideal
    day's study blocks); how much is free once to-dos, duty and study are taken out (overlaps
    counted once), running down live while you're in a free stretch; and when the free stretches
    are (15 minutes or more). Data: the snapshot's `tle` with `tl` and `idl`.
  - **Gym** (small, medium, large; Lock Screen round or wide): today's session set by set. The next
    set's weight and reps (your progression), a rest countdown after each set, **+ Set** in one
    tap. No session yet: the next plan in your rotation, with **Start** (it starts the Gym timer).
  - **Fuel** (small, medium, large; Lock Screen round or wide): protein and calories against your
    goals, water, and one tap for the food that closes the gap, or a glass.
  - **Battery** (small, medium; Lock Screen round or wide): 1 to 5 in one tap, and your last 7 days.
  - **PG27 list** (small, medium, large; Lock Screen wide): today's revisions and new lectures. ✓
    marks one done on the widget; tapping it opens it in PG27.
  - **Exams** (small, medium, large; Lock Screen round or wide): every exam ahead (PG27 → Settings)
    counting down live: whole days, then the hours, minutes and seconds ticking (redrawn each time
    the day count drops). The next GT rehearsal, whether the revisions fit before the first exam,
    weeks and Sundays left, and today's study against its goal. Exams start at 9:00 am. Data:
    PG27's snapshot `ex`, `gt`, `fit`. `ExamWidgets.swift`.
  - Logging, ticking and the "starting or done?" question run inside the widget, so it redraws at
    once. Starting or stopping a timer wakes the app for a moment, because the Lock Screen timer
    can only be started from the app.
- **Lock Screen:** long press the Lock Screen → Customize → Lock Screen → tap the widget area →
  DoctorMe: **Now** (the running clock or what's next; round or wide), **At a glance** (a line
  above the clock, or a box), **Day** (your score), **PG27**, **Habit**, **Next move**, and **+ Water**,
  **Urge beaten** and **Shutdown**, round or wide; a tap logs it. Urge beaten names its habit:
  the one picked in Edit Widget, else the one whose risky hour it is (or your last one).
- **Controls:** open Control Center → long press → Add a Control → DoctorMe: + Water,
  Urge beaten (pick the habit), Shutdown, Quick log (any button), Sleep, Duty, Floor: next, Study timer, PG27 focus, Routine: next step. Or Lock Screen →
  Customize → the buttons at the bottom. Or Settings → Action Button → Controls.
- **Still seeing only the old widgets** (DayPulse and PG27) after installing a new build? Restart the
  iPhone once. iOS keeps its list of an app's widgets until the app's build number changes or the
  phone restarts. Builds up to 16 Dec 03:40 all had build number 1, so the list could stay old;
  each build now has its own number (shown in the Setup check after the time).
- **The Lock Screen timer** appears by itself when a timer runs. Settings → DoctorMe → Live
  Activities must be on (it is by default).

## DoctorMe's Settings (in place of Shortcuts)

Open it from DayPulse → Settings → **DoctorMe settings** (only in the app; Safari is unchanged),
from a long press on the app icon → **Settings**, or by typing `doctorme://settings` in Safari.

- **Places.** Stand at the hospital (or the gym) and tap **Use where I am now**. From then on,
  arriving starts Duty (or Strength) in DayPulse and leaving ends it, at the moment it happened,
  even with the app closed. Pick how big the place is (100 to 500 m); a small map shows it. It
  needs Location set to **Always**: iPhone Settings → DoctorMe → Location → Always. A silent
  banner says what it logged; you can turn that off. Replaces DP At Hospital, DP Left Hospital,
  DP At Gym and DP Left Gym. Leaving the hospital pauses Duty; coming back carries it on. The
  widgets show Duty running the moment you arrive, with the time left in the shift (PG27's duty
  hours, else the Ideal day's 9 to 5, Saturday 9 to 1) on the Timers tile and the Lock Screen.
  The app stays awake a few seconds after each arrival or departure so DayPulse takes it in
  (Duty's minutes then come off Idle / Drift); a picture the page sends before it has taken a
  tap in never undoes that tap on the widgets.
- **Reminders.** Turn DayPulse's or PG27's reminders on or off, and under **Which ones** each
  kind (timed to-dos, order ahead, allowance used up, study blocks, sprint and break ends, duty),
  the sound, the **Snooze** length and **quiet hours** (they hold every reminder except the wake
  alarm). Every reminder has a Snooze button next to its own (Start, Ordered…). **Ring as
  alarms** (iOS 26, AlarmKit) makes them ring through silent mode and Focus, full screen, like
  the Clock app; the notification still comes, quietly, with its buttons. Replaces DP Alarms and
  PG27's alarm Shortcut.
- **Wake alarm.** It follows DayPulse's **Ideal day** (7:45 am until 22 Dec, 7:15 am from 23 Dec,
  Sunday 8:15; change it in DayPulse → Settings → Shutdown → Ideal day); with that off, every day at
  the time you set here. **I'm up** on it (or tapping it) ends Sleep, logs your wake time and starts
  the 30-minute morning (water, 10 min outside, brush, shower). With Ring as alarms on (iOS 26), it
  rings through silent mode like the Clock app, with **I'm up** beside Stop.
- **Haptics.** On or off, Subtle / Standard / Strong, and the pattern for each of DayPulse's
  moments (Log, Done, All done, Undo), each with **Test**. The patterns are the app's own
  (Core Haptics), in the app only.
- **Apple Health.** Meals (calories, protein, carbs, fat) and water logged in DayPulse are saved
  to Health once each (today's and yesterday's). Undo one in DayPulse and it leaves Health too.
  Meals the app saved are marked as sent, so the DP Food to Health Shortcut skips them. **Read from
  Health** brings back food and water other apps logged (Google Health…), steps, sleep and workouts,
  every 15 minutes while DayPulse is open, leaving out what DayPulse itself saved. **On a free Apple
  ID neither works:** Sideloadly signs the app without Apple Health (Apple doesn't give it to free
  Apple IDs), so the section says "Not on this install" and DP Food to Health stays. Reading then
  goes through a Shortcut: an automation "When DoctorMe is opened" → Find Health Samples (Dietary
  Energy, Protein, Carbohydrates, Total Fat, Water, Steps; today; Calculate Statistics → Sum) →
  DoctorMe's **Health data** action. A paid developer account would allow both directly.
- **Quick log Control.** In Control Center: long press → Add a Control → DoctorMe → Quick log,
  then choose the button: water, a counter, a timer, a Floor item or Shutdown. Add as many as
  you like. The same Control goes on the Lock Screen's bottom buttons and the Action button.
  Replaces the DP Log, DP Moments and DP Floor & Fuel buttons and DP Menu.
- **Automations iOS still has to start.** Only iOS can notice the charger or another app opening,
  so those stay as automations in the Shortcuts app. Each is now one step, the app's own action,
  with no key and no DP Core:
  - Charger → Is Connected → **DoctorMe · Night charger** (10:30 pm to 4 am: logs the shutdown
    and starts Sleep). Add Set Focus → Sleep after it if you want Sleep Focus too.
  - App → Is Opened / Is Closed → **DoctorMe · App opened** / **App closed**. These are kept in the
    app until DayPulse next opens (up to 500 taps), so open it at least once a day.
  - Back Tap: a Shortcut with only **DoctorMe · Quick log**.
  - **Open DayPulse's Widgets & Shortcuts** goes straight to DayPulse's own setup (Sleep Focus,
    Apple Watch and the rest).
- **Shortcuts you can delete** once the above is set up: the four place automations, DP Alarms,
  the DP buttons, DP Shutdown, DP Menu, DP Night Charger, DP App Opened, DP App Closed, and
  DP Food to Health once Apple Health is green. Keep DP Core while any DP Shortcut still runs.
  Keep DP Nudge, DP Wake Brief and DP Watch: the app can't do those yet.
- **Setup check**, at the bottom: widgets, notifications, Live Activities, and (when they're in
  use) Ring as alarms, Apple Health and Location, each green or red; the build time; and the
  details with a Copy button.

### Status (for whoever continues)

- Parts A, B, C and D are in. Two Part D builds were made in parallel (this one and commit
  f9ad29c); they were merged into one Settings screen, keeping f9ad29c's wake alarm, snooze,
  reminder kinds, quiet hours, haptics settings and Apple Health.
- Left: reading sleep from Health, widget customisation (item 18), Siri phrases (item 19), and
  timer / sprint / cap haptics (the pages don't send those moments yet).

## Things to know

- **The old Shortcut alarms:** the app now sets these reminders itself (and on iOS 26 can ring
  them as alarms). Once you're happy with them, turn off the "DP Alarms" automation so you
  don't get both.
- **Shortcuts and Back Tap** still work as before: they go through the cloud inbox to whichever
  copy is open.
- **If the widgets say "Not connected to the app on this install":** the widgets and the app share
  their data through an App Group, or, when the install has none, through a shared Keychain. The
  app tries every App Group name the install was given, then the Keychain, and picks the first
  that works. If none works, the app shows a **Setup check** when it opens. To see it at any
  time (it also says when everything is fine), type `doctorme://check` in Safari's address bar
  and allow it to open DoctorMe. It lists what this install allows, with a Copy button.
  Sideloadly has no App Group option, so with a free Apple ID it may give the app none. If the
  Setup check says "not connected":
  1. If you keep private notes only on the phone, first save a backup in the app: DayPulse →
     Settings → Data & Backup → Save a backup to Files. Everything else is on the server.
  2. Delete DoctorMe from the iPhone.
  3. Install **DoctorMe.ipa** with **AltStore** or **SideStore** instead, with the same free Apple
     ID. They register the App Group for the app and its widgets.
  4. Open DoctorMe, sign in on DayPulse's Settings (and import the backup if you made one). The
     widgets connect.

  The app itself, the Lock Screen timers and the reminders work with or without the App Group.
  Only the Home Screen and Lock Screen widgets and the Controls need it.
- **The app needs iOS 18 or later.**

## How it's built (for later changes)

- `ios/project.yml`: the project description. XcodeGen makes the Xcode project from it.
- `ios/App`: the app.
  - `WebHost.swift`: the two web views, links between them, downloads, and alerts.
  - `Alarms.swift`: notifications. `Ring.swift`: the same reminders as AlarmKit alarms (iOS 26).
  - `SettingsView.swift`: DoctorMe's own Settings. `Places.swift`: arrive / leave a place, and
    the app's settings (`Prefs`).
  - `Haptics.swift`: which haptic pattern each moment plays (Settings → Haptics).
    `Health.swift`: meals and water to Apple Health.
  - `AutomationIntents.swift`: the actions the Shortcuts app shows (Night charger, App opened,
    App closed, Quick log).
- `ios/Shared`: code used by both the app and the widgets.
  - `Store.swift`: the shared data and how a tap shows on the widget at once.
  - `Intents.swift`: what each tap does. `QuickTapIntent` runs inside the widget (logging,
    ticking); `TapIntent` wakes the app for a moment (starting or stopping a timer).
  - `Live.swift`: the Lock Screen timer.
  - `QuickLog.swift`: the buttons the Quick log Control and action can choose from.
- `ios/Widgets`: the widgets, the Live Activity and the Controls. `DayWidgets.swift`: Today, Now,
  Log and Day. `NowDay.swift`: the medium and large Now (the ideal day). `HomeWidgets.swift`: Timers and the shared entry and gate. `MoreWidgets.swift`: shared
  parts, At a glance, and the Sleep, Duty and Floor: next Controls. `LockActions.swift`: + Water,
  Urge beaten and Shutdown. `SmartWidgets.swift`: Habit, Next move, and the habit picker the
  Urge beaten widget and Control use. `PlanWidgets.swift`: Routine, Timeline and the Next step Control. `BodyWidgets.swift`: Gym (set by
  set, + Set, rest countdown), Fuel (protein, calories, water, the food that closes the gap), Battery
  (1–5 in one tap) and PG27 list (today's revisions and lectures, ✓ on the widget).
- `ios/WidgetUI`: how the Timers widget, the Lock Screen timer and the Dynamic Island look (plain
  SwiftUI views fed from the snapshot; widget extension only). `ios/App/HapticPatterns.swift`:
  the app's own haptics (app only).
- `js/native.js` in DayPulse and in PG27: the pages' side. It does nothing in Safari.
- `.github/workflows/ios.yml`: builds the app on a Mac in GitHub Actions and publishes
  `DoctorMe.ipa`. No Mac needed.
