// The rest of DoctorMe's widgets: Water, Day score, Food, Study week, Doctor mode, To-do list, Duty,
// Battery check-in, Beat an urge and At a glance (Lock Screen), plus the extra sizes of One habit,
// Floor, Timers and Next up. Everything reads the snapshot the app keeps (stealth names only, never
// the private habit) and every button logs at once through TapIntent.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - Small parts

let dmTeal = Color(hex: "#4cc9c0")

/// A progress ring (the inner part takes the tint in Tinted and Clear styles).
struct DMRing: View {
    let progress: Double
    var color: Color = dmTeal
    var width: CGFloat = 8
    var body: some View {
        ZStack {
            Circle().stroke(color.opacity(0.2), lineWidth: width)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, progress)))
                .stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .widgetAccentable()
        }
    }
}

/// The small caps line at the top of a widget.
struct DMKicker: View {
    let text: String
    var color: Color = .secondary
    var body: some View {
        Text(text.uppercased()).font(.system(size: 11, weight: .bold)).tracking(0.5).foregroundStyle(color).lineLimit(1)
    }
}

/// A big rolling number.
struct DMBig: View {
    let text: String
    var size: CGFloat = 32
    var body: some View {
        Text(text).font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit()
            .contentTransition(.numericText()).minimumScaleFactor(0.5).lineLimit(1)
    }
}

/// Seven bars (oldest first, nil = a day still to come), the last one brightest.
struct DMBars: View {
    let values: [Double?]
    var color: Color = dmTeal
    var height: CGFloat = 44
    var labels: [String] = []
    var body: some View {
        let top = max(1, values.compactMap { $0 }.max() ?? 1)
        HStack(alignment: .bottom, spacing: 5) {
            ForEach(values.indices, id: \.self) { i in
                VStack(spacing: 3) {
                    RoundedRectangle(cornerRadius: 3)
                        .fill(values[i] == nil ? color.opacity(0.12) : color.opacity(i == values.count - 1 ? 1 : 0.55))
                        .frame(height: max(4, CGFloat((values[i] ?? 0) / top) * height))
                        .widgetAccentable()
                    if i < labels.count { Text(labels[i]).font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary) }
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: height + (labels.isEmpty ? 0 : 14), alignment: .bottom)
    }
}

/// A full-width tappable chip.
struct DMChip: View {
    let text: String
    var symbol: String = ""
    var color: Color = dmTeal
    var on = false
    var body: some View {
        HStack(spacing: 5) {
            if !symbol.isEmpty { Image(systemName: symbol).font(.system(size: 12, weight: .bold)) }
            Text(text).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 7)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(color.opacity(on ? 0.45 : 0.2)))
        .foregroundStyle(.primary)
    }
}

enum DMSnap {
    static func counter(_ s: J, _ k: String) -> J? { s["btn"].arr.first { $0["k"].str == k } }
    static func timers(_ s: J) -> [J] { s["btn"].arr.filter { $0["ty"].str == "t" } }
    /// A counter's count as it reads best: 1.5 L, 45m, or 3.
    static func count(_ b: J) -> String {
        let c = b["cnt"].num ?? 0
        switch b["u"].str ?? "" {
        case "ml": return WidgetUIFormat.waterCompact(Int(c))
        case "min": return dur(c)
        default: return String(Int(c))
        }
    }
    static let days = ["M", "T", "W", "T", "F", "S", "S"]
    /// The last seven days' first letters, ending today.
    static func lastSeven() -> [String] {
        let cal = Calendar.current, letters = ["S", "M", "T", "W", "T", "F", "S"]
        return (0..<7).map { i in letters[cal.component(.weekday, from: cal.date(byAdding: .day, value: i - 6, to: Date()) ?? Date()) - 1] }
    }
    static func tick(_ ok: Bool) -> String { ok ? "checkmark.circle.fill" : "circle" }
}

/// What every widget here shows before the app has sent anything.
@ViewBuilder
func dmGate<V: View>(_ e: PickEntry, @ViewBuilder _ content: () -> V) -> some View {
    if !e.ok || e.s.isNil { Image(systemName: "iphone.and.arrow.forward").font(.title3).foregroundStyle(.secondary) }
    else { content() }
}

private func dpBackground() -> some View { WidgetUIBackground(app: .dayPulse) }

// MARK: - One habit: the medium and Lock Screen sizes

