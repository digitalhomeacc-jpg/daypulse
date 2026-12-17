// PG27 on the Home Screen and the Lock Screen: today's study against the goal, the focus session
// (pause, resume, finish), the next study block, and one tap to start a session.
import SwiftUI
import WidgetKit
import AppIntents

struct PGWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.pg", provider: SnapProvider(app: "pg")) { e in
            PGView(e: e).containerBackground(for: .widget) { WidgetUIBackground(app: .pg27) }
        }
        .configurationDisplayName("PG27")
        .description("Study today, your focus timer and the next block.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private let finishURL = URL(string: "doctorme://pg?open=focus")!

private struct PGFocusBox: View {
    @Environment(\.widgetRenderingMode) private var mode
    let f: J
    var body: some View {
        let run = f["run"].bool
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                Glyph(emoji: "📚", size: 11)
                Text("\(f["n"].str ?? "Focus")\(f["subj"].str.map { $0.isEmpty ? "" : " · \($0)" } ?? "")").font(.caption.weight(.semibold)).lineLimit(1)
            }
            Group {
                if run { upTimer(Date(ms: f["a"].num ?? 0)) } else { Text(clockText(f["el"].num ?? 0)) }
            }
            .font(.system(size: 26, weight: .bold, design: .rounded).monospacedDigit()).lineLimit(1).minimumScaleFactor(0.6).widgetAccentable()
            Text(run ? "focusing" : "paused").font(.caption2).foregroundStyle(run ? .green : .orange)
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                Pill(icon: run ? "⏸" : "▶", label: run ? "Pause" : "Resume", color: .orange, intent: TapIntent(app: "pg", kind: "focus-toggle"))
                Link(destination: finishURL) {
                    Text("Finish").font(.caption2.weight(.semibold)).foregroundStyle(.primary)
                        .frame(maxWidth: .infinity, minHeight: 30)
                        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(mode == .fullColor ? Color.white.opacity(0.14) : Color.primary.opacity(0.16)))
                        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.primary.opacity(mode == .fullColor ? 0 : 0.35), lineWidth: 1))
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct PGToday: View {
    let s: J
    var body: some View {
        let goal = s["goal"].num ?? 0, done = s["done"].num ?? 0
        VStack(alignment: .leading, spacing: 4) {
            Text("STUDY TODAY").font(.caption2.weight(.bold)).foregroundStyle(.secondary)
            Text("\(dur(done))\(goal > 0 ? " / \(dur(goal))" : "")").font(.system(size: 20, weight: .bold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            if goal > 0 { ProgressView(value: min(done, goal), total: goal).tint(Color(hex: "#818cf8")).widgetAccentable() }
            if !s["next"].isNil {
                Text("Next \(s["next"]["from"].str ?? "") · \(s["next"]["n"].str ?? "")").font(.caption2).foregroundStyle(.secondary).lineLimit(2)
            } else {
                Text("Q \(s["q"].int)\(s["qGoal"].int > 0 ? "/\(s["qGoal"].int)" : "") · \(s["due"].int) revisions due").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            if let ai = AIW.line(Store.snap("dp"), "pg") { AILine(text: ai, size: 10, color: Color(hex: "#a5b4fc"), lines: 2) }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct PGView: View {
    @Environment(\.widgetFamily) var family
    let e: SnapEntry

    var body: some View { content.widgetURL(URL(string: "doctorme://pg")) }

    @ViewBuilder var content: some View {
        let s = e.s, f = e.s["focus"]
        let goal = s["goal"].num ?? 0, done = s["done"].num ?? 0
        if !e.ok { Need(text: "Not connected to the app", why: e.why) }
        else if s.isNil { Need(text: "Open DoctorMe once") }
        else {
            switch family {
            case .systemSmall:
                if !f.isNil { PGFocusBox(f: f) }
                else {
                    VStack(spacing: 6) {
                        PGToday(s: s)
                        Pill(icon: "▶", label: "Q-bank", color: Color(hex: "#818cf8"), intent: TapIntent(app: "pg", kind: "focus:qbank"))
                    }
                }
            case .systemMedium:
                HStack(spacing: 10) {
                    if !f.isNil { PGFocusBox(f: f) } else { PGToday(s: s) }
                    VStack(spacing: 6) {
                        if f.isNil {
                            Spacer(minLength: 0)
                            Grid(horizontalSpacing: 6, verticalSpacing: 6) {
                                GridRow {
                                    ForEach(Array(PG.kinds.prefix(2)), id: \.0) { k in
                                        Pill(icon: "▶", label: k.1, color: Color(hex: "#818cf8"), intent: TapIntent(app: "pg", kind: "focus:\(k.0)"))
                                    }
                                }
                                GridRow {
                                    ForEach(Array(PG.kinds.dropFirst(2).prefix(2)), id: \.0) { k in
                                        Pill(icon: "▶", label: k.1, color: Color(hex: "#818cf8"), intent: TapIntent(app: "pg", kind: "focus:\(k.0)"))
                                    }
                                }
                            }
                            Spacer(minLength: 0)
                        } else {
                            Text("Today \(dur(done))\(goal > 0 ? " / \(dur(goal))" : "")").font(.caption.weight(.semibold))
                            Text("Q \(s["q"].int)\(s["qGoal"].int > 0 ? " of \(s["qGoal"].int)" : "")").font(.caption2).foregroundStyle(.secondary)
                            Text("\(s["due"].int) revisions due").font(.caption2).foregroundStyle(.secondary)
                            if !s["next"].isNil { Text("Next \(s["next"]["from"].str ?? "")").font(.caption2).foregroundStyle(.secondary) }
                            Spacer(minLength: 0)
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            case .accessoryCircular:
                if !f.isNil, f["run"].bool {
                    ZStack {
                        AccessoryWidgetBackground()
                        VStack(spacing: 0) {
                            Image(systemName: "books.vertical.fill").font(.caption2)
                            upTimer(Date(ms: f["a"].num ?? 0)).font(.system(size: 11, weight: .semibold).monospacedDigit()).lineLimit(1).minimumScaleFactor(0.72).multilineTextAlignment(.center)
                        }
                    }
                } else {
                    Gauge(value: min(done, max(goal, 1)), in: 0...max(goal, 1)) { Text("PG") } currentValueLabel: {
                        Text(done < 60 ? "\(Int(done.rounded()))m" : "\(Int(done / 60))h").minimumScaleFactor(0.7)
                    }
                    .gaugeStyle(.accessoryCircularCapacity)
                    .widgetAccentable()
                }
            case .accessoryRectangular:
                if !f.isNil {
                    Button(intent: TapIntent(app: "pg", kind: "focus-toggle")) {
                        VStack(alignment: .leading, spacing: 1) {
                            HStack(spacing: 4) { Image(systemName: "books.vertical.fill").font(.caption); Text(f["n"].str ?? "Focus").font(.headline).lineLimit(1) }
                            if f["run"].bool { upTimer(Date(ms: f["a"].num ?? 0)).font(.body.monospacedDigit()) } else { Text("\(clockText(f["el"].num ?? 0)) · paused") }
                            Text(f["run"].bool ? "Tap to pause" : "Tap to resume").font(.caption2).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.plain)
                } else {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("PG27 · \(dur(done))\(goal > 0 ? " / \(dur(goal))" : "")").font(.headline).lineLimit(1)
                        if goal > 0 { ProgressView(value: min(done, goal), total: goal) }
                        Text(s["next"].isNil ? "\(s["due"].int) revisions due" : "Next \(s["next"]["from"].str ?? "") \(s["next"]["n"].str ?? "")").font(.caption2).lineLimit(1)
                    }
                }
            case .accessoryInline:
                if !f.isNil, f["run"].bool { Text(Image(systemName: "books.vertical.fill")) + Text(" ") + upTimer(Date(ms: f["a"].num ?? 0)) }
                else { Text(Image(systemName: "books.vertical.fill")) + Text(" \(dur(done))\(goal > 0 ? " of \(dur(goal))" : "")") }
            default:
                PGToday(s: s)
            }
        }
    }
}
