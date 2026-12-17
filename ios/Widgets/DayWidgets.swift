// DoctorMe's main widgets, built around what you planned against what it really took:
// - Today: your to-dos and the Floor in one list. Tap one: "Starting now" runs its timer (with the
//   Lock Screen timer), "Already done" ticks it. The running one shows its clock against its plan.
// - Now: the one running (clock, plan, Done), or the next one with Start and Done.
// - Log: one-tap counters you choose (water, habits, urge beaten for each habit, gum, foods, the shutdown).
// - Day: today's score, plan against what it took, and how far over plan you usually run.
// Taps that don't start or stop a timer run inside the widget (QuickTapIntent), so they redraw at
// once; asking "starting or done?" never leaves the widget. Stealth names only, no private habit.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - One row of today

struct DayItem {
    let k: String, i: String, n: String
    let e: Double?, u: Double?, tk: Double
    let ok: Bool, run: Bool, floor: Bool, missed: Bool
    let at: J
    /// Its time (minutes after midnight), or where the plan fits one with no time (approx).
    let atMin: Double?, approx: Bool
    init(_ x: J) {
        k = x["k"].str ?? ""; i = x["i"].str ?? "•"; n = x["n"].str ?? ""
        e = x["e"].num; u = x["u"].num; tk = x["tk"].num ?? 0
        ok = x["ok"].bool; run = x["run"].bool; floor = x["f"].bool; at = x["at"]; missed = x["ms"].bool
        if let m = x["at"].num { atMin = m; approx = false } else if let p = x["pa"].num { atMin = p; approx = true } else { atMin = nil; approx = false }
    }
    /// What it should take: your plan, else what it usually takes you.
    var plan: Double? { e ?? u }
    /// "+7m" / "−5m" / "on plan" for a finished one with both numbers.
    var gap: (String, Color)? {
        guard ok, tk > 0, let p = plan, p > 0 else { return nil }
        let g = tk - p
        if abs(g) < 3 { return ("on plan", WidgetUIPalette.positive) }
        return g > 0 ? ("+\(dur(g))", g > p * 0.25 ? WidgetUIPalette.danger : WidgetUIPalette.warning) : ("−\(dur(-g))", WidgetUIPalette.positive)
    }
}

enum Today {
    static func items(_ s: J) -> [DayItem] { s["day"].arr.map(DayItem.init).filter { !$0.k.isEmpty } }
    /// The running one: its key, when this stretch started, what ran before it today, its plan.
    static func live(_ s: J) -> (k: String, i: String, n: String, start: Date, plan: Double?)? {
        let lt = s["lt"]
        guard !lt.isNil, let k = lt["k"].str, let a = lt["a"].num else { return nil }
        // The clock counts everything it took today, not just this stretch.
        let start = Date(ms: a).addingTimeInterval(-(lt["b"].num ?? 0) * 60)
        return (k, lt["i"].str ?? "⏱", lt["n"].str ?? "", start, lt["e"].num)
    }
}

// MARK: - "Starting now, or already done?" (kept inside the widget, never wakes the app)

enum Ask {
    private static let key = "ask.item"
    static func get() -> String? {
        let d = UserDefaults.standard
        guard let k = d.string(forKey: key), Date().timeIntervalSince1970 - d.double(forKey: key + ".at") < 90 else { return nil }
        return k
    }
    static func set(_ k: String?) {
        let d = UserDefaults.standard
        d.set(k, forKey: key); d.set(Date().timeIntervalSince1970, forKey: key + ".at")
    }
}

struct AskIntent: AppIntent {
    static var title: LocalizedStringResource = "Starting or done?"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Item") var item: String
    init() {}
    init(_ item: String) { self.item = item }
    func perform() async throws -> some IntentResult {
        Ask.set(item.isEmpty || Ask.get() == item ? nil : item)
        WidgetCenter.shared.reloadTimelines(ofKind: "dm.today")
        WidgetCenter.shared.reloadTimelines(ofKind: "dm.now")
        return .result()
    }
}

