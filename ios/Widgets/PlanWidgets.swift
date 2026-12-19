// Two widgets for the shape of the day, step by step:
// - Routine: one routine (your morning, the night shutdown...) as a timeline of its steps, each with
//   its minutes and the clock time it falls at. While it runs, the current step counts down with a
//   bar, done steps are crossed off, and Done / Skip move it on. Not started: Start.
// - Timeline: everything today that has a time (to-dos, routines, PG27 lectures and blocks, duty)
//   on one rail with the free time between them; the one now fills as it goes, done ones are
//   crossed off, and the one now or next has its button.
// Steps and rows come from DayPulse's snapshot; a tap redraws at once (Optimistic) and the app
// takes it in (it also moves the Lock Screen timer). Stealth names only, no private habit.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - Picking a routine

struct RoutinePick: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Routine"
    static var defaultQuery = RoutinePickQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static func all() -> [RoutinePick] {
        Store.snap("dp")["rt"].arr.compactMap { r in r["k"].str.map { RoutinePick(id: $0, name: "\(r["i"].str ?? "") \(r["n"].str ?? $0)") } }
    }
}

struct RoutinePickQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [RoutinePick] {
        let all = RoutinePick.all()
        return identifiers.map { id in all.first { $0.id == id } ?? RoutinePick(id: id, name: id) }
    }
    func suggestedEntities() async throws -> [RoutinePick] { RoutinePick.all() }
}

struct RoutineConfig: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Routine"
    @Parameter(title: "Routine") var routine: RoutinePick?
    init() {}
}

// MARK: - A routine, as it stands

struct RStep { let n: String, i: String, m: Double; let done: Bool, skip: Bool; let sa: Double?, dm: Double? }

struct RoutineState {
    let k: String, n: String, i: String
    let steps: [RStep]
    let live: Bool        // started (running or paused)
    let paused: Bool
    let missed: Bool
    let cur: Int          // the current step, or the first not done
    let curStart: Date    // when the current step started (running), or when it would
    let finished: Bool
    let baseDate: Date

    /// Minutes count from DayPulse's day (after midnight, a 12:30a routine is still tonight's: 1470).
    private static func minuteDate(_ m: Double, _ base: Date) -> Date { base.addingTimeInterval(m * 60) }

    /// The routine picked; else the one playing; else the next one today not done yet.
    static func make(_ s: J, pick: String, now: Date) -> RoutineState? {
        let stale = Store.isStale(s, now: now)
        let pl = s["pl"], rts = s["rt"].arr
        let base = (!stale ? tlBase(s) : nil) ?? Calendar.current.startOfDay(for: now)
        if !stale && !pl.isNil, pick.isEmpty || pl["src"].str == pick {
            let st = pl["s"].arr.map { RStep(n: $0["n"].str ?? "", i: $0["i"].str ?? "•", m: $0["m"].num ?? 0, done: $0["st"].str == "done", skip: $0["st"].str == "skip", sa: $0["sa"].num, dm: $0["dm"].num) }
            let a = Date(ms: pl["a"].num ?? now.timeIntervalSince1970 * 1000).addingTimeInterval(-(pl["e"].num ?? 0))
            return RoutineState(k: pl["src"].str ?? "", n: pl["n"].str ?? "", i: pl["i"].str ?? "▶", steps: st, live: true, paused: pl["p"].bool, missed: false,
                                cur: min(pl["cur"].int, max(0, st.count - 1)), curStart: a, finished: false, baseDate: base)
        }
        let nowM = (now.timeIntervalSince(base) / 60).rounded(.down)
        func total(_ r: J) -> Double { r["s"].arr.reduce(0) { $0 + ($1["m"].num ?? 0) } }
        let r = pick.isEmpty
            ? (rts.first { (stale || (!$0["ok"].bool && !$0["ms"].bool)) && ($0["at"].num ?? 0) + total($0) >= nowM } ?? rts.first { stale || (!$0["ok"].bool && !$0["ms"].bool) } ?? rts.first)
            : (rts.first { $0["k"].str == pick } ?? rts.first)
        guard let r else { return nil }
        let st = r["s"].arr.map { RStep(n: $0["n"].str ?? "", i: $0["i"].str ?? "•", m: $0["m"].num ?? 0, done: !stale && $0["ok"].bool, skip: false, sa: !stale ? $0["sa"].num : nil, dm: !stale ? $0["dm"].num : nil) }
        let cur = st.firstIndex { !$0.done } ?? st.count
        let missed = !stale && r["ms"].bool
        let finished = !stale && (r["ok"].bool || (!st.isEmpty && cur >= st.count))
        // Not started: from its time if still ahead; finished/missed routines keep their planned times.
        var start = now
        if let at = r["at"].num {
            let before = st.prefix(min(cur, max(0, st.count - 1))).reduce(0) { $0 + $1.m }
            let planned = minuteDate(at + before, base)
            if finished || missed || planned > now { start = planned }
        }
        return RoutineState(k: r["k"].str ?? "", n: r["n"].str ?? "", i: r["i"].str ?? "🔁", steps: st, live: false, paused: false, missed: missed,
                            cur: cur, curStart: start, finished: finished, baseDate: base)
    }

