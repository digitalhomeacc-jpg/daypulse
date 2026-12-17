// Four widgets for the body and the books, every button working inside the widget:
// - Gym: today's session set by set. The next set (the weight and reps your progression says), a
//   rest countdown after each set, + Set in one tap; or the next plan in your rotation, with Start.
// - Fuel: protein and calories against your goals, water, and the food that closes the gap.
// - Battery: how full you are, 1 to 5, in one tap, with the last 7 days.
// - PG27 list: today's revisions and new lectures; ✓ marks one done, a tap on it opens it in PG27.
// Nothing here names a habit: none of these reads the habits.
import SwiftUI
import WidgetKit
import AppIntents

private func kgText(_ k: Double) -> String { String(format: "%g", (k * 100).rounded() / 100) }

private struct BodyButton: View {
    let text: String
    var symbol = ""
    var color: Color = dmTeal
    var filled = false
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        HStack(spacing: 4) {
            if !symbol.isEmpty { Image(systemName: symbol).font(.system(size: 11, weight: .bold)) }
            Text(text).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, minHeight: 30)
        .padding(.horizontal, 4)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(color.opacity(filled && mode == .fullColor ? 0.9 : 0.22)))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(filled && mode != .fullColor ? 0.8 : 0), lineWidth: 1.5))
        .foregroundStyle(filled && mode == .fullColor ? Color.black : Color.primary)
    }
}

// MARK: - Gym

struct GymEx {
    let x: String, n: String
    let s: Int, of: Int, r: Int
    let kg: Double?
    let la: Date?
    let rest: Double
    let bw: Bool, up: Bool
    init(_ j: J) {
        x = j["x"].str ?? ""; n = j["n"].str ?? ""; s = j["s"].int; of = j["of"].int; r = j["r"].int
        kg = j["kg"].num; la = (j["la"].num ?? 0) > 0 ? Date(ms: j["la"].num ?? 0) : nil
        rest = j["rest"].num ?? 90; bw = j["bw"].bool; up = j["up"].bool
    }
    var done: Bool { of > 0 && s >= of }
    var setText: String {
        guard let k = kg else { return "× \(r)" }
        return bw ? "BW × \(r)" : "\(kgText(k)) kg × \(r)"
    }
    var progress: String { of > 0 ? "Set \(min(s + 1, of)) of \(of)" : "Set \(s + 1)" }
    var restEnd: Date? { la.map { $0.addingTimeInterval(rest) } }
}

struct GymState {
    let on: Date?
    let has: Bool
    let name: String?
    let ex: [GymEx]
    let cur: Int
    let npK: String, npN: String, npX: [String]
    let sets: Int, vol: Int, n7: Int

    init(_ s: J) {
        let g = s["gym"]
        on = (g["on"].num ?? 0) > 0 ? Date(ms: g["on"].num ?? 0) : nil
        has = g["has"].bool; name = g["n"].str
        ex = g["ex"].arr.map(GymEx.init).filter { !$0.x.isEmpty }
        cur = g["cur"].isNil ? -1 : g["cur"].int
        npK = g["np"]["k"].str ?? ""; npN = g["np"]["n"].str ?? ""; npX = g["np"]["x"].arr.compactMap { $0.str }
        sets = g["sets"].int; vol = g["vol"].int; n7 = g["n7"].int
    }
    var current: GymEx? { cur >= 0 && cur < ex.count ? ex[cur] : nil }
    /// The set logged last, for the rest countdown.
    var last: GymEx? { ex.filter { $0.la != nil }.max { ($0.la ?? .distantPast) < ($1.la ?? .distantPast) } }
    func resting(_ now: Date) -> Date? {
        guard let e = last?.restEnd, e > now, let l = last?.la, now.timeIntervalSince(l) < 600 else { return nil }
        return e
    }
    var planned: Int { ex.reduce(0) { $0 + max($1.of, $1.s) } }
}

struct GymProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        let now = Date(), first = entry(now)
        var list = [first]
        // When the rest is up, "Rest 1:12" turns into "Go" by itself.
        if let e = GymState(first.s).resting(now) { list.append(entry(e)) }
        completion(Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60))))
    }
    private func entry(_ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        return PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
    }
}

