# `ios/WidgetUI` — DoctorMe Widget & Live Activity Views

Pure SwiftUI presentation components for DoctorMe's **DayPulse** and **PG27** Home Screen widgets, Lock Screen accessory widgets, and Live Activities (Dynamic Island + Lock Screen banner).

All views take plain value-type inputs, include Xcode `#Preview` blocks with sample data, and have zero runtime dependencies on `Store`, `TapIntent`, or `ActivityKit` — making them safe to iterate on visually and straightforward to wire into `ios/Widgets/`.

---

## Design System

| Token | Value | Purpose |
| --- | --- | --- |
| **DayPulse Accent** | `#4cc9c0` (`WidgetUIPalette.dayPulse`) | DayPulse headers, Floor progress, DayPulse active timers & CTAs |
| **PG27 Accent** | `#818cf8` (`WidgetUIPalette.pg27`) | PG27 headers, focus switchboard tiles, Q-bank / study blocks |
| **Semantic Accents** | `#30d158` positive · `#38bdf8` water · `#ff9f0a` warning · `#ff453a` danger | Goal completion, hydration, cap/allowance warnings (`>=80%` amber, `>=100%` red) |
| **Surface Base** | `#121214` (`WidgetUIPalette.surfaceBase`) | Matches existing `widgetBG` in `ios/Widgets/Common.swift` |
| **Numbers** | `.font(.system(..., weight: .bold, design: .rounded)).monospacedDigit()` + `.contentTransition(.numericText())` | Crisp rolling counters, live timers, and countdowns |
| **Tinted & Clear Modes** | `@Environment(\.widgetRenderingMode)` + `.widgetAccentable()` + `WidgetUIStyle` | Uses monochrome SF Symbols (via `WidgetUISymbols`) instead of emojis, transparent `.containerBackground` in `.accented`/`.vibrant` modes, and stroke/weight/symbol hierarchy rather than color alone |
| **Stealth & Privacy** | Stealth display names + `isPrivate: Bool` guards | Multi-item widgets drop `isPrivate == true` entries; single-item views show `WidgetUIPrivatePlaceholderView` (`Hidden`). Never include `vault: true` habits in snapshots or inputs. |

---

## Files, Views & Inputs

### 1. Shared Theme & Helpers — `WidgetUITheme.swift`

- `WidgetUIApp`: `.dayPulse` (`#4cc9c0`) and `.pg27` (`#818cf8`).
- `WidgetUIPalette`: App and semantic colors + `WidgetUIPalette.color(hex:fallback:)` (namespaced so it does not collide with `Color.init(hex:)` in `Common.swift`).
- `WidgetUIStyle`: Adaptive surface fills, strokes, tracks, and text inks for `.fullColor`, `.accented` (Home Screen Tinted / Clear), and `.vibrant` (Lock Screen).
- `WidgetUIBackground(app:accentOverride:)`: Drop-in view for `.containerBackground(for: .widget) { ... }` (tinted charcoal in `.fullColor`, `.clear` in Tinted/Clear).
- `WidgetUISymbols.symbol(forKey:emoji:fallback:)`: Maps DayPulse / PG27 snapshot keys (`cigs`, `drift`, `water`, `urge_resisted`, `shutdown`, `duty`, `study`, `gym`, `craft`, `gang`, `poker`, `qbank`, `anki`, `pyq`, `notes`, `floor:*`, etc.) or emoji strings to crisp SF Symbols.
- `WidgetUIFormat`: `shortDuration(minutes:)`, `count(_:unit:)`, `waterLiters(_:)`, `waterCompact(_:)`, `clock(seconds:)`, `shortTime(_:)`.
- `WidgetUIPrivatePlaceholderView`: Neutral `"Hidden"` fallback if an `isPrivate == true` item is passed to a single-item widget.

### 2. Small One-Habit Widget — `OneHabitWidgetView.swift`

- **View**: `OneHabitWidgetView<AddButton: View>` (plus plain-value initializer when `AddButton == OneHabitAddLabel`).
- **Button Label**: `OneHabitAddLabel(unit:step:accent:)` (`50×44pt` minimum tap area).
- **Input (`OneHabitInput`)**:
  - `id: String` — habit key (e.g. `"cigs"`, `"drift"`, or any custom habit id).
  - `name: String` — stealth label (e.g. `"Air Break · C"`).
  - `symbolName: String` — SF Symbol name.
  - `count: Double` — today's total.
  - `cap: Double` — daily cap (`0` = no cap).
  - `unit: String` — `""`, `"min"`, or `"ml"`.
  - `step: Double` — increment per `+` tap (`1`, `15`, etc.).
  - `lastLoggedAt: Date?` — timestamp of latest log (renders live `SINCE LAST` stopwatch `<24h`, relative text `>=24h`, or `"Clean today"`).
  - `accentHex: String?`, `app: WidgetUIApp`, `isPrivate: Bool`.

