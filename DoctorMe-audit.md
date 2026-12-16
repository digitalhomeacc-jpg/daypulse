# DoctorMe: deeper iPhone and iPad integration, Screen Time, and ease of use

Report only. Nothing here is built yet. This file is not committed.

## Why there's no Swift compiler here

This session runs on a Linux machine in the cloud. Apple's iPhone tools (SwiftUI, WidgetKit, Live
Activities, AlarmKit, HealthKit) only exist on a Mac with Xcode. Swift for Linux could check
spelling-level syntax, but it can't compile this app. That's why every build runs on GitHub's Mac
and I read its log.

## What the app already has (names exactly as they appear on the phone)

- **Home Screen** (long press → Edit → Add Widget → DoctorMe):
  - One habit
  - Floor
  - Timers
  - Next up
  - Menu
  - DayPulse
  - PG27
- **Lock Screen** (Customize → widget area → DoctorMe):
  - + Water
  - Urge beaten
  - Shutdown
- **Controls.** These are in Control Center, the Lock Screen's bottom buttons, and **Settings → Action Button → Controls → DoctorMe**:
  - Quick log (you then pick the button)
  - + Water
  - Urge beaten
  - Shutdown
  - Study timer
  - PG27 focus
- **Shortcuts app actions (DoctorMe):**
  - Night charger
  - App opened
  - App closed
  - Quick log
- **Long press on the app icon:**
  - DayPulse
  - PG27
  - Settings
- **Lock Screen timer and Dynamic Island:** while a timer runs.
- **Reminders and alarms:**
  - each kind on or off, snooze, quiet hours
  - Ring as alarms (iOS 26)
  - wake alarm
- **Places:** hospital and gym.
- **Apple Health:** saving meals and water.

For the Action button on the 17 Pro Max: it holds one Control. **Quick log → Water** or
**Study timer** suits it best. It can't open the Menu widget.

## New ways in that work on a free Apple ID (most useful first)

1. **Read Apple Health:**
   - What it reads: sleep, steps and workouts.
   - What it does:
     - fills the Sleep and Readiness cards;
     - logs your wake time;
     - logs Gym from a watch workout.
   - What it replaces: the "Silent Health automation" and the Health export import.
   - First, confirm this install accepts Health. That's test 1 for this build.
2. **Focus filters**, with no Shortcut at all:
   - Sleep Focus on starts Sleep; Sleep Focus off counts as "I'm up".
   - A Study or Work Focus starts the Study timer.
   - Set up in Settings → Focus → Sleep → Focus Filters → DoctorMe.
   - If you're happy for Sleep Focus to follow your bedtime instead of the charger, the Night charger automation can go.
3. **Siri and Spotlight actions with no setup.** "Log water in DoctorMe", "Start study in DoctorMe" and
   "Urge beaten in DoctorMe" would work by voice, show in Spotlight, and appear under Action Button → Shortcut.
4. **DP Nudge and DP Wake Brief done by the app:**
   - The nudges become the app's own notifications, with a + button on them (for example "+250 ml").
   - The wake alarm's notification carries the morning brief.
   - Both of those Shortcuts can then go.
5. **A real iPad app.** Today DoctorMe is iPhone-only, so the iPad Pro runs it in a small iPhone
   window. Made universal, it would get:
   - full screen and Stage Manager;
   - keyboard shortcuts on a Magic Keyboard;
   - iPad widgets, including the extra-large size.
   You'd install it on the iPad with Sideloadly too; signing in brings the same data.
6. **StandBy and Always-On.** A night look (dim red) for Next up and Timers when the phone is charging on its side.
7. **App opened / App closed.** These stay as automations. Without Screen Time access (below),
   nothing else can see another app opening, so they're the most a free ID allows.

Not possible on a free ID:
- An Apple Watch app.
- Camera Control opening a food photo straight into DoctorMe.
- App Groups.
- Push notifications.

Each of the first two needs an extra extension. A free Apple ID allows 3 sideloaded apps per device,
and extensions count toward that limit. DoctorMe already uses 2 (app + widgets).

**What would still need Shortcuts after items 1–4:**
- App opened / App closed;
- Back Tap (optional, the Action button covers it);
- DP Watch;
- DP Core, only while one of those still runs.

## More widget options (sizes, types, and choosing what each one shows: item 18)

Everything here fits in the existing widget extension. That means no new app IDs, and it all works
on the free Apple ID. Most useful first:

1. **Choose what each widget shows (item 18).** Long press → Edit Widget would offer:
   - which timers appear on Timers, and in what order;
   - which Floor items appear;
   - which counter (One habit has this already);
   - an accent colour;
   - **Hide numbers**, for when other people can see the phone.
