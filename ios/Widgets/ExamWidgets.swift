// Exams: every exam still ahead, counting down live: days, then the hours, minutes and seconds
// ticking (drawn by the system, so it runs without the app). The next GT rehearsal, whether
// PG27's revisions fit before the first exam, and today's study against its goal.
// From PG27's snapshot (ex, gt, fit); exams start at 9:00 am, exam hours.
import SwiftUI
import WidgetKit

struct ExamItem {
    let n: String, at: Date, main: Bool
    init(_ j: J) { n = j["n"].str ?? "Exam"; at = Date(ms: j["ms"].num ?? 0); main = j["main"].bool }
}

/// Whole days left, and the moment the day count next drops (where the ticking part reaches 0).
struct Countdown {
    let days: Int, turn: Date
    init(to t: Date, from now: Date) {
        let s = max(0, t.timeIntervalSince(now))
        days = Int(s / 86400)
        turn = t.addingTimeInterval(-Double(days) * 86400)
    }
}

private let exColor = WidgetUIPalette.pg27

struct ExamProvider: TimelineProvider {
    func placeholder(in context: Context) -> PickEntry { PickEntry(date: Date(), s: J(nil), ok: true, app: .pg27) }
    func getSnapshot(in context: Context, completion: @escaping (PickEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PickEntry>) -> Void) {
        let now = Date(), first = entry(now)
        var marks = Set<Date>()
        // Redraw the moment each day count drops, so the ticking part starts again from 23:59:59.
        let dates = first.s["ex"].arr.map { Date(ms: $0["ms"].num ?? 0) } + (first.s["gt"].isNil ? [] : [Date(ms: first.s["gt"]["ms"].num ?? 0)])
        for t in dates where t > now {
            var d = Countdown(to: t, from: now).turn
            for _ in 0..<3 where d <= now.addingTimeInterval(36 * 3600) {
                if d > now { marks.insert(d) }
                d = d.addingTimeInterval(86400)
            }
        }
        let list = [first] + marks.sorted().prefix(20).map { entry($0) }
        completion(Timeline(entries: list, policy: .after(now.addingTimeInterval(6 * 3600))))
    }
    private func entry(_ d: Date) -> PickEntry {
        Box.hello()
        let ok = DM.shared
        return PickEntry(date: d, s: Store.snap("pg"), ok: ok, why: ok ? "" : DM.diagnosis, app: .pg27)
    }
}

/// "255 days" and "14:32:07" ticking under it.
private struct ExamClock: View {
    let at: Date, now: Date, size: CGFloat
    var body: some View {
        let c = Countdown(to: at, from: now)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text("\(c.days)").font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit().minimumScaleFactor(0.5)
                Text(c.days == 1 ? "day" : "days").font(.system(size: size * 0.38, weight: .semibold)).foregroundStyle(.secondary)
            }
            if at > now && now <= c.turn {
                Text(timerInterval: now...c.turn, countsDown: true).font(.system(size: size * 0.42, weight: .semibold, design: .rounded)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.72).foregroundStyle(exColor).widgetAccentable()
            } else {
                Text("Today, from 9:00").font(.system(size: size * 0.38, weight: .semibold)).foregroundStyle(exColor)
            }
        }
    }
}

private func dayLine(_ d: Date) -> String {
    let f = DateFormatter(); f.dateFormat = "EEE d MMM yyyy"
    return f.string(from: d)
}

