// Two widgets that think a step ahead, plus the habit picker the urge buttons use:
// - Habit: one habit you choose. Today's count against its cap, when the next one fits your pace,
//   its risky hours, today's money and 7 days of bars. Buttons: log one, "Urge beaten" for THAT
//   habit, and "Gum instead" when gum is one of your swaps. Every tap runs inside the widget.
// - Next move: the top of DayPulse's Now list (a slip just now, a danger window, the next to-do, a
//   meal, water...) with its one-tap action. A tap that starts a timer goes through the app.
// Stealth names only; the private habit never reaches the widget's data, so it can't be picked here.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - Picking a habit (Habit widget, Urge beaten on the Lock Screen and in Control Center)

struct HabitPick: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Habit"
    static var defaultQuery = HabitPickQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }

    /// The habits in DayPulse's last snapshot (counted ones, never the private one).
    static func all() -> [HabitPick] {
        Store.snap("dp")["hab"].arr.compactMap { h in
            guard let id = h["id"].str else { return nil }
            return HabitPick(id: id, name: h["n"].str ?? id)
        }
    }
}

struct HabitPickQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [HabitPick] {
        let all = HabitPick.all()
        return identifiers.map { id in all.first { $0.id == id } ?? HabitPick(id: id, name: id) }
    }
    func suggestedEntities() async throws -> [HabitPick] { HabitPick.all() }
    func defaultResult() async -> HabitPick? { HabitPick.all().first }
}

/// One habit as the snapshot has it.
struct Hab {
    let id: String, i: String, n: String, c: Color
    let cnt: Double, cap: Double, left: Double?
    let last: Date?, next: Date?, runOut: Date?
    let wFrom: Int?, wTo: Int?, wN: Int, wOf: Int
    let spent: Double, beaten: Int, gums: Int, gum: Bool
    let h7: [Double]
    let prices: [Int]

    init(_ x: J) {
        id = x["id"].str ?? ""; i = x["i"].str ?? "•"; n = x["n"].str ?? ""; c = Color(hex: x["c"].str)
        cnt = x["cnt"].num ?? 0; cap = x["cap"].num ?? 0; left = x["left"].num
        last = (x["la"].num ?? 0) > 0 ? Date(ms: x["la"].num ?? 0) : nil
        next = x["nx"].num.map { Date(ms: $0) }; runOut = x["ro"].num.map { Date(ms: $0) }
        wFrom = x["w"]["f"].num.map { Int($0) }; wTo = x["w"]["t"].num.map { Int($0) }; wN = x["w"]["n"].int; wOf = x["w"]["of"].int
        spent = x["sp"].num ?? 0; beaten = x["ub"].int; gums = x["gb"].int; gum = x["gum"].bool
        h7 = x["h7"].arr.map { $0.num ?? 0 }
        prices = x["pr"].arr.compactMap { $0.num.map { Int($0) } }
    }

    /// The habit picked, else the first one.
    static func pick(_ s: J, _ id: String) -> Hab? {
        let all = s["hab"].arr.map(Hab.init).filter { !$0.id.isEmpty }
        return all.first { $0.id == id } ?? all.first
    }

    var count: String { cnt == cnt.rounded() ? "\(Int(cnt))" : String(format: "%.1f", cnt) }
    var capText: String { cap > 0 ? (cap == cap.rounded() ? "\(Int(cap))" : String(format: "%.1f", cap)) : "" }
    var windowText: String? {
        guard let f = wFrom, let t = wTo else { return nil }
        return "\(hm(Double(f * 60)))–\(hm(Double(t * 60)))"
    }
    func inWindow(_ now: Date) -> Bool {
        guard let f = wFrom else { return false }
        let t = wTo ?? ((f + 2) % 24)
        let h = Calendar.current.component(.hour, from: now)
        if f == t { return h == f }
        return f < t ? (h >= f && h < t) : (h >= f || h < t)
    }
}

// MARK: - Habit

struct HabitConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Habit"
    @Parameter(title: "Habit") var habit: HabitPick?
    init() {}
}

struct HabitProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: HabitConfig, in context: Context) async -> PickEntry { entry(c, Date()) }
    func timeline(for c: HabitConfig, in context: Context) async -> Timeline<PickEntry> {
        let now = Date(), first = entry(c, now)
        var list = [first]
        // Redraw when the next one fits your pace, so "next after 4:40p" turns into "on pace" by itself.
        if let h = Hab.pick(first.s, first.pick), let nx = h.next, nx > now, nx < now.addingTimeInterval(6 * 3600) {
            list.append(entry(c, nx))
        }
        return Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: HabitConfig, _ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        var e = PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
        e.pick = c.habit?.id ?? ""
        return e
    }
}

