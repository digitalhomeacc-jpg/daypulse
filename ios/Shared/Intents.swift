// What a tap on a widget, a Lock Screen timer or a Control does. Each is a LiveActivityIntent, so it
// runs in the app's own process (the app wakes in the background for a moment, without opening):
// it can start or stop the Lock Screen timer there. The tap is kept with its time, shown on the
// widget straight away, and the web app takes it in the next time it's open (or at once if it is).
import AppIntents
import WidgetKit
import Foundation

extension Notification.Name { static let dmTaps = Notification.Name("dm.taps") }

func recordTap(app: String, kind: String, val: Double, note: String, fx: String = "") async {
    if !kind.isEmpty {
        Store.addTap(app: app, kind: kind, val: val, note: note)
        Optimistic.apply(app: app, kind: kind, val: val, note: note)
    }
    if fx.isEmpty { Live.followWidget(app: app, kind: kind) } else { Live.applyFx(app: app, fx: fx) }
    await Live.sync()
    WidgetCenter.shared.reloadAllTimelines()
    if #available(iOS 18.0, *) { ControlCenter.shared.reloadAllControls() }
    await MainActor.run { NotificationCenter.default.post(name: .dmTaps, object: nil) }
    Taps.ping()
}

/// Tells the app a widget logged something, across processes (no App Group needed): if it's open, it
/// takes the tap in at once.
enum Taps {
    static let name = "io.github.digitalhomeacc.doctorme.taps" as CFString
    static func ping() {
        CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(name), nil, nil, true)
    }
}

/// A tap that doesn't start or stop a timer (a counter, water, a food, ticking something off): it runs
/// inside the widget itself, without waking the app, so the widget redraws at once.
struct QuickTapIntent: AppIntent {
    static var title: LocalizedStringResource = "Log in DoctorMe"
    static var isDiscoverable: Bool = false

    @Parameter(title: "App") var app: String
    @Parameter(title: "Kind") var kind: String
    @Parameter(title: "Value") var val: Double
    @Parameter(title: "Note") var note: String

    init() {}
    init(app: String = "dp", kind: String, val: Double = 1, note: String = "") {
        self.app = app; self.kind = kind; self.val = val; self.note = note
    }

    func perform() async throws -> some IntentResult {
        quickTap(app: app, kind: kind, val: val, note: note)
        return .result()
    }
}

/// Keeps the tap, redraws the widgets and tells the app: no Lock Screen timer involved.
func quickTap(app: String = "dp", kind: String, val: Double = 1, note: String = "") {
    if !kind.isEmpty {
        Store.addTap(app: app, kind: kind, val: val, note: note)
        Optimistic.apply(app: app, kind: kind, val: val, note: note)
    }
    WidgetCenter.shared.reloadAllTimelines()
    if #available(iOS 18.0, *) { ControlCenter.shared.reloadAllControls() }
    Taps.ping()
}

struct TapIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Log in DoctorMe"
    static var isDiscoverable: Bool = false

    @Parameter(title: "App") var app: String
    @Parameter(title: "Kind") var kind: String
    @Parameter(title: "Value") var val: Double
    @Parameter(title: "Note") var note: String
    @Parameter(title: "Change") var fx: String

    init() {}
    init(app: String, kind: String, val: Double = 1, note: String = "", fx: String = "") {
        self.app = app; self.kind = kind; self.val = val; self.note = note; self.fx = fx
    }

    func perform() async throws -> some IntentResult {
        await recordTap(app: app, kind: kind, val: val, note: note, fx: fx)
        return .result()
    }
}

/// The Floor: next Control and the Floor's round Lock Screen widget: ticks the first item not done yet.
struct FloorNextIntent: AppIntent {
    static var title: LocalizedStringResource = "Tick the next Floor item"
    static var isDiscoverable: Bool = false
    init() {}
    func perform() async throws -> some IntentResult {
        if let k = Store.snap("dp")["floor"].arr.first(where: { !$0["ok"].bool })?["k"].str {
            quickTap(kind: k)
        }
        return .result()
    }
}

/// Control Center / Lock Screen / Action button: DayPulse's study timer on or off.
struct StudyToggleIntent: SetValueIntent, LiveActivityIntent {
    static var title: LocalizedStringResource = "Study timer"
    static var isDiscoverable: Bool = false
    @Parameter(title: "On") var value: Bool
    init() {}
    func perform() async throws -> some IntentResult {
        let on = Store.snap("dp")["btn"].arr.first { $0["k"].str == "toggle:study" }?["on"].bool ?? false
        if on != value { await recordTap(app: "dp", kind: "toggle:study", val: 1, note: "") }
        return .result()
    }
}

/// Control: a PG27 focus session. On starts a Q-bank session (or resumes a paused one); off pauses it.
struct FocusToggleIntent: SetValueIntent, LiveActivityIntent {
    static var title: LocalizedStringResource = "PG27 focus"
    static var isDiscoverable: Bool = false
    @Parameter(title: "On") var value: Bool
    init() {}
    func perform() async throws -> some IntentResult {
        let f = Store.snap("pg")["focus"]
        if f.isNil { if value { await recordTap(app: "pg", kind: "focus:qbank", val: 1, note: "") } }
        else if f["run"].bool != value { await recordTap(app: "pg", kind: "focus-toggle", val: 1, note: "") }
        return .result()
    }
}