/// "Stop it: completed, not done yet, or started by mistake?" Asked inside the widget, never wakes the app.
enum StopAsk {
    private static let key = "stop.item"
    static func get() -> String? {
        let d = UserDefaults.standard
        guard let k = d.string(forKey: key), Date().timeIntervalSince1970 - d.double(forKey: key + ".at") < 90 else { return nil }
        return k
    }
    static func set(_ k: String?) {
        let d = UserDefaults.standard
        d.set(k, forKey: key); d.set(Date().timeIntervalSince1970, forKey: key + ".at")
    }
}

struct StopAskIntent: AppIntent {
    static var title: LocalizedStringResource = "Stop the timer?"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Item") var item: String
    init() {}
    init(_ item: String) { self.item = item }
    func perform() async throws -> some IntentResult {
        StopAsk.set(item.isEmpty || StopAsk.get() == item ? nil : item)
        WidgetCenter.shared.reloadTimelines(ofKind: "dm.today")
        WidgetCenter.shared.reloadTimelines(ofKind: "dm.now")
        return .result()
    }
}

/// The three ways a to-do's timer can stop, each one tap: done, not done yet (minutes kept), or a
/// start by mistake (gone without a trace). ✕ keeps it running.
private struct StopChoices: View {
    let k: String, n: String
    var stacked = false
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 4) {
                Text("Stop \(n)?").font(.system(size: 12, weight: .semibold)).lineLimit(1)
                Spacer(minLength: 0)
                Button(intent: StopAskIntent("")) { Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary).frame(width: 26, height: 22) }
                    .buttonStyle(.plain).accessibilityLabel("Keep running")
            }
            let L = Group {
                Button(intent: TapIntent(app: "dp", kind: "task_done", note: k)) { ActionChip(text: "Completed", symbol: "checkmark", color: WidgetUIPalette.positive, filled: true) }.buttonStyle(.plain)
                Button(intent: TapIntent(app: "dp", kind: "task_stop", note: k)) { ActionChip(text: "Not done yet", symbol: "pause.fill", color: dmTeal) }.buttonStyle(.plain)
                Button(intent: TapIntent(app: "dp", kind: "task_cancel", note: k)) { ActionChip(text: "By mistake", symbol: "arrow.uturn.backward", color: WidgetUIPalette.warning) }.buttonStyle(.plain)
            }
            if stacked { VStack(spacing: 4) { L } } else { HStack(spacing: 5) { L } }
        }
    }
}

/// Just ticked: for 30 seconds, one tap opens it again.
private struct UndoRow: View {
    let it: DayItem
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "checkmark.circle.fill").font(.system(size: 17)).foregroundStyle(dmTeal).widgetAccentable()
            Glyph(emoji: it.i, size: 13)
            Text(it.n).font(.system(size: 13, weight: .medium)).strikethrough().foregroundStyle(.secondary).lineLimit(1)
            Spacer(minLength: 4)
            Button(intent: TapIntent(app: "dp", kind: "task_undo", note: it.k)) { ActionChip(text: "Undo", symbol: "arrow.uturn.backward", color: WidgetUIPalette.warning).frame(width: 78) }.buttonStyle(.plain)
        }
        .frame(minHeight: 26)
    }
}

/// The to-do ticked in the last 30 seconds (from a widget or the card), if any.
func recentUndo(_ e: PickEntry) -> String? {
    let u = e.s["undo"]
    guard let k = u["k"].str, let at = u["at"].num else { return nil }
    let age = e.date.timeIntervalSince1970 - at / 1000
    return age >= -5 && age < 30 ? k : nil
}

// MARK: - Small parts

private struct PlanText: View {
    let it: DayItem
    var body: some View {
        if it.ok {
            HStack(spacing: 3) {
                if it.tk > 0 { Text(dur(it.tk)).foregroundStyle(.secondary) }
                if let g = it.gap { Text(g.0).foregroundStyle(g.1) }
            }
        } else if it.tk > 0 {
            Text(it.plan.map { "\(dur(it.tk)) / \(dur($0))" } ?? "\(dur(it.tk)) so far").foregroundStyle(.secondary)
        } else if let e = it.e {
            Text(dur(e)).foregroundStyle(.secondary)
        } else if let u = it.u {
            Text("~\(dur(u))").foregroundStyle(.secondary)
        }
    }
}

