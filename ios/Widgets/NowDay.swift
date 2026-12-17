// The Now widget, medium and large: the ideal day as it happens. What this part of the day is
// (Morning, Duty, Block 1, Gym, Close the day...), how far into it you are, what comes next, one or
// two taps for it, and the Today strip (study against goal, the counted habit against its cap, the
// basics, last night's sleep). It turns to the next part by itself, with no app in between.
// Duty days, off days and Sundays differ; a bad day marks what's optional.
import SwiftUI
import WidgetKit
import AppIntents

struct PhaseAct {
    let k: String, l: String, n: String, app: String, url: String, s: String
    let live: Bool, lec: Bool
    init(_ j: J) {
        k = j["k"].str ?? ""; l = j["l"].str ?? ""; n = j["n"].str ?? ""; app = j["app"].str ?? "dp"
        url = j["url"].str ?? ""; s = j["s"].str ?? "play.fill"; live = j["live"].bool; lec = j["lec"].bool
    }
}

struct Phase {
    let k: String, t: String, i: String, s: String
    let a: Date, b: Date
    let c: Color
    let ok: Bool, opt: Bool
    let go: [PhaseAct]
    init(_ j: J) {
        k = j["k"].str ?? ""; t = j["t"].str ?? ""; i = j["i"].str ?? "•"; s = j["s"].str ?? ""
        a = Date(ms: j["a"].num ?? 0); b = Date(ms: j["b"].num ?? 0); c = Color(hex: j["c"].str)
        ok = j["ok"].bool; opt = j["opt"].bool; go = j["go"].arr.map(PhaseAct.init).filter { !$0.l.isEmpty }
    }
}

struct IdealDay {
    let kind: String, low: Bool
    let ph: [Phase]
    let st: Double, sg: Double, fl: (Int, Int), sl: Double?, slg: Double
    let hbI: String, hbN: String, hbCnt: Double, hbCap: Double, hasHb: Bool

    init?(_ s: J) {
        let x = s["idl"]; if x.isNil { return nil }
        kind = x["kind"].str ?? "duty"; low = x["low"].bool
        ph = x["ph"].arr.map(Phase.init).filter { !$0.k.isEmpty && $0.b > $0.a }
        let st = x["strip"]
        self.st = st["st"].num ?? 0; sg = max(1, st["sg"].num ?? 120)
        let f = st["fl"].arr; fl = (f.first?.int ?? 0, f.count > 1 ? f[1].int : 0)
        sl = st["sl"].num; slg = st["slg"].num ?? 7.5
        hasHb = !st["hb"].isNil; hbI = st["hb"]["i"].str ?? "•"; hbN = st["hb"]["n"].str ?? ""; hbCnt = st["hb"]["cnt"].num ?? 0; hbCap = st["hb"]["cap"].num ?? 0
    }
    func current(_ now: Date) -> Phase? { ph.first { $0.a <= now && now < $0.b } }
    func next(_ now: Date) -> Phase? { ph.first { $0.a > now } }
    var label: String { low ? "Low-Battery day" : kind == "sun" ? "Sunday" : kind == "off" ? "Off day" : "Duty day" }
    /// Every moment the widget should turn the page.
    func turns(after now: Date) -> [Date] { Array(Set(ph.flatMap { [$0.a, $0.b] }.filter { $0 > now && $0 < now.addingTimeInterval(24 * 3600) })).sorted() }
}

struct NowProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        let now = Date(), first = entry(now)
        var list = [first]
        if let I = IdealDay(first.s) { for d in I.turns(after: now).prefix(30) { list.append(entry(d)) } }
        // A to-do just ticked: its Undo goes after 30 seconds.
        if let at = first.s["undo"]["at"].num { let gone = Date(timeIntervalSince1970: at / 1000 + 30); if gone > now { list.append(entry(gone)); list.sort { $0.date < $1.date } } }
        completion(Timeline(entries: list, policy: .after(now.addingTimeInterval(15 * 60))))
    }
    private func entry(_ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        return PickEntry(date: d, s: Store.snap("dp"), ok: ok, why: ok ? "" : DM.diagnosis)
    }
}

