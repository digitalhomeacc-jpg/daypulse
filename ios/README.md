> **Part D status (branch part-d-old, saved 2026-12-16).**
> Done: the DoctorMe settings screen, which takes the place of Widgets & Shortcuts in the app. It has:
> - a Setup check, green or red;
> - haptics: on/off, strength, a pattern per event with a Test button;
> - a daily wake alarm ("I'm up" ends Sleep);
> - Snooze on every reminder;
> - each reminder kind on/off, sound, quiet hours;
> - Apple Health: meals (kcal, protein, carbs, fat) and water, saved once each and removed on undo;
> - places: hospital and gym start and stop Duty and Gym;
> - the "Still needs a Shortcut" list with Add buttons.
>
> Built, published as DoctorMe.ipa (03:24 UTC f9ad29c) and live as DayPulse 9.24.3. Not tried on a phone yet.
>
> Left:
> - AlarmKit (ringing through silent mode);
> - the pages sending the Floor complete, Cap passed, Timer and Sprint end haptics (Log, Done and Undo are sent);
> - reading sleep from Health;
> - widget customisation (item 18);
> - Siri phrases (item 19).
>
> Parts B and C: not started.

# DoctorMe for iPhone

DayPulse and PG27 in one real iPhone app, for your own phone. It gives you:

- **Home Screen widgets** for both apps. The DayPulse widget shows what's running (with ■ Stop and
  ✓ Done), the next to-do (with ▶ Start), timers and counters you can tap, and the Floor. The PG27
  widget shows study today against your goal and the focus timer (pause, resume, finish), and lets
  you start a Q-bank, Anki, PYQs or Notes session.
- **Lock Screen widgets** for both apps: a running timer, the next to-do, and study progress.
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
- **Controls** for Control Center, the Lock Screen's bottom buttons and the Action button: the
  DayPulse study timer, and PG27 focus.
- **Reminders as notifications**: timed to-dos, the dinner order, study blocks and duty, from
  both apps.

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

- **Home Screen:** long press the Home Screen → Edit → Add Widget → DoctorMe. Pick DayPulse
  (small, medium or large) or PG27 (small or medium).
- **Lock Screen:** long press the Lock Screen → Customize → Lock Screen → tap the widget area →
  DoctorMe.
- **Controls:** open Control Center → long press → Add a Control → DoctorMe. Or Lock Screen →
  Customize → the buttons at the bottom. Or Settings → Action Button → Controls.
- **The Lock Screen timer** appears by itself when a timer runs. Settings → DoctorMe → Live
  Activities must be on (it is by default).

## DoctorMe settings (Part D)

In the app, DayPulse → Settings → **DoctorMe settings** opens the app's own Settings screen. It takes
the place of Widgets & Shortcuts, which Safari still shows as before. You can also open it any
time with `doctorme://settings`.

- **Setup check:** shows each piece in green or red: notifications, Live Activities, widgets
  (App Group or Keychain), Apple Health, location and the build time. **Full details** opens the
  same report as `doctorme://check`.
- **Haptics:** on or off, a strength, and a pattern for each event, each with a **Test** button.
  DayPulse sends Log, Done and Undo today. Floor complete, Cap passed, Timer and Sprint end can be
  set already, but the pages don't send them yet.
- **Alarms:**
  - A daily **wake alarm**. Tapping it, or **I'm up**, ends Sleep in DayPulse, which logs your
    wake time.
  - A **Snooze** button on every reminder, with a length you choose.
- **Notifications:**
  - Each kind can be switched on or off: timed to-dos, order ahead, study blocks, duty,
    allowance used up, and sprint or break ends.
  - Sound, and quiet hours. Quiet hours hold every reminder except the wake alarm.
- **Apple Health:**
  - Meals (calories, protein, carbs, fat) and water from DayPulse are saved to Health once each.
  - Undoing one in DayPulse takes it out of Health too.
  - Meals the app saves are marked as sent, so the food-to-Health Shortcut won't send them again.
  - The app never reads Health.
- **Places:** set the hospital and the gym to where you are now, with a radius of 100 to 500 m.
  Arriving starts Duty or Gym, and leaving stops it. Location must be set to **Always**.
- **Still needs a Shortcut:** the four things only Shortcuts can do (the charger at night,
  opening other apps, Back Tap, Apple Watch). Each has an **Add** button that opens DayPulse's
  setup for it.

Limits on a free Apple ID install:
- Reminders can't ring through silent mode, because that needs Apple's Critical Alerts
  permission. **AlarmKit isn't used yet.**
- If the install was signed without Health, the Setup check shows Health in red. Keep using the
  Shortcut then.

### Status of the four parts (for whoever continues)

- **Part A (Lock Screen and Dynamic Island):** done. It was built but not fully checked on a phone.
- **Part D (Settings):** done, except these:
  - AlarmKit;
  - the Floor, Cap, Timer and Sprint haptics from the pages;
  - reading sleep from Health;
  - widget customisation (item 18);
  - Siri phrases (item 19).
- **Part C, then Part B:** next, in that order. See the commits after this one for what is done.

## Things to know

- **The old Shortcut alarms:** the app now sets these reminders as notifications. Once you're
  happy with them, you can turn off the "DP Alarms" automation so you don't get both.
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
  - `Alarms.swift`: notifications.
- `ios/Shared`: code used by both the app and the widgets.
  - `Store.swift`: the shared data and how a tap shows on the widget at once.
  - `Intents.swift`: what each tap does.
  - `Live.swift`: the Lock Screen timer.
- `ios/Widgets`: the widgets, the Live Activity and the Controls.
- `js/native.js` in DayPulse and in PG27: the pages' side. It does nothing in Safari.
- `.github/workflows/ios.yml`: builds the app on a Mac in GitHub Actions and publishes
  `DoctorMe.ipa`. No Mac needed.
