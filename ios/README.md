# DoctorMe for iPhone

DayPulse and PG27 in one real iPhone app, for your own phone. It gives you:

- **Home Screen widgets** for both apps. The DayPulse widget shows what's running (with ■ Stop and
  ✓ Done), the next to-do (with ▶ Start), timers and counters you can tap, and the Floor. The PG27
  widget shows study today against your goal and the focus timer (pause, resume, finish), and lets
  you start a Q-bank, Anki, PYQs or Notes session.
- **Sixteen Home Screen widgets** (see "Adding the widgets"), most in several sizes: One habit,
  Water, Food, Floor, Timers, Next up, To-do list, Day score, Doctor mode, Study week, Duty,
  Battery check-in, Beat an urge, Menu, DayPulse and PG27.
  Big numbers that roll when they change, clocks that tick by themselves, buttons that log at
  once, DayPulse in teal and PG27 in indigo. They look right in the Default, Tinted and Clear
  Home Screen styles.
- **Lock Screen widgets** for both apps: At a glance, One habit, Day score, Floor, Study week,
  Next up, a running timer, and one-tap **+ Water**, **Urge beaten** and **Shutdown**.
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
  - **One habit** (small, medium, Lock Screen): one counter with today's count against its cap,
    time since the last one, and + to log. Medium adds the last 7 days as bars. Long press it →
    Edit Widget to choose which counter.
  - **Water** (small): litres against the goal, + a glass and + 500 ml.
  - **Food** (small, medium): protein and calories against the goal; medium has your foods to
    tap and log.
  - **Floor** (small, medium, large, Lock Screen): today's Floor; tap an item to tick it. Small
    shows a ring and the next item, large the whole list.
  - **Timers** (small, medium, large): timers started or stopped with a tap. Edit Widget → App
    picks DayPulse's timers or PG27's sessions, and Timers picks which ones (small shows the
    first, large up to eight).
  - **Next up** (small, medium, Lock Screen): the next to-do (or PG27's next study block), a
    countdown to it, and Start. Medium shows the next three with Start and Done. Edit Widget →
    App picks which.
  - **To-do list** (medium, large): today's to-dos; tick them off.
  - **Day score** (small, Lock Screen): today's score as a ring.
  - **Doctor mode** (medium, large): this week's doctor goals.
  - **Study week** (small, medium, Lock Screen): PG27 hours this week against the goal, your pace,
    and Study to start or stop the timer.
  - **Duty** (small): on or off duty, with a button, and this week's planned shifts.
  - **Battery check-in** (small, medium): tap a face to log how you feel, 1 to 5.
  - **Beat an urge** (small): one tap logs an urge beaten; tapping elsewhere opens SOS.
  - **Menu** (small, medium or large): tap an option, then pick inside the widget. DayPulse:
    Water (one, two or three glasses), Habits (each habit, then its price or minutes), Timers,
    Floor, Food (one of your foods) and Urge (beaten, or gum instead). PG27: start a session
    (Q-bank, Anki, PYQs, Notes), or Pause/Resume, Finish, Right and Wrong for the one going.
    A pick logs at once and the menu closes with a ✓. Back steps up a level, Done closes it.
    Medium shows two levels side by side, large three. Edit Widget → App picks DayPulse or PG27.
  - The older **DayPulse** (small, medium or large) and **PG27** (small or medium) widgets are
    still there.
- **Lock Screen:** long press the Lock Screen → Customize → Lock Screen → tap the widget area →
  DoctorMe. **At a glance** (a line above the clock, or a box), **One habit**, **Day score**,
  **Floor** (a tap ticks the next item), **Study week**, **Next up**, **DayPulse**, **PG27**, and
  **+ Water**, **Urge beaten** and **Shutdown**, round or wide; a tap logs it.
- **StandBy** (iPhone on its side while charging) shows the small Home Screen widgets.
- **Controls:** open Control Center → long press → Add a Control → DoctorMe: + Water,
  Urge beaten, Shutdown, Quick log (any button), Sleep, Duty, Floor: next, Study timer, PG27 focus. Or Lock Screen →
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
  DP At Gym and DP Left Gym.
- **Reminders.** Turn DayPulse's or PG27's reminders on or off, and under **Which ones** each
  kind (timed to-dos, order ahead, allowance used up, study blocks, sprint and break ends, duty),
  the sound, the **Snooze** length and **quiet hours** (they hold every reminder except the wake
  alarm). Every reminder has a Snooze button next to its own (Start, Ordered…). **Ring as
  alarms** (iOS 26, AlarmKit) makes them ring through silent mode and Focus, full screen, like
  the Clock app; the notification still comes, quietly, with its buttons. Replaces DP Alarms and
  PG27's alarm Shortcut.
- **Wake alarm.** Every day at the time you set. **I'm up** on it (or tapping it) ends Sleep in
  DayPulse, which logs your wake time. With Ring as alarms on, it rings like the Clock app too.
- **Haptics.** On or off, Subtle / Standard / Strong, and the pattern for each of DayPulse's
  moments (Log, Done, All done, Undo), each with **Test**. The patterns are the app's own
  (Core Haptics), in the app only.
- **Apple Health.** Meals (calories, protein, carbs, fat) and water logged in DayPulse are saved
  to Health once each (today's and yesterday's). Undo one in DayPulse and it leaves Health too.
  Meals the app saved are marked as sent, so the DP Food to Health Shortcut skips them. The app
  never reads Health. **On a free Apple ID this doesn't work:** Sideloadly signs the app without
  Apple Health (Apple doesn't give it to free Apple IDs), so the section says "Not on this install"
  and DP Food to Health stays. A paid developer account would allow it.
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
  - `Intents.swift`: what each tap does.
  - `Live.swift`: the Lock Screen timer.
  - `QuickLog.swift`: the buttons the Quick log Control and action can choose from.
- `ios/Widgets`: the widgets, the Live Activity and the Controls. `HomeWidgets.swift`: One habit,
  Floor, Timers and Next up. `MoreWidgets.swift`: the other new widgets and the Sleep, Duty and
  Floor: next Controls. `LockActions.swift`: + Water, Urge beaten and Shutdown. `MenuWidget.swift`:
  the Menu widget (its tree and taps are in `ios/Shared/Menu.swift`; which branch is open is kept
  in the shared store, so the app and the widget agree).
- `ios/WidgetUI`: how the new widgets, the Lock Screen timer and the Dynamic Island look (plain
  SwiftUI views fed from the snapshot; widget extension only). `ios/App/HapticPatterns.swift`:
  the app's own haptics (app only).
- `js/native.js` in DayPulse and in PG27: the pages' side. It does nothing in Safari.
- `.github/workflows/ios.yml`: builds the app on a Mac in GitHub Actions and publishes
  `DoctorMe.ipa`. No Mac needed.