private let gymColor = WidgetUIPalette.warning
private let gymURL = URL(string: "doctorme://dp#s/gym")!

private struct GymSetButton: View {
    let x: GymEx
    var short = false
    var body: some View {
        if x.kg == nil && !x.bw {
            // First time on this one: the weight is yours to choose, in the app.
            Link(destination: gymURL) { BodyButton(text: "Pick weight", symbol: "square.and.pencil", color: gymColor) }
        } else {
            Button(intent: TapIntent(app: "dp", kind: "gym_set", note: x.x)) {
                BodyButton(text: short ? "+ Set" : "+ Set · \(x.setText)", symbol: "checkmark", color: gymColor, filled: true)
            }.buttonStyle(.plain)
        }
    }
}

private struct RestLine: View {
    let g: GymState
    let now: Date
    var body: some View {
        if let e = g.resting(now) {
            HStack(spacing: 4) {
                Image(systemName: "timer").font(.system(size: 11, weight: .bold))
                Text("Rest ").font(.system(size: 12, weight: .semibold)) + Text(timerInterval: now...e, countsDown: true).font(.system(size: 12, weight: .bold)).monospacedDigit()
            }
            .foregroundStyle(gymColor)
        } else if g.last?.la.map({ now.timeIntervalSince($0) < 600 }) == true {
            Label("Rest's up: go", systemImage: "bolt.fill").font(.system(size: 12, weight: .bold)).foregroundStyle(WidgetUIPalette.positive)
        }
    }
}

