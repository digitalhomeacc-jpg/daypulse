// DayPulse on the Home Screen and the Lock Screen: what's running (with ■ and ✓), the next to-do
// (with ▶), your timers and counters to tap, and the Floor. Names are the Lock Screen (stealth) names.
import SwiftUI
import WidgetKit
import AppIntents

struct DPWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dm.dp", provider: SnapProvider(app: "dp")) { e in
            DPView(e: e).containerBackground(for: .widget) { widgetBG }
        }
        .configurationDisplayName("DayPulse")
        .description("What's running, what's next, and one-tap timers and counters.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct DP {
    let s: J
    var run: J? { s["run"].isNil ? nil : s["run"] }
    var runStart: Date { Date(ms: run?["a"].num ?? 0) }
    var isTask: Bool { run?["task"].bool ?? false }
    var todos: [J] { s["todo"].arr }
    var next: J? { todos.first { !$0["ok"].bool } }
    var timers: [J] { s["btn"].arr.filter { $0["ty"].str == "t" } }
    var counters: [J] { s["btn"].arr.filter { $0["ty"].str == "c" } }
    var floor: [J] { s["floor"].arr }
    var floorDone: Int { floor.filter { $0["ok"].bool }.count }
    var stop: TapIntent { TapIntent(app: "dp", kind: isTask ? "task_stop" : "stop", note: "*") }
    var done: TapIntent { TapIntent(app: "dp", kind: "task_done", note: "*") }
    func start(_ t: J) -> TapIntent { TapIntent(app: "dp", kind: "task", note: t["k"].str ?? "") }
    func tap(_ b: J) -> TapIntent { TapIntent(app: "dp", kind: b["k"].str ?? "") }
    func count(_ b: J) -> String {
        let n = b["cnt"].num ?? 0
        if b["u"].str == "ml" { return n >= 1000 ? String(format: "%.1fL", n / 1000) : "\(Int(n))ml" }
        if b["u"].str == "min" { return dur(n) }
        return n == n.rounded() ? "\(Int(n))" : String(format: "%.1f", n)
    }
    /// Timers first (the running one, then the good ones), then counters.
    func grid(_ n: Int) -> [J] {
        let t = timers.sorted { $0["on"].bool && !$1["on"].bool }
        let half = max(1, n / 2)
        let a = Array(t.prefix(half)), b = Array(counters.prefix(n - a.count))
        return a + b
    }
}

private struct DPButton: View {
    let d: DP
    let b: J
    var body: some View {
        if b["ty"].str == "t" {
            Pill(icon: b["i"].str ?? "⏱", label: b["on"].bool ? "Stop" : (b["n"].str ?? ""), color: Color(hex: b["c"].str), on: b["on"].bool, intent: d.tap(b))
        } else {
            Pill(icon: b["i"].str ?? "＋", label: d.count(b), color: Color(hex: b["c"].str), intent: d.tap(b))
        }
    }
}