/// Where today stands against pace and cap, in a few words.
private func habitStatus(_ h: Hab, _ now: Date) -> (Text, Color) {
    if h.cap > 0 && h.cnt >= h.cap {
        let over = h.cnt - h.cap
        return over > 0.01 ? (Text("\(String(format: over == over.rounded() ? "%.0f" : "%.1f", over)) over cap"), WidgetUIPalette.danger)
            : (Text("Cap reached: skip the next"), WidgetUIPalette.warning)
    }
    if let nx = h.next, nx > now { return (Text("Next after ") + Text(nx, style: .time), WidgetUIPalette.warning) }
    if let l = h.left { return (Text(l > 0 ? "On pace · \(Int(l)) left" : "None left today"), WidgetUIPalette.positive) }
    if h.cap > 0 { return (Text("\(Int(max(0, h.cap - h.cnt))) left today"), WidgetUIPalette.positive) }
    return (Text("No cap set"), .secondary)
}

private struct HabitButton: View {
    let text: String, symbol: String, color: Color
    var filled = false
    var minH: CGFloat = 30
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        Label(text, systemImage: symbol).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.65)
            .frame(maxWidth: .infinity, minHeight: minH)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(color.opacity(filled && mode == .fullColor ? 0.9 : 0.22)))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(filled && mode != .fullColor ? 0.8 : 0), lineWidth: 1.5))
            .foregroundStyle(filled && mode == .fullColor ? Color.black : Color.primary)
    }
}

/// Seven days, oldest first; over the cap in red.
private struct Bars: View {
    let v: [Double], cap: Double, color: Color
    var body: some View {
        let top = max(v.max() ?? 1, cap, 1)
        HStack(alignment: .bottom, spacing: 3) {
            ForEach(v.indices, id: \.self) { i in
                Capsule().fill(cap > 0 && v[i] > cap ? WidgetUIPalette.danger : color.opacity(i == v.count - 1 ? 1 : 0.55))
                    .frame(height: max(3, CGFloat(v[i] / top) * 26))
            }
        }
        .frame(height: 26, alignment: .bottom)
    }
}

struct HabitView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        if let h = Hab.pick(e.s, e.pick) { content(h) } else { Need(text: "Open DoctorMe once to fill this in") }
    }

    /// +1, or one button per price when the habit has two or more (₹10 / ₹25: the money is right).
    @ViewBuilder private func logBtn(_ h: Hab, minH: CGFloat = 30) -> some View {
        if h.prices.count >= 2 {
            HStack(spacing: 4) {
                ForEach(h.prices.prefix(2), id: \.self) { p in
                    Button(intent: QuickTapIntent(kind: "\(h.id):\(p)")) { HabitButton(text: "₹\(p)", symbol: "plus", color: h.c, minH: minH) }.buttonStyle(.plain)
                }
            }
        } else {
            Button(intent: QuickTapIntent(kind: h.id)) { HabitButton(text: "+1", symbol: "plus", color: h.c, minH: minH) }.buttonStyle(.plain)
        }
    }
    private func urgeBtn(_ h: Hab, short: Bool, minH: CGFloat = 30) -> some View {
        Button(intent: QuickTapIntent(kind: "urge_resisted:\(h.id)")) {
            HabitButton(text: short ? "Beat urge" : "Urge beaten", symbol: "checkmark.shield.fill", color: WidgetUIPalette.positive, filled: true, minH: minH)
        }.buttonStyle(.plain)
    }

    @ViewBuilder private func content(_ h: Hab) -> some View {
        let st = habitStatus(h, e.date), status = st.0, sc = st.1
        switch family {
        case .accessoryCircular:
            if h.cap > 0 {
                Gauge(value: min(h.cnt, h.cap), in: 0...h.cap) { Glyph(emoji: h.i, size: 12) } currentValueLabel: { Text(h.count) }
                    .gaugeStyle(.accessoryCircular).widgetAccentable()
            } else {
                ZStack {
                    AccessoryWidgetBackground()
                    VStack(spacing: 0) {
                        Glyph(emoji: h.i, size: 12)
                        Text(h.count).font(.system(size: 16, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    }
                }
                .widgetAccentable()
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) { Glyph(emoji: h.i, size: 13); Text(h.n).font(.system(size: 13, weight: .semibold)).lineLimit(1) }.widgetAccentable()
                Text(h.cap > 0 ? "\(h.count) of \(h.capText) today" : "\(h.count) today").font(.system(size: 12)).monospacedDigit()
                status.font(.system(size: 12)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemMedium:
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    head(h)
                    status.font(.system(size: 12, weight: .semibold)).foregroundColor(sc).lineLimit(1).minimumScaleFactor(0.8)
                    if let w = h.windowText {
                        Text(h.inWindow(e.date) ? "Risky hours now · \(w)" : "Risky hours \(w)")
                            .font(.system(size: 11)).foregroundColor(h.inWindow(e.date) ? WidgetUIPalette.warning : .secondary).lineLimit(1)
                    }
                    facts(h)
                    Spacer(minLength: 0)
                    Bars(v: h.h7, cap: h.cap, color: h.c)
                }
                VStack(spacing: 6) {
                    logBtn(h)
                    urgeBtn(h, short: false)
                    if h.gum {
                        Button(intent: QuickTapIntent(kind: "urge_resisted:nrt")) { HabitButton(text: "Gum instead", symbol: "leaf.fill", color: WidgetUIPalette.positive) }.buttonStyle(.plain)
                    }
                    Spacer(minLength: 0)
                }
                .frame(width: 118)
            }
        default:
            let split = h.prices.count >= 2
            VStack(alignment: .leading, spacing: split ? 3 : 4) {
                head(h, size: split ? 24 : 30)
                status.font(.system(size: 11, weight: .semibold)).foregroundColor(sc).lineLimit(1).minimumScaleFactor(0.75)
                if !split && h.beaten > 0 { HStack(spacing: 3) { Image(systemName: "checkmark.shield.fill").font(.system(size: 9)); Text("\(h.beaten) beaten today").font(.system(size: 10)) }.foregroundStyle(.secondary) }
                Spacer(minLength: 0)
                if split {
                    VStack(spacing: 4) {
                        logBtn(h, minH: 25)
                        urgeBtn(h, short: false, minH: 25)
                    }
                } else {
                    HStack(spacing: 6) { logBtn(h); urgeBtn(h, short: true) }
                }
            }
        }
    }

    private func head(_ h: Hab, size: CGFloat = 30) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 5) {
                Glyph(emoji: h.i, size: 14)
                Text(h.n).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                DMBig(text: h.count, size: size)
                if h.cap > 0 { Text("/ \(h.capText)").font(.system(size: 14, weight: .semibold)).foregroundStyle(.secondary) }
            }
        }
    }

    private func facts(_ h: Hab) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            if let l = h.last { (Text("Last one ") + Text(l, style: .relative) + Text(" ago")).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
            let bits = [h.beaten > 0 ? "\(h.beaten) beaten" : nil, h.gums > 0 ? "\(h.gums) gum" : nil, h.spent > 0 ? "₹\(Int(h.spent)) today" : nil].compactMap { $0 }
            if !bits.isEmpty {
                HStack(spacing: 3) {
                    if h.beaten > 0 { Image(systemName: "checkmark.shield.fill").font(.system(size: 9)) }
                    Text(bits.joined(separator: " · ")).font(.system(size: 11)).lineLimit(1)
                }
                .foregroundStyle(.secondary)
            }
        }
    }
}

