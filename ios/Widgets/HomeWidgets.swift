// The four Home Screen widgets: One habit (small), Floor (medium), Timers (medium, DayPulse or PG27)
// and Next up (small, DayPulse or PG27). Drawn with the views in ios/WidgetUI; every button logs at
// once through TapIntent (the app keeps the tap and the widget redraws straight away). Names come
// from the snapshot, which only holds stealth names and never the private habit.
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

/// A DayPulse counter (a habit, water, urge beaten), for the One habit widget.
struct CounterEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Counter"
    static var defaultQuery = CounterQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static func all() -> [CounterEntity] {
        Store.snap("dp")["btn"].arr.filter { $0["ty"].str == "c" }.compactMap { b in
            b["k"].str.map { CounterEntity(id: $0, name: b["n"].str ?? $0) }
        }
    }
}

struct CounterQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [CounterEntity] {
        let all = CounterEntity.all()
        return identifiers.map { id in all.first { $0.id == id } ?? CounterEntity(id: id, name: id) }
    }
    func suggestedEntities() async throws -> [CounterEntity] { CounterEntity.all() }
    func defaultResult() async -> CounterEntity? { CounterEntity.all().first }
}

struct OneHabitConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "One habit"
    @Parameter(title: "Counter") var counter: CounterEntity?
    init() {}
}

struct AppPickConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "App"
    @Parameter(title: "App", default: .dayPulse) var app: WidgetApp
    init() {}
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

struct OneHabitProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: OneHabitConfig, in context: Context) async -> PickEntry { entry(c) }
    func timeline(for c: OneHabitConfig, in context: Context) async -> Timeline<PickEntry> {
        Timeline(entries: [entry(c)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: OneHabitConfig) -> PickEntry {
        let (s, ok, why) = readEntry("dp")
        return PickEntry(date: Date(), s: s, ok: ok, why: why, pick: c.counter?.id ?? "")
    }
}

struct AppPickProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: AppPickConfig, in context: Context) async -> PickEntry { entry(c) }
    func timeline(for c: AppPickConfig, in context: Context) async -> Timeline<PickEntry> {
        let e = entry(c)
        // Next up flips to "due now" at its time; otherwise the clocks tick by themselves.
        var next = Date().addingTimeInterval(15 * 60)
        if let due = NextUp.item(e.s, app: c.app)?.scheduledAt, due > Date(), due < next { next = due }
        return Timeline(entries: [e], policy: .after(next))
    }
    private func entry(_ c: AppPickConfig) -> PickEntry {
        let (s, ok, why) = readEntry(c.app.key)
        return PickEntry(date: Date(), s: s, ok: ok, why: why, app: c.app)
    }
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

// MARK: - One habit

struct OneHabitWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.habit", intent: OneHabitConfig.self, provider: OneHabitProvider()) { e in
            OneHabitEntryView(e: e)
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("One habit")
        .description("Today's count against your cap, time since the last one, and + to log. Medium adds the last 7 days.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

private struct OneHabitEntryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        dmGate(e) {
            let counters = e.s["btn"].arr.filter { $0["ty"].str == "c" }
            if family != .systemSmall, let b = counters.first(where: { $0["k"].str == e.pick }) ?? counters.first, let k = b["k"].str {
                HabitMoreView(b: b, k: k, date: e.date)
            } else if let b = counters.first(where: { $0["k"].str == e.pick }) ?? counters.first, let k = b["k"].str {
                let input = OneHabitInput(
                    id: k, name: b["n"].str ?? "Habit",
                    symbolName: WidgetUISymbols.symbol(forKey: k, emoji: b["i"].str, fallback: "plus.circle.fill"),
                    count: b["cnt"].num ?? 0, cap: b["cap"].num ?? 0, unit: b["u"].str ?? "", step: b["step"].num ?? 1,
                    lastLoggedAt: (b["la"].num ?? 0) > 0 ? Date(ms: b["la"].num!) : nil, accentHex: b["c"].str, app: .dayPulse)
                OneHabitWidgetView(habit: input, referenceDate: e.date) { label in
                    Button(intent: TapIntent(app: "dp", kind: k)) { label }.buttonStyle(.plain)
                }
            } else {
                Need(text: "Add a habit in DayPulse first")
            }
        }
    }
}

