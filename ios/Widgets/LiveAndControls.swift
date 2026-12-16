// The Lock Screen / Dynamic Island timer, and Controls (Control Center, the Lock Screen's bottom
// buttons, the Action button).
import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

// MARK: - Live Activity views

private func mainTime(_ x: LiveSlot) -> Text {
    if x.p { return Text(clockText(x.el)) }
    // Short cards and a sprint break count down; the others count up.
    if let cd = x.cd, x.id != "dp", cd > Date() { return Text(timerInterval: Date()...cd, countsDown: true) }
    return upTimer(x.a)
}

private func slotTint(_ x: LiveSlot, stale: Bool) -> Color {
    guard x.al, x.g > 0 else { return Color(hex: x.c) }
    let used = x.p ? x.el : Date().timeIntervalSince(x.a)
    if stale || used >= x.g * 60 { return .red }
    if used >= x.g * 60 * 0.8 { return .orange }
    return Color(hex: x.c)
}

private struct LiveProgress: View {
    let x: LiveSlot
    let color: Color
    var body: some View {
        if let end = x.end, end > x.a, !x.p {
            ProgressView(timerInterval: x.a...end, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(color)
        } else if x.g > 0 {
            if x.p { ProgressView(value: min(1, x.el / (x.g * 60))).tint(color) }
            else { ProgressView(timerInterval: x.a...x.a.addingTimeInterval(x.g * 60), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.tint(color) }
        }
    }
}

private struct LiveButtons: View {
    let x: LiveSlot
    let color: Color
    var max = 4
    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(x.b.prefix(max).enumerated()), id: \.offset) { _, b in
                let lab = b.fx == "pause" ? (x.p ? ("Resume", "play.fill") : ("Pause", "pause.fill")) : (b.l, b.s)
                Button(intent: TapIntent(app: x.app, kind: b.k, val: 1, note: b.n, fx: "\(x.id)|\(b.fx)")) {
                    Label(lab.0, systemImage: lab.1).font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                        .padding(.horizontal, 8).padding(.vertical, 6).frame(maxWidth: .infinity)
                        .background(Capsule().fill(color.opacity(0.32)))
                }.buttonStyle(.plain)
            }
        }
    }
}

/// One timer on the Lock Screen: icon, name, time, target bar, count, buttons.
private struct LiveRow: View {
    let x: LiveSlot
    let stale: Bool
    var compact = false
    var body: some View {
        let col = slotTint(x, stale: stale)
        VStack(alignment: .leading, spacing: compact ? 4 : 6) {
            HStack(spacing: 10) {
                Text(x.i).font(compact ? .title3 : .title)
                VStack(alignment: .leading, spacing: 1) {
                    Text(x.t).font(.subheadline.weight(.semibold)).lineLimit(1)
                    let line = [x.p ? "Paused" : x.sub, x.countText].filter { !$0.isEmpty }.joined(separator: " · ")
                    if !line.isEmpty { Text(line).font(.caption2).foregroundStyle(x.al && col == .red ? Color.red : Color.secondary).lineLimit(1) }
                }
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 0) {
                    mainTime(x).font((compact ? Font.title3 : .title2).weight(.bold).monospacedDigit()).multilineTextAlignment(.trailing).frame(maxWidth: 96, alignment: .trailing)
                    if x.id == "dp", let cd = x.cd, cd > Date() {
                        HStack(spacing: 3) { Text(x.cdl); Text(timerInterval: Date()...cd, countsDown: true).monospacedDigit() }
                            .font(.caption2.weight(.semibold)).foregroundStyle(col).frame(maxWidth: 96, alignment: .trailing)
                    } else if x.id != "dp", x.cd != nil, !x.cdl.isEmpty {
                        Text(x.cdl).font(.caption2).foregroundStyle(.secondary)
                    }
                }
            }
            LiveProgress(x: x, color: col)
            LiveButtons(x: x, color: col)
        }
    }
}

private func islandTime(_ x: LiveSlot) -> some View {
    mainTime(x).monospacedDigit().font(.caption.weight(.semibold)).frame(maxWidth: 46)
}

