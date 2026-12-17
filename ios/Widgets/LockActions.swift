// Three one-tap actions on the Lock Screen (circular and rectangular widgets) and in Control Center
// (and the Lock Screen's bottom buttons and the Action button): + water, Urge beaten, Shutdown.
// A tap logs at once; the count on the widget moves straight away. Urge beaten always names its habit:
// the one picked in Edit Widget, else the one DayPulse thinks it is now (its risky hour, your last slip).
import SwiftUI
import WidgetKit
import AppIntents

enum LockAction: String {
    case water, urge, shutdown

    var kind: String {
        switch self {
        case .water: return "water"
        case .urge: return "urge_resisted"
        case .shutdown: return "shutdown"
        }
    }

    static func water(_ s: J) -> WaterActionInput {
        let b = s["btn"].arr.first { $0["k"].str == "water" }
        let goal = b?["goal"].int ?? 0
        return WaterActionInput(consumedMl: b?["cnt"].int ?? 0, goalMl: goal > 0 ? goal : 3000, stepMl: max(1, b?["step"].int ?? 250))
    }

    /// The habit an urge button is for: the one picked, else DayPulse's guess for now, else the first.
    static func urgeHabit(_ s: J, _ pick: String) -> J? {
        let hab = s["hab"].arr
        return hab.first { $0["id"].str == pick && !pick.isEmpty } ?? hab.first { $0["id"].str == s["ug"].str } ?? hab.first
    }
    static func urgeKind(_ s: J, _ pick: String) -> String {
        urgeHabit(s, pick)?["id"].str.map { "urge_resisted:\($0)" } ?? "urge_resisted"
    }
    static func urge(_ s: J, _ pick: String) -> UrgeBeatenActionInput {
        let h = urgeHabit(s, pick), k = urgeKind(s, pick)
        let b = s["btn"].arr.first { $0["k"].str == k }
        let la = b?["la"].num ?? 0
        return UrgeBeatenActionInput(beatenToday: b?["cnt"].int ?? 0, lastBeatenAt: la > 0 ? Date(ms: la) : nil,
                                     label: h.map { "Urge · \($0["n"].str ?? "")" } ?? "Urge beaten", badge: h?["i"].str)
    }

    /// Tonight's shutdown time: a time after midnight belongs to the coming night.
    static func shutdown(_ s: J, now: Date = Date()) -> ShutdownActionInput {
        let sh = s["shut"], done = sh["done"].bool
        guard let t = sh["t"].num else {
            return ShutdownActionInput(targetTime: nil, targetLabel: "Night", isDoneTonight: done)
        }
        var at = Calendar.current.startOfDay(for: now).addingTimeInterval(t * 60)
        let hour = Calendar.current.component(.hour, from: now)
        if t < 12 * 60 && hour >= 12 { at = at.addingTimeInterval(24 * 3600) }
        return ShutdownActionInput(targetTime: at, targetLabel: hm(t), isDoneTonight: done,
                                   onTimeNights: sh["n"].int > 0 ? sh["ok"].int : nil, trackedNights: sh["n"].int > 0 ? sh["n"].int : nil)
    }
}

private struct LockActionView: View {
    @Environment(\.widgetFamily) private var family
    let action: LockAction
    let e: PickEntry

    var body: some View {
        if !e.ok || e.s.isNil {
            Image(systemName: "iphone.slash").widgetAccentable()
        } else if action == .shutdown {
            Button(intent: TapIntent(app: "dp", kind: action.kind)) { face }.buttonStyle(.plain)
        } else {
            Button(intent: QuickTapIntent(kind: action == .urge ? LockAction.urgeKind(e.s, e.pick) : action.kind)) { face }.buttonStyle(.plain)
        }
    }

    @ViewBuilder private var face: some View {
        let round = family == .accessoryCircular
        switch action {
        case .water:
            if round { WaterAccessoryCircularView(input: LockAction.water(e.s)) } else { WaterAccessoryRectangularView(input: LockAction.water(e.s)) }
        case .urge:
            if round { UrgeBeatenAccessoryCircularView(input: LockAction.urge(e.s, e.pick)) } else { UrgeBeatenAccessoryRectangularView(input: LockAction.urge(e.s, e.pick), referenceDate: e.date) }
        case .shutdown:
            if round { ShutdownAccessoryCircularView(input: LockAction.shutdown(e.s, now: e.date)) } else { ShutdownAccessoryRectangularView(input: LockAction.shutdown(e.s, now: e.date), referenceDate: e.date) }
        }
    }
}

private struct ShutdownProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        let now = Date(), first = entry(now)
        var list = [first]
        let sh = LockAction.shutdown(first.s, now: now)
        if !sh.isDoneTonight, let target = sh.targetTime, target > now, target < now.addingTimeInterval(24 * 3600) {
            list.append(entry(target))
        }
        completion(Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60))))
    }
    private func entry(_ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        return PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
    }
}

private func lockWidget(_ a: LockAction, name: String, about: String) -> some WidgetConfiguration {
    StaticConfiguration(kind: "dm.lock.\(a.rawValue)", provider: DPSnapProvider()) { e in
        LockActionView(action: a, e: e)
            .containerBackground(for: .widget) { Color.clear }
            .widgetURL(URL(string: a == .water ? "doctorme://dp#s/water" : "doctorme://dp#today"))
    }
    .configurationDisplayName(name)
    .description(about)
    .supportedFamilies([.accessoryCircular, .accessoryRectangular])
}

struct WaterLockWidget: Widget {
    var body: some WidgetConfiguration { lockWidget(.water, name: "+ Water", about: "Water today against your goal. Tap to add a glass.") }
}
struct UrgeLockWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.lock.urge", intent: UrgeConfig.self, provider: UrgeProvider()) { e in
            LockActionView(action: .urge, e: e)
                .containerBackground(for: .widget) { Color.clear }
                .widgetURL(habitURL(LockAction.urgeHabit(e.s, e.pick)?["id"].str))
        }
        .configurationDisplayName("Urge beaten")
        .description("Urges beaten today for one habit, named on the widget. Tap when you've ridden one out. Edit Widget picks the habit.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular])
    }
}
struct ShutdownLockWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.lock.shutdown", provider: ShutdownProvider()) { e in
            LockActionView(action: .shutdown, e: e)
                .containerBackground(for: .widget) { Color.clear }
                .widgetURL(URL(string: "doctorme://dp#today"))
        }
        .configurationDisplayName("Shutdown")
        .description("Tonight's shutdown. Tap to log it and start Sleep.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - Controls

struct WaterControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.water") {
            ControlWidgetButton(action: QuickTapIntent(kind: "water")) { Label("+ Water", systemImage: "drop.fill") }
        }
        .displayName("+ Water")
        .description("Adds a glass of water in DayPulse.")
    }
}

struct UrgeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        AppIntentControlConfiguration(kind: "dm.control.urge", provider: UrgeValue()) { st in
            ControlWidgetButton(action: QuickTapIntent(kind: st.kind)) { Label(st.name, systemImage: "checkmark.shield.fill") }
        }
        .displayName("Urge beaten")
        .description("Logs an urge you rode out, for the habit you pick.")
        .promptsForUserConfiguration()
    }
}

struct ShutdownControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.shutdown") {
            ControlWidgetButton(action: TapIntent(app: "dp", kind: "shutdown")) { Label("Shutdown", systemImage: "moon.zzz.fill") }
        }
        .displayName("Shutdown")
        .description("Logs your shutdown and starts Sleep.")
    }
}