private struct ActionChip: View {
    let text: String, symbol: String, color: Color
    var filled = false
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        Label(text, systemImage: symbol).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity, minHeight: 28)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(mode == .fullColor ? color.opacity(filled ? 0.9 : 0.22) : Color.primary.opacity(filled ? 0.20 : 0.10)))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(filled && mode != .fullColor ? 0.8 : 0), lineWidth: 1.5))
            .foregroundStyle(filled && mode == .fullColor ? Color.black : Color.primary)
    }
}

/// The running one: its clock against its plan, filling as it goes, and Done.
private struct LiveRow: View {
    @Environment(\.widgetRenderingMode) private var mode
    let live: (k: String, i: String, n: String, start: Date, plan: Double?)
    var compact = false
    var body: some View {
        if StopAsk.get() == live.k {
            StopChoices(k: live.k, n: live.n)
                .padding(8)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(dmTeal.opacity(0.16)))
        } else { running }
    }
    private var running: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Glyph(emoji: live.i, size: 14)
                Text(live.n).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                Spacer(minLength: 4)
                upTimer(live.start).font(.system(size: 15, weight: .bold, design: .rounded)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                    .multilineTextAlignment(.trailing).frame(maxWidth: 64, alignment: .trailing)
            }
            HStack(spacing: 8) {
                if let p = live.plan, p > 0 {
                    ProgressView(timerInterval: live.start...live.start.addingTimeInterval(p * 60), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                        .tint(dmTeal).widgetAccentable()
                    Text("plan \(dur(p))").font(.system(size: 10)).foregroundStyle(.secondary).fixedSize()
                } else {
                    Text("no plan set · it learns from this").font(.system(size: 10)).foregroundStyle(.secondary)
                    Spacer(minLength: 0)
                }
                Button(intent: TapIntent(app: "dp", kind: "task_done", note: live.k)) {
                    Label("Done", systemImage: "checkmark").font(.system(size: 12, weight: .bold))
                        .padding(.horizontal, 10).frame(minHeight: 26)
                        .background(Capsule().fill(mode == .fullColor ? dmTeal : Color.primary.opacity(0.20)))
                        .overlay(Capsule().stroke(Color.primary.opacity(mode == .fullColor ? 0 : 0.45), lineWidth: 1))
                        .foregroundStyle(mode == .fullColor ? Color.black : Color.primary)
                }
                .buttonStyle(.plain)
                // Stop asks first (completed, not done yet, or by mistake), right here in the widget.
                Button(intent: StopAskIntent(live.k)) {
                    Image(systemName: "stop.fill").font(.system(size: 11, weight: .bold))
                        .frame(width: 32, height: 26)
                        .background(Capsule().fill(Color.primary.opacity(mode == .fullColor ? 0.14 : 0.10)))
                        .overlay(Capsule().stroke(Color.primary.opacity(mode == .fullColor ? 0 : 0.45), lineWidth: 1))
                        .foregroundStyle(Color.primary)
                }
                .buttonStyle(.plain).accessibilityLabel("Stop")
            }
        }
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(dmTeal.opacity(0.16)))
    }
}

/// A row that asks: starting now, or already done?
private struct AskRow: View {
    let it: DayItem
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Glyph(emoji: it.i, size: 13)
                Text(it.n).font(.system(size: 12, weight: .semibold)).lineLimit(1)
                Spacer(minLength: 0)
                Button(intent: AskIntent("")) { Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary).frame(width: 24, height: 20) }.buttonStyle(.plain)
            }
            HStack(spacing: 6) {
                Button(intent: TapIntent(app: "dp", kind: "task", note: it.k)) { ActionChip(text: "Starting now", symbol: "play.fill", color: dmTeal, filled: true) }.buttonStyle(.plain)
                Button(intent: QuickTapIntent(kind: "task_done", note: it.k)) { ActionChip(text: "Already done", symbol: "checkmark", color: WidgetUIPalette.positive) }.buttonStyle(.plain)
            }
        }
        .padding(6)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.primary.opacity(0.06)))
    }
}