struct GymView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        let g = GymState(e.s)
        if g.ex.isEmpty { idle(g) } else { session(g) }
    }

    /// No session yet: the next plan in the rotation, one tap to start it (and the Gym timer).
    @ViewBuilder private func idle(_ g: GymState) -> some View {
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(min(g.n7, 4)), in: 0...4) { Image(systemName: "dumbbell.fill") } currentValueLabel: { Text("\(g.n7)") }.gaugeStyle(.accessoryCircular).widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) { Image(systemName: "dumbbell.fill").font(.system(size: 11, weight: .semibold)); Text("Gym · \(g.n7) this week").font(.system(size: 13, weight: .semibold)).lineLimit(1) }.widgetAccentable()
                Text(g.npN.isEmpty ? "No plan yet" : "Next: \(g.npN)").font(.system(size: 12)).lineLimit(1)
                Text(g.npX.prefix(2).joined(separator: ", ")).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1)
            }.frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 4) {
                DMKicker(text: "Gym · \(g.n7) in 7 days", color: gymColor)
                Text(g.npN.isEmpty ? "Pick a plan" : g.npN).font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                ForEach(Array(g.npX.prefix(family == .systemSmall ? 2 : 4).enumerated()), id: \.offset) { _, n in
                    Text("· \(n)").font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 0)
                if g.npK.isEmpty {
                    Link(destination: gymURL) { BodyButton(text: "Open Gym", symbol: "arrow.up.forward", color: gymColor) }
                } else {
                    Button(intent: TapIntent(app: "dp", kind: "gym_plan", note: g.npK)) {
                        BodyButton(text: family == .systemSmall ? "Start" : "Start \(g.npN)", symbol: "play.fill", color: gymColor, filled: true)
                    }.buttonStyle(.plain)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private func session(_ g: GymState) -> some View {
        let c = g.current
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(min(g.sets, max(g.planned, 1))), in: 0...Double(max(g.planned, 1))) { Image(systemName: "dumbbell.fill") } currentValueLabel: { Text("\(g.sets)") }
                .gaugeStyle(.accessoryCircular).widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text(c.map { "\($0.n) · \($0.progress)" } ?? "All sets done ✓").font(.system(size: 13, weight: .semibold)).lineLimit(1).widgetAccentable()
                if let c { Text(c.setText).font(.system(size: 13)).monospacedDigit() }
                if let r = g.resting(e.date) { (Text("Rest ") + Text(timerInterval: e.date...r, countsDown: true)).font(.system(size: 12)).monospacedDigit() }
                else { Text("\(g.sets) sets · \(g.vol) kg").font(.system(size: 11)).foregroundStyle(.secondary) }
            }.frame(maxWidth: .infinity, alignment: .leading)
        case .systemSmall:
            VStack(alignment: .leading, spacing: 3) {
                DMKicker(text: g.name ?? "Gym", color: gymColor)
                if let c {
                    Text(c.n).font(.system(size: 15, weight: .bold)).lineLimit(2).minimumScaleFactor(0.7)
                    Text("\(c.progress) · \(c.setText)").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                    RestLine(g: g, now: e.date)
                    Spacer(minLength: 0)
                    GymSetButton(x: c, short: true)
                } else {
                    Label("Session done", systemImage: "checkmark.seal.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(WidgetUIPalette.positive)
                    Text("\(g.sets) sets · \(g.vol) kg").font(.system(size: 12)).foregroundStyle(.secondary)
                    Spacer(minLength: 0)
                }
            }
        default:
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    DMKicker(text: g.name ?? "Gym", color: gymColor)
                    if let c {
                        Text(c.n).font(.system(size: 16, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                        HStack(spacing: 3) {
                            Text(c.progress)
                            if c.up { Text("·"); Image(systemName: "arrow.up").font(.system(size: 10, weight: .bold)); Text("up a step") }
                        }.font(.system(size: 12, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1)
                        DMBig(text: c.setText, size: 22)
                        RestLine(g: g, now: e.date)
                        Spacer(minLength: 0)
                        GymSetButton(x: c)
                    } else {
                        Label("Every set done", systemImage: "checkmark.seal.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(WidgetUIPalette.positive)
                        Spacer(minLength: 0)
                    }
                    if g.on == nil && g.has {
                        Button(intent: TapIntent(app: "dp", kind: "start:gym")) { BodyButton(text: "Start the Gym timer", symbol: "timer", color: gymColor) }.buttonStyle(.plain)
                    }
                }
                VStack(alignment: .leading, spacing: family == .systemLarge ? 7 : 4) {
                    if let on = g.on {
                        HStack(spacing: 3) {
                            Image(systemName: "timer").font(.system(size: 11, weight: .bold))
                            upTimer(on).lineLimit(1).minimumScaleFactor(0.72)
                        }.font(.system(size: 12, weight: .bold)).monospacedDigit().foregroundStyle(gymColor)
                    }
                    let limit = family == .systemLarge ? 8 : 4
                    let start = g.cur >= 0 ? max(0, min(g.cur - 1, g.ex.count - limit)) : 0
                    let slice: [(offset: Int, element: GymEx)] = g.ex.isEmpty ? [] : Array(Array(g.ex.enumerated())[start..<min(g.ex.count, start + limit)])
                    ForEach(slice, id: \.offset) { i, x in
                        HStack(spacing: 5) {
                            Image(systemName: x.done ? "checkmark.circle.fill" : i == g.cur ? "arrow.right.circle.fill" : "circle")
                                .font(.system(size: 12)).foregroundStyle(x.done ? WidgetUIPalette.positive : i == g.cur ? gymColor : .secondary)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(x.n).font(.system(size: 12, weight: i == g.cur ? .bold : .regular)).lineLimit(1).minimumScaleFactor(0.7).strikethrough(x.done)
                                if family == .systemLarge { Text("\(x.s)\(x.of > 0 ? "/\(x.of)" : "") sets · \(x.setText)").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1) }
                            }
                        }
                    }
                    Spacer(minLength: 0)
                    Text("\(g.sets) sets · \(g.vol) kg").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

struct GymWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.gym", provider: GymProvider()) { e in
            gate(e) { GymView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(gymURL)
        }
        .configurationDisplayName("Gym")
        .description("Your session set by set: the next set's weight and reps, a rest countdown, + Set in one tap. Before you start: the next plan, with Start.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - Fuel

private let fuelColor = WidgetUIPalette.positive
private let fuelURL = URL(string: "doctorme://dp#s/fuel")!

struct FuelState {
    let p: Double, pg: Double, k: Double, kg: Double, w: Double, wg: Double, gl: Double
    let n: Int
    let last: Date?
    let nxK: String?, nxN: String, nxP: Double, nxW: String
    let foods: [(k: String, n: String, p: Double)]
    init(_ s: J) {
        let f = s["fuel"]
        p = f["p"].num ?? 0; pg = max(1, f["pg"].num ?? 140); k = f["k"].num ?? 0; kg = f["kg"].num ?? 0
        w = f["w"].num ?? 0; wg = f["wg"].num ?? 0; gl = max(50, f["gl"].num ?? 250); n = f["n"].int
        last = (f["la"].num ?? 0) > 0 ? Date(ms: f["la"].num ?? 0) : nil
        nxK = f["nx"].isNil ? nil : f["nx"]["k"].str; nxN = f["nx"]["n"].str ?? ""; nxP = f["nx"]["p"].num ?? 0; nxW = f["nx"]["w"].str ?? ""
        foods = s["food"].arr.compactMap { x in x["k"].str.map { (k: $0, n: x["n"].str ?? "", p: x["p"].num ?? 0) } }
    }
    var gap: Double { max(0, pg - p) }
    var litres: String { String(format: "%.1f", w / 1000) }
    var goalL: String { String(format: "%.1f", wg / 1000) }
}

private struct FuelBar: View {
    let label: String, value: String, frac: Double, color: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack {
                Text(label).font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
                Spacer(minLength: 2)
                Text(value).font(.system(size: 11, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(color.opacity(0.2))
                    if frac > 0 {
                        Capsule().fill(color).frame(width: max(4, geo.size.width * min(1, frac))).widgetAccentable()
                    }
                }
            }.frame(height: 6)
        }
    }
}

private struct ProteinRing: View {
    let f: FuelState
    var size: CGFloat = 22
    var body: some View {
        ZStack {
            DMRing(progress: f.p / f.pg, color: fuelColor, width: 7)
            VStack(spacing: -2) {
                DMBig(text: "\(Int(f.p))", size: size)
                Text("of \(Int(f.pg)) g").font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary)
            }
        }
    }
}

struct FuelView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    private func water(_ f: FuelState) -> some View {
        Button(intent: QuickTapIntent(kind: "water", val: f.gl)) { BodyButton(text: "+\(Int(f.gl)) ml", symbol: "drop.fill", color: WidgetUIPalette.water) }.buttonStyle(.plain)
    }
    @ViewBuilder private func next(_ f: FuelState) -> some View {
        if let k = f.nxK, !k.isEmpty {
            Button(intent: QuickTapIntent(kind: k)) { BodyButton(text: "\(f.nxN) · \(Int(f.nxP)) g", symbol: "plus", color: fuelColor, filled: true) }.buttonStyle(.plain)
        }
    }

    var body: some View {
        let f = FuelState(e.s)
        switch family {
        case .accessoryCircular:
            Gauge(value: min(f.p, f.pg), in: 0...f.pg) { Image(systemName: "fork.knife") } currentValueLabel: { Text("\(Int(f.p))") }.gaugeStyle(.accessoryCircular).widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) { Image(systemName: "fork.knife").font(.system(size: 11, weight: .semibold)); Text("\(Int(f.p)) of \(Int(f.pg)) g protein").font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8) }.widgetAccentable()
                Gauge(value: min(f.p, f.pg), in: 0...f.pg) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity)
                HStack(spacing: 4) {
                    if f.kg > 0 { Text("\(Int(f.k)) kcal") }
                    if f.kg > 0 && (f.wg > 0 || f.w > 0) { Text("·") }
                    if f.wg > 0 || f.w > 0 { Image(systemName: "drop.fill").font(.system(size: 9)); Text("\(f.litres) L") }
                }.font(.system(size: 11)).lineLimit(1)
            }.frame(maxWidth: .infinity, alignment: .leading)
        case .systemSmall:
            VStack(spacing: 6) {
                HStack {
                    DMKicker(text: "Fuel", color: fuelColor)
                    Spacer()
                    Text(f.gap > 0 ? "\(Int(f.gap)) g to go" : "✓").font(.system(size: 10, weight: .bold)).foregroundStyle(.secondary)
                }
                ProteinRing(f: f).frame(width: 74, height: 74)
                if let k = f.nxK, !k.isEmpty { next(f) } else { water(f) }
            }
        default:
            HStack(alignment: .top, spacing: 12) {
                VStack(spacing: 6) {
                    DMKicker(text: "Fuel", color: fuelColor)
                    ProteinRing(f: f, size: 24).frame(width: 86, height: 86)
                    Text(f.n == 0 ? "No meals yet" : "\(f.n) meal\(f.n == 1 ? "" : "s")").font(.system(size: 10)).foregroundStyle(.secondary)
                }
                VStack(alignment: .leading, spacing: 6) {
                    if f.kg > 0 { FuelBar(label: "Calories", value: "\(Int(f.k)) / \(Int(f.kg))", frac: f.k / f.kg, color: WidgetUIPalette.warning) }
                    FuelBar(label: "Water", value: f.wg > 0 ? "\(f.litres) / \(f.goalL) L" : "\(f.litres) L", frac: f.wg > 0 ? f.w / f.wg : 0, color: WidgetUIPalette.water)
                    if family == .systemLarge, let l = f.last {
                        (Text("Last meal ") + Text(l, style: .relative) + Text(" ago")).font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 6) { next(f); water(f) }
                    if family == .systemLarge {
                        let more = f.foods.filter { $0.k != f.nxK }.prefix(4)
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) {
                            ForEach(Array(more.enumerated()), id: \.offset) { _, x in
                                Button(intent: QuickTapIntent(kind: x.k)) { BodyButton(text: "\(x.n) · \(Int(x.p)) g", symbol: "plus", color: fuelColor) }.buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
        }
    }
}

struct FuelWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.fuel", provider: DPSnapProvider()) { e in
            gate(e) { FuelView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(fuelURL)
        }
        .configurationDisplayName("Fuel")
        .description("Protein and calories against your goals, and water. One tap logs the food that closes the gap, or a glass.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - Battery

private let moodWords = ["", "Empty", "Low", "OK", "Good", "Full"]
private let moodColors = ["#64748b", "#ff453a", "#ff9f0a", "#ffd60a", "#a3e635", "#30d158"].map { Color(hex: $0) }

private struct MoodButton: View {
    @Environment(\.widgetRenderingMode) private var mode
    let n: Int, on: Bool
    var tall = false
    var body: some View {
        // Tinted and Clear modes turn a solid fill into a blank block: there the picked one is outlined.
        let full = mode == .fullColor
        Button(intent: QuickTapIntent(kind: "mood:\(n)")) {
            VStack(spacing: 1) {
                Text("\(n)").font(.system(size: tall ? 16 : 13, weight: .bold, design: .rounded))
                if tall { Text(moodWords[n]).font(.system(size: 8, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6) }
            }
            .frame(maxWidth: .infinity, minHeight: tall ? 40 : 28)
            .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(moodColors[n].opacity(full ? (on ? 0.95 : 0.22) : 0.12)))
            .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).stroke(Color.primary.opacity(!full && on ? 0.9 : 0), lineWidth: 2))
            .foregroundStyle(full && on ? Color.black : Color.primary)
        }
        .buttonStyle(.plain)
    }
}

struct BatteryView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        let v = e.s["mood"].isNil ? 0 : min(5, max(0, e.s["mood"].int)), m7 = e.s["m7"].arr.map { min(5, max(0, $0.int)) }
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(v), in: 0...5) { Image(systemName: "battery.75percent") } currentValueLabel: { Text(v > 0 ? "\(v)" : "–") }.gaugeStyle(.accessoryCircular).widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 4) { Image(systemName: "battery.75percent").font(.system(size: 11, weight: .semibold)); Text(v > 0 ? "Battery \(v)/5 · \(moodWords[v])" : "How full are you?").font(.system(size: 12, weight: .semibold)).lineLimit(1) }.widgetAccentable()
                if v == 0 {
                    HStack(spacing: 5) {
                        ForEach([(2, "Low"), (3, "OK"), (5, "Full")], id: \.0) { n, label in
                            Button(intent: QuickTapIntent(kind: "mood:\(n)")) {
                                Text(label).font(.system(size: 12, weight: .bold, design: .rounded)).lineLimit(1)
                                    .frame(maxWidth: .infinity, minHeight: 28)
                                    .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.primary.opacity(0.16)))
                            }.buttonStyle(.plain)
                        }
                    }
                } else {
                    HStack(spacing: 5) {
                        Button(intent: QuickTapIntent(kind: "mood:\(max(1, v - 1))")) {
                            Image(systemName: "minus").font(.system(size: 12, weight: .bold))
                                .frame(maxWidth: .infinity, minHeight: 28)
                                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.primary.opacity(v <= 1 ? 0.08 : 0.16)))
                        }.buttonStyle(.plain).disabled(v <= 1)
                        Button(intent: QuickTapIntent(kind: "mood:\(v)")) {
                            Text("\(v)/5").font(.system(size: 13, weight: .bold, design: .rounded)).monospacedDigit()
                                .frame(maxWidth: .infinity, minHeight: 28)
                                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.primary.opacity(0.28)))
                                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(Color.primary.opacity(0.7), lineWidth: 1.2))
                        }.buttonStyle(.plain)
                        Button(intent: QuickTapIntent(kind: "mood:\(min(5, v + 1))")) {
                            Image(systemName: "plus").font(.system(size: 12, weight: .bold))
                                .frame(maxWidth: .infinity, minHeight: 28)
                                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.primary.opacity(v >= 5 ? 0.08 : 0.16)))
                        }.buttonStyle(.plain).disabled(v >= 5)
                    }
                }
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline) {
                    DMKicker(text: "Battery", color: v > 0 ? moodColors[v] : .secondary)
                    Spacer()
                    Text(v > 0 ? "\(v)/5 · \(moodWords[v])" : "Not said today").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary).lineLimit(1)
                }
                if family != .systemSmall, m7.count == 7 {
                    HStack(alignment: .bottom, spacing: 4) {
                        ForEach(0..<7, id: \.self) { i in
                            VStack(spacing: 2) {
                                Capsule().fill(m7[i] > 0 ? moodColors[m7[i]] : Color.secondary.opacity(0.2)).frame(height: max(4, CGFloat(m7[i]) * 5))
                                Text(DMSnap.lastSeven(for: e.s)[i]).font(.system(size: 8)).foregroundStyle(.secondary)
                            }
                        }
                    }
                    .frame(height: 36, alignment: .bottom)
                }
                Spacer(minLength: 0)
                HStack(spacing: 4) { ForEach(1...5, id: \.self) { n in MoodButton(n: n, on: n == v, tall: family != .systemSmall) } }
            }
        }
    }
}