/// A habit's own page in DayPulse (its progress), else Today.
func habitURL(_ id: String?) -> URL? {
    guard let id, !id.isEmpty, let q = id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return URL(string: "doctorme://dp#today") }
    return URL(string: "doctorme://dp#s/hprog?id=\(q)")
}

struct HabitWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.habit", intent: HabitConfig.self, provider: HabitProvider()) { e in
            gate(e) { HabitView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(habitURL(Hab.pick(e.s, e.pick)?.id))
        }
        .configurationDisplayName("Habit")
        .description("One habit: today against its cap, when the next fits your pace, its risky hours. Log one, or beat its urge, in one tap.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - Next move

struct Move {
    let k: String, i: String, t: String, tag: String, why: String
    let tapK: String?, tapL: String, tapN: String, live: Bool
    init(_ x: J) {
        k = x["k"].str ?? ""; i = x["i"].str ?? "•"; t = x["t"].str ?? ""; tag = x["tag"].str ?? ""; why = x["why"].str ?? ""
        let p = x["tap"]
        tapK = p.isNil ? nil : p["k"].str; tapL = p["l"].str ?? "Do it"; tapN = p["n"].str ?? ""; live = p["live"].bool
    }
}

private struct MoveButton: View {
    let m: Move
    var body: some View {
        if let k = m.tapK {
            // A timer (to-do, gym, study) needs the app for the Lock Screen clock; the rest logs right here.
            if m.live {
                Button(intent: TapIntent(app: "dp", kind: k, note: m.tapN)) { HabitButton(text: m.tapL, symbol: "play.fill", color: dmTeal, filled: true) }.buttonStyle(.plain)
            } else {
                Button(intent: QuickTapIntent(kind: k, note: m.tapN)) { HabitButton(text: m.tapL, symbol: "checkmark", color: dmTeal, filled: true) }.buttonStyle(.plain)
            }
        } else {
            Link(destination: URL(string: "doctorme://dp")!) { HabitButton(text: "Open", symbol: "arrow.up.forward", color: dmTeal) }
        }
    }
}

struct MoveView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        let all = e.s["mv"].arr.map(Move.init).filter { !$0.t.isEmpty }
        // Moves are worked out when the app last saved; show cached moves with a refresh cue after 3h.
        let fresh = (e.s["at"].num ?? 0) > (e.date.timeIntervalSince1970 - 3 * 3600) * 1000
        let n = family == .systemLarge ? 3 : 2
        if e.s["mv"].isNil || (all.isEmpty && !fresh) {
            Need(text: "Open DoctorMe to work out your next move")
        } else if all.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                DMKicker(text: "Next move", color: dmTeal)
                Spacer()
                Label("Nothing pressing", systemImage: "checkmark.seal.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(dmTeal)
                Text("You're on top of it.").font(.system(size: 11)).foregroundStyle(.secondary)
                Spacer()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            switch family {
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Glyph(emoji: all[0].i, size: 11); Text(all[0].tag.isEmpty ? "Next move" : all[0].tag).font(.system(size: 12, weight: .semibold)).lineLimit(1) }.widgetAccentable()
                    Text(all[0].t).font(.system(size: 13)).lineLimit(2).minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            case .systemSmall:
                VStack(alignment: .leading, spacing: 4) {
                    DMKicker(text: all[0].tag.isEmpty ? "Next move" : all[0].tag, color: dmTeal)
                    HStack(alignment: .top, spacing: 5) {
                        Glyph(emoji: all[0].i, size: 16)
                        Text(all[0].t).font(.system(size: 13, weight: .bold)).lineLimit(4).minimumScaleFactor(0.75)
                    }
                    Spacer(minLength: 0)
                    MoveButton(m: all[0])
                }
            default:
                let big = family == .systemLarge
                VStack(alignment: .leading, spacing: big ? 8 : 4) {
                    DMKicker(text: fresh ? "Next move" : "Next move · tap to refresh", color: dmTeal)
                    if let ai = AIW.line(e.s, "move", now: e.date) { AILine(text: ai, color: dmTeal, lines: big ? 2 : 1) }
                    ForEach(Array(all.prefix(n).enumerated()), id: \.offset) { idx, m in
                        if idx > 0 { Divider() }
                        HStack(alignment: .center, spacing: big ? 10 : 8) {
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(alignment: .top, spacing: 5) {
                                    Glyph(emoji: m.i, size: 14)
                                    Text(m.t).font(.system(size: 13, weight: .bold)).lineLimit(big ? 2 : 1).minimumScaleFactor(0.8)
                                }
                                if big {
                                    if !m.tag.isEmpty { Text(m.tag).font(.system(size: 10, weight: .semibold)).foregroundStyle(dmTeal).lineLimit(1) }
                                    Text(m.why).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(2)
                                } else if idx == 0 && !m.why.isEmpty {
                                    Text(m.why).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1)
                                } else if !m.tag.isEmpty {
                                    Text(m.tag).font(.system(size: 10, weight: .semibold)).foregroundStyle(dmTeal).lineLimit(1)
                                }
                            }
                            Spacer(minLength: 0)
                            MoveButton(m: m).frame(width: big ? 96 : 86)
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

struct MoveWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.move", provider: DPSnapProvider()) { e in
            gate(e) { MoveView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#today"))
        }
        .configurationDisplayName("Next move")
        .description("What matters most right now, from your own patterns, with its one-tap action: a slip just now, a risky hour, the next to-do, a meal, water.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}

// MARK: - Urge beaten, for a habit you pick

struct UrgeConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Urge beaten"
    @Parameter(title: "Habit") var habit: HabitPick?
    init() {}
}

struct UrgeProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: UrgeConfig, in context: Context) async -> PickEntry { entry(c) }
    func timeline(for c: UrgeConfig, in context: Context) async -> Timeline<PickEntry> {
        Timeline(entries: [entry(c)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: UrgeConfig) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        var e = PickEntry(date: Date(), s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
        e.pick = c.habit?.id ?? ""
        return e
    }
}

struct UrgeControlConfig: ControlConfigurationIntent {
    static var title: LocalizedStringResource = "Urge beaten"
    @Parameter(title: "Habit") var habit: HabitPick?
    init() {}
}

struct UrgeState { let kind: String; let name: String }

struct UrgeValue: AppIntentControlValueProvider {
    func previewValue(configuration: UrgeControlConfig) -> UrgeState { state(configuration) }
    func currentValue(configuration: UrgeControlConfig) async throws -> UrgeState { state(configuration) }
    private func state(_ c: UrgeControlConfig) -> UrgeState {
        // No habit picked: DayPulse puts it on the likeliest one (its risky hour, or your last slip).
        guard let h = c.habit else { return UrgeState(kind: "urge_resisted", name: "Urge beaten") }
        let now = HabitPick.all().first { $0.id == h.id }
        return UrgeState(kind: "urge_resisted:\(h.id)", name: "Urge · \(now?.name ?? h.name)")
    }
}