private struct NowBtn: View {
    let text: String, symbol: String, color: Color
    var filled = false
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: symbol).font(.system(size: 12, weight: .bold))
            Text(text).font(.system(size: 13, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, minHeight: 34)
        .padding(.horizontal, 6)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(mode == .fullColor ? color.opacity(filled ? 0.92 : 0.22) : Color.primary.opacity(filled ? 0.20 : 0.10)))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(filled && mode != .fullColor ? 0.8 : 0), lineWidth: 1.5))
        .foregroundStyle(filled && mode == .fullColor ? Color.black : Color.primary)
    }
}

/// One of the part's taps: a link, a tap that needs the app (a timer), or one that runs right here.
private struct PhaseButton: View {
    let a: PhaseAct, color: Color, filled: Bool
    var body: some View {
        if a.lec {
            Link(destination: lectureURL()) { NowBtn(text: a.l, symbol: a.s, color: color, filled: filled) }
        } else if !a.url.isEmpty, let u = URL(string: a.url) {
            Link(destination: u) { NowBtn(text: a.l, symbol: a.s, color: color, filled: filled) }
        } else if a.live {
            Button(intent: TapIntent(app: a.app, kind: a.k, note: a.n)) { NowBtn(text: a.l, symbol: a.s, color: color, filled: filled) }.buttonStyle(.plain)
        } else {
            Button(intent: QuickTapIntent(app: a.app, kind: a.k, note: a.n)) { NowBtn(text: a.l, symbol: a.s, color: color, filled: filled) }.buttonStyle(.plain)
        }
    }
    /// The next new lecture in PG27's list, else PG27 itself.
    private func lectureURL() -> URL {
        let next = Store.snap("pg")["rv"].arr.first { $0["kind"].str == "new" && !$0["ok"].bool }
        if let k = next?["k"].str, let u = URL(string: "doctorme://pg?open=\(k)") { return u }
        return URL(string: "doctorme://pg")!
    }
}

private struct StripPill: View {
    let icon: String, text: String, good: Bool
    var body: some View {
        HStack(spacing: 3) {
            Glyph(emoji: icon, size: 11)
            Text(text).font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, minHeight: 24)
        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill((good ? WidgetUIPalette.positive : Color.primary).opacity(good ? 0.22 : 0.08)))
    }
}

/// Study against the day's goal, the habit against its cap, the basics, last night's sleep.
struct TodayStrip: View {
    let I: IdealDay
    var body: some View {
        HStack(spacing: 5) {
            StripPill(icon: "📚", text: "\(dur(I.st))/\(dur(I.sg))", good: I.st >= I.sg)
            if I.hasHb {
                StripPill(icon: I.hbI, text: I.hbCap > 0 ? "\(Int(I.hbCnt))/\(Int(I.hbCap))" : "\(Int(I.hbCnt))", good: I.hbCap > 0 && I.hbCnt <= I.hbCap)
            }
            StripPill(icon: "🧼", text: "\(I.fl.0)/\(I.fl.1)", good: I.fl.1 > 0 && I.fl.0 >= I.fl.1)
            StripPill(icon: "😴", text: I.sl.map { String(format: "%.1fh", $0) } ?? "–", good: (I.sl ?? 0) >= I.slg - 0.25)
        }
    }
}

