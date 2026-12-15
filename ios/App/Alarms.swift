// Reminders from both apps (timed to-dos, the dinner order, study blocks, duty) as this phone's own
// notifications. The pages send the full list with every snapshot; this keeps exactly that set
// pending (each id once, so DayPulse's alarms that PG27 also lists aren't set twice).
import Foundation
import UserNotifications

enum Alarms {
    struct A { let ms: Double; let title: String; let body: String; let app: String }

    static func sync() {
        var all: [String: A] = [:]
        for app in ["dp", "pg"] {
            for a in Store.snap(app)["alarms"].arr {
                guard let id = a["id"].str, let ms = a["ms"].num else { continue }
                all[id] = A(ms: ms, title: a["title"].str ?? "DoctorMe", body: a["body"].str ?? "", app: id.contains("|dp|") ? "dp" : app)
            }
        }
        let now = Date().timeIntervalSince1970 * 1000
        let want = Array(all.filter { $0.value.ms > now + 30_000 }.sorted { $0.value.ms < $1.value.ms }.prefix(60))
        let c = UNUserNotificationCenter.current()
        c.getNotificationSettings { st in
            if st.authorizationStatus == .notDetermined {
                if want.isEmpty { return }
                c.requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in if ok { sync() } }
                return
            }
            guard st.authorizationStatus == .authorized || st.authorizationStatus == .provisional else { return }
            c.getPendingNotificationRequests { reqs in
                let mine = reqs.map(\.identifier).filter { $0.hasPrefix("dm|") }
                let wantIDs = Set(want.map { "dm|" + $0.key })
                c.removePendingNotificationRequests(withIdentifiers: mine.filter { !wantIDs.contains($0) })
                let have = Set(mine)
                for (id, a) in want where !have.contains("dm|" + id) {
                    let n = UNMutableNotificationContent()
                    n.title = a.title
                    n.body = a.body
                    n.sound = .default
                    n.userInfo = ["app": a.app]
                    n.threadIdentifier = a.app
                    let trig = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (a.ms - now) / 1000), repeats: false)
                    c.add(UNNotificationRequest(identifier: "dm|" + id, content: n, trigger: trig))
                }
            }
        }
    }
}