struct HabitMoreView: View {
    @Environment(\.widgetFamily) private var family
    let b: J
    let k: String
    let date: Date

    var body: some View {
        let color = Color(hex: b["c"].str ?? "#4cc9c0"), cap = b["cap"].num ?? 0, cnt = b["cnt"].num ?? 0
        let la = b["la"].num ?? 0, name = b["n"].str ?? "Habit"
        let symbol = WidgetUISymbols.symbol(forKey: k, emoji: b["i"].str, fallback: "plus.circle.fill")
        switch family {
        case .accessoryCircular:
            Button(intent: TapIntent(app: "dp", kind: k)) {
                if cap > 0 {
                    Gauge(value: min(cnt, cap), in: 0...cap) { Image(systemName: symbol) } currentValueLabel: { Text(DMSnap.count(b)) }
                        .gaugeStyle(.accessoryCircularCapacity)
                } else {
                    ZStack {
                        AccessoryWidgetBackground()
                        VStack(spacing: 0) { Image(systemName: symbol).font(.system(size: 13)); Text(DMSnap.count(b)).font(.system(size: 16, weight: .bold)).minimumScaleFactor(0.5) }
                    }
                }
            }
            .buttonStyle(.plain)
        case .accessoryRectangular:
            Button(intent: TapIntent(app: "dp", kind: k)) {
                VStack(alignment: .leading, spacing: 1) {
                    Label(name, systemImage: symbol).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    Text(cap > 0 ? "\(DMSnap.count(b)) of \(Int(cap)) today" : "\(DMSnap.count(b)) today").font(.system(size: 15, weight: .bold)).widgetAccentable()
                    if la > 0 { Text(Date(ms: la), style: .relative).font(.system(size: 11)).foregroundStyle(.secondary) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
        default:
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Label(name, systemImage: symbol).font(.system(size: 14, weight: .semibold)).foregroundStyle(color).lineLimit(1)
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        DMBig(text: DMSnap.count(b), size: 34)
                        if cap > 0 { Text("/ \(Int(cap))").font(.system(size: 15, weight: .semibold)).foregroundStyle(.secondary) }
                    }
                    if la > 0 { (Text("last ") + Text(Date(ms: la), style: .relative) + Text(" ago")).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
                    Spacer(minLength: 0)
                    Button(intent: TapIntent(app: "dp", kind: k)) { DMChip(text: "+ Log", color: color) }.buttonStyle(.plain)
                }
                VStack(alignment: .leading, spacing: 4) {
                    DMKicker(text: "Last 7 days")
                    DMBars(values: b["h7"].arr.map { $0.num }, color: color, height: 62, labels: DMSnap.lastSeven())
                }
            }
        }
    }
}

// MARK: - Floor: small, large and Lock Screen

struct FloorMoreView: View {
    @Environment(\.widgetFamily) private var family
    let s: J

