// The Timers widget (DayPulse or PG27, and which timers) and what the widgets share: the entry, the
// snapshot reader, the "open DoctorMe once" gate and today's times. Names come from the snapshot, which
// only holds stealth names and never the private habit.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - Choosing what a widget shows

enum WidgetApp: String, AppEnum {
    case dayPulse, pg27
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "App"
    static var caseDisplayRepresentations: [WidgetApp: DisplayRepresentation] = [.dayPulse: "DayPulse", .pg27: "PG27"]
    var ui: WidgetUIApp { self == .pg27 ? .pg27 : .dayPulse }
    var key: String { self == .pg27 ? "pg" : "dp" }
}

// MARK: - Timelines

struct PickEntry: TimelineEntry {
    let date: Date
    let s: J
    let ok: Bool
    var why = ""
    var pick = ""
    var app: WidgetApp = .dayPulse
    /// The timers chosen in Edit Widget (Timers), in their order; empty means the first ones.
    var picks: [String] = []
}

private func readEntry(_ app: String) -> (J, Bool, String) {
    Box.hello()
    let ok = DM.shared
    return (Store.snap(app), ok, ok ? "" : DM.diagnosis)
}

struct DPSnapProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        completion(Timeline(entries: [entry()], policy: .after(Date().addingTimeInterval(15 * 60))))
    }
    private func entry() -> PickEntry {
        let (s, ok, why) = readEntry("dp")
        return PickEntry(date: Date(), s: s, ok: ok, why: why)
    }
}

/// Shown instead of a widget's content when there's nothing to draw yet.
@ViewBuilder
func gate<V: View>(_ e: PickEntry, @ViewBuilder _ content: () -> V) -> some View {
    if !e.ok { Need(text: "Not connected to the app", why: e.why) }
    else if e.s.isNil { Need(text: "Open DoctorMe once") }
    else { content() }
}

/// Minutes after midnight (a number, or text like "6:30p") as today's date.
func todayAt(_ v: J) -> Date? {
    var m: Double?
    if let n = v.v as? NSNumber { m = n.doubleValue }
    else if let s = v.str?.lowercased().trimmingCharacters(in: .whitespaces), !s.isEmpty {
        let pm = s.hasSuffix("p") || s.hasSuffix("pm"), am = s.hasSuffix("a") || s.hasSuffix("am")
        let parts = s.trimmingCharacters(in: CharacterSet.letters.union(.whitespaces)).split(separator: ":").compactMap { Double($0) }
        if let h = parts.first {
            var hh = h.truncatingRemainder(dividingBy: 12)
            if pm { hh += 12 } else if !am { hh = h }
            m = hh * 60 + (parts.count > 1 ? parts[1] : 0)
        }
    }
    guard let x = m, x >= 0 else { return nil }
    return Calendar.current.startOfDay(for: Date()).addingTimeInterval(x * 60)
}

// MARK: - Timers (switchboard)

enum Switchboard {
    static func tiles(_ s: J, app: WidgetApp, picks: [String] = [], limit: Int = 4) -> [TimerSwitchboardTileInput] {
        if app == .dayPulse {
            let all = s["btn"].arr.filter { $0["ty"].str == "t" }
            // The ones chosen in Edit Widget, in that order; otherwise the first ones.
            let chosen = picks.compactMap { p in all.first { $0["k"].str == p } }
            return (chosen.isEmpty ? all : chosen).prefix(limit).compactMap { b in
                guard let k = b["k"].str else { return nil }
                let on = b["on"].bool
                return TimerSwitchboardTileInput(id: k, name: b["n"].str ?? "Timer",
                    symbolName: WidgetUISymbols.symbol(forKey: k, emoji: b["i"].str, fallback: "timer"), app: .dayPulse,
                    accentHex: b["c"].str, isRunning: on, startedAt: on ? Date(ms: b["a"].num ?? 0) : nil,
                    elapsedSeconds: on ? 0 : (b["td"].num ?? 0),
                    endsAt: on ? b["end"].num.flatMap { $0 > 0 ? Date(ms: $0) : nil } : nil)
            }
        }
        let f = s["focus"], active = f.isNil ? nil : f["kind"].str
        return PG.kinds.map { k in
            let mine = active == k.0, run = mine && f["run"].bool
            return TimerSwitchboardTileInput(id: k.0, name: k.1, symbolName: k.2, app: .pg27, isRunning: run, isPaused: mine && !run,
                startedAt: run ? Date(ms: f["a"].num ?? 0) : nil, elapsedSeconds: mine && !run ? (f["el"].num ?? 0) : 0)
        }
    }
    static func intent(_ t: TimerSwitchboardTileInput, app: WidgetApp, focus: J) -> TapIntent {
        // What the tile showed decides it: start when it was off, stop when it was on (a late tap never flips it back).
        if app == .dayPulse { return TapIntent(app: "dp", kind: (t.isRunning ? "stop:" : "start:") + t.id.dropFirst(7)) }
        // The session's own tile pauses or resumes it; another mode switches to that mode.
        if t.isRunning || t.isPaused { return TapIntent(app: "pg", kind: "focus-toggle") }
        return TapIntent(app: "pg", kind: "focus:\(t.id)")
    }
}

struct TimersWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.timers", intent: TimersConfig.self, provider: TimersProvider()) { e in
            TimersEntryView(e: e)
            .containerBackground(for: .widget) { WidgetUIBackground(app: e.app.ui) }
            .widgetURL(URL(string: "doctorme://\(e.app.key)"))
        }
        .configurationDisplayName("Timers")
        .description("Your timers, each started or stopped with a tap. Edit Widget picks DayPulse or PG27, and which timers.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct TimersEntryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
            gate(e) {
                let tiles = Switchboard.tiles(e.s, app: e.app, picks: e.picks, limit: family == .systemLarge ? 8 : 4)
                if tiles.isEmpty { Need(text: "No timers yet") }
                else if family != .systemMedium { TimersMoreView(e: e, tiles: tiles) }
                else {
                    TimerSwitchboardWidgetView(tiles: tiles, app: e.app.ui, referenceDate: e.date) { t, label in
                        Button(intent: Switchboard.intent(t, app: e.app, focus: e.s["focus"])) { label }.buttonStyle(.plain)
                    }
                }
            }
    }
}