    var doneCount: Int { steps.filter { $0.done || $0.skip }.count }
    /// When each step starts: the current one at curStart, later ones back to back, earlier ones before;
    /// completed steps with actual logged start times use their real logged timestamp.
    var starts: [Date] {
        var out = Array(repeating: curStart, count: steps.count)
        guard !steps.isEmpty else { return out }
        let c = min(cur, steps.count - 1)
        if c + 1 < steps.count { for j in (c + 1)..<steps.count { out[j] = out[j - 1].addingTimeInterval(steps[j - 1].m * 60) } }
        if c > 0 { for j in stride(from: c - 1, through: 0, by: -1) { out[j] = out[j + 1].addingTimeInterval(-steps[j].m * 60) } }
        for j in steps.indices { if let sa = steps[j].sa { out[j] = baseDate.addingTimeInterval(sa * 60) } }
        return out
    }
    var curEnd: Date { steps.indices.contains(cur) ? curStart.addingTimeInterval(max(1, steps[cur].m) * 60) : curStart }
    var ends: Date { steps.isEmpty ? curStart : (starts.last ?? curStart).addingTimeInterval((steps.last?.m ?? 0) * 60) }
}

private func clockText(_ d: Date) -> String {
    let c = Calendar.current
    return hm(Double(c.component(.hour, from: d) * 60 + c.component(.minute, from: d)))
}

struct RoutineProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func snapshot(for c: RoutineConfig, in context: Context) async -> PickEntry { entry(c, Date()) }
    func timeline(for c: RoutineConfig, in context: Context) async -> Timeline<PickEntry> {
        let now = Date(), first = entry(c, now)
        var list = [first]
        // Redraw when the current step runs out (it turns to "over by"), and when a routine is due.
        if let r = RoutineState.make(first.s, pick: first.pick, now: now) {
            for d in [r.curEnd, r.curStart] where d > now && d < now.addingTimeInterval(12 * 3600) { list.append(entry(c, d)) }
        }
        list.sort { $0.date < $1.date }
        return Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60)))
    }
    private func entry(_ c: RoutineConfig, _ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        var e = PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
        e.pick = c.routine?.id ?? ""
        return e
    }
}

// MARK: - Routine views

private struct PlanChip: View {
    let text: String, symbol: String, color: Color
    var filled = false
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        Label(text, systemImage: symbol).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.65)
            .frame(maxWidth: .infinity, minHeight: 30)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(color.opacity(filled && mode == .fullColor ? 0.9 : 0.22)))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(filled && mode != .fullColor ? 0.8 : 0), lineWidth: 1.5))
            .foregroundStyle(filled && mode == .fullColor ? Color.black : Color.primary)
    }
}

/// The step's dot on the rail: a tick when done, a ring while it runs, its icon when it's ahead.
private struct RailDot: View {
    @Environment(\.widgetRenderingMode) private var mode
    let icon: String, done: Bool, skip: Bool, now: Bool, color: Color
    var body: some View {
        ZStack {
            Circle().fill(done ? (mode == .fullColor ? color : Color.primary.opacity(0.22)) : now ? (mode == .fullColor ? color.opacity(0.28) : Color.primary.opacity(0.16)) : Color.primary.opacity(0.1))
            if now { Circle().stroke(mode == .fullColor ? color : Color.primary.opacity(0.75), lineWidth: 2) }
            else if done && mode != .fullColor { Circle().stroke(Color.primary.opacity(0.45), lineWidth: 1) }
            if done { Image(systemName: "checkmark").font(.system(size: 10, weight: .heavy)).foregroundStyle(mode == .fullColor ? Color.black : Color.primary) }
            else if skip { Image(systemName: "forward.fill").font(.system(size: 8, weight: .bold)).foregroundStyle(.secondary) }
            else if icon != "•" && !icon.isEmpty { Glyph(emoji: icon, size: 11) }
        }
        .frame(width: 22, height: 22)
    }
}

private struct StepRow: View {
    let st: RStep, start: Date, end: Date, isNow: Bool, live: Bool, at: Date, color: Color
    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            RailDot(icon: st.i, done: st.done, skip: st.skip, now: isNow, color: color)
            VStack(alignment: .leading, spacing: 2) {
                Text(st.n).font(.system(size: 13, weight: isNow ? .bold : .semibold)).lineLimit(1)
                    .strikethrough(st.done || st.skip).foregroundStyle(st.done || st.skip ? .secondary : .primary)
                if isNow && live {
                    if at < end {
                        HStack(spacing: 6) {
                            Text(timerInterval: start...end, countsDown: true).font(.system(size: 12, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).foregroundStyle(color).frame(width: 44, alignment: .leading)
                            ProgressView(timerInterval: start...end, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(color)
                        }
                    } else {
                        (Text("over by ") + Text(end, style: .timer)).font(.system(size: 11, weight: .semibold)).foregroundStyle(WidgetUIPalette.warning).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                    }
                }
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 0) {
                Text(clockText(start)).font(.system(size: 11, weight: .medium)).monospacedDigit().foregroundStyle(.secondary)
                Text(dur(st.dm ?? st.m)).font(.system(size: 10)).foregroundStyle(.tertiary)
            }
        }
    }
}