private struct ExamRow: View {
    let n: String, at: Date, now: Date, icon: String
    var body: some View {
        let c = Countdown(to: at, from: now)
        HStack(spacing: 5) {
            Glyph(emoji: icon, size: 13)
            VStack(alignment: .leading, spacing: 0) {
                Text(n).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.78).layoutPriority(1)
                Text(dayLine(at)).font(.system(size: 9.5)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 0) {
                Text("\(c.days)d").font(.system(size: 14, weight: .bold, design: .rounded)).monospacedDigit()
                if at > now && now <= c.turn {
                    Text(timerInterval: now...c.turn, countsDown: true).font(.system(size: 9.5, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                        .foregroundStyle(exColor).multilineTextAlignment(.trailing).frame(maxWidth: 50, alignment: .trailing)
                }
            }
        }
    }
}

struct ExamView: View {
    @Environment(\.widgetFamily) private var family
    let e: PickEntry

    var body: some View {
        let L = e.s["ex"].arr.map(ExamItem.init).filter { $0.at.timeIntervalSince1970 > 0 }
        if e.s["ex"].isNil { Need(text: "Open PG27 in DoctorMe once to fill this in") }
        else if let main = L.first { content(main, Array(L.dropFirst())) }
        else { Need(text: "No exam ahead. Add one in PG27 → Settings.") }
    }

    @ViewBuilder private func content(_ main: ExamItem, _ rest: [ExamItem]) -> some View {
        let gt = e.s["gt"].isNil ? nil : Date(ms: e.s["gt"]["ms"].num ?? 0)
        switch family {
        case .accessoryCircular:
            let c = Countdown(to: main.at, from: e.date)
            VStack(spacing: 0) {
                Text("\(c.days)").font(.system(size: 20, weight: .bold, design: .rounded)).minimumScaleFactor(0.5)
                Text("days").font(.system(size: 9))
            }
            .widgetAccentable()
        case .accessoryRectangular:
            let c = Countdown(to: main.at, from: e.date)
            VStack(alignment: .leading, spacing: 0) {
                Text(main.n).font(.system(size: 12, weight: .semibold)).lineLimit(1).widgetAccentable()
                HStack(spacing: 4) {
                    if main.at > e.date && e.date <= c.turn {
                        Text("\(c.days)d").font(.system(size: 18, weight: .bold, design: .rounded)).monospacedDigit()
                        Text(timerInterval: e.date...c.turn, countsDown: true).font(.system(size: 14, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                    } else {
                        Text("Today · 9:00").font(.system(size: 15, weight: .bold, design: .rounded))
                    }
                }
                if let g = gt { Text("GT in \(Countdown(to: g, from: e.date).days)d").font(.system(size: 10)).foregroundStyle(.secondary) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemSmall:
            VStack(alignment: .leading, spacing: 3) {
                DMKicker(text: main.n, color: exColor)
                Spacer(minLength: 0)
                ExamClock(at: main.at, now: e.date, size: 36)
                Spacer(minLength: 0)
                Text(dayLine(main.at)).font(.system(size: 10)).foregroundStyle(.secondary)
                if let g = gt { HStack(spacing: 3) { Glyph(emoji: "🎯", size: 10); Text("GT in \(Countdown(to: g, from: e.date).days)d").font(.system(size: 10, weight: .semibold)).lineLimit(1) } }
            }
        case .systemMedium:
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(main.n.uppercased()).font(.system(size: 11, weight: .bold)).tracking(0.3).foregroundStyle(exColor).lineLimit(1).minimumScaleFactor(0.72)
                    Spacer(minLength: 0)
                    ExamClock(at: main.at, now: e.date, size: 32)
                    Spacer(minLength: 0)
                    Text(dayLine(main.at)).font(.system(size: 9.5)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.85)
                }
                .frame(width: 116, alignment: .leading)
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(Array(rest.prefix(2).enumerated()), id: \.offset) { _, x in ExamRow(n: x.n, at: x.at, now: e.date, icon: "📝") }
                    if let g = gt, rest.count < 2 { ExamRow(n: "GT rehearsal", at: g, now: e.date, icon: "🎯") }
                    if rest.isEmpty && gt == nil { fitLine }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        default:
            VStack(alignment: .leading, spacing: 8) {
                DMKicker(text: "Exams", color: exColor)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(main.n).font(.system(size: 17, weight: .bold)).lineLimit(1)
                        Text("\(dayLine(main.at)) · 9:00").font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                    Spacer()
                    ExamClock(at: main.at, now: e.date, size: 40)
                }
                weeksBar(main.at)
                fitLine
                Divider()
                ForEach(Array(rest.prefix(3).enumerated()), id: \.offset) { _, x in ExamRow(n: x.n, at: x.at, now: e.date, icon: "📝") }
                if let g = gt { ExamRow(n: "GT rehearsal (9:00–12:30)", at: g, now: e.date, icon: "🎯") }
                Spacer(minLength: 0)
                studyToday
            }
        }
    }

    /// Weeks and Sundays left: what a countdown in days hides.
    private func weeksBar(_ at: Date) -> some View {
        let days = Countdown(to: at, from: e.date).days
        let cal = Calendar.current
        let sundays = days > 0 ? (0..<days).filter { cal.component(.weekday, from: cal.date(byAdding: .day, value: $0, to: e.date) ?? e.date) == 1 }.count : 0
        return HStack(spacing: 10) {
            Text("\(days / 7) weeks \(days % 7)d").font(.system(size: 12, weight: .semibold))
            Text("\(sundays) Sundays").font(.system(size: 12, weight: .semibold)).foregroundStyle(.secondary)
        }
    }

    /// Whether PG27's revisions land before the first exam.
    @ViewBuilder private var fitLine: some View {
        let f = e.s["fit"]
        if !f.isNil {
            if f["ok"].bool {
                Label(f["spare"].int > 0 ? "Revisions fit, \(f["spare"].int) study days spare" : "Revisions fit, just", systemImage: "checkmark.seal.fill")
                    .font(.system(size: 11, weight: .semibold)).foregroundStyle(WidgetUIPalette.positive)
            } else {
                Label(f["over"].int > 0 ? "Revisions run \(f["over"].int) study days past it" : "Revisions don't fit yet", systemImage: "exclamationmark.triangle.fill")
                    .font(.system(size: 11, weight: .semibold)).foregroundStyle(WidgetUIPalette.warning)
            }
        }
    }

    /// Today's study against its goal, so the countdown has something to do with today.
    @ViewBuilder private var studyToday: some View {
        let g = e.s["goal"].num ?? 0, d = e.s["done"].num ?? 0
        if g > 0 {
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text("Today \(dur(d)) of \(dur(g))").font(.system(size: 11, weight: .semibold))
                    Spacer()
                    if e.s["qGoal"].int > 0 { Text("\(e.s["q"].int)/\(e.s["qGoal"].int) Q").font(.system(size: 11)).monospacedDigit().foregroundStyle(.secondary) }
                }
                ProgressView(value: min(1, d / g)).tint(exColor).widgetAccentable()
            }
        }
    }
}

struct ExamWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.exams", provider: ExamProvider()) { e in
            gate(e) { ExamView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: .pg27) }
                .widgetURL(URL(string: "doctorme://pg?open=mis"))
        }
        .configurationDisplayName("Exams")
        .description("Every exam ahead counting down live, days then hours, minutes and seconds. The next GT rehearsal, and whether your revisions fit.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}