    var body: some View {
        let items = s["floor"].arr
        let done = items.filter { $0["ok"].bool }.count, total = max(1, items.count)
        let next = items.first { !$0["ok"].bool }
        switch family {
        case .accessoryCircular:
            Button(intent: FloorNextIntent()) {
                Gauge(value: Double(done), in: 0...Double(total)) { Image(systemName: "checklist") } currentValueLabel: { Text("\(done)") }
                    .gaugeStyle(.accessoryCircularCapacity)
            }
            .buttonStyle(.plain)
        case .systemLarge:
            VStack(alignment: .leading, spacing: 6) {
                HStack { DMKicker(text: "The Floor", color: dmTeal); Spacer(); Text("\(done)/\(items.count)").font(.system(size: 13, weight: .bold)).monospacedDigit() }
                ForEach(Array(items.prefix(9).enumerated()), id: \.offset) { _, f in
                    let ok = f["ok"].bool, k = f["k"].str ?? ""
                    Button(intent: TapIntent(app: "dp", kind: k)) {
                        HStack(spacing: 10) {
                            Image(systemName: DMSnap.tick(ok)).font(.system(size: 19)).foregroundStyle(ok ? dmTeal : .secondary).widgetAccentable()
                            Text(f["i"].str ?? "").font(.system(size: 15))
                            Text(f["n"].str ?? "").font(.system(size: 14, weight: .medium)).strikethrough(ok).foregroundStyle(ok ? .secondary : .primary).lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 3)
                    }
                    .buttonStyle(.plain).disabled(ok)
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    ZStack {
                        DMRing(progress: Double(done) / Double(total), width: 7)
                        Text("\(done)/\(items.count)").font(.system(size: 13, weight: .bold)).monospacedDigit()
                    }
                    .frame(width: 52, height: 52)
                    Spacer()
                    DMKicker(text: "Floor", color: dmTeal)
                }
                Spacer(minLength: 0)
                if let n = next, let k = n["k"].str {
                    Text("Next").font(.system(size: 11)).foregroundStyle(.secondary)
                    Button(intent: TapIntent(app: "dp", kind: k)) {
                        HStack(spacing: 6) {
                            Image(systemName: "circle").font(.system(size: 15))
                            Text(n["n"].str ?? "").font(.system(size: 13, weight: .semibold)).lineLimit(2)
                        }
                    }
                    .buttonStyle(.plain)
                } else {
                    Label("All done", systemImage: "checkmark.seal.fill").font(.system(size: 14, weight: .semibold)).foregroundStyle(dmTeal)
                }
            }
        }
    }
}

// MARK: - Timers: small and large (and which timers, item 18)

struct DMTimerTile: View {
    let t: TimerSwitchboardTileInput
    let date: Date
    var big = false
    var body: some View {
        let color = Color(hex: t.accentHex ?? "#4cc9c0")
        VStack(spacing: big ? 8 : 4) {
            Image(systemName: t.symbolName).font(.system(size: big ? 30 : 18, weight: .semibold)).foregroundStyle(color).widgetAccentable()
            Text(t.name).font(.system(size: big ? 15 : 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
            if t.isRunning, let a = t.startedAt {
                upTimer(a).font(.system(size: big ? 22 : 13, weight: .bold, design: .rounded)).monospacedDigit().multilineTextAlignment(.center)
            } else {
                Text(t.isPaused ? "Paused" : "Start").font(.system(size: big ? 13 : 11)).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(color.opacity(t.isRunning ? 0.35 : 0.13)))
    }
}

struct TimersMoreView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    let tiles: [TimerSwitchboardTileInput]

    var body: some View {
        if family == .systemSmall {
            let t = tiles.first { $0.isRunning || $0.isPaused } ?? tiles[0]
            Button(intent: Switchboard.intent(t, app: e.app, focus: e.s["focus"])) { DMTimerTile(t: t, date: e.date, big: true) }.buttonStyle(.plain)
        } else {
            let rows = stride(from: 0, to: min(tiles.count, 8), by: 2).map { Array(tiles[$0..<min($0 + 2, tiles.count)]) }
            Grid(horizontalSpacing: 8, verticalSpacing: 8) {
                ForEach(rows.indices, id: \.self) { r in
                    GridRow {
                        ForEach(rows[r], id: \.id) { t in
                            Button(intent: Switchboard.intent(t, app: e.app, focus: e.s["focus"])) { DMTimerTile(t: t, date: e.date) }.buttonStyle(.plain)
                        }
                    }
                }
            }
        }
    }
}

/// A DayPulse timer, to choose which ones the Timers widget shows.
struct TimerEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Timer"
    static var defaultQuery = TimerQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static func all() -> [TimerEntity] {
        DMSnap.timers(Store.snap("dp")).compactMap { b in b["k"].str.map { TimerEntity(id: $0, name: b["n"].str ?? $0) } }
    }
}

struct TimerQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [TimerEntity] {
        let all = TimerEntity.all()
        return identifiers.map { id in all.first { $0.id == id } ?? TimerEntity(id: id, name: id) }
    }
    func suggestedEntities() async throws -> [TimerEntity] { TimerEntity.all() }
}

struct TimersConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Timers"
    @Parameter(title: "App", default: .dayPulse) var app: WidgetApp
    @Parameter(title: "Timers (DayPulse)") var timers: [TimerEntity]?
    init() {}
}

struct TimersProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: TimersConfig, in context: Context) async -> PickEntry { entry(c) }
    func timeline(for c: TimersConfig, in context: Context) async -> Timeline<PickEntry> {
        Timeline(entries: [entry(c)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: TimersConfig) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        var e = PickEntry(date: Date(), s: Store.snap(c.app.key), ok: ok, why: ok ? "" : DM.diagnosis, app: c.app)
        e.picks = (c.timers ?? []).map(\.id)
        return e
    }
}

