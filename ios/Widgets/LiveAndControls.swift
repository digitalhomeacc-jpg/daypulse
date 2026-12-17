// The Lock Screen / Dynamic Island timer, and Controls (Control Center, the Lock Screen's bottom
// buttons, the Action button).
import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

// MARK: - Live Activity views (drawn by ios/WidgetUI/LiveActivityTimerViews.swift)

/// A card's data in the shape the WidgetUI views take. DayPulse teal, PG27 indigo, unless the timer
/// has its own colour; each timer keeps its own icon (an SF Symbol where one fits, else its emoji).
private func ui(_ x: LiveSlot?) -> LiveTimerSlotInput? {
    guard let x else { return nil }
    // The same symbol the Home Screen widgets draw for this emoji or timer; none found → its emoji.
    let g = glyphSymbol(x.i, key: x.kind.isEmpty ? (x.id == "dp" || x.id == "pg" ? nil : x.id) : x.kind)
    let sym = g == "smallcircle.filled.circle" ? "" : g
    return LiveTimerSlotInput(
        id: x.id, app: x.app == "pg" ? .pg27 : .dayPulse, title: x.t, subtitle: x.sub, symbolName: sym, emoji: x.i, accentHex: x.c,
        startedAt: x.a, isPaused: x.p, elapsedSeconds: x.el, targetMinutes: x.g, isAllowance: x.al, fixedEndDate: x.end,
        countdownEndDate: x.cd, countdownLabel: x.cdl, countValue: x.n, countTemplate: x.nl, rightCount: x.r, wrongCount: x.w,
        actions: x.b.enumerated().map { i, b in
            LiveTimerActionInput(id: "\(x.id)-\(i)-\(b.k)", label: b.l, symbolName: b.s, kind: b.k, note: b.n, effect: b.fx, isProminent: i == 0)
        })
}

/// Where a tap on the card opens: the routine's player, the gym session, PG27's focus, else Today.
private func liveURL(_ x: LiveSlot?) -> URL? {
    guard let x else { return URL(string: "doctorme://dp#today") }
    if x.app == "pg" { return URL(string: "doctorme://pg?open=focus") }
    switch x.id == "dp" ? x.kind : x.id {
    case "routine": return URL(string: "doctorme://dp#rt")
    case "gym": return URL(string: "doctorme://dp#s/gym")
    default: return URL(string: "doctorme://dp#today")
    }
}

/// The banner's backing: on iOS 26 a lighter tint, so the system's Liquid Glass shows through.
private var liveBackground: Color {
    if #available(iOS 26.0, *) { return Color.black.opacity(0.42) }
    return Color.black.opacity(0.72)
}

/// A card's button: the tap goes to the app it belongs to, and the card changes at once (fx).
@ViewBuilder
private func liveButton(_ slot: LiveTimerSlotInput, _ a: LiveTimerActionInput, _ label: LiveTimerActionButtonLabel, app: String) -> some View {
    Button(intent: TapIntent(app: app, kind: a.kind, val: 1, note: a.note, fx: "\(slot.id)|\(a.effect)")) { label }.buttonStyle(.plain)
}

struct TimerLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerAttributes.self) { ctx in
            let s = ctx.state
            LiveTimerLockScreenView(dp: ui(s.dp), pg: ui(s.pg), isStale: ctx.isStale) { slot, a, label in
                liveButton(slot, a, label, app: slot.app == .pg27 ? "pg" : "dp")
            }
            .activityBackgroundTint(liveBackground)
            .activitySystemActionForegroundColor(.white)
            .widgetURL(liveURL(s.dp ?? s.pg))
        } dynamicIsland: { ctx in
            let s = ctx.state, dp = ui(s.dp), pg = ui(s.pg), stale = ctx.isStale
            // DayPulse on the left, PG27 on the right.
            let lead = dp ?? pg
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { LiveTimerExpandedLeadingView(dp: dp, pg: pg, isStale: stale) }
                DynamicIslandExpandedRegion(.trailing) { LiveTimerExpandedTrailingView(dp: dp, pg: pg, isStale: stale) }
                DynamicIslandExpandedRegion(.center) { LiveTimerExpandedCenterView(dp: dp, pg: pg, isStale: stale) }
                DynamicIslandExpandedRegion(.bottom) {
                    LiveTimerExpandedBottomView(dp: dp, pg: pg, isStale: stale) { slot, a, label in
                        liveButton(slot, a, label, app: slot.app == .pg27 ? "pg" : "dp")
                    }
                }
            } compactLeading: {
                LiveTimerCompactLeadingView(dp: dp, pg: pg, isStale: stale)
            } compactTrailing: {
                LiveTimerCompactTrailingView(dp: dp, pg: pg, isStale: stale)
            } minimal: {
                LiveTimerMinimalView(dp: dp, pg: pg, isStale: stale)
            }
            .keylineTint(lead?.effectiveTint(isStale: stale) ?? WidgetUIPalette.dayPulse)
            .widgetURL(liveURL(s.dp ?? s.pg))
        }
    }
}

struct StudyValue: ControlValueProvider {
    var previewValue: Bool { false }
    func currentValue() async throws -> Bool {
        Store.snap("dp")["btn"].arr.first { $0["k"].str == "toggle:study" }?["on"].bool ?? false
    }
}

