// The Lock Screen timer (a Live Activity): one for DayPulse's running timer, one for a PG27 focus
// session. It follows the snapshots: started when a timer runs, changed when it changes, ended when
// it stops. Its clock is drawn by the system, so it never needs updating while it ticks.
import Foundation
import ActivityKit

struct TimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var title: String
        var icon: String
        var color: String
        var start: Date      // the time it would have started with no pauses
        var paused: Bool
        var elapsed: Double  // seconds so far, shown while paused
        var sub: String
        var stopKind: String // what the ■ button sends
        var est: Double      // planned minutes (0 = none)
    }
    var app: String
}

enum Live {
    static func wanted(_ app: String) -> TimerAttributes.ContentState? {
        let s = Store.snap(app)
        if app == "dp" {
            let r = s["run"]
            guard !r.isNil, let a = r["a"].num else { return nil }
            let task = r["task"].bool
            return .init(title: r["n"].str ?? "Timer", icon: r["i"].str ?? "⏱", color: r["c"].str ?? "#4cc9c0", start: Date(ms: a), paused: false, elapsed: 0,
                         sub: task ? "DayPulse · to-do" : "DayPulse", stopKind: task ? "task_stop" : "stop", est: r["e"].num ?? 0)
        }
        let f = s["focus"]
        guard !f.isNil else { return nil }
        let run = f["run"].bool
        let goal = f["goal"].num ?? 0
        return .init(title: f["n"].str ?? "Focus", icon: "📚", color: "#818cf8", start: run ? Date(ms: f["a"].num ?? 0) : Date(), paused: !run,
                     elapsed: f["el"].num ?? 0, sub: f["subj"].str.flatMap { $0.isEmpty ? nil : "PG27 · \($0)" } ?? "PG27", stopKind: "focus-toggle", est: goal)
    }

    static func sync() async {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        for app in ["dp", "pg"] {
            let want = wanted(app)
            let mine = Activity<TimerAttributes>.activities.filter { $0.attributes.app == app }
            if let w = want {
                if let a = mine.first {
                    if a.content.state != w { await a.update(ActivityContent(state: w, staleDate: nil)) }
                    for extra in mine.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
                } else {
                    _ = try? Activity.request(attributes: TimerAttributes(app: app), content: ActivityContent(state: w, staleDate: nil), pushType: nil)
                }
            } else {
                for a in mine { await a.end(nil, dismissalPolicy: .immediate) }
            }
        }
    }
}