struct TimerLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerAttributes.self) { ctx in
            let s = ctx.state, both = s.dp != nil && s.pg != nil
            VStack(spacing: 8) {
                if let d = s.dp { LiveRow(x: d, stale: ctx.isStale, compact: both) }
                if both { Divider().overlay(Color.white.opacity(0.2)) }
                if let p = s.pg { LiveRow(x: p, stale: ctx.isStale, compact: both) }
            }
            .padding(.horizontal, 14).padding(.vertical, both ? 10 : 12)
            .activityBackgroundTint(Color.black.opacity(0.7))
            .activitySystemActionForegroundColor(.white)
            .widgetURL(URL(string: "doctorme://\(s.dp?.app ?? "pg")"))
        } dynamicIsland: { ctx in
            let s = ctx.state
            // DayPulse on the left, PG27 on the right.
            let left = s.dp ?? s.pg, right = s.pg ?? s.dp
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    if let d = s.dp { VStack(spacing: 2) { Text(d.i).font(.title2); mainTime(d).font(.caption.monospacedDigit()).frame(maxWidth: 64) } }
                    else if let p = s.pg { Text(p.i).font(.title2) }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let p = s.pg { VStack(spacing: 2) { Text(p.i).font(.title2); mainTime(p).font(.caption.monospacedDigit()).frame(maxWidth: 64) } }
                    else if let d = s.dp { mainTime(d).font(.title3.monospacedDigit()).frame(maxWidth: 80) }
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 1) {
                        if let d = s.dp { Text(d.t).font(.caption.weight(.semibold)).lineLimit(1) }
                        if let p = s.pg { Text(p.t).font(.caption.weight(.semibold)).lineLimit(1) }
                        if let x = left, !x.countText.isEmpty { Text(x.countText).font(.caption2).foregroundStyle(.secondary) }
                        if let x = s.pg, s.dp != nil, !x.countText.isEmpty { Text(x.countText).font(.caption2).foregroundStyle(.secondary) }
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 6) {
                        if let d = s.dp { LiveProgress(x: d, color: slotTint(d, stale: ctx.isStale)); LiveButtons(x: d, color: slotTint(d, stale: ctx.isStale)) }
                        if let p = s.pg { LiveProgress(x: p, color: Color(hex: p.c)); LiveButtons(x: p, color: Color(hex: p.c)) }
                    }
                }
            } compactLeading: {
                if let x = left { HStack(spacing: 3) { Text(x.i); if s.dp != nil && s.pg != nil { islandTime(x) } } }
            } compactTrailing: {
                if let x = right { HStack(spacing: 3) { islandTime(x); if s.dp != nil && s.pg != nil { Text(x.i) } } }
            } minimal: {
                Text(left?.i ?? "⏱")
            }
            .keylineTint(Color(hex: left?.c ?? "#4cc9c0"))
            .widgetURL(URL(string: "doctorme://\(s.dp?.app ?? "pg")"))
        }
    }
}

struct StudyValue: ControlValueProvider {
    var previewValue: Bool { false }
    func currentValue() async throws -> Bool {
        Store.snap("dp")["btn"].arr.first { $0["k"].str == "toggle:study" }?["on"].bool ?? false
    }
}

struct StudyControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.study", provider: StudyValue()) { on in
            ControlWidgetToggle("Study timer", isOn: on, action: StudyToggleIntent()) { isOn in
                Label(isOn ? "Studying" : "Study", systemImage: isOn ? "book.fill" : "book")
            }
        }
        .displayName("Study timer")
        .description("DayPulse's study timer, on or off.")
    }
}

struct FocusValue: ControlValueProvider {
    var previewValue: Bool { false }
    func currentValue() async throws -> Bool { Store.snap("pg")["focus"]["run"].bool }
}

struct FocusControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dm.control.focus", provider: FocusValue()) { on in
            ControlWidgetToggle("PG27 focus", isOn: on, action: FocusToggleIntent()) { isOn in
                Label(isOn ? "Focusing" : "Focus", systemImage: isOn ? "timer.circle.fill" : "timer")
            }
        }
        .displayName("PG27 focus")
        .description("Start a Q-bank session, or pause and resume the one going.")
    }
}

/// Quick log: one DayPulse button of your choice (water, a counter, a timer, a Floor item, the shutdown).
struct QuickLogConfig: ControlConfigurationIntent {
    static var title: LocalizedStringResource = "Quick log"
    @Parameter(title: "Button") var button: LogButton?
    init() {}
}

struct QuickLogState { let kind: String; let name: String; let symbol: String }

struct QuickLogValue: AppIntentControlValueProvider {
    func previewValue(configuration: QuickLogConfig) -> QuickLogState { state(configuration) }
    func currentValue(configuration: QuickLogConfig) async throws -> QuickLogState { state(configuration) }
    private func state(_ c: QuickLogConfig) -> QuickLogState {
        guard let b = c.button else { return QuickLogState(kind: "", name: "Choose a button", symbol: "plus.circle") }
        // The name as DayPulse shows it now (it may have been renamed since the Control was set up).
        let now = LogButton.all().first { $0.id == b.id }
        return QuickLogState(kind: b.id, name: now?.name ?? b.name, symbol: b.symbol)
    }
}

struct QuickLogControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        AppIntentControlConfiguration(kind: "dm.control.quick", provider: QuickLogValue()) { st in
            ControlWidgetButton(action: TapIntent(app: "dp", kind: st.kind, val: 1, note: "")) {
                Label(st.name, systemImage: st.symbol)
            }
        }
        .displayName("Quick log")
        .description("One DayPulse button: water, a counter, a timer, a Floor item or the shutdown.")
        .promptsForUserConfiguration()
    }
}

@main
struct DoctorMeWidgets: WidgetBundle {
    var body: some Widget {
        DPWidget()
        PGWidget()
        TimerLive()
        StudyControl()
        FocusControl()
        QuickLogControl()
    }
}