struct BatteryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.battery", provider: DPSnapProvider()) { e in
            gate(e) { BatteryView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#s/ready"))
        }
        .configurationDisplayName("Battery")
        .description("How full you are today, 1 to 5, in one tap, and your last 7 days. It feeds what DayPulse learns about your days.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - PG27 list

struct PGItem {
    let k: String, t: String, s: String, kind: String
    let m: Int
    let ok: Bool
    init(_ j: J) { k = j["k"].str ?? ""; t = j["t"].str ?? ""; s = j["s"].str ?? ""; kind = j["kind"].str ?? ""; m = j["m"].int; ok = j["ok"].bool }
    var url: URL { URL(string: "doctorme://pg?open=\(k.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? k)") ?? URL(string: "doctorme://pg")! }
}

private let pgColor = WidgetUIPalette.pg27

private struct PGItemRow: View {
    let x: PGItem
    var compact = false
    var body: some View {
        HStack(spacing: 8) {
            Link(destination: x.url) {
                HStack(spacing: 6) {
                    Glyph(emoji: x.kind == "rev" ? "🔁" : "🎬", size: 13)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(x.t).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.75).strikethrough(x.ok).foregroundStyle(x.ok ? .secondary : .primary)
                        if !compact { Text("\(x.s)\(x.m > 0 ? " · \(x.m)m" : "")").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1) }
                    }
                    Spacer(minLength: 0)
                }
            }
            if x.ok {
                Image(systemName: "checkmark.circle.fill").font(.system(size: 18)).foregroundStyle(WidgetUIPalette.positive)
            } else {
                Button(intent: QuickTapIntent(app: "pg", kind: "pg_done", note: x.k)) {
                    Image(systemName: "circle").font(.system(size: 18, weight: .semibold)).foregroundStyle(pgColor)
                }.buttonStyle(.plain)
            }
        }
    }
}

