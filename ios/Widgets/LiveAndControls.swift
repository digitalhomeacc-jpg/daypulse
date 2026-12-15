// The Lock Screen / Dynamic Island timer, and Controls (Control Center, the Lock Screen's bottom
// buttons, the Action button).
import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

private func liveTime(_ s: TimerAttributes.ContentState) -> Text {
    s.paused ? Text(clockText(s.elapsed)) : upTimer(s.start)
}
private func liveStop(_ app: String, _ s: TimerAttributes.ContentState) -> TapIntent {
    TapIntent(app: app, kind: s.stopKind, note: app == "dp" ? "*" : "")
}
private func liveLabel(_ app: String, _ s: TimerAttributes.ContentState) -> (String, String) {
    app == "pg" ? (s.paused ? ("Resume", "play.fill") : ("Pause", "pause.fill")) : ("Stop", "stop.fill")
}

struct TimerLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerAttributes.self) { ctx in
            let s = ctx.state, app = ctx.attributes.app, lab = liveLabel(app, s)
            HStack(spacing: 12) {
                Text(s.icon).font(.largeTitle)
                VStack(alignment: .leading, spacing: 3) {
                    Text(s.title).font(.headline).lineLimit(1)
                    Text(s.paused ? "\(s.sub) · paused" : s.sub).font(.caption).foregroundStyle(.secondary)
                    if s.est > 0, !s.paused {
                        ProgressView(timerInterval: s.start...s.start.addingTimeInterval(s.est * 60), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                            .tint(Color(hex: s.color))
                    }
                }
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 6) {
                    liveTime(s).font(.title2.weight(.bold).monospacedDigit()).multilineTextAlignment(.trailing).frame(maxWidth: 110, alignment: .trailing)
                    Button(intent: liveStop(app, s)) {
                        Label(lab.0, systemImage: lab.1).font(.caption.weight(.semibold)).padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Capsule().fill(Color(hex: s.color).opacity(0.35)))
                    }.buttonStyle(.plain)
                }
            }
            .padding(14)
            .activityBackgroundTint(Color.black.opacity(0.65))
            .activitySystemActionForegroundColor(.white)
            .widgetURL(URL(string: "doctorme://\(app)"))
        } dynamicIsland: { ctx in
            let s = ctx.state, app = ctx.attributes.app, lab = liveLabel(app, s)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text(s.icon).font(.title2) }
                DynamicIslandExpandedRegion(.center) { Text(s.title).font(.headline).lineLimit(1) }
                DynamicIslandExpandedRegion(.trailing) { liveTime(s).font(.title3.monospacedDigit()).frame(maxWidth: 90) }
                DynamicIslandExpandedRegion(.bottom) {
                    Button(intent: liveStop(app, s)) { Label(lab.0, systemImage: lab.1).font(.caption.weight(.semibold)) }.buttonStyle(.plain)
                }
            } compactLeading: {
                Text(s.icon)
            } compactTrailing: {
                liveTime(s).monospacedDigit().frame(maxWidth: 56)
            } minimal: {
                Text(s.icon)
            }
            .widgetURL(URL(string: "doctorme://\(app)"))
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

@main
struct DoctorMeWidgets: WidgetBundle {
    var body: some Widget {
        DPWidget()
        PGWidget()
        TimerLive()
        StudyControl()
        FocusControl()
    }
}