struct RoutineView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        if let r = RoutineState.make(e.s, pick: e.pick, now: e.date), !r.steps.isEmpty { content(r) }
        else { Need(text: "Make a routine with steps in DayPulse (Today → Repeats), then open DoctorMe once") }
    }

    @ViewBuilder private func buttons(_ r: RoutineState) -> some View {
        if r.live {
            Button(intent: TapIntent(app: "dp", kind: "routine_next")) { PlanChip(text: "Done", symbol: "checkmark", color: dmTeal, filled: true) }.buttonStyle(.plain)
            Button(intent: TapIntent(app: "dp", kind: "routine_skip")) { PlanChip(text: "Skip", symbol: "forward.fill", color: .gray) }.buttonStyle(.plain)
        } else if r.missed {
            PlanChip(text: "Missed", symbol: "xmark.circle.fill", color: WidgetUIPalette.danger)
        } else if !r.finished {
            Button(intent: TapIntent(app: "dp", kind: "routine_start", note: r.k)) { PlanChip(text: r.doneCount > 0 ? "Carry on" : "Start", symbol: "play.fill", color: dmTeal, filled: true) }.buttonStyle(.plain)
        } else {
            PlanChip(text: "All done", symbol: "checkmark.seal.fill", color: WidgetUIPalette.positive)
        }
    }

    private func header(_ r: RoutineState) -> some View {
        HStack(spacing: 6) {
            Glyph(emoji: r.i, size: 15)
            VStack(alignment: .leading, spacing: 0) {
                Text(r.n).font(.system(size: 13, weight: .bold)).lineLimit(1)
                subtitleText(r)
                    .font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            }
            Spacer(minLength: 0)
        }
    }

    /// Running: the time left on the whole routine counts down live, beside the steps done.
    private func subtitleText(_ r: RoutineState) -> Text {
        if r.live && !r.paused && e.date < r.ends {
            return Text("\(r.doneCount) of \(r.steps.count) · ") + Text(timerInterval: e.date...r.ends, countsDown: true) + Text(" left · ends \(clockText(r.ends))")
        }
        return Text(subtitle(r))
    }

    private func subtitle(_ r: RoutineState) -> String {
        if r.finished { return "Done · \(r.steps.count) steps" }
        if r.missed { return "Missed · \(r.doneCount)/\(r.steps.count) steps" }
        if r.live { return "\(r.doneCount) of \(r.steps.count) · ends \(clockText(r.ends))" + (r.paused ? " · paused" : "") }
        let total: Double = r.steps.reduce(0) { $0 + $1.m }
        let when = r.curStart > e.date.addingTimeInterval(60) ? "starts \(clockText(r.curStart))" : "ends \(clockText(r.ends)) if you start now"
        return "\(r.steps.count) steps · \(dur(total)) · \(when)"
    }

    private func bar(_ r: RoutineState) -> some View {
        ProgressView(value: Double(r.doneCount), total: Double(max(1, r.steps.count))).tint(dmTeal).widgetAccentable()
    }

    private func rows(_ r: RoutineState, max n: Int) -> some View {
        let S = r.starts
        let from = Swift.max(0, Swift.min(r.cur - (n > 4 ? 2 : 0), r.steps.count - n))
        let idx = Array(from..<Swift.min(r.steps.count, from + n))
        return VStack(alignment: .leading, spacing: n > 4 ? 7 : 5) {
            ForEach(idx, id: \.self) { j in
                StepRow(st: r.steps[j], start: S[j], end: S[j].addingTimeInterval(Swift.max(1, r.steps[j].m) * 60), isNow: j == r.cur && !r.finished,
                        live: r.live && !r.paused, at: e.date, color: dmTeal)
            }
        }
        .background(alignment: .leading) { Rectangle().fill(dmTeal.opacity(0.25)).frame(width: 2).padding(.leading, 10).padding(.vertical, 8) }
    }

    @ViewBuilder private func content(_ r: RoutineState) -> some View {
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(r.doneCount), in: 0...Double(max(1, r.steps.count))) { Glyph(emoji: r.i, size: 12) } currentValueLabel: { Text("\(r.doneCount)") }
                .gaugeStyle(.accessoryCircular).widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) { Glyph(emoji: r.i, size: 12); Text("\(r.n) · \(r.doneCount)/\(r.steps.count)").font(.system(size: 12, weight: .semibold)).lineLimit(1) }.widgetAccentable()
                if r.missed && !r.finished {
                    Text(r.steps.indices.contains(r.cur) ? r.steps[r.cur].n : r.n).font(.system(size: 14, weight: .bold)).lineLimit(1)
                    Text("Missed").font(.system(size: 12)).foregroundStyle(.secondary)
                } else if r.steps.indices.contains(r.cur) && !r.finished {
                    Text(r.steps[r.cur].n).font(.system(size: 14, weight: .bold)).lineLimit(1)
                    if r.live && !r.paused && e.date < r.curEnd {
                        ProgressView(timerInterval: r.curStart...r.curEnd, countsDown: false) { EmptyView() } currentValueLabel: { Text(timerInterval: r.curStart...r.curEnd, countsDown: true) }
                    } else {
                        Text(r.live ? "over plan" : "at \(clockText(r.curStart))").font(.system(size: 12)).foregroundStyle(.secondary)
                    }
                } else { Text("All done").font(.system(size: 14, weight: .bold)) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemSmall:
            VStack(alignment: .leading, spacing: 4) {
                HStack { Glyph(emoji: r.i, size: 15); Text("\(r.doneCount)/\(r.steps.count)").font(.system(size: 12, weight: .bold)).monospacedDigit(); Spacer() }
                bar(r)
                if r.steps.indices.contains(r.cur) && !r.finished {
                    Text(r.steps[r.cur].n).font(.system(size: 15, weight: .bold)).lineLimit(2).minimumScaleFactor(0.8)
                    if r.live && !r.paused && e.date < r.curEnd {
                        Text(timerInterval: r.curStart...r.curEnd, countsDown: true).font(.system(size: 20, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).foregroundStyle(dmTeal).widgetAccentable()
                    } else {
                        Text(r.live ? "over plan" : "\(dur(r.steps[r.cur].m)) · \(clockText(r.curStart))").font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                } else {
                    Label("All done", systemImage: "checkmark.seal.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(dmTeal)
                }
                Spacer(minLength: 0)
                if r.live {
                    Button(intent: TapIntent(app: "dp", kind: "routine_next")) { PlanChip(text: "Done", symbol: "checkmark", color: dmTeal, filled: true) }.buttonStyle(.plain)
                } else if r.missed {
                    PlanChip(text: "Missed", symbol: "xmark.circle.fill", color: WidgetUIPalette.danger)
                } else if !r.finished {
                    Button(intent: TapIntent(app: "dp", kind: "routine_start", note: r.k)) { PlanChip(text: "Start", symbol: "play.fill", color: dmTeal, filled: true) }.buttonStyle(.plain)
                }
            }
        case .systemLarge:
            VStack(alignment: .leading, spacing: 8) {
                header(r)
                bar(r)
                rows(r, max: 8)
                Spacer(minLength: 0)
                HStack(spacing: 8) { buttons(r) }
            }
        default:
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 6) {
                    header(r)
                    rows(r, max: 3)
                    Spacer(minLength: 0)
                }
                VStack(spacing: 6) { buttons(r); Spacer(minLength: 0) }.frame(width: 84)
            }
        }
    }
}