// MARK: - Next up: medium (the next three) and Lock Screen

struct NextMoreView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        let open = e.s["todo"].arr.filter { !$0["ok"].bool }
        if family == .accessoryRectangular {
            if let t = open.first {
                VStack(alignment: .leading, spacing: 1) {
                    Label("Next up", systemImage: "arrow.forward.circle.fill").font(.system(size: 12, weight: .semibold)).widgetAccentable()
                    Text(t["n"].str ?? "").font(.system(size: 15, weight: .bold)).lineLimit(1)
                    if let at = todayAt(t["at"]) { Text(at, style: .time).font(.system(size: 12)).foregroundStyle(.secondary) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                Label("All caught up", systemImage: "checkmark.circle").font(.system(size: 14, weight: .semibold))
            }
        } else {
            VStack(alignment: .leading, spacing: 6) {
                HStack { DMKicker(text: "Next up", color: dmTeal); Spacer(); Text("\(open.count) left").font(.system(size: 11)).foregroundStyle(.secondary) }
                if open.isEmpty {
                    Spacer(); Label("All caught up", systemImage: "checkmark.seal.fill").font(.system(size: 15, weight: .semibold)).foregroundStyle(dmTeal); Spacer()
                }
                ForEach(Array(open.prefix(3).enumerated()), id: \.offset) { _, t in
                    let k = t["k"].str ?? ""
                    HStack(spacing: 8) {
                        Text(t["i"].str ?? "•").font(.system(size: 15))
                        VStack(alignment: .leading, spacing: 0) {
                            Text(t["n"].str ?? "").font(.system(size: 13, weight: .semibold)).lineLimit(1)
                            if let at = todayAt(t["at"]) { Text(at, style: .time).font(.system(size: 10)).foregroundStyle(.secondary) }
                        }
                        Spacer(minLength: 0)
                        Button(intent: TapIntent(app: "dp", kind: "task", note: k)) { Image(systemName: "play.fill").font(.system(size: 12)).frame(width: 30, height: 26).background(Capsule().fill(dmTeal.opacity(0.25))) }.buttonStyle(.plain)
                        Button(intent: TapIntent(app: "dp", kind: "task_done", note: k)) { Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).frame(width: 30, height: 26).background(Capsule().fill(Color.green.opacity(0.25))) }.buttonStyle(.plain)
                    }
                }
                Spacer(minLength: 0)
            }
        }
    }
}

// MARK: - Water

struct DMWaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.water", provider: DPSnapProvider()) { e in
            dmGate(e) {
                let b = DMSnap.counter(e.s, "water"), ml = b?["cnt"].num ?? 0, goal = max(250, b?["goal"].num ?? 3000), step = Int(b?["step"].num ?? 250)
                VStack(spacing: 8) {
                    ZStack {
                        DMRing(progress: ml / goal, color: WidgetUIPalette.water, width: 8)
                        VStack(spacing: 0) {
                            Image(systemName: "drop.fill").font(.system(size: 13)).foregroundStyle(WidgetUIPalette.water)
                            DMBig(text: WidgetUIFormat.waterCompact(Int(ml)), size: 19)
                            Text("of \(WidgetUIFormat.waterCompact(Int(goal)))").font(.system(size: 9)).foregroundStyle(.secondary)
                        }
                    }
                    .frame(maxHeight: .infinity)
                    HStack(spacing: 6) {
                        Button(intent: TapIntent(app: "dp", kind: "water")) { DMChip(text: "+\(step)", color: WidgetUIPalette.water) }.buttonStyle(.plain)
                        Button(intent: TapIntent(app: "dp", kind: "water", val: 500)) { DMChip(text: "+500", color: WidgetUIPalette.water) }.buttonStyle(.plain)
                    }
                }
            }
            .containerBackground(for: .widget) { dpBackground() }
            .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Water")
        .description("Water today against your goal, with + a glass and + 500 ml.")
        .supportedFamilies([.systemSmall])
    }
}

// MARK: - Day score

