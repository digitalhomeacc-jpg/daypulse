// Shared parts of DoctorMe's widgets (rings, labels, the snapshot helpers), the Timers widget's
// choices, the Doctor mode week (on the Day widget), At a glance (Lock Screen) and the Sleep, Duty and
// Floor: next Controls. Everything reads the snapshot the app keeps (stealth names only, never the
// private habit).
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
    /// The last seven days' first letters, ending on the snapshot's waking day (4 AM rollover).
    static func lastSeven(for s: J = J(nil)) -> [String] {
        let cal = Calendar.current, letters = ["S", "M", "T", "W", "T", "F", "S"]
        let end = s["d"].str.flatMap { DateFormatter.dmDay.date(from: $0) } ?? Date().addingTimeInterval(-4 * 3600)
        return (0..<7).map { i in letters[cal.component(.weekday, from: cal.date(byAdding: .day, value: i - 6, to: end) ?? end) - 1] }
    }
    static func tick(_ ok: Bool) -> String { ok ? "checkmark.circle.fill" : "circle" }
}

/// What every widget here shows before the app has sent anything.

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
                upTimer(a).font(.system(size: big ? 22 : 13, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).multilineTextAlignment(.center).widgetAccentable()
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

// MARK: - Doctor mode (this week, six pillars)

struct DMDoctorView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var compact = false
    /// 1 done, 2 halfway, 0 missed, 3 today still open, 4 leave, 5 no answer in PG27, nil nothing due.
    private func dot(_ v: Double?, _ c: Color) -> some View {
        let size: CGFloat = !compact && family == .systemLarge ? 16 : compact ? 13 : 11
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
        let W = e.s["dw"], big = !compact && family == .systemLarge
        VStack(alignment: .leading, spacing: big ? 10 : compact ? 5 : 4) {
            HStack {
                DMKicker(text: "Doctor mode · week", color: dmTeal)
                Spacer()
                Text(W["s"].num.map { "\(Int($0))%" } ?? "–").font(.system(size: big ? 22 : compact ? 18 : 15, weight: .bold, design: .rounded)).monospacedDigit()
            }
            HStack(spacing: 0) {
                Text("").frame(width: big ? 86 : compact ? 74 : 64, alignment: .leading)
                ForEach(0..<7, id: \.self) { i in Text(DMSnap.days[i]).font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary).frame(maxWidth: .infinity) }
                Text("").frame(width: 30)
            }
            ForEach(Array(W["p"].arr.enumerated()), id: \.offset) { _, p in
                let c = Color(hex: Self.colors[p["k"].str ?? ""] ?? "#4cc9c0"), v = p["v"].arr
                HStack(spacing: 0) {
                    HStack(spacing: 3) { Glyph(emoji: p["i"].str ?? "", size: big ? 13 : 11); Text(p["n"].str ?? "").font(.system(size: big ? 13 : compact ? 12 : 11, weight: .semibold)).lineLimit(1) }.frame(width: big ? 86 : compact ? 74 : 64, alignment: .leading)
                    ForEach(0..<7, id: \.self) { i in dot(i < v.count ? v[i].num : nil, c).frame(maxWidth: .infinity) }
                    Text("\(Int(p["got"].num ?? 0))/\(Int(p["goal"].num ?? 0))").font(.system(size: 10, weight: .semibold)).monospacedDigit().foregroundStyle(.secondary).frame(width: 30, alignment: .trailing)
                }
            }
            if big || compact {
                if big { Spacer(minLength: 0) }
                Text("Filled: done · faded: halfway · red: missed · ring: today, still open").font(.system(size: compact ? 9 : 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }
}

// MARK: - At a glance (Lock Screen)

struct DMGlanceView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let s = e.s, w = DMSnap.counter(s, "water"), all = Today.items(s)
        let water = WidgetUIFormat.waterCompact(w?["cnt"].int ?? 0), done = "\(all.filter(\.ok).count)/\(all.count)"
        if family == .accessoryInline {
            Text(Image(systemName: "drop.fill")) + Text(" \(water) · ") + Text(Image(systemName: "checkmark")) + Text(" \(done)\(s["score"].num.map { " · Day \(Int($0))" } ?? "")")
        } else {
            VStack(alignment: .leading, spacing: 1) {
                Text(s["score"].num.map { "Day \(Int($0)) · \(s["lvl"].str ?? "")" } ?? "Today").font(.system(size: 13, weight: .bold)).widgetAccentable().lineLimit(1)
                HStack(spacing: 4) { Image(systemName: "drop.fill").font(.system(size: 10)); Text("\(water) · \(done) done").font(.system(size: 13)).lineLimit(1) }
                if let p = s["pv"]["e"].num, p > 0, let t = s["pv"]["tk"].num {
                    Text("planned \(dur(p)) · took \(dur(t))").font(.system(size: 13)).lineLimit(1)
                } else if let n = all.first(where: { !$0.ok }) {
                    Text("Next: \(n.n)").font(.system(size: 13)).lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct DMGlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.glance", provider: DPSnapProvider()) { e in
            gate(e) { DMGlanceView(e: e) }
                .containerBackground(for: .widget) { Color.clear }
                .widgetURL(URL(string: "doctorme://dp#today"))
        }
        .configurationDisplayName("At a glance")
        .description("Your score, water, how much is done, and planned against what it took. Above the clock or under it.")
        .supportedFamilies([.accessoryInline, .accessoryRectangular])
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