private struct ItemRow: View {
    let it: DayItem
    var body: some View {
        Button(intent: AskIntent(it.k)) {
            HStack(spacing: 8) {
                Image(systemName: it.ok ? "checkmark.circle.fill" : "circle").font(.system(size: 17))
                    .foregroundStyle(it.ok ? dmTeal : .secondary).widgetAccentable()
                // Its start time ("~" = where the plan fits it; red = its time went by).
                Text(it.atMin.map { (it.approx ? "~" : "") + hm($0) } ?? "")
                    .font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.8)
                    .foregroundStyle(it.missed ? WidgetUIPalette.danger : .secondary)
                    .frame(width: 50, alignment: .leading)
                Glyph(emoji: it.i, size: 13)
                Text(it.n).font(.system(size: 13, weight: .medium)).strikethrough(it.ok).foregroundStyle(it.ok ? .secondary : .primary).lineLimit(1)
                Spacer(minLength: 4)
                PlanText(it: it).font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1)
            }
            .frame(minHeight: 24)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(it.ok)
    }
}

// MARK: - Today

struct TodayView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let all = Today.items(e.s), live = Today.live(e.s)
        let rest = all.filter { $0.k != live?.k }
        let done = all.filter(\.ok).count
        let room = family == .systemLarge ? (live == nil ? 10 : 8) : (live == nil ? 4 : 2)
        let open = rest.filter { !$0.ok }
        // The question goes once its item has started or is done (it is then the live row, or ticked).
        let ask = Ask.get().flatMap { k in open.contains { $0.k == k } ? k : nil }
        let shown = Array((open + rest.filter(\.ok)).prefix(ask == nil ? room : room - 1))
        let pv = e.s["pv"]
        VStack(alignment: .leading, spacing: family == .systemLarge ? 6 : 4) {
            HStack(alignment: .firstTextBaseline) {
                DMKicker(text: "Today · \(done)/\(all.count)", color: dmTeal)
                Spacer()
                if let t = pv["tk"].num, let p = pv["e"].num, p > 0 {
                    Text("planned \(dur(p)) · took \(dur(t))").font(.system(size: 10, weight: .semibold)).foregroundStyle(t > p + 3 ? WidgetUIPalette.warning : .secondary).lineLimit(1)
                }
            }
            if let l = live { LiveRow(live: l) }
            if all.isEmpty { Spacer(); Text("Nothing on today's list. Add to-dos in DayPulse.").font(.system(size: 12)).foregroundStyle(.secondary); Spacer() }
            let undoK = recentUndo(e)
            ForEach(Array(shown.enumerated()), id: \.offset) { _, it in
                if it.k == ask && !it.ok { AskRow(it: it) } else if it.ok && it.k == undoK { UndoRow(it: it) } else { ItemRow(it: it) }
            }
            Spacer(minLength: 0)
            if family == .systemLarge, !open.isEmpty {
                // What's left, plainly: how many, how long they take, and how many slipped past their time.
                let left = open.reduce(0.0) { $0 + ($1.plan ?? 0) }, miss = open.filter(\.missed).count
                Text("\(open.count) left\(left > 0 ? " · about \(dur(left))" : "")\(miss > 0 ? " · \(miss) past their time" : "")")
                    .font(.system(size: 10)).foregroundStyle(.secondary)
            }
        }
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.today", provider: DPSnapProvider()) { e in
            gate(e) { if e.s["day"].isNil { Need(text: "Open DoctorMe once to fill this in") } else { TodayView(e: e) } }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#today"))
        }
        .configurationDisplayName("Today")
        .description("Your to-dos and the Floor. Tap one: Starting now runs its timer, Already done ticks it. Planned against what it took.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - Now

struct NowView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let all = Today.items(e.s), live = Today.live(e.s), next = all.first { !$0.ok && !$0.run }
        let done = all.filter(\.ok).count
        switch family {
        case .systemMedium, .systemLarge:
            IdealNowView(e: e)
        case .accessoryCircular:
            if let l = live, let p = l.plan, p > 0 {
                ProgressView(timerInterval: l.start...l.start.addingTimeInterval(p * 60), countsDown: false) { Image(systemName: glyphSymbol(l.i)) } currentValueLabel: { Image(systemName: glyphSymbol(l.i)) }
                    .progressViewStyle(.circular).widgetAccentable()
            } else {
                Gauge(value: Double(done), in: 0...Double(max(1, all.count))) { Image(systemName: "checklist") } currentValueLabel: { Text("\(done)") }
                    .gaugeStyle(.accessoryCircularCapacity)
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                if let l = live {
                    Text(l.n).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    upTimer(l.start).font(.system(size: 17, weight: .bold, design: .rounded)).monospacedDigit().widgetAccentable()
                    Text(l.plan.map { "plan \(dur($0))" } ?? "running").font(.system(size: 11)).foregroundStyle(.secondary)
                } else if let n = next {
                    Text("Next").font(.system(size: 11)).foregroundStyle(.secondary)
                    Text(n.n).font(.system(size: 14, weight: .semibold)).lineLimit(2).widgetAccentable()
                    if let p = n.plan { Text(dur(p)).font(.system(size: 11)).foregroundStyle(.secondary) }
                } else {
                    Label("All done · \(done)/\(all.count)", systemImage: "checkmark.seal.fill").font(.system(size: 13, weight: .semibold))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 4) {
                if let l = live, StopAsk.get() == l.k {
                    StopChoices(k: l.k, n: l.n, stacked: true)
                } else if let l = live {
                    DMKicker(text: "Now", color: dmTeal)
                    HStack(spacing: 5) {
                        Glyph(emoji: l.i, size: 13)
                        Text(l.n).font(.system(size: 13, weight: .semibold)).lineLimit(2) }
                    upTimer(l.start).font(.system(size: 26, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                    if let p = l.plan, p > 0 {
                        ProgressView(timerInterval: l.start...l.start.addingTimeInterval(p * 60), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(dmTeal).widgetAccentable()
                        Text("plan \(dur(p))").font(.system(size: 10)).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 5) {
                        Button(intent: TapIntent(app: "dp", kind: "task_done", note: l.k)) { ActionChip(text: "Done", symbol: "checkmark", color: dmTeal, filled: true) }.buttonStyle(.plain)
                        Button(intent: StopAskIntent(l.k)) { ActionChip(text: "", symbol: "stop.fill", color: Color.primary).frame(width: 40) }.buttonStyle(.plain).accessibilityLabel("Stop")
                    }
                } else if let n = next {
                    if let uk = recentUndo(e), let u = all.first(where: { $0.k == uk }) {
                        Button(intent: TapIntent(app: "dp", kind: "task_undo", note: uk)) { ActionChip(text: "Undo \(u.n)", symbol: "arrow.uturn.backward", color: WidgetUIPalette.warning) }.buttonStyle(.plain)
                    }
                    DMKicker(text: "Next · \(done)/\(all.count)", color: dmTeal)
                    HStack(alignment: .top, spacing: 5) {
                        Glyph(emoji: n.i, size: 14)
                        Text(n.n).font(.system(size: 14, weight: .semibold)).lineLimit(3) }
                    if let p = n.plan { Text(n.e != nil ? "planned \(dur(p))" : "usually \(dur(p))").font(.system(size: 11)).foregroundStyle(.secondary) }
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        Button(intent: TapIntent(app: "dp", kind: "task", note: n.k)) { ActionChip(text: "Start", symbol: "play.fill", color: dmTeal, filled: true) }.buttonStyle(.plain)
                        Button(intent: QuickTapIntent(kind: "task_done", note: n.k)) { ActionChip(text: "Done", symbol: "checkmark", color: WidgetUIPalette.positive) }.buttonStyle(.plain)
                    }
                } else {
                    DMKicker(text: "Today", color: dmTeal)
                    Spacer()
                    Label("All done", systemImage: "checkmark.seal.fill").font(.system(size: 16, weight: .bold)).foregroundStyle(dmTeal)
                    Text("\(done) of \(all.count)").font(.system(size: 11)).foregroundStyle(.secondary)
                    if let ai = AIW.line(e.s, "now", now: e.date) { AILine(text: ai, size: 10, lines: 2) }
                    Spacer()
                }
            }
        }
    }
}

struct NowWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.now", provider: NowProvider()) { e in
            gate(e) { if e.s["day"].isNil { Need(text: "Open DoctorMe once to fill this in") } else { NowView(e: e) } }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#s/ideal"))
        }
        .configurationDisplayName("Now")
        .description("Small: what's running, or what's next. Medium and large: your ideal day as it happens, the part you're in, what's next, a tap for it, and today's strip.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - Log (one tap each, buttons you choose)

struct LogConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Log"
    @Parameter(title: "Buttons") var buttons: [LogButton]?
    init() {}
}

struct LogProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: LogConfig, in context: Context) async -> PickEntry { entry(c) }
    func timeline(for c: LogConfig, in context: Context) async -> Timeline<PickEntry> {
        Timeline(entries: [entry(c)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: LogConfig) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        var e = PickEntry(date: Date(), s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
        e.picks = (c.buttons ?? []).map(\.id)
        return e
    }
}

private struct LogTile: View {
    let k: String, icon: String, name: String, count: String?, color: Color, on: Bool
    var body: some View {
        VStack(spacing: 2) {
            Glyph(emoji: icon, key: k, size: 20)
            if let c = count { Text(c).font(.system(size: 15, weight: .bold, design: .rounded)).monospacedDigit().contentTransition(.numericText()) }
            Text(name).font(.system(size: 10, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(color.opacity(on ? 0.45 : 0.16)))
    }
}

struct LogView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    private struct T { let k: String, icon: String, name: String, count: String?, color: Color, on: Bool }
    private func tiles() -> [T] {
        let s = e.s, btn = s["btn"].arr
        func tile(_ k: String) -> T? {
            // A button picked before urges named their habit: it's now the habit DayPulse guesses.
            if k == "urge_resisted" { let g = LockAction.urgeKind(s, ""); return g == k ? nil : tile(g) }
            if let b = btn.first(where: { $0["k"].str == k }) {
                let t = b["ty"].str == "t"
                return T(k: k, icon: b["i"].str ?? "•", name: b["n"].str ?? k, count: t ? nil : DMSnap.count(b), color: Color(hex: b["c"].str), on: b["on"].bool)
            }
            if let f = s["food"].arr.first(where: { $0["k"].str == k }) { return T(k: k, icon: "🍽️", name: f["n"].str ?? "Food", count: nil, color: WidgetUIPalette.positive, on: false) }
            if let f = s["floor"].arr.first(where: { $0["k"].str == k }) { return T(k: k, icon: f["i"].str ?? "✅", name: f["n"].str ?? "Floor", count: f["ok"].bool ? "✓" : nil, color: dmTeal, on: f["ok"].bool) }
            if k == "shutdown" { return T(k: k, icon: "🌙", name: "Shutdown", count: s["shut"]["done"].bool ? "✓" : nil, color: Color(hex: "#818cf8"), on: s["shut"]["done"].bool) }
            return nil
        }
        // Your picks; otherwise water, your counters and urge beaten.
        let keys = e.picks.isEmpty ? btn.filter { $0["ty"].str == "c" }.compactMap { $0["k"].str } : e.picks
        var seen = Set<String>()
        return keys.compactMap(tile).filter { seen.insert($0.k).inserted }
    }
    var body: some View {
        let n = family == .systemSmall ? 4 : 8, cols = family == .systemSmall ? 2 : 4
        let tl = Array(tiles().prefix(n)), rows = stride(from: 0, to: tl.count, by: cols).map { Array(tl[$0..<min($0 + cols, tl.count)]) }
        if tl.isEmpty { Need(text: "Edit Widget to choose buttons") } else {
            Grid(horizontalSpacing: 6, verticalSpacing: 6) {
                ForEach(rows.indices, id: \.self) { r in
                    GridRow {
                        ForEach(Array(rows[r].enumerated()), id: \.offset) { _, t in
                            // A timer needs the app (it starts the Lock Screen timer); everything else logs right here.
                            if t.k.hasPrefix("toggle:") {
                                // What the tile showed decides it: start when it was off, stop when it was on.
                                Button(intent: TapIntent(app: "dp", kind: (t.on ? "stop:" : "start:") + t.k.dropFirst(7))) { LogTile(k: t.k, icon: t.icon, name: t.name, count: t.count, color: t.color, on: t.on) }.buttonStyle(.plain)
                            } else if t.k == "shutdown" {
                                Button(intent: TapIntent(app: "dp", kind: "shutdown")) { LogTile(k: t.k, icon: t.icon, name: t.name, count: t.count, color: t.color, on: t.on) }.buttonStyle(.plain)
                            } else {
                                Button(intent: QuickTapIntent(kind: t.k)) { LogTile(k: t.k, icon: t.icon, name: t.name, count: t.count, color: t.color, on: t.on) }.buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
        }
    }
}

struct LogWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.log", intent: LogConfig.self, provider: LogProvider()) { e in
            gate(e) { LogView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#s/logs"))
        }
        .configurationDisplayName("Log")
        .description("One tap each, with today's count. Edit Widget picks the buttons: water, habits, urge beaten, foods, timers, the shutdown.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Day (insights)

struct DayView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry
    var body: some View {
        let s = e.s, sc = s["score"].num, pv = s["pv"], all = Today.items(s)
        let doneT = all.filter { $0.ok && $0.tk > 0 }, over = doneT.filter { ($0.plan ?? 0) > 0 && $0.tk > ($0.plan ?? 0) + 3 }.count
        if family == .accessoryCircular {
            Gauge(value: sc ?? 0, in: 0...100) { Text("Day") } currentValueLabel: { Text(sc.map { "\(Int($0))" } ?? "–") }
                .gaugeStyle(.accessoryCircular).widgetAccentable()
        } else {
            let big = family == .systemLarge
            VStack(alignment: .leading, spacing: big ? 6 : 8) {
                HStack(spacing: big ? 12 : 14) {
                    ZStack {
                        DMRing(progress: (sc ?? 0) / 100, width: big ? 8 : 9)
                        VStack(spacing: 0) {
                            DMBig(text: sc.map { "\(Int($0))" } ?? "–", size: big ? 21 : 24)
                            Text("score").font(.system(size: 9)).foregroundStyle(.secondary)
                        }
                    }
                    .frame(width: big ? 64 : 74, height: big ? 64 : 74)
                    VStack(alignment: .leading, spacing: 3) {
                        DMKicker(text: "Plan vs actual", color: dmTeal)
                        Text("\(all.filter(\.ok).count) of \(all.count) done").font(.system(size: 14, weight: .bold))
                        if let p = pv["e"].num, p > 0, let t = pv["tk"].num {
                            let g = t - p
                            (Text("planned \(dur(p)) · took \(dur(t)) ") + Text(abs(g) < 3 ? "on plan" : g > 0 ? "+\(dur(g))" : "−\(dur(-g))").foregroundColor(g > 3 ? WidgetUIPalette.warning : WidgetUIPalette.positive))
                                .font(.system(size: 11)).lineLimit(1).minimumScaleFactor(0.8)
                        } else {
                            Text("Start things from Today to see how long they really take.").font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(2)
                        }
                        if over > 0 { Text("\(over) ran over plan").font(.system(size: 11)).foregroundStyle(WidgetUIPalette.warning) }
                        if let ai = AIW.line(s, "day", now: e.date) { AILine(text: ai, color: dmTeal, lines: big ? 2 : 1) }
                        if let r = pv["r"].num {
                            Text(r > 1.05 ? "Usually \(Int(((r - 1) * 100).rounded()))% over plan" : r < 0.95 ? "Usually \(Int(((1 - r) * 100).rounded()))% under plan" : "Usually on plan")
                                .font(.system(size: 11)).foregroundStyle(.secondary)
                        }
                    }
                    Spacer(minLength: 0)
                    // The day's completion (to-dos, the Floor, PG27) as the Today hero's bat emblem.
                    let bp = s["bat"].num.map { $0 / 100 } ?? (all.isEmpty ? 0 : Double(all.filter(\.ok).count) / Double(all.count))
                    VStack(spacing: 3) {
                        BatEmblemFillView(pct: bp).frame(width: big ? 58 : 52)
                        Text("\(Int((bp * 100).rounded()))%").font(.system(size: 10, weight: .semibold, design: .rounded)).monospacedDigit()
                            .foregroundStyle(Color(hex: "E5B84B")).widgetAccentable()
                    }
                }
                if big {
                    Divider()
                    DMDoctorView(e: e, compact: true)
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

struct DayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.day", provider: DPSnapProvider()) { e in
            gate(e) { if e.s["day"].isNil { Need(text: "Open DoctorMe once to fill this in") } else { DayView(e: e) } }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#s/day"))
        }
        .configurationDisplayName("Day")
        .description("Today's score, what you planned against what it took, and how far over plan you usually run. Large adds your Doctor mode week.")
        .supportedFamilies([.systemMedium, .systemLarge, .accessoryCircular])
    }
}