private struct DPNow: View {
    let d: DP
    var compact = false
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let r = d.run {
                Text("\(r["i"].str ?? "⏱") \(r["n"].str ?? "Timer")").font(.caption.weight(.semibold)).lineLimit(1)
                upTimer(d.runStart).font(.system(size: compact ? 22 : 26, weight: .bold, design: .rounded).monospacedDigit()).lineLimit(1).minimumScaleFactor(0.6)
                if let e = r["e"].num, e > 0 { Text("planned \(dur(e))").font(.caption2).foregroundStyle(.secondary) }
                Spacer(minLength: 0)
                HStack(spacing: 6) {
                    Pill(icon: "■", label: "Stop", color: .red, intent: d.stop)
                    if d.isTask { Pill(icon: "✓", label: "Done", color: .green, intent: d.done) }
                }
            } else if let t = d.next {
                Text("NEXT").font(.caption2.weight(.bold)).foregroundStyle(.secondary)
                Text("\(t["i"].str ?? "•") \(t["n"].str ?? "")").font(.subheadline.weight(.semibold)).lineLimit(2)
                Text([t["at"].num.map { hm($0) }, t["e"].num.map { dur($0) }].compactMap { $0 }.joined(separator: " · ")).font(.caption2).foregroundStyle(.secondary)
                Spacer(minLength: 0)
                Pill(icon: "▶", label: "Start", color: .green, intent: d.start(t))
            } else {
                Text("All done").font(.subheadline.weight(.semibold))
                Text(d.s["next"].str ?? "Nothing left on today").font(.caption2).foregroundStyle(.secondary).lineLimit(3)
                Spacer(minLength: 0)
            }
            if !compact {
                Text("Floor \(d.floorDone)/\(d.floor.count) · 📚 \(dur(d.s["study"].num))").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct DPView: View {
    @Environment(\.widgetFamily) var family
    let e: SnapEntry

    var body: some View {
        content.widgetURL(URL(string: "doctorme://dp"))
    }

    @ViewBuilder var content: some View {
        let d = DP(s: e.s)
        if !e.ok { Need(text: "Not connected to the app on this install. Open DoctorMe for the Setup check.") }
        else if e.s.isNil { Need(text: "Open DoctorMe once") }
        else {
            switch family {
            case .systemSmall:
                DPNow(d: d)
            case .systemMedium:
                HStack(spacing: 10) {
                    DPNow(d: d, compact: true)
                    let g = d.grid(4)
                    VStack(spacing: 6) {
                        ForEach(0..<2, id: \.self) { row in
                            HStack(spacing: 6) {
                                ForEach(0..<2, id: \.self) { col in
                                    let i = row * 2 + col
                                    if i < g.count { DPButton(d: d, b: g[i]) } else { Color.clear.frame(height: 30) }
                                }
                            }
                        }
                    }
                }
            case .systemLarge:
                VStack(alignment: .leading, spacing: 8) {
                    DPNow(d: d, compact: true).frame(height: 96)
                    Divider()
                    ForEach(Array(d.todos.prefix(4).enumerated()), id: \.offset) { _, t in
                        HStack(spacing: 6) {
                            Text(t["i"].str ?? "•")
                            Text(t["n"].str ?? "").font(.caption).lineLimit(1).strikethrough(t["ok"].bool).foregroundStyle(t["ok"].bool ? .secondary : .primary)
                            Spacer(minLength: 4)
                            if let at = t["at"].num { Text(hm(at)).font(.caption2).foregroundStyle(.secondary) }
                            if !t["ok"].bool {
                                Button(intent: d.start(t)) { Image(systemName: "play.fill").font(.caption2).frame(width: 26, height: 22).background(Capsule().fill(.green.opacity(0.25))) }.buttonStyle(.plain)
                                Button(intent: TapIntent(app: "dp", kind: "task_done", note: t["k"].str ?? "")) { Image(systemName: "checkmark").font(.caption2).frame(width: 26, height: 22).background(Capsule().fill(.white.opacity(0.12))) }.buttonStyle(.plain)
                            }
                        }
                    }
                    Spacer(minLength: 0)
                    let g = d.grid(8)
                    ForEach(0..<2, id: \.self) { row in
                        HStack(spacing: 6) {
                            ForEach(0..<4, id: \.self) { col in
                                let i = row * 4 + col
                                if i < g.count { DPButton(d: d, b: g[i]) } else { Color.clear.frame(height: 30) }
                            }
                        }
                    }
                    HStack(spacing: 4) {
                        ForEach(Array(d.floor.prefix(7).enumerated()), id: \.offset) { _, f in
                            Button(intent: TapIntent(app: "dp", kind: f["k"].str ?? "")) {
                                Text(f["i"].str ?? "•").font(.caption).frame(maxWidth: .infinity, minHeight: 24)
                                    .background(RoundedRectangle(cornerRadius: 7).fill(f["ok"].bool ? Color.green.opacity(0.45) : Color.white.opacity(0.08)))
                            }.buttonStyle(.plain).disabled(f["ok"].bool)
                        }
                    }
                }
            case .accessoryCircular:
                if d.run != nil {
                    ZStack {
                        AccessoryWidgetBackground()
                        VStack(spacing: 0) {
                            Text(d.run?["i"].str ?? "⏱").font(.caption)
                            upTimer(d.runStart).font(.system(size: 11, weight: .semibold).monospacedDigit()).multilineTextAlignment(.center)
                        }
                    }
                } else {
                    Gauge(value: Double(d.floorDone), in: 0...Double(max(1, d.floor.count))) { Text("Floor") } currentValueLabel: { Text("\(d.floorDone)") }
                        .gaugeStyle(.accessoryCircularCapacity)
                }
            case .accessoryRectangular:
                if let r = d.run {
                    Button(intent: d.stop) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("\(r["i"].str ?? "⏱") \(r["n"].str ?? "")").font(.headline).lineLimit(1)
                            upTimer(d.runStart).font(.body.monospacedDigit())
                            Text("Tap to stop").font(.caption2).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.plain)
                } else if let t = d.next {
                    Button(intent: d.start(t)) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Next\(t["at"].num.map { " · \(hm($0))" } ?? "")").font(.caption2).foregroundStyle(.secondary)
                            Text("\(t["i"].str ?? "") \(t["n"].str ?? "")").font(.headline).lineLimit(1)
                            Text("Tap to start").font(.caption2).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.plain)
                } else {
                    Text("Floor \(d.floorDone)/\(d.floor.count) · 📚 \(dur(d.s["study"].num))").font(.headline)
                }
            case .accessoryInline:
                if let r = d.run { Text("\(r["i"].str ?? "⏱") ") + upTimer(d.runStart) }
                else if let t = d.next { Text("\(t["i"].str ?? "") \(t["n"].str ?? "")\(t["at"].num.map { " \(hm($0))" } ?? "")") }
                else { Text("Floor \(d.floorDone)/\(d.floor.count)") }
            default:
                DPNow(d: d)
            }
        }
    }
}