struct DMScoreView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let sc = e.s["score"].num, dw = e.s["dw"]["s"].num
        switch family {
        case .accessoryCircular:
            Gauge(value: sc ?? 0, in: 0...100) { Text("Day") } currentValueLabel: { Text(sc.map { "\(Int($0))" } ?? "–") }
                .gaugeStyle(.accessoryCircular).widgetAccentable()
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    DMKicker(text: "Today", color: dmTeal)
                    Spacer()
                    Text(e.s["lvl"].str ?? "").font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1)
                }
                ZStack {
                    DMRing(progress: (sc ?? 0) / 100, width: 10)
                    VStack(spacing: 0) {
                        DMBig(text: sc.map { "\(Int($0))" } ?? "–", size: 28)
                        Text("day score").font(.system(size: 9)).foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                Text(dw.map { "Week \(Int($0))%" } ?? "Week: starts filling in").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary).frame(maxWidth: .infinity)
            }
        }
    }
}

struct DMScoreWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.score", provider: DPSnapProvider()) { e in
            dmGate(e) { DMScoreView(e: e) }
                .containerBackground(for: .widget) { dpBackground() }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Day score")
        .description("Today's score as a ring that fills, and this week's Doctor mode.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: - Food

struct DMFoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.food", provider: DPSnapProvider()) { e in
            dmGate(e) { DMFoodView(e: e) }
                .containerBackground(for: .widget) { dpBackground() }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Food")
        .description("Protein today against your goal, and your foods to log with a tap.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct DMFoodView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let f = e.s["fuel"], p = f["p"].num ?? 0, pg = max(1, f["pg"].num ?? 140)
        let foods = Array(e.s["food"].arr.prefix(family == .systemSmall ? 2 : 4))
        let green = WidgetUIPalette.positive
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                DMKicker(text: "Fuel", color: green)
                Spacer()
                Text("\(Int(p)) / \(Int(pg)) g").font(.system(size: 13, weight: .bold)).monospacedDigit().contentTransition(.numericText())
            }
            Gauge(value: min(p, pg), in: 0...pg) { EmptyView() }.gaugeStyle(.linearCapacity).tint(green)
            if (f["kg"].num ?? 0) > 0 {
                Text("\(Int(f["k"].num ?? 0)) of \(Int(f["kg"].num ?? 0)) kcal").font(.system(size: 10)).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            if foods.isEmpty { Text("Add your foods in DayPulse").font(.system(size: 11)).foregroundStyle(.secondary) }
            let rows = stride(from: 0, to: foods.count, by: family == .systemSmall ? 1 : 2).map { Array(foods[$0..<min($0 + (family == .systemSmall ? 1 : 2), foods.count)]) }
            ForEach(rows.indices, id: \.self) { r in
                HStack(spacing: 6) {
                    ForEach(rows[r].indices, id: \.self) { i in
                        let x = rows[r][i]
                        Button(intent: TapIntent(app: "dp", kind: x["k"].str ?? "")) {
                            DMChip(text: "\(x["n"].str ?? "Food") · \(Int(x["p"].num ?? 0))g", color: green)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

// MARK: - Study week

struct DMStudyView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let w = e.s["sw"], done = w["done"].num ?? 0, goal = max(1, w["g"].num ?? 840), pace = w["pace"].num ?? 0
        let gap = done - pace
        let status = done >= goal ? "Target hit" : abs(gap) < 30 ? "On pace" : gap > 0 ? "\(dur(gap)) ahead" : "\(dur(-gap)) behind"
        let study = DMSnap.counter(e.s, "toggle:study"), on = study?["on"].bool ?? false
        let violet = WidgetUIPalette.pg27
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Label("Study this week", systemImage: "books.vertical.fill").font(.system(size: 12, weight: .semibold))
                Text("\(dur(done)) of \(dur(goal))").font(.system(size: 15, weight: .bold))
                Gauge(value: min(done, goal), in: 0...goal) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity).widgetAccentable()
            }
        case .systemSmall:
            VStack(alignment: .leading, spacing: 4) {
                DMKicker(text: "Study · week", color: violet)
                DMBig(text: dur(done), size: 26)
                Text("of \(dur(goal)) · \(status)").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1)
                Spacer(minLength: 0)
                DMBars(values: w["m"].arr.map { $0.num }, color: violet, height: 28)
            }
        default:
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    DMKicker(text: "NEET PG · this week", color: violet)
                    DMBig(text: dur(done), size: 30)
                    Text("of \(dur(goal))").font(.system(size: 11)).foregroundStyle(.secondary)
                    Text(status).font(.system(size: 11, weight: .semibold)).foregroundStyle(gap >= 0 || done >= goal ? WidgetUIPalette.positive : WidgetUIPalette.warning)
                    Spacer(minLength: 0)
                    if study != nil {
                        Button(intent: TapIntent(app: "dp", kind: "toggle:study")) {
                            if on, let a = study?["a"].num {
                                HStack(spacing: 4) { Image(systemName: "stop.fill"); upTimer(Date(ms: a)).monospacedDigit() }
                                    .font(.system(size: 13, weight: .bold)).frame(maxWidth: .infinity).padding(.vertical, 7)
                                    .background(RoundedRectangle(cornerRadius: 10).fill(violet.opacity(0.45)))
                            } else {
                                DMChip(text: "Start study", symbol: "play.fill", color: violet)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
                DMBars(values: w["m"].arr.map { $0.num }, color: violet, height: 70, labels: DMSnap.days)
            }
        }
    }
}

struct DMStudyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.study", provider: DPSnapProvider()) { e in
            dmGate(e) { DMStudyView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .pg27) }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Study week")
        .description("This week's study against your target, day by day, and the study timer.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: - Doctor mode (this week, six pillars)

struct DMDoctorView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    /// 1 done, 2 halfway, 0 missed, 3 today still open, 4 leave, 5 no answer in PG27, nil nothing due.
    private func dot(_ v: Double?, _ c: Color) -> some View {
        let size: CGFloat = family == .systemLarge ? 16 : 11
        let n = v.map { Int($0) } ?? -1
        return ZStack {
            switch n {
            case 1: Circle().fill(c).widgetAccentable()
            case 2: Circle().fill(c.opacity(0.45))
            case 0: Circle().fill(WidgetUIPalette.danger.opacity(0.7))
            case 3: Circle().stroke(c, lineWidth: 1.5)
            case 4: Circle().fill(Color.gray.opacity(0.45))
            case 5: Circle().stroke(WidgetUIPalette.warning, lineWidth: 1.5)
            default: Circle().fill(Color.secondary.opacity(0.18)).frame(width: 4, height: 4)
            }
        }
        .frame(width: size, height: size)
    }
    private static let colors: [String: String] = ["duty": "#64d2ff", "gym": "#ff9f0a", "fuel": "#30d158", "sleep": "#bf5af2", "study": "#4cc9c0", "clean": "#ffd60a"]

    var body: some View {
        let W = e.s["dw"], big = family == .systemLarge
        VStack(alignment: .leading, spacing: big ? 10 : 4) {
            HStack {
                DMKicker(text: "Doctor mode · week", color: dmTeal)
                Spacer()
                Text(W["s"].num.map { "\(Int($0))%" } ?? "–").font(.system(size: big ? 22 : 15, weight: .bold, design: .rounded)).monospacedDigit()
            }
            HStack(spacing: 0) {
                Text("").frame(width: big ? 86 : 64, alignment: .leading)
                ForEach(0..<7, id: \.self) { i in Text(DMSnap.days[i]).font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary).frame(maxWidth: .infinity) }
                Text("").frame(width: 30)
            }
            ForEach(Array(W["p"].arr.enumerated()), id: \.offset) { _, p in
                let c = Color(hex: Self.colors[p["k"].str ?? ""] ?? "#4cc9c0"), v = p["v"].arr
                HStack(spacing: 0) {
                    Text("\(p["i"].str ?? "") \(p["n"].str ?? "")").font(.system(size: big ? 13 : 11, weight: .semibold)).lineLimit(1).frame(width: big ? 86 : 64, alignment: .leading)
                    ForEach(0..<7, id: \.self) { i in dot(i < v.count ? v[i].num : nil, c).frame(maxWidth: .infinity) }
                    Text("\(Int(p["got"].num ?? 0))/\(Int(p["goal"].num ?? 0))").font(.system(size: 10, weight: .semibold)).monospacedDigit().foregroundStyle(.secondary).frame(width: 30, alignment: .trailing)
                }
            }
            if big { Spacer(minLength: 0); Text("Filled: done · faded: halfway · red: missed · ring: today, still open").font(.system(size: 10)).foregroundStyle(.secondary) }
        }
    }
}