2. **More sizes for the four new widgets:**
   - **One habit:** a medium version (two habits, or one with a 7-day bar chart) and a round Lock Screen gauge.
   - **Floor:** a small version (a ring and the next item, ticked with a tap) and a large version (the full list plus water and food).
   - **Timers:** a small version (one big start/stop button) and a large version (eight timers plus today's totals).
   - **Next up:** a medium version (the next three to-dos, each with Start and Done).
3. **New widgets:**
   - **Water:** a gauge with +250 and +500 buttons. Home Screen small, and a round Lock Screen gauge.
   - **Day ring:** today's score as a ring that fills, on the Home and Lock Screen. A "close your
     ring" pull, for the "come back to it" feeling you asked for.
   - **Food:** your top foods as tap-to-log buttons, with protein against the goal.
   - **Study week (PG27):** hours this week against the goal, as bars (medium), plus Q-bank accuracy.
   - **Beat an urge:** one tap opens the 90-second breathing. Uses stealth names only.
   - **Rules for tomorrow:** shows last night's rule first thing in the morning.
   - **Duty:** on call today, and the shift timer.
   - **One-line Lock Screen text** above the clock, for example "Water 1.5/3 L · Study 2h".
   - **iPad extra-large:** a whole-day board with the Floor, timers and water together.
   - **StandBy night look:** dim red, for Next up and Timers.
4. **More Controls** (each can also go on the Action button):
   - Floor: next item;
   - Sleep / I'm up;
   - Log food (pick one);
   - Gym: next set;
   - Start a sprint.

Not included, as you asked: anything driven by the planned daily schedule. The private habit stays
out of all of them.

## Screen Time for both devices, with no Shortcut

- **Free Apple ID: not possible.**
  - Screen Time numbers only come through Apple's Family Controls / Device Activity system.
  - It needs the Family Controls permission, which Apple doesn't give to free Apple IDs.
  - It also needs two more extensions, which the 3-app limit doesn't leave room for.
  - The Shortcuts app has no Screen Time action either.
  - So today's method is the ceiling on a free ID: estimating from App opened / App closed, plus typing each device's minutes.
- **Paid Apple Developer account (99 USD a year):**
  - It works on your own devices without Apple's review.
  - The app can show real Screen Time inside it, per app and category, including the iPad when "Share Across Devices" is on in Screen Time settings.
  - Limit: Apple keeps the exact numbers inside that view. DoctorMe can show them but can't save them into DayPulse or sync them.
  - To get numbers into DayPulse, it can log each time you cross a step (say every 15 minutes). That's close, not exact.
  - It also allows blocking chosen apps once a cap is passed, which fits the quit plan.
  - Paid also brings:
    - App Groups;
    - re-signing once a year instead of every 7 days;
    - no 3-app limit;
    - a Watch app;
    - Camera Control.
  - I haven't been able to test the iPad part on a device; the rest I'm sure of.

## Ease of use: what feels slow, confusing or flat, and what I'd change first

I looked at DayPulse at iPhone 17 Pro Max size, in Safari mode with no data. With your data the
screens are fuller. I didn't review PG27, which is in another repository.

1. **Today is too long and asks too much at the top.**
   - The problem:
     - It's almost three screens long.
     - Before the day starts there's "Finish Setting Up", "Decided something for tomorrow?" and the Now card.
     - "Brush teeth" appears twice (in Now and in the Floor).
   - The fix:
     - one Now card at the top;
     - the Floor folded into a single progress row that opens with a tap;
     - "Finish Setting Up" moves to Settings once dismissed;
     - the NEET PG week and Doctor mode merge into one compact strip;
     - tips disappear after first use.
2. **Insights is a flat list of 11 text rows.**
   - Each row should show its live number or a small chart. For example, Plan vs actual would show "starts 18 min late on average" and Your year a sparkline.
3. **Logging should be one tap from anywhere in the app.**
   - The fix: a + button (or a long press on the tab bar) opening a quick-log sheet with water, urge, timers and food.
4. **Three settings places.**
   - The problem: DayPulse Settings, DoctorMe settings, and Widgets & Shortcuts are separate places.
   - The fix: in the app, one Settings with the DoctorMe part at the top.
5. **Moments that should feel good mostly don't yet.**
   - The fix: haptics and a short celebration for:
     - Floor complete;
     - timer start and stop;
     - cap passed;
     - the day's score.
   - Plus a daily ring on the Lock Screen.
   - Aim for satisfying rather than compulsive, given the quit plan.
6. **Wordy rows.** Many rows have two-line subtitles. Cut them to a few words; the details can go in the sheet each one opens.
7. **First open.** The pages load from the web each launch, so a slow network shows black for a moment.
   - The fix: a native placeholder that matches Today's layout, shown while the page loads.

## Install this build first?

Yes. Install the current build (03:40 UTC c0c38c2) and run its test list first. Whether Sideloadly
accepts Apple Health decides step 1 below, and anything that looks wrong on the phone is best fixed
before more is added on top.

## Suggested order for the next builds

1. Widgets: choose what each one shows, the extra sizes, and Water, Day ring and Food.
2. Read Apple Health, plus Wake Brief and nudges as notifications.
3. Focus filters, plus Siri and Spotlight actions.
4. iPad as a real app.
5. Today and Insights redesign (items 1–3 under "Ease of use").

Then decide whether a paid developer account is worth it for Screen Time.