struct RoutineWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dm.routine", intent: RoutineConfig.self, provider: RoutineProvider()) { e in
            gate(e) { RoutineView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#rt"))
        }
        .configurationDisplayName("Routine")
        .description("A routine step by step: each step's minutes and time, the one now counting down, done ones crossed off. Start, Done and Skip right here.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}

// MARK: - Timeline (today on one rail)

struct TLRow {
    let k: String, i: String, n: String, a: Double, m: Double, ok: Bool, ty: String, run: Bool, steps: Int, missed: Bool
    let pk: String        // a PG27 row: the PG27 focus kind its play button starts
    let ra: Date?         // when the one running really started (its clock counts up from there)
    /// The day's midnight the minutes count from (DayPulse's day can run past midnight: a row at
    /// 1470 is 12:30a tonight). Without it, today's calendar midnight.
    let base: Date?
    init(_ x: J, base: Date? = nil) {
        self.base = base
        k = x["k"].str ?? ""; i = x["i"].str ?? "•"; n = x["n"].str ?? ""; a = x["a"].num ?? 0; m = max(1, x["m"].num ?? 30)
        ok = x["ok"].bool; ty = x["ty"].str ?? "t"; run = x["run"].bool; steps = x["st"].int; missed = x["ms"].bool; pk = x["pk"].str ?? "other"
        ra = (x["ra"].num ?? 0) > 0 ? Date(ms: x["ra"].num ?? 0) : nil
    }
    var color: Color {
        switch ty {
        case "r", "m": return dmTeal
        case "pg": return Color(hex: "#818cf8")
        case "d": return WidgetUIPalette.danger
        case "f": return WidgetUIPalette.positive
        default: return Color(hex: "#f59e0b")
        }
    }
    func start(_ now: Date) -> Date { (base ?? Calendar.current.startOfDay(for: now)).addingTimeInterval(a * 60) }
    func end(_ now: Date) -> Date { start(now).addingTimeInterval(m * 60) }
}

/// free: minutes, when the next row starts, and whether the gap began before now (so it is clipped to now).
private enum TLItem { case row(TLRow), free(Double, Double, Bool), now }
/// The midnight DayPulse's day counts from (the Timeline's rows are minutes after it).
private func tlBase(_ s: J) -> Date? { s["tle"]["b"].num.map { Date(ms: $0) } }

private struct TLRowView: View {
    let r: TLRow, at: Date, isNow: Bool, action: Bool
    var maxH: CGFloat = 44
    @Environment(\.widgetRenderingMode) private var mode
    private var pillBG: some View {
        Capsule()
            .fill(mode == .fullColor ? r.color : Color.primary.opacity(0.18))
            .overlay(Capsule().stroke(Color.primary.opacity(mode == .fullColor ? 0 : 0.45), lineWidth: 1))
    }
    private var pillFG: Color { mode == .fullColor ? .black : .primary }
    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            Text(hm(r.a)).font(.system(size: 10, weight: .semibold)).monospacedDigit().foregroundStyle(.secondary).frame(width: 38, alignment: .trailing)
            ZStack {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(mode == .fullColor ? (r.ok ? r.color : r.color.opacity(isNow ? 0.45 : 0.25)) : Color.primary.opacity(r.ok ? 0.22 : 0.12))
                    .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(Color.primary.opacity(mode == .fullColor ? 0 : 0.25), lineWidth: 1))
                if r.ok {
                    Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy))
                        .foregroundStyle(mode == .fullColor ? Color.black : Color.primary).widgetAccentable()
                } else {
                    Glyph(emoji: r.i, size: 12)
                }
            }
            .frame(width: 26, height: max(24, min(maxH, r.m / 2)))
            VStack(alignment: .leading, spacing: 2) {
                Text(r.n).font(.system(size: 13, weight: isNow ? .bold : .semibold)).lineLimit(1)
                    .strikethrough(r.ok).foregroundStyle(r.ok ? .secondary : .primary)
                if r.run && !r.ok, let ra = r.ra {
                    // Running: its own clock from when you really started, against what you planned (or open-ended for moments).
                    HStack(spacing: 3) {
                        Image(systemName: "timer").font(.system(size: 9, weight: .bold))
                        (r.ty == "m" ? (upTimer(ra) + Text(" · live")) : (upTimer(ra) + Text(" of \(dur(r.m))"))).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                    }
                    .font(.system(size: 10, weight: .bold)).foregroundStyle(r.color)
                } else if r.missed && !r.ok {
                    Text("\(hm(r.a))–\(hm(r.a + r.m)) · Missed").font(.system(size: 10, weight: .semibold)).foregroundStyle(WidgetUIPalette.danger).lineLimit(1)
                } else if isNow && !r.ok && at >= r.start(at) && at < r.end(at) {
                    ProgressView(timerInterval: r.start(at)...r.end(at), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(r.color).widgetAccentable()
                } else {
                    Text("\(hm(r.a))–\(hm(r.a + r.m)) · \(dur(r.m))\(r.steps > 0 ? " · \(r.steps) steps" : "")").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            Spacer(minLength: 2)
            if action && !r.ok && !r.missed && r.ty != "d" && r.ty != "m" {
                if r.ty == "r" {
                    Button(intent: TapIntent(app: "dp", kind: "routine_start", note: r.k)) { Image(systemName: "play.fill").font(.system(size: 12, weight: .bold)).frame(width: 30, height: 26).background(pillBG).foregroundStyle(pillFG) }.buttonStyle(.plain)
                } else if r.run {
                    // Done on the running row: through the app, so its Live Activity ends with it.
                    Button(intent: TapIntent(app: "dp", kind: "task_done", note: r.k)) { Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).frame(width: 30, height: 26).background(pillBG).foregroundStyle(pillFG) }.buttonStyle(.plain)
                } else {
                    HStack(spacing: 4) {
                        // A PG27 row starts a PG27 focus of its kind (timed and counted in PG27).
                        Button(intent: r.ty == "pg" ? TapIntent(app: "pg", kind: "focus:\(r.pk)") : TapIntent(app: "dp", kind: "task", note: r.k)) { Image(systemName: "play.fill").font(.system(size: 11, weight: .bold)).frame(width: 28, height: 26).background(pillBG).foregroundStyle(pillFG) }.buttonStyle(.plain)
                        Button(intent: QuickTapIntent(kind: "task_done", note: r.k)) { Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).frame(width: 28, height: 26).background(Capsule().fill(Color.primary.opacity(0.15))).foregroundStyle(.primary) }.buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

/// What's left of today: the time till lights out, the study still planned, and the free time
/// between everything planned (to-dos, PG27 lectures, duty, and the ideal day's study blocks),
/// with when that free time is. Worked out at each redraw, so it shrinks as the day goes.
struct DayLeft {
    /// `end` is when you sleep (the daily "Sleeping tonight at?" answer): it never moves for a late block.
    let end: Date, src: String
    let left: Double
    /// Minutes still to come before sleep, by kind. `free` is exactly the sum of `windows`.
    let study: Double, other: Double, free: Double
    /// Open study with no place before sleep: shown as its own tag, never taken out of `free`.
    let unplaced: Double, unplacedN: Int
    /// When the latest timed block ends (may be past `end`).
    let lastEnd: Date?
    let windows: [(Date, Date)]
    /// Now falls in a free stretch: the free time runs down live.
    let inFree: Bool

    private static let dutyK: Set<String> = ["duty", "duty2"]

    /// Minutes the last timed block runs past sleep (0 when it ends in time).
    var pastSleep: Double { lastEnd.map { max(0, $0.timeIntervalSince(end) / 60) } ?? 0 }

    init?(_ s: J, now: Date) {
        let x = s["tle"]
        guard let e = x["e"].num, let b = x["b"].num else { return nil }
        end = Date(ms: e); src = x["src"].str ?? "sleep"
        unplaced = max(0, x["unplacedM"].num ?? 0); unplacedN = x["unplacedN"].int
        lastEnd = x["lastEnd"].num.map { Date(ms: $0) }
        let n = now.timeIntervalSince1970 * 1000
        var busy: [(Double, Double)] = [], pgBusy: [(Double, Double)] = []
        for r in s["tl"].arr where !r["ok"].bool && !r["ms"].bool {
            guard let ra0 = r["a"].num, let rm0 = r["m"].num, rm0 > 0 else { continue }
            let m = max(5, rm0) * 6e4
            var a = b + ra0 * 6e4, z = a + m
            if r["run"].bool, let ra = r["ra"].num, ra > 0 { a = ra; z = max(n, ra + m) }
            busy.append((a, z)); if r["ty"].str == "pg" { pgBusy.append((a, z)) }
        }
        // PG27's own study blocks for today: strictly from PG27 (never ideal-day placeholders).
        for p in x["st"].arr {
            let m = p["m"].num ?? 0, got = p["got"].num ?? 0, rest = max(0, m - got)
            if rest > 0, let a0 = p["a"].num {
                let a = b + (a0 + got) * 6e4, span = (a, a + rest * 6e4)
                busy.append(span); pgBusy.append(span)
            }
        }
        let hasDutyRow = s["tl"].arr.contains { $0["ty"].str == "d" }
        if !hasDutyRow && !x["off"].bool {
            for p in s["idl"]["ph"].arr {
                let k = p["k"].str ?? ""
                guard Self.dutyK.contains(k), let a = p["a"].num, let z = p["b"].num else { continue }
                busy.append((a, z))
            }
        }
        /// Clipped to now...sleep, overlaps merged (a lecture inside Block 1 counts once).
        func merged(_ L: [(Double, Double)]) -> [(Double, Double)] {
            var out: [(Double, Double)] = []
            for (a, z) in L.map({ (max($0.0, n), min($0.1, e)) }).filter({ $0.1 > $0.0 }).sorted(by: { $0.0 < $1.0 }) {
                if let l = out.last, a <= l.1 { out[out.count - 1].1 = max(l.1, z) } else { out.append((a, z)) }
            }
            return out
        }
        let B = merged(busy), PGB = merged(pgBusy)
        left = max(0, (e - n) / 6e4)
        let busyM = B.reduce(0) { $0 + ($1.1 - $1.0) } / 6e4
        let studyM = PGB.reduce(0) { $0 + ($1.1 - $1.0) } / 6e4
        study = studyM
        other = max(0, busyM - studyM)
        // Free = the listed windows, clipped to now (a gap that began before now counts only what is left).
        var w: [(Date, Date)] = [], freeM = 0.0, from = n
        for (a, z) in B + [(e, e)] {
            if a - from >= 15 * 6e4 { w.append((Date(ms: from), Date(ms: a))); freeM += (a - from) / 6e4 }
            from = max(from, z)
        }
        windows = w
        free = freeM
        inFree = (w.first?.0).map { $0.timeIntervalSince1970 * 1000 <= n + 1 } ?? false
    }
    /// Every moment the picture changes: a free stretch starts or ends.
    var marks: [Date] { windows.flatMap { [$0.0, $0.1] } + [end] }
}

private func clockOf(_ d: Date) -> String {
    let c = Calendar.current
    return hm(Double(c.component(.hour, from: d) * 60 + c.component(.minute, from: d)))
}

/// A late block never moves the sleep clock: it gets this amber pill instead.
private struct PastSleepPill: View {
    let L: DayLeft
    var body: some View {
        if L.pastSleep >= 1, let le = L.lastEnd {
            Text("⚠️ Last block ends \(clockOf(le)) · +\(dur(L.pastSleep)) past sleep")
                .font(.system(size: 10, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(Color(hex: "#f59e0b"))
                .padding(.horizontal, 6).padding(.vertical, 2)
                .background(Capsule().fill(Color(hex: "#f59e0b").opacity(0.16)))
        }
    }
}

/// iPhone-Storage-style bar over now...sleep: study (indigo), other blocks (amber), free (green, or soft
/// white when the widget is tinted). Whatever is left over is the small gaps too short to call free.
private struct DayBar: View {
    let L: DayLeft
    @Environment(\.widgetRenderingMode) private var mode
    private func seg(_ m: Double, _ w: CGFloat, _ tot: Double, _ c: Color, accent: Bool = false) -> some View {
        Rectangle().fill(c).frame(width: m > 0 ? max(2, w * CGFloat(m / tot) - 1) : 0).widgetAccentable(accent)
    }
    var body: some View {
        let tot = max(1, L.left), tinted = mode != .fullColor
        GeometryReader { g in
            HStack(spacing: 1) {
                seg(L.study, g.size.width, tot, Color(hex: "#818cf8"), accent: true)
                seg(L.other, g.size.width, tot, tinted ? Color.primary.opacity(0.55) : Color(hex: "#f59e0b"))
                seg(L.free, g.size.width, tot, tinted ? Color.primary.opacity(0.22) : WidgetUIPalette.positive.opacity(0.55))
                Spacer(minLength: 0)
            }
        }
        .frame(height: 6)
        .background(Color.primary.opacity(0.08))
        .clipShape(Capsule())
    }
}

/// "left till sleep 12:30a" running live, the bar, and what is in it.
private struct DayLeftHeader: View {
    let L: DayLeft, now: Date, large: Bool
    var body: some View {
        if large { full } else { compact }
    }
    /// Medium: the countdown and bar, then one line (the late-block warning, else the free windows).
    private var compact: some View {
        VStack(alignment: .leading, spacing: 3) {
            if L.left > 0 {
                HStack(spacing: 4) {
                    Text(timerInterval: now...L.end, countsDown: true).font(.system(size: 14, weight: .bold, design: .rounded)).monospacedDigit()
                        .lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                        .foregroundStyle(dmTeal).frame(maxWidth: 66, alignment: .leading)
                    Text("left ·").font(.system(size: 11, weight: .semibold)).lineLimit(1)
                    Image(systemName: "books.vertical.fill").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color(hex: "#818cf8"))
                    Text(dur(L.study)).font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1)
                    Text("·").font(.system(size: 11, weight: .semibold))
                    Image(systemName: "circle.fill").font(.system(size: 7)).foregroundStyle(WidgetUIPalette.positive)
                    if L.inFree && L.free > 0 {
                        (Text(timerInterval: now...now.addingTimeInterval(L.free * 60), countsDown: true) + Text(" free"))
                            .font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                    } else {
                        Text("\(dur(L.free)) free").font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.75)
                    }
                }
                DayBar(L: L)
                if L.pastSleep >= 1 {
                    PastSleepPill(L: L)
                } else if let w = L.windows.first {
                    Text("Free \(clockOf(w.0))–\(clockOf(w.1))\(L.windows.count > 1 ? " · +\(L.windows.count - 1) more" : "") · till \(L.src) \(clockOf(L.end))")
                        .font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
                }
            } else {
                Text("Day's done: \(L.src) was \(clockOf(L.end))").font(.system(size: 12, weight: .semibold)).foregroundStyle(.secondary)
            }
        }
    }
    private var full: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                if L.left > 0 {
                    Text(timerInterval: now...L.end, countsDown: true).font(.system(size: 17, weight: .bold, design: .rounded)).monospacedDigit()
                        .lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                        .foregroundStyle(dmTeal).frame(maxWidth: 80, alignment: .leading)
                    Text("left till \(L.src) \(clockOf(L.end))").font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
                } else {
                    Text("Day's done: \(L.src) was \(clockOf(L.end))").font(.system(size: 12, weight: .semibold)).foregroundStyle(.secondary)
                }
            }
            if L.left > 0 {
                PastSleepPill(L: L)
                DayBar(L: L)
                // The three numbers add up to the bar; free is exactly the windows listed below. Unplaced study is its own tag.
                (Text("📚 \(dur(L.study)) study · 📌 \(dur(L.other)) other · 🟢 \(dur(L.free)) free")
                    + (L.unplaced > 0 ? Text(" · +\(dur(L.unplaced)) unplaced").foregroundStyle(.tertiary) : Text("")))
                    .font(.system(size: 10, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                if !L.windows.isEmpty {
                    let shown = L.windows.prefix(4)
                    Text("Free " + shown.map { "\(clockOf($0.0))–\(clockOf($0.1))" }.joined(separator: " · ") + (L.windows.count > shown.count ? " · +\(L.windows.count - shown.count)" : ""))
                        .font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
                }
            }
        }
    }
}

private struct TightLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View { HStack(spacing: 3) { configuration.icon; configuration.title } }
}

struct DayTimelineView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    private var nowM: Double {
        if let b = tlBase(e.s) { return (e.date.timeIntervalSince(b) / 60).rounded(.down) }
        let c = Calendar.current; return Double(c.component(.hour, from: e.date) * 60 + c.component(.minute, from: e.date))
    }

    var body: some View {
        let all = e.s["tl"].arr.map { TLRow($0, base: tlBase(e.s)) }.filter { !$0.k.isEmpty }
        if e.s["tl"].isNil { Need(text: "Open DoctorMe once to fill this in") }
        else if all.isEmpty, family != .accessoryRectangular, let L = DayLeft(e.s, now: e.date) {
            VStack(alignment: .leading, spacing: 6) {
                DMKicker(text: "Today's timeline", color: dmTeal)
                DayLeftHeader(L: L, now: e.date, large: family == .systemLarge)
                Text("Nothing else has a time today. Give a to-do or routine a time in DayPulse.").font(.system(size: 11)).foregroundStyle(.secondary)
                Spacer(minLength: 0)
            }
        }
        else if all.isEmpty { Need(text: "Nothing has a time today. Give a to-do or routine a time in DayPulse.") }
        else { content(all) }
    }

    /// The row on now (started, not done), else the next one ahead.
    private func focus(_ all: [TLRow]) -> Int? {
        all.firstIndex { !$0.ok && !$0.missed && ($0.run || ($0.a <= nowM && $0.a + $0.m > nowM)) } ?? all.firstIndex { !$0.ok && !$0.missed && $0.a >= nowM }
    }

    @ViewBuilder private func content(_ all: [TLRow]) -> some View {
        let f = focus(all)
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                if let f {
                    let r = all[f], on = r.a <= nowM || r.run
                    Text(on ? "Now" : "Next · \(hm(r.a))").font(.system(size: 12, weight: .semibold)).widgetAccentable()
                    HStack(spacing: 4) { Glyph(emoji: r.i, size: 13); Text(r.n).font(.system(size: 14, weight: .bold)).lineLimit(1) }
                    if f + 1 < all.count { Text("then \(hm(all[f + 1].a)) \(all[f + 1].n)").font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
                } else {
                    Text("Today").font(.system(size: 12, weight: .semibold)).widgetAccentable()
                    Text("\(all.filter(\.ok).count) of \(all.count) done").font(.system(size: 14, weight: .bold))
                    if let L = DayLeft(e.s, now: e.date), L.left > 0 {
                        (Text(timerInterval: e.date...L.end, countsDown: true) + Text(" left · \(dur(L.free)) free")).font(.system(size: 11)).monospacedDigit().lineLimit(1)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            let L = DayLeft(e.s, now: e.date)
            let n = family == .systemLarge ? 4 : (L == nil ? 3 : 2)
            let from = f.map { max(0, $0 - (family == .systemLarge ? 1 : 0)) } ?? max(0, all.count - min(n, 4))
            let shown = Array(all[from..<min(all.count, from + n)])
            let liveRow = all.first(where: \.run)
            VStack(alignment: .leading, spacing: family == .systemLarge ? 5 : 4) {
                HStack(spacing: 6) {
                    DMKicker(text: "Today's timeline", color: dmTeal)
                    if let live = liveRow, let ra = live.ra {
                        HStack(spacing: 4) {
                            Circle().fill(dmTeal).frame(width: 6, height: 6).widgetAccentable()
                            (Text("Live: \(live.n) ") + Text(timerInterval: ra...Date.distantFuture, countsDown: false))
                                .font(.system(size: 10, weight: .bold, design: .rounded)).monospacedDigit()
                                .foregroundStyle(dmTeal).lineLimit(1).minimumScaleFactor(0.72)
                        }
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Capsule().fill(dmTeal.opacity(0.14)))
                    } else if L?.inFree == true {
                        HStack(spacing: 4) {
                            Circle().fill(WidgetUIPalette.positive).frame(width: 5, height: 5)
                            Text("Free now").font(.system(size: 10, weight: .semibold)).foregroundStyle(WidgetUIPalette.positive).lineLimit(1)
                        }
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Capsule().fill(WidgetUIPalette.positive.opacity(0.12)))
                    }
                    Spacer(minLength: 4)
                    Text("\(all.filter(\.ok).count)/\(all.count)").font(.system(size: 11, weight: .bold)).monospacedDigit().foregroundStyle(.secondary)
                }
                if let L { DayLeftHeader(L: L, now: e.date, large: family == .systemLarge) }
                ForEach(Array(items(shown).enumerated()), id: \.offset) { _, it in
                    switch it {
                    case .row(let r):
                        TLRowView(r: r, at: e.date, isNow: f.map { all[$0].k == r.k } ?? false, action: f.map { all[$0].k == r.k } ?? false, maxH: family == .systemLarge ? 34 : 28)
                    case .free(let m, let till, let live):
                        HStack(spacing: 8) {
                            Spacer().frame(width: 38)
                            Text(live ? "Free now · \(dur(m)) left till \(hm(till))" : "Free · \(dur(m))")
                                .font(.system(size: 10, weight: live ? .semibold : .medium)).foregroundStyle(live ? Color.secondary : Color.secondary.opacity(0.6)).lineLimit(1)
                        }
                    case .now:
                        HStack(spacing: 4) {
                            Text("now").font(.system(size: 9, weight: .heavy)).foregroundStyle(WidgetUIPalette.danger).frame(width: 38, alignment: .trailing)
                            Circle().fill(WidgetUIPalette.danger).frame(width: 6, height: 6)
                            Rectangle().fill(WidgetUIPalette.danger).frame(height: 1.5)
                        }
                    }
                }
                // Timed blocks that did not fit above: say so, so nothing is hidden without a word.
                if family == .systemLarge, let L {
                    let sleepM = L.end.timeIntervalSince(tlBase(e.s) ?? Calendar.current.startOfDay(for: e.date)) / 60
                    let more = all[min(all.count, from + n)...].filter { !$0.ok && !$0.missed && $0.a < sleepM }
                    if let lastEndM = more.map({ $0.a + $0.m }).max() {
                        Text("+\(more.count) more before sleep · last ends \(hm(lastEndM))")
                            .font(.system(size: 10, weight: .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    /// Rows with the free time between them (30 minutes or more) and a "now" line where now falls
    /// between two rows (inside a row, that row's own bar shows it).
    private func items(_ rows: [TLRow]) -> [TLItem] {
        var out: [TLItem] = [], nowPut = false, prevEnd: Double? = nil
        for r in rows {
            if !nowPut, nowM < r.a, prevEnd.map({ nowM >= $0 - 1 }) ?? true { out.append(.now); nowPut = true }
            if let p = prevEnd, r.a > nowM, family == .systemLarge {
                let start = max(nowM, p), rem = r.a - start
                if rem >= (p < nowM ? 10 : 30) { out.append(.free(rem, r.a, p < nowM)) }
            }
            out.append(.row(r))
            if r.a <= nowM && r.a + r.m > nowM { nowPut = true }
            prevEnd = max(prevEnd ?? 0, r.a + r.m)
        }
        return out
    }
}

struct DayTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        let now = Date(), first = entry(now)
        var list = [first]
        // Redraw as each row starts and ends, so "now" moves along the rail by itself.
        var marks = Set<Date>()
        for r in first.s["tl"].arr.map({ TLRow($0, base: tlBase(first.s)) }) { for d in [r.start(now), r.end(now)] where d > now && d < now.addingTimeInterval(8 * 3600) { marks.insert(d) } }
        if let L = DayLeft(first.s, now: now) { for d in L.marks where d > now && d < now.addingTimeInterval(20 * 3600) { marks.insert(d) } }
        for q in 1...12 { marks.insert(now.addingTimeInterval(Double(q) * 900)) }
        for d in marks.sorted().prefix(36) { list.append(entry(d)) }
        completion(Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60))))
    }
    private func entry(_ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        return PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
    }
}

struct TimelineWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.timeline", provider: DayTimelineProvider()) { e in
            gate(e) { DayTimelineView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .dayPulse) }
                .widgetURL(URL(string: "doctorme://dp#s/flow"))
        }
        .configurationDisplayName("Timeline")
        .description("Today on one rail: the time left till lights out running live, study planned, how much is free and when. To-dos, routines, PG27 lectures and duty at their times. Start or tick the one now.")
        .supportedFamilies([.systemMedium, .systemLarge, .accessoryRectangular])
    }
}

// MARK: - Control: next step (Action button friendly)

struct RoutineNextControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.routine") {
            ControlWidgetButton(action: TapIntent(app: "dp", kind: "routine_next")) { Label("Next step", systemImage: "forward.end.fill") }
        }
        .displayName("Routine: next step")
        .description("Ticks the routine step you're on and starts the next.")
    }
}