struct StudyControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.study", provider: StudyValue()) { on in
            ControlWidgetToggle("Study timer", isOn: on, action: StudyToggleIntent()) { isOn in
                Label(isOn ? "Studying" : "Study", systemImage: isOn ? "book.fill" : "book")
            }
        }
        .displayName("Study timer")
        .description("DayPulse's study timer, on or off.")
    }
}

struct FocusValue: ControlValueProvider {
    var previewValue: Bool { false }
    func currentValue() async throws -> Bool { Store.snap("pg")["focus"]["run"].bool }
}

struct FocusControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.focus", provider: FocusValue()) { on in
            ControlWidgetToggle("PG27 focus", isOn: on, action: FocusToggleIntent()) { isOn in
                Label(isOn ? "Focusing" : "Focus", systemImage: isOn ? "timer.circle.fill" : "timer")
            }
        }
        .displayName("PG27 focus")
        .description("Start a Q-bank session, or pause and resume the one going.")
    }
}

/// Quick log: one DayPulse button of your choice (water, a counter, a timer, a Floor item, the shutdown).
struct QuickLogConfig: ControlConfigurationIntent {
    static var title: LocalizedStringResource = "Quick log"
    @Parameter(title: "Button") var button: LogButton?
    init() {}
}

struct QuickLogState { let kind: String; let name: String; let symbol: String }

struct QuickLogValue: AppIntentControlValueProvider {
    func previewValue(configuration: QuickLogConfig) -> QuickLogState { state(configuration) }
    func currentValue(configuration: QuickLogConfig) async throws -> QuickLogState { state(configuration) }
    private func state(_ c: QuickLogConfig) -> QuickLogState {
        guard let b = c.button else { return QuickLogState(kind: "", name: "Choose a button", symbol: "plus.circle") }
        // The name as DayPulse shows it now (it may have been renamed since the Control was set up).
        let now = LogButton.all().first { $0.id == b.id }
        return QuickLogState(kind: b.id, name: now?.name ?? b.name, symbol: b.symbol)
    }
}

struct QuickLogControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        AppIntentControlConfiguration(kind: "dm.control.quick", provider: QuickLogValue()) { st in
            ControlWidgetButton(action: TapIntent(app: "dp", kind: st.kind, val: 1, note: "")) {
                Label(st.name, systemImage: st.symbol)
            }
        }
        .displayName("Quick log")
        .description("One DayPulse button: water, a counter, a timer, a Floor item or the shutdown.")
        .promptsForUserConfiguration()
    }
}

/// Start or stop what's due: one button for the Action button, Control Center or the Lock Screen.
struct NowState { let name: String; let running: Bool }

struct NowValue: ControlValueProvider {
    var previewValue: NowState { NowState(name: "Next to-do", running: false) }
    func currentValue() async throws -> NowState {
        let s = Store.snap("dp")
        if !s["pl"].isNil && s["lt"].isNil && s["pl"]["src"].str != "run" { return NowState(name: s["pl"]["n"].str ?? "Routine", running: true) }
        if !s["run"].isNil { return NowState(name: s["lt"]["n"].str ?? s["run"]["n"].str ?? "Timer", running: true) }
        return NowState(name: s["si"]["nx"]["n"].str ?? "", running: false)
    }
}

struct NowControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.now", provider: NowValue()) { st in
            ControlWidgetButton(action: NowIntent()) {
                if st.running {
                    Label("Stop \(st.name)", systemImage: "stop.circle.fill")
                } else if st.name.isEmpty {
                    Label("All done", systemImage: "checkmark.circle")
                } else {
                    Label("Start \(st.name)", systemImage: "play.circle.fill")
                }
            }
        }
        .displayName("Start or stop what's due")
        .description("Stops what's running, else starts the next to-do. Made for the Action button.")
    }
}

/// More Controls (a group holds at most ten).
struct MoreControls: WidgetBundle {
    var body: some Widget {
        NowControl()
    }
}

// A bundle's builder takes a limited number of entries, so they come in groups.
@main
struct DoctorMeWidgets: WidgetBundle {
    var body: some Widget {
        TimerLive()
        HomeWidgets().body
        ActionWidgets().body
        PlanWidgets().body
        BodyWidgets().body
        AllControls().body
        MoreControls().body
    }
}

/// The widgets: Today, Now, Log, Timers, Day, PG27, Habit and Next move (Home Screen), At a glance (Lock Screen).
struct HomeWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        NowWidget()
        LogWidget()
        TimersWidget()
        DayWidget()
        PGWidget()
        DMGlanceWidget()
        HabitWidget()
        MoveWidget()
    }
}

/// Routine and Timeline: the day step by step.
struct PlanWidgets: WidgetBundle {
    var body: some Widget {
        RoutineWidget()
        TimelineWidget()
    }
}

/// Gym, Fuel, Battery and the PG27 list.
struct BodyWidgets: WidgetBundle {
    var body: some Widget {
        GymWidget()
        FuelWidget()
        BatteryWidget()
        PGListWidget()
        ExamWidget()
    }
}

/// + Water, Urge beaten and Shutdown on the Lock Screen.
struct ActionWidgets: WidgetBundle {
    var body: some Widget {
        WaterLockWidget()
        UrgeLockWidget()
        ShutdownLockWidget()
    }
}

/// Control Center, the Lock Screen's buttons and the Action button.
struct AllControls: WidgetBundle {
    var body: some Widget {
        QuickLogControl()
        WaterControl()
        UrgeControl()
        ShutdownControl()
        SleepControl()
        DutyControl()
        FloorNextControl()
        StudyControl()
        FocusControl()
        RoutineNextControl()
    }
}