struct DMDoctorWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.doctor", provider: DPSnapProvider()) { e in
            dmGate(e) { DMDoctorView(e: e) }
                .containerBackground(for: .widget) { dpBackground() }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Doctor mode")
        .description("This week's duty, gym, fuel, sleep, study and clean, day by day, with the week's score.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - To-do list (tick from the Home Screen)

struct DMTodoView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let all = e.s["todo"].arr, open = all.filter { !$0["ok"].bool }.count
        let show = Array(all.prefix(family == .systemLarge ? 9 : 4))
        VStack(alignment: .leading, spacing: 5) {
            HStack { DMKicker(text: "To do today", color: dmTeal); Spacer(); Text("\(all.count - open)/\(all.count)").font(.system(size: 12, weight: .bold)).monospacedDigit() }
            if all.isEmpty { Spacer(); Text("Nothing planned. Add to-dos in DayPulse.").font(.system(size: 12)).foregroundStyle(.secondary); Spacer() }
            ForEach(Array(show.enumerated()), id: \.offset) { _, t in
                let ok = t["ok"].bool, k = t["k"].str ?? ""
                Button(intent: TapIntent(app: "dp", kind: "task_done", note: k)) {
                    HStack(spacing: 9) {
                        Image(systemName: DMSnap.tick(ok)).font(.system(size: 18)).foregroundStyle(ok ? dmTeal : .secondary).widgetAccentable()
                        Text(t["n"].str ?? "").font(.system(size: 14, weight: .medium)).strikethrough(ok).foregroundStyle(ok ? .secondary : .primary).lineLimit(1)
                        Spacer(minLength: 0)
                        if let at = todayAt(t["at"]) { Text(at, style: .time).font(.system(size: 11)).foregroundStyle(.secondary) }
                    }
                }
                .buttonStyle(.plain).disabled(ok)
            }
            Spacer(minLength: 0)
        }
    }
}