// MARK: - Floor

struct FloorWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.floor", provider: DPSnapProvider()) { e in
            FloorEntryView(e: e)
            .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
            .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Floor")
        .description("Today's Floor: tick each one off from the Home Screen. Small shows the next one; large the whole list.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular])
    }
}

private struct FloorEntryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        if family != .systemMedium {
            dmGate(e) { FloorMoreView(s: e.s) }
        } else {
            gate(e) {
                let items = e.s["floor"].arr.prefix(7).compactMap { f -> FloorChecklistItemInput? in
                    guard let k = f["k"].str else { return nil }
                    return FloorChecklistItemInput(id: k, title: f["n"].str ?? "", symbolName: WidgetUISymbols.symbol(forKey: k, emoji: f["i"].str, fallback: "checkmark.circle"), isDone: f["ok"].bool)
                }
                if items.isEmpty { Need(text: "No Floor items today") }
                else {
                    FloorChecklistWidgetView(items: Array(items)) { item, label in
                        Button(intent: TapIntent(app: "dp", kind: item.id)) { label }.buttonStyle(.plain).disabled(item.isDone)
                    }
                }
            }
        }
    }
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
                    accentHex: b["c"].str, isRunning: on, startedAt: on ? Date(ms: b["a"].num ?? 0) : nil)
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
        if app == .dayPulse { return TapIntent(app: "dp", kind: t.id) }
        // The session going pauses or resumes; another kind starts one.
        if t.isRunning || t.isPaused { return TapIntent(app: "pg", kind: "focus-toggle") }
        return TapIntent(app: "pg", kind: focus.isNil ? "focus:\(t.id)" : "focus-toggle")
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

// MARK: - Next up

enum NextUp {
    static func item(_ s: J, app: WidgetApp) -> NextUpItemInput? {
        if app == .dayPulse {
            guard let t = s["todo"].arr.first(where: { !$0["ok"].bool }), let k = t["k"].str else { return nil }
            return NextUpItemInput(id: k, title: t["n"].str ?? "Next",
                symbolName: WidgetUISymbols.symbol(forKey: nil, emoji: t["i"].str, fallback: "circle.dashed"),
                scheduledAt: todayAt(t["at"]), plannedMinutes: t["e"].num.map { Int($0.rounded()) }, app: .dayPulse)
        }
        let n = s["next"]
        guard !n.isNil else { return nil }
        let kind = n["kind"].str ?? "qbank"
        return NextUpItemInput(id: kind, title: n["n"].str ?? "Study", symbolName: WidgetUISymbols.symbol(forKey: kind, fallback: "book.fill"),
            scheduledAt: todayAt(n["from"]), plannedMinutes: n["min"].num.map { Int($0.rounded()) }, app: .pg27)
    }
}

struct NextUpWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.next", intent: AppPickConfig.self, provider: AppPickProvider()) { e in
            NextEntryView(e: e)
            .containerBackground(for: .widget) { WidgetUIBackground(app: e.app.ui) }
            .widgetURL(URL(string: "doctorme://\(e.app.key)"))
        }
        .configurationDisplayName("Next up")
        .description("What's next, a countdown to it, and Start. Medium shows the next three with Start and Done.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct NextEntryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        if family != .systemSmall && e.app == .dayPulse {
            dmGate(e) { NextMoreView(e: e) }
        } else {
            gate(e) {
                NextUpWidgetView(item: NextUp.item(e.s, app: e.app), app: e.app.ui,
                                 emptyTitle: "All caught up", emptySubtitle: e.app == .dayPulse ? "Nothing left on today's list" : "No study block next",
                                 referenceDate: e.date) { item, label in
                    if e.app == .dayPulse { Button(intent: TapIntent(app: "dp", kind: "task", note: item.id)) { label }.buttonStyle(.plain) }
                    else { Button(intent: TapIntent(app: "pg", kind: "focus:\(item.id)")) { label }.buttonStyle(.plain) }
                }
            }
        }
    }
}