struct IdealNowView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        if let I = IdealDay(e.s), let p = I.current(e.date) ?? I.next(e.date) {
            content(I, p, live: I.current(e.date) != nil)
        } else {
            VStack(alignment: .leading, spacing: 6) {
                DMKicker(text: "Now", color: dmTeal)
                Text("Ideal day is off. Turn it on in DayPulse → Widgets → Ideal day and this follows your day: Morning, Duty, Block 1, Gym, Close the day.")
                    .font(.system(size: 12)).foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder private func content(_ I: IdealDay, _ p: Phase, live: Bool) -> some View {
        if family == .systemLarge { large(I, p, live: live) } else { medium(I, p, live: live) }
    }

    /// Medium: the part, its clock, the next one, the taps, the strip; nothing that would crowd it.
    @ViewBuilder private func medium(_ I: IdealDay, _ p: Phase, live: Bool) -> some View {
        let nx = I.ph.first { $0.a >= p.b }
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                DMKicker(text: live ? I.label : "Next · \(I.label)", color: I.low ? WidgetUIPalette.warning : p.c)
                Spacer()
                Group {
                    if live { Text(timerInterval: e.date...p.b, countsDown: true) + Text(" left") }
                    else { Text("in ") + Text(timerInterval: e.date...p.a, countsDown: true) }
                }
                .font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                .multilineTextAlignment(.trailing).frame(maxWidth: 110, alignment: .trailing)
            }
            HStack(spacing: 6) {
                Glyph(emoji: p.i, size: 18)
                Text(I.low && p.opt ? "\(p.t) · optional" : p.t).font(.system(size: 16, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                if p.ok { Image(systemName: "checkmark.circle.fill").font(.system(size: 13)).foregroundStyle(WidgetUIPalette.positive) }
                Spacer(minLength: 4)
                if let n = nx { HStack(spacing: 3) { Text("then"); Glyph(emoji: n.i, size: 11); Text(clock(n.a)) }.font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
            }
            if live { ProgressView(timerInterval: p.a...p.b, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(p.c).widgetAccentable() }
            if let ai = AIW.line(e.s, "now", now: e.date) { AILine(text: ai, size: 11) }
            Spacer(minLength: 0)
            if !p.go.isEmpty {
                HStack(spacing: 6) {
                    ForEach(Array(p.go.prefix(2).enumerated()), id: \.offset) { i, a in PhaseButton(a: a, color: p.c, filled: i == 0) }
                }
            }
            TodayStrip(I: I)
        }
    }

    @ViewBuilder private func large(_ I: IdealDay, _ p: Phase, live: Bool) -> some View {
        let nx = I.ph.first { $0.a >= p.b }
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                DMKicker(text: live ? I.label : "Next · \(I.label)", color: I.low ? WidgetUIPalette.warning : p.c)
                Spacer()
                Text("\(clock(p.a))–\(clock(p.b))").font(.system(size: 11, weight: .semibold)).monospacedDigit().foregroundStyle(.secondary)
            }
            HStack(alignment: .top, spacing: 8) {
                Glyph(emoji: p.i, size: 30)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 5) {
                        Text(p.t).font(.system(size: 21, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                        if p.ok { Image(systemName: "checkmark.circle.fill").foregroundStyle(WidgetUIPalette.positive) }
                    }
                    Text(I.low && p.opt ? "Optional today. The win: up on time, the basics, block 1, lights out." : p.s)
                        .font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(2)
                }
            }
            if live {
                ProgressView(timerInterval: p.a...p.b, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(p.c).widgetAccentable()
                HStack {
                    (Text(timerInterval: e.date...p.b, countsDown: true) + Text(" left")).font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
                    Spacer()
                    if let n = nx { HStack(spacing: 3) { Text("then"); Glyph(emoji: n.i, size: 11); Text("\(n.t) \(clock(n.a))") }.font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
                }
            } else {
                (Text("Starts in ") + Text(timerInterval: e.date...p.a, countsDown: true)).font(.system(size: 12, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable()
            }
            context(p)
            if let ai = AIW.line(e.s, "now", now: e.date) { AILine(text: ai, size: 12, lines: 2) }
            Spacer(minLength: 0)
            if !p.go.isEmpty {
                HStack(spacing: 6) {
                    ForEach(Array(p.go.prefix(2).enumerated()), id: \.offset) { i, a in PhaseButton(a: a, color: p.c, filled: i == 0) }
                }
            }
            Divider()
            TodayStrip(I: I)
            if let n = nx, let after = I.ph.first(where: { $0.a >= n.b }) {
                Text("Later: \(n.t) \(clock(n.a)) · \(after.t) \(clock(after.a))").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1)
            }
        }
    }

    /// What's going on inside this part, from the snapshots: the routine step, the duty clock, PG27.
    @ViewBuilder private func context(_ p: Phase) -> some View {
        let s = e.s, pg = Store.snap("pg")
        switch p.k {
        case "morning":
            let pl = s["pl"], st = pl["s"].arr
            if !pl.isNil, !st.isEmpty {
                // The routine, crossing itself off: done struck through, the current one bold.
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(Array(st.prefix(5).enumerated()), id: \.offset) { j, x in
                        let done = x["st"].str == "done", skip = x["st"].str == "skip", now = j == pl["cur"].int && !done
                        HStack(spacing: 5) {
                            Image(systemName: done ? "checkmark.circle.fill" : skip ? "minus.circle" : now ? "play.circle.fill" : "circle")
                                .font(.system(size: 11)).foregroundStyle(done ? WidgetUIPalette.positive : now ? p.c : .secondary)
                            Glyph(emoji: x["i"].str ?? "•", size: 12)
                            Text(x["n"].str ?? "").font(.system(size: 12, weight: now ? .bold : .regular))
                                .strikethrough(done || skip).foregroundStyle(done || skip ? Color.secondary : Color.primary).lineLimit(1)
                            Spacer(minLength: 0)
                            if now, let a = pl["a"].num, !pl["p"].bool {
                                upTimer(Date(ms: a).addingTimeInterval(-(pl["e"].num ?? 0))).font(.system(size: 11, weight: .semibold)).monospacedDigit()
                                    .frame(maxWidth: 52, alignment: .trailing)
                            } else if let m = x["m"].num, m > 0 {
                                Text(dur(m)).font(.system(size: 10)).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
        case "duty", "duty2":
            if let d = s["btn"].arr.first(where: { $0["k"].str == "toggle:duty" }), d["on"].bool, let a = d["a"].num {
                HStack(spacing: 4) { Glyph(emoji: "🏥", size: 12); Text("On the Duty timer").font(.system(size: 12, weight: .semibold)).lineLimit(1); Spacer(); upTimer(Date(ms: a)).font(.system(size: 13, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable() }
            }
        case "block1", "block2", "studyA", "studyB", "rev":
            let f = pg["focus"]
            if !f.isNil, f["run"].bool, let a = f["a"].num {
                HStack(spacing: 4) { Glyph(emoji: "📚", size: 12); Text(f["n"].str ?? "Focus").font(.system(size: 12, weight: .semibold)).lineLimit(1); Spacer(); upTimer(Date(ms: a)).font(.system(size: 13, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72).widgetAccentable() }
            } else if let n = pg["rv"].arr.first(where: { !$0["ok"].bool && (p.k == "block1" || p.k == "studyA" ? $0["kind"].str == "new" : true) }) {
                contextLine(n["kind"].str == "rev" ? "🔁" : "🎬", n["t"].str ?? "", n["s"].str ?? "")
            }
        case "breakfast", "lunch", "dinner", "snack":
            let f = s["fuel"], pv = f["p"].num ?? 0, pgl = max(1, f["pg"].num ?? 140)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) { Glyph(emoji: "🍗", size: 12); Text("\(Int(pv)) of \(Int(pgl)) g protein").font(.system(size: 12, weight: .semibold)) }
                ProgressView(value: min(1, pv / pgl)).tint(WidgetUIPalette.positive).widgetAccentable()
            }
        case "gym":
            let g = s["gym"], ex = g["ex"].arr, cur = g["cur"].isNil ? -1 : g["cur"].int
            if cur >= 0 && cur < ex.count { contextLine("🏋️", ex[cur]["n"].str ?? "", "\(g["sets"].int) sets so far") }
        default:
            EmptyView()
        }
    }

    private func contextLine(_ icon: String, _ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(spacing: 4) {
                Glyph(emoji: icon, size: 12)
                Text(a).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.75)
            }
            if !b.isEmpty { Text(b).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
        }
        .padding(8).frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.primary.opacity(0.07)))
    }

    private func clock(_ d: Date) -> String {
        let c = Calendar.current
        return hm(Double(c.component(.hour, from: d) * 60 + c.component(.minute, from: d)))
    }
}