struct DMTodoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.todo", provider: DPSnapProvider()) { e in
            dmGate(e) { DMTodoView(e: e) }
                .containerBackground(for: .widget) { dpBackground() }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("To-do list")
        .description("Today's to-dos. Tap one to tick it off.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - Duty

struct DMDutyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.duty", provider: DPSnapProvider()) { e in
            dmGate(e) {
                let d = e.s["duty"], b = DMSnap.counter(e.s, "toggle:duty"), on = b?["on"].bool ?? false
                let st = d["s"].str ?? "", blue = Color(hex: "#64d2ff")
                let line = st == "in" ? "On duty today ✓" : st == "leave" ? "On leave" : !st.isEmpty ? "Missed" : d["pl"].bool ? "Duty today" : "No duty planned"
                VStack(alignment: .leading, spacing: 6) {
                    Label("Duty", systemImage: "cross.case.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(blue)
                    Text(line).font(.system(size: 12)).foregroundStyle(.secondary)
                    Spacer(minLength: 0)
                    if on, let a = b?["a"].num {
                        upTimer(Date(ms: a)).font(.system(size: 24, weight: .bold, design: .rounded)).monospacedDigit()
                    }
                    if b != nil {
                        Button(intent: TapIntent(app: "dp", kind: "toggle:duty")) {
                            DMChip(text: on ? "Off duty" : "Start duty", symbol: on ? "stop.fill" : "play.fill", color: blue, on: on)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .containerBackground(for: .widget) { dpBackground() }
            .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Duty")
        .description("Whether you're on duty today, and the duty timer.")
        .supportedFamilies([.systemSmall])
    }
}

// MARK: - Battery check-in

struct DMBatteryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    static let faces = ["😫", "😔", "😐", "🙂", "🔥"]
    var body: some View {
        let mood = e.s["mood"].num.map { Int($0) }
        VStack(alignment: .leading, spacing: 8) {
            DMKicker(text: "How's the battery?", color: dmTeal)
            Spacer(minLength: 0)
            let cols = family == .systemSmall ? [[0, 1, 2], [3, 4]] : [[0, 1, 2, 3, 4]]
            ForEach(cols.indices, id: \.self) { r in
                HStack(spacing: 6) {
                    ForEach(cols[r], id: \.self) { i in
                        Button(intent: TapIntent(app: "dp", kind: "mood", val: Double(i + 1))) {
                            Text(Self.faces[i]).font(.system(size: 24)).frame(maxWidth: .infinity).padding(.vertical, 5)
                                .background(RoundedRectangle(cornerRadius: 10).fill(dmTeal.opacity(mood == i + 1 ? 0.45 : 0.12)))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

struct DMBatteryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.mood", provider: DPSnapProvider()) { e in
            dmGate(e) { DMBatteryView(e: e) }
                .containerBackground(for: .widget) { dpBackground() }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("Battery check-in")
        .description("How you feel right now, in one tap.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Beat an urge

struct DMUrgeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.urge", provider: DPSnapProvider()) { e in
            dmGate(e) {
                let b = DMSnap.counter(e.s, "urge_resisted"), green = WidgetUIPalette.positive
                VStack(alignment: .leading, spacing: 6) {
                    Label("Beat an urge", systemImage: "shield.lefthalf.filled").font(.system(size: 14, weight: .bold)).foregroundStyle(green)
                    Text("Tap here to ride it out: 90 seconds").font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(2)
                    Spacer(minLength: 0)
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        DMBig(text: "\(b?["cnt"].int ?? 0)", size: 26)
                        Text("beaten today").font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                    Button(intent: TapIntent(app: "dp", kind: "urge_resisted")) { DMChip(text: "I beat it", symbol: "checkmark", color: green) }.buttonStyle(.plain)
                }
            }
            .containerBackground(for: .widget) { dpBackground() }
            .widgetURL(URL(string: "doctorme://dp#sos"))
        }
        .configurationDisplayName("Beat an urge")
        .description("Opens the 90-second ride-it-out, and logs the ones you beat.")
        .supportedFamilies([.systemSmall])
    }
}

// MARK: - At a glance (Lock Screen)

struct DMGlanceView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let s = e.s, w = DMSnap.counter(s, "water"), fl = s["floor"].arr
        let water = WidgetUIFormat.waterCompact(w?["cnt"].int ?? 0), floor = "\(fl.filter { $0["ok"].bool }.count)/\(fl.count)"
        let study = dur(s["sw"]["m"].arr.last(where: { $0.num != nil })?.num ?? 0)
        if family == .accessoryInline {
            Text("💧\(water) · Floor \(floor) · 📚\(study)")
        } else {
            VStack(alignment: .leading, spacing: 1) {
                Text(s["score"].num.map { "Day \(Int($0)) · \(s["lvl"].str ?? "")" } ?? "Today").font(.system(size: 13, weight: .bold)).widgetAccentable().lineLimit(1)
                Text("💧 \(water)  ·  Floor \(floor)").font(.system(size: 13)).lineLimit(1)
                Text("📚 \(study) today · \(s["todo"].arr.filter { !$0["ok"].bool }.count) to-dos left").font(.system(size: 13)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct DMGlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.glance", provider: DPSnapProvider()) { e in
            dmGate(e) { DMGlanceView(e: e) }
                .containerBackground(for: .widget) { Color.clear }
                .widgetURL(URL(string: "doctorme://dp"))
        }
        .configurationDisplayName("At a glance")
        .description("Water, the Floor, study and what's left, above the clock or under it.")
        .supportedFamilies([.accessoryInline, .accessoryRectangular])
    }
}

// MARK: - Bundles

struct MoreWidgets: WidgetBundle {
    var body: some Widget {
        DMWaterWidget()
        DMScoreWidget()
        DMFoodWidget()
        DMStudyWidget()
        DMDoctorWidget()
        DMTodoWidget()
        DMDutyWidget()
        DMBatteryWidget()
        DMUrgeWidget()
        DMGlanceWidget()
    }
}

// MARK: - More Controls (Control Center, the Lock Screen's buttons, the Action button)

struct SleepControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.sleep") {
            ControlWidgetButton(action: TapIntent(app: "dp", kind: "toggle:sleep")) { Label("Sleep", systemImage: "bed.double.fill") }
        }
        .displayName("Sleep")
        .description("Starts Sleep in DayPulse, or ends it when you're up.")
    }
}

struct DutyControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.duty") {
            ControlWidgetButton(action: TapIntent(app: "dp", kind: "toggle:duty")) { Label("Duty", systemImage: "cross.case.fill") }
        }
        .displayName("Duty")
        .description("Starts the duty timer, or stops it when you're off.")
    }
}

struct FloorNextControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.floor") {
            ControlWidgetButton(action: FloorNextIntent()) { Label("Floor: next", systemImage: "checklist") }
        }
        .displayName("Floor: next")
        .description("Ticks the next item on today's Floor.")
    }
}

struct MoreControls: WidgetBundle {
    var body: some Widget {
        SleepControl()
        DutyControl()
        FloorNextControl()
    }
}