### 3. Medium Floor Widget — `FloorChecklistWidgetView.swift`

- **View**: `FloorChecklistWidgetView<ItemButton: View>` (plus plain-value initializer when `ItemButton == FloorChecklistRowLabel`).
- **Row Label**: `FloorChecklistRowLabel(item:accent:)` (checkbox, label, subtle icon in a balanced 2×4 grid alongside the progress score tile).
- **Inputs**:
  - `items: [FloorChecklistItemInput]` — up to 7 items (`id`, `title`, `symbolName`, `isDone`, `isPrivate`).
  - `title: String = "Floor"`, `app: WidgetUIApp = .dayPulse`, `accentHex: String? = nil`.

### 4. Medium Timer Switchboard — `TimerSwitchboardWidgetView.swift`

- **View**: `TimerSwitchboardWidgetView<TileButton: View>` (plus plain-value initializer when `TileButton == TimerSwitchboardTileLabel`).
- **Tile Label**: `TimerSwitchboardTileLabel(tile:referenceDate:)` (name, SF Symbol, start/stop badge, live ticking `Text(timerInterval:)` or today's total).
- **Input (`[TimerSwitchboardTileInput]`, up to 4 tiles)**:
  - `id: String`, `name: String`, `symbolName: String`, `app: WidgetUIApp`, `accentHex: String?`
  - `isRunning: Bool`, `isPaused: Bool`, `startedAt: Date?`, `elapsedSeconds: TimeInterval`, `isPrivate: Bool`.

### 5. Small Next Up Widget — `NextUpWidgetView.swift`

- **View**: `NextUpWidgetView<StartButton: View>` (plus plain-value initializer when `StartButton == NextUpStartLabel`).
- **Button Label**: `NextUpStartLabel(accent:title:)`.
- **Inputs**:
  - `item: NextUpItemInput?` (`id`, `title`, `symbolName`, `scheduledAt: Date?`, `plannedMinutes: Int?`, `app`, `accentHex`, `isPrivate`).
  - `app: WidgetUIApp`, `emptyTitle: String`, `emptySubtitle: String`, `referenceDate: Date`.

### 6. Lock Screen Action Widgets — `LockScreenActionWidgets.swift`

- **`+ Water`**: `WaterAccessoryCircularView` & `WaterAccessoryRectangularView`
  - Input: `WaterActionInput(consumedMl: Int, goalMl: Int = 3000, stepMl: Int = 250, app: WidgetUIApp = .dayPulse)`.
- **`Urge beaten`**: `UrgeBeatenAccessoryCircularView` & `UrgeBeatenAccessoryRectangularView`
  - Input: `UrgeBeatenActionInput(beatenToday: Int, lastBeatenAt: Date? = nil, app: WidgetUIApp = .dayPulse)`.
- **`Shutdown`**: `ShutdownAccessoryCircularView` & `ShutdownAccessoryRectangularView`
  - Input: `ShutdownActionInput(targetTime: Date?, targetLabel: String, isDoneTonight: Bool, onTimeNights: Int? = nil, trackedNights: Int? = nil, app: WidgetUIApp = .dayPulse)`.

### 7. Dynamic Island & Lock Screen Timer — `LiveActivityTimerViews.swift`

- **Views**:
  - `LiveTimerLockScreenView<ActionButton>` (Lock Screen banner supporting single or simultaneous DayPulse + PG27 rows, progress ring, linear progress bar, and capsule buttons).
  - `LiveTimerCompactLeadingView` & `LiveTimerCompactTrailingView` (Dynamic Island compact pills with progress ring and live timer).
  - `LiveTimerMinimalView` (Dynamic Island minimal progress ring).
  - `LiveTimerExpandedLeadingView`, `LiveTimerExpandedCenterView`, `LiveTimerExpandedTrailingView`, `LiveTimerExpandedBottomView<ActionButton>`.
  - `LiveTimerProgressRing` (system-animated `ProgressView(timerInterval:).progressViewStyle(.circular)` when running with a finite target, crisp vector ring when paused or open-ended).
- **Inputs**:
  - `LiveTimerSlotInput` (`id`, `app`, `title`, `subtitle`, `symbolName`, `accentHex`, `startedAt`, `isPaused`, `elapsedSeconds`, `targetMinutes`, `isAllowance`, `fixedEndDate`, `countdownEndDate`, `countdownLabel`, `countValue`, `countTemplate`, `rightCount`, `wrongCount`, `actions: [LiveTimerActionInput]`, `isPrivate`).

---

## Wiring Into the Existing Widget Extension

### Step A — Include `ios/WidgetUI` in `ios/project.yml`

Under `targets.Widgets.sources` in `ios/project.yml`, add `- WidgetUI`:

```yaml
  Widgets:
    type: app-extension
    platform: iOS
    sources:
      - Widgets
      - Shared
      - WidgetUI
```

Every `WidgetUI` view uses unique symbol prefixes (`WidgetUI*`, `OneHabit*`, `FloorChecklist*`, `TimerSwitchboard*`, `NextUp*`, `*Accessory*`, `LiveTimer*`), so there are no naming collisions with `Common.swift`, `Store.swift`, `Live.swift`, `DPWidget.swift`, or `PGWidget.swift`.

### Step B — Map `Store.snap(...)` to Plain Inputs & Wrap Tap Areas in `TapIntent`

Because each interactive view accepts a `@ViewBuilder` wrapper closure around its styled label, you can wrap any tap target directly in `Button(intent: TapIntent(...))`:

#### 1. Small One-Habit Widget (`Store.snap("dp")`)

```swift
// Filter counters from snap["btn"], excluding water/urge_resisted if you only want habit caps:
let btn = s["btn"].arr.first { $0["k"].str == habitId }
let lastMs = s["last"][habitId].num // optional: forward w.last in js/native.js if desired
let input = OneHabitInput(
    id: habitId,
    name: btn?["n"].str ?? "Habit",
    symbolName: WidgetUISymbols.symbol(forKey: habitId, emoji: btn?["i"].str),
    count: btn?["cnt"].num ?? 0,
    cap: btn?["cap"].num ?? 0,
    unit: btn?["u"].str ?? "",
    step: btn?["step"].num ?? 1,
    lastLoggedAt: lastMs.map { Date(ms: $0) },
    accentHex: btn?["c"].str,
    app: .dayPulse,
    isPrivate: false // nativeSnap() already excludes vault: true habits
)

OneHabitWidgetView(habit: input) { label in
    Button(intent: TapIntent(app: "dp", kind: input.id)) {
        label
    }
    .buttonStyle(.plain)
}
.containerBackground(for: .widget) {
    WidgetUIBackground(app: .dayPulse)
}
```

#### 2. Medium Floor Widget (`Store.snap("dp")`)

```swift
let floorItems = s["floor"].arr.prefix(7).map { f in
    let key = f["k"].str ?? ""
    return FloorChecklistItemInput(
        id: key,
        title: f["n"].str ?? "",
        symbolName: WidgetUISymbols.symbol(forKey: key, emoji: f["i"].str, fallback: "checkmark.circle"),
        isDone: f["ok"].bool
    )
}

FloorChecklistWidgetView(items: floorItems) { item, label in
    Button(intent: TapIntent(app: "dp", kind: item.id)) {
        label
    }
    .buttonStyle(.plain)
    .disabled(item.isDone)
}
.containerBackground(for: .widget) {
    WidgetUIBackground(app: .dayPulse)
}
```

#### 3. Medium Timer Switchboard (`dp` or `pg`)

```swift
// DayPulse: take up to 4 timers from snap("dp")["btn"] where ty == "t"
let dpTiles = s["btn"].arr.filter { $0["ty"].str == "t" }.prefix(4).map { b in
    let k = b["k"].str ?? ""
    return TimerSwitchboardTileInput(
        id: k,
        name: b["n"].str ?? "Timer",
        symbolName: WidgetUISymbols.symbol(forKey: k, emoji: b["i"].str, fallback: "timer"),
        app: .dayPulse,
        accentHex: b["c"].str,
        isRunning: b["on"].bool,
        startedAt: b["on"].bool ? Date(ms: b["a"].num ?? 0) : nil
    )
}

TimerSwitchboardWidgetView(tiles: dpTiles, app: .dayPulse) { tile, label in
    Button(intent: TapIntent(app: "dp", kind: tile.id)) {
        label
    }
    .buttonStyle(.plain)
}
.containerBackground(for: .widget) {
    WidgetUIBackground(app: .dayPulse)
}

// PG27: map PG.kinds against snap("pg")["focus"]
let f = pgSnap["focus"]
let activeKind = f["kind"].str
let pgTiles = PG.kinds.map { k in
    let active = activeKind == k.0
    let running = active && f["run"].bool
    let paused = active && !f["run"].bool
    return TimerSwitchboardTileInput(
        id: "focus:\(k.0)",
        name: k.1,
        symbolName: k.2,
        app: .pg27,
        isRunning: running,
        isPaused: paused,
        startedAt: running ? Date(ms: f["a"].num ?? 0) : nil,
        elapsedSeconds: paused ? (f["el"].num ?? 0) : 0
    )
}

TimerSwitchboardWidgetView(tiles: pgTiles, app: .pg27) { tile, label in
    let intentKind = (tile.isRunning || tile.isPaused) ? "focus-toggle" : tile.id
    Button(intent: TapIntent(app: "pg", kind: intentKind)) {
        label
    }
    .buttonStyle(.plain)
}
.containerBackground(for: .widget) {
    WidgetUIBackground(app: .pg27)
}
```

#### 4. Small Next Up Widget (`dp` or `pg`)

```swift
// Helper: convert minutes-after-midnight (`todo[i]["at"]` or `pg["next"]["from"]`) to today's Date
func todayDate(minutesAfterMidnight m: Int) -> Date {
    Calendar.current.startOfDay(for: .now).addingTimeInterval(TimeInterval(m * 60))
}

if let t = s["todo"].arr.first(where: { !$0["ok"].bool }) {
    let item = NextUpItemInput(
        id: t["k"].str ?? "",
        title: t["n"].str ?? "Next",
        symbolName: WidgetUISymbols.symbol(forKey: nil, emoji: t["i"].str, fallback: "circle.fill"),
        scheduledAt: t["at"].num.map { todayDate(minutesAfterMidnight: Int($0)) },
        plannedMinutes: t["e"].num.map { Int($0.rounded()) },
        app: .dayPulse
    )
    NextUpWidgetView(item: item) { nextItem, label in
        Button(intent: TapIntent(app: "dp", kind: "task", note: nextItem.id)) {
            label
        }
        .buttonStyle(.plain)
    }
    .containerBackground(for: .widget) {
        WidgetUIBackground(app: .dayPulse)
    }
}
```

#### 5. Lock Screen Action Widgets (`+ Water`, `Urge beaten`, `Shutdown`)

Wrap the circular or rectangular view in a single full-surface `Button(intent:)` inside `.accessoryCircular` or `.accessoryRectangular`:

```swift
// + Water
let waterBtn = s["btn"].arr.first { $0["k"].str == "water" }
let waterInput = WaterActionInput(
    consumedMl: Int(waterBtn?["cnt"].num ?? 0),
    goalMl: 3000,
    stepMl: Int(waterBtn?["step"].num ?? 250)
)
Button(intent: TapIntent(app: "dp", kind: "water")) {
    WaterAccessoryRectangularView(input: waterInput) // or WaterAccessoryCircularView
}
.buttonStyle(.plain)

// Urge beaten
let urgeBtn = s["btn"].arr.first { $0["k"].str == "urge_resisted" }
let urgeInput = UrgeBeatenActionInput(
    beatenToday: Int(urgeBtn?["cnt"].num ?? 0),
    lastBeatenAt: s["last"]["urge_resisted"].num.map { Date(ms: $0) }
)
Button(intent: TapIntent(app: "dp", kind: "urge_resisted")) {
    UrgeBeatenAccessoryRectangularView(input: urgeInput) // or UrgeBeatenAccessoryCircularView
}
.buttonStyle(.plain)

// Shutdown
let shutMins = s["shut"].num.map { Int($0) } // optional: forward w.shut & w.shutDone in js/native.js
let shutInput = ShutdownActionInput(
    targetTime: shutMins.map { todayDate(minutesAfterMidnight: $0) },
    targetLabel: shutMins.map { hm(Double($0)) } ?? "Night",
    isDoneTonight: s["shutDone"].bool
)
Button(intent: TapIntent(app: "dp", kind: "shutdown")) {
    ShutdownAccessoryRectangularView(input: shutInput) // or ShutdownAccessoryCircularView
}
.buttonStyle(.plain)
```

> **Note on `js/native.js`**: Today `nativeSnap()` in `js/native.js` sends `btn`, `floor`, `todo`, `run`, `study`, `sleep`, `next`, `lvl`, `alarms`, and `live`. `last` (`w.last`), `shut` (`w.shut`), and `shutDone` (`w.shutDone`) are already computed inside `widgetSnap()` in `js/coach.js` and can be forwarded in `nativeSnap()` whenever you wire the dedicated `OneHabit` and `Shutdown` widgets (every `WidgetUI` view handles `nil` gracefully until then).

#### 6. Dynamic Island & Lock Screen Timer (`ios/Widgets/LiveAndControls.swift`)

Map `LiveSlot` from `TimerAttributes.ContentState` to `LiveTimerSlotInput`:

```swift
func mapSlot(_ slot: LiveSlot?) -> LiveTimerSlotInput? {
    guard let x = slot else { return nil }
    let app: WidgetUIApp = x.app == "pg" ? .pg27 : .dayPulse
    return LiveTimerSlotInput(
        id: x.id,
        app: app,
        title: x.t,
        subtitle: x.sub,
        symbolName: WidgetUISymbols.symbol(forKey: x.kind.isEmpty ? x.id : x.kind, emoji: x.i, fallback: "timer"),
        accentHex: x.c,
        startedAt: x.a,
        isPaused: x.p,
        elapsedSeconds: x.el,
        targetMinutes: x.g,
        isAllowance: x.al,
        fixedEndDate: x.end,
        countdownEndDate: x.cd,
        countdownLabel: x.cdl,
        countValue: x.n,
        countTemplate: x.nl,
        rightCount: x.r,
        wrongCount: x.w,
        actions: x.b.enumerated().map { idx, b in
            LiveTimerActionInput(
                id: "\(x.id)-\(idx)-\(b.k)",
                label: b.l,
                symbolName: b.s,
                kind: b.k,
                note: b.n,
                effect: b.fx,
                isProminent: idx == 0
            )
        }
    )
}
```

Then inside `ActivityConfiguration(for: TimerAttributes.self)`:

```swift
ActivityConfiguration(for: TimerAttributes.self) { ctx in
    let dp = mapSlot(ctx.state.dp)
    let pg = mapSlot(ctx.state.pg)
    LiveTimerLockScreenView(dp: dp, pg: pg, isStale: ctx.isStale) { slot, action, label in
        Button(intent: TapIntent(app: slot.app == .pg27 ? "pg" : "dp", kind: action.kind, val: 1, note: action.note, fx: "\(slot.id)|\(action.effect)")) {
            label
        }
        .buttonStyle(.plain)
    }
    .activityBackgroundTint(Color.black.opacity(0.75))
    .activitySystemActionForegroundColor(.white)
    .widgetURL(URL(string: "doctorme://\(ctx.state.dp?.app ?? "pg")"))
} dynamicIsland: { ctx in
    let dp = mapSlot(ctx.state.dp)
    let pg = mapSlot(ctx.state.pg)
    let primary = dp ?? pg
    return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
            LiveTimerExpandedLeadingView(dp: dp, pg: pg, isStale: ctx.isStale)
        }
        DynamicIslandExpandedRegion(.trailing) {
            LiveTimerExpandedTrailingView(dp: dp, pg: pg, isStale: ctx.isStale)
        }
        DynamicIslandExpandedRegion(.center) {
            LiveTimerExpandedCenterView(dp: dp, pg: pg, isStale: ctx.isStale)
        }
        DynamicIslandExpandedRegion(.bottom) {
            LiveTimerExpandedBottomView(dp: dp, pg: pg, isStale: ctx.isStale) { slot, action, label in
                Button(intent: TapIntent(app: slot.app == .pg27 ? "pg" : "dp", kind: action.kind, val: 1, note: action.note, fx: "\(slot.id)|\(action.effect)")) {
                    label
                }
                .buttonStyle(.plain)
            }
        }
    } compactLeading: {
        LiveTimerCompactLeadingView(dp: dp, pg: pg, isStale: ctx.isStale)
    } compactTrailing: {
        LiveTimerCompactTrailingView(dp: dp, pg: pg, isStale: ctx.isStale)
    } minimal: {
        LiveTimerMinimalView(dp: dp, pg: pg, isStale: ctx.isStale)
    }
    .keylineTint(primary.map { WidgetUIPalette.accent(for: $0.app, hexOverride: $0.accentHex) } ?? WidgetUIPalette.dayPulse)
    .widgetURL(URL(string: "doctorme://\(ctx.state.dp?.app ?? "pg")"))
}
```
