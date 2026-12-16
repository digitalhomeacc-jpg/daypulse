// Reminders from both apps (timed to-dos, the dinner order, study blocks, duty) as this phone's own
// notifications. The pages send the full list with every snapshot; this keeps exactly that set
// pending (each id once, so DayPulse's alarms that PG27 also lists aren't set twice).
import Foundation
import UserNotifications

enum Alarms {
    struct A { let ms: Double; let title: String; let body: String; let app: String; let act: J }

    /// After a setting changes: drops every reminder this app set, then sets them again.
    static func reset() {
        let c = UNUserNotificationCenter.current()
        c.getPendingNotificationRequests { reqs in
            c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("dm|") })
            sync()
        }
    }

    static func sync() {
        var all: [String: A] = [:]
        // Settings → Reminders: each app's can be turned off.
        for app in ["dp", "pg"] where app == "dp" ? Prefs.remindDP : Prefs.remindPG {
            for a in Store.snap(app)["alarms"].arr {
                guard let id = a["id"].str, let ms = a["ms"].num else { continue }
                // DayPulse's own copy (with its button) wins over the one PG27 also lists.
                if all[id] != nil && app == "pg" { continue }
                all[id] = A(ms: ms, title: a["title"].str ?? "DoctorMe", body: a["body"].str ?? "", app: id.contains("|dp|") ? "dp" : app, act: a["act"])
            }
        }
        let now = Date().timeIntervalSince1970 * 1000
        let want = Array(all.filter { $0.value.ms > now + 30_000 }.sorted { $0.value.ms < $1.value.ms }.prefix(60))
        // Settings → Ring as alarms: the same reminders also ring through silent mode (iOS 26).
        Ring.sync(Prefs.ring ? want.map { Ring.Want(id: $0.key, ms: $0.value.ms, title: $0.value.title + ($0.value.body.isEmpty ? "" : " · " + $0.value.body)) } : [])
        let c = UNUserNotificationCenter.current()
        // One category per button label: the button runs the tap (in the background, or opening the app to start something).
        var cats: [String: UNNotificationCategory] = [:]
        for (_, a) in want where !a.act.isNil {
            let l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
            let id = "dm.act.\(l).\(fg ? 1 : 0)"
            cats[id] = UNNotificationCategory(identifier: id, actions: [UNNotificationAction(identifier: "dm.go", title: l, options: fg ? [.foreground] : [])], intentIdentifiers: [], options: [])
        }
        c.setNotificationCategories(Set(cats.values))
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
                    // When it also rings as an alarm, the banner stays quiet (no sound twice).
                    n.sound = Prefs.ring && Ring.available ? nil : .default
                    n.userInfo = ["app": a.app]
                    if !a.act.isNil {
                        let k = a.act["k"].str ?? "", l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
                        let card = a.app == "pg" ? "pg" : k == "ordered" ? "order" : "dp"
                        let fx = a.act["fx"].str ?? (["stop", "ordered", "focus-finish"].contains(k) ? "end" : "")
                        n.categoryIdentifier = "dm.act.\(l).\(fg ? 1 : 0)"
                        n.userInfo = ["app": a.app, "tapApp": a.app, "k": k, "n": a.act["n"].str ?? "", "fx": fx.isEmpty ? "" : "\(card)|\(fx)", "fg": fg]
                    }
                    n.threadIdentifier = a.app
                    let trig = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (a.ms - now) / 1000), repeats: false)
                    c.add(UNNotificationRequest(identifier: "dm|" + id, content: n, trigger: trig))
                }
            }
        }
    }
}