struct PGListView: View {
    @Environment(\.widgetFamily) private var family
    let e: SnapEntry

    var body: some View {
        let items = e.s["rv"].arr.map(PGItem.init).filter { !$0.k.isEmpty }
        let done = e.s["rvDone"].int, n = e.s["rvN"].int, left = items.filter { !$0.ok }
        if !e.ok { Need(text: "Not connected to the app", why: e.why) }
        else if e.s.isNil { Need(text: "Open PG27 in DoctorMe once") }
        else {
            switch family {
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Text("PG27 · \(done) of \(n) done").font(.system(size: 12, weight: .semibold)).lineLimit(1).widgetAccentable()
                    ForEach(Array(left.prefix(2).enumerated()), id: \.offset) { _, x in
                        HStack(spacing: 4) {
                            Image(systemName: x.kind == "rev" ? "repeat" : "play.rectangle.fill").font(.system(size: 10, weight: .semibold))
                            Text(x.t).font(.system(size: 12)).lineLimit(1)
                        }
                    }
                    if left.isEmpty { Text("All done for today ✓").font(.system(size: 12)) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            case .systemSmall:
                VStack(alignment: .leading, spacing: 4) {
                    DMKicker(text: "PG27 · \(done)/\(n)", color: pgColor)
                    if let x = left.first {
                        Text(x.t).font(.system(size: 14, weight: .bold)).lineLimit(3).minimumScaleFactor(0.7)
                        Text(x.s).font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1)
                        Spacer(minLength: 0)
                        Button(intent: QuickTapIntent(app: "pg", kind: "pg_done", note: x.k)) { BodyButton(text: "Done", symbol: "checkmark", color: pgColor, filled: true) }.buttonStyle(.plain)
                    } else {
                        Spacer(minLength: 0)
                        Label(n > 0 ? "All done" : "Nothing due", systemImage: "checkmark.seal.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(WidgetUIPalette.positive)
                        Spacer(minLength: 0)
                    }
                }
            default:
                VStack(alignment: .leading, spacing: family == .systemLarge ? 8 : 5) {
                    HStack {
                        DMKicker(text: "PG27 today", color: pgColor)
                        Spacer()
                        Text("\(done) of \(n) done").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary)
                    }
                    if items.isEmpty {
                        Spacer(minLength: 0)
                        Text("No revisions or lectures due today.").font(.system(size: 12)).foregroundStyle(.secondary)
                        Spacer(minLength: 0)
                    } else {
                        let ordered = left + items.filter(\.ok)
                        ForEach(Array(ordered.prefix(family == .systemLarge ? 8 : 3).enumerated()), id: \.offset) { _, x in
                            PGItemRow(x: x, compact: family != .systemLarge && items.count > 2)
                        }
                        Spacer(minLength: 0)
                    }
                }
            }
        }
    }
}

struct PGListWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.pglist", provider: SnapProvider(app: "pg")) { e in
            PGListView(e: e)
                .containerBackground(for: .widget) { WidgetUIBackground(app: .pg27) }
                .widgetURL(URL(string: "doctorme://pg"))
        }
        .configurationDisplayName("PG27 list")
        .description("Today's revisions and new lectures. Tick one off right here, or tap it to open it in PG27.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}
