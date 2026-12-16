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
            c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("dm|") && !$0.hasPrefix("dm|snz|") })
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
        // Settings: each kind on or off, and quiet hours.
        all = all.filter { on(kind($0.key)) && !quiet($0.value.ms) }
        let want = Array(all.filter { $0.value.ms > now + 30_000 }.sorted { $0.value.ms < $1.value.ms }.prefix(60))
        // Settings → Ring as alarms: the same reminders also ring through silent mode (iOS 26).
        // The wake alarm rings too, at its next time (quiet hours never hold it).
        var rings = want.map { Ring.Want(id: $0.key, ms: $0.value.ms, title: $0.value.title + ($0.value.body.isEmpty ? "" : " · " + $0.value.body)) }
        if let w = nextWake() { rings.insert(Ring.Want(id: "wake", ms: w.timeIntervalSince1970 * 1000, title: "Wake up"), at: 0) }
        Ring.sync(Prefs.ring ? rings : [])
        let c = UNUserNotificationCenter.current()
        // One category per button label: the button runs the tap (in the background, or opening the app to start something).
        var cats: [String: UNNotificationCategory] = [:]
        for (_, a) in want where !a.act.isNil {
            let l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
            let id = "dm.act.\(l).\(fg ? 1 : 0)"
            cats[id] = UNNotificationCategory(identifier: id, actions: [UNNotificationAction(identifier: "dm.go", title: l, options: fg ? [.foreground] : []), snoozeAct], intentIdentifiers: [], options: [])
        }
        cats["dm.snooze"] = UNNotificationCategory(identifier: "dm.snooze", actions: [snoozeAct], intentIdentifiers: [], options: [])
        cats["dm.wake"] = UNNotificationCategory(identifier: "dm.wake", actions: [UNNotificationAction(identifier: "dm.up", title: "I'm up", options: []), snoozeAct], intentIdentifiers: [], options: [])
        c.setNotificationCategories(Set(cats.values))
        c.getNotificationSettings { st in
            if st.authorizationStatus == .notDetermined {
                if want.isEmpty && !Prefs.bool("wake.on", false) { return }
                c.requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in if ok { sync() } }
                return
            }
            guard st.authorizationStatus == .authorized || st.authorizationStatus == .provisional else { return }
            wake(c)
            c.getPendingNotificationRequests { reqs in
                let mine = reqs.map(\.identifier).filter { $0.hasPrefix("dm|") && $0 != "dm|wake" && !$0.hasPrefix("dm|snz|") }
                let wantIDs = Set(want.map { "dm|" + $0.key })
                c.removePendingNotificationRequests(withIdentifiers: mine.filter { !wantIDs.contains($0) })
                let have = Set(mine)
                for (id, a) in want where !have.contains("dm|" + id) {
                    let n = UNMutableNotificationContent()
                    n.title = a.title
                    n.body = a.body
                    // When it also rings as an alarm, the banner stays quiet (no sound twice).
                    n.sound = Prefs.ring && Ring.available ? nil : sound
                    n.interruptionLevel = .timeSensitive
                    n.categoryIdentifier = "dm.snooze"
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

    static let snoozeAct = UNNotificationAction(identifier: "dm.snooze", title: "Snooze", options: [])
    static var sound: UNNotificationSound? { Prefs.bool("notif.sound") ? .default : nil }

    /// Which Settings switch an alarm id belongs to.
    static func kind(_ id: String) -> String {
        if id.contains("|dp|o:") { return "order" }
        if id.contains("|dp|allow|") { return "allow" }
        if id.contains("|pg|goal") || id.contains("|pg|brk") || id.contains("|pg|sprint") { return "sprint" }
        if id.contains("|duty") { return "duty" }
        if id.contains("|dp|") { return "todo" }
        return "block"
    }
    static func on(_ kind: String) -> Bool { Prefs.bool("notif.\(kind)") }
    static func quiet(_ ms: Double) -> Bool {
        guard Prefs.bool("quiet.on", false) else { return false }
        let cal = Calendar.current, d = Date(timeIntervalSince1970: ms / 1000)
        let m = cal.component(.hour, from: d) * 60 + cal.component(.minute, from: d)
        let f = Prefs.int("quiet.from", 23 * 60), t = Prefs.int("quiet.to", 6 * 60)
        return f == t ? false : f < t ? (m >= f && m < t) : (m >= f || m < t)
    }

    /// The next time the wake alarm rings, if it's on.
    static func nextWake() -> Date? {
        guard Prefs.bool("wake.on", false) else { return nil }
        let t = Prefs.int("wake.time", 6 * 60 + 30)
        return Calendar.current.nextDate(after: Date(), matching: DateComponents(hour: t / 60, minute: t % 60), matchingPolicy: .nextTime)
    }

    /// The wake alarm: every day at the set time, with I'm up (logs the wake and ends Sleep) and Snooze.
    static func wake(_ c: UNUserNotificationCenter) {
        c.removePendingNotificationRequests(withIdentifiers: ["dm|wake"])
        guard Prefs.bool("wake.on", false) else { return }
        let t = Prefs.int("wake.time", 6 * 60 + 30)
        let n = UNMutableNotificationContent()
        n.title = "Wake up"
        n.body = "Tap I'm up to log your wake and end Sleep."
        n.sound = Prefs.ring && Ring.available ? nil : .defaultCritical
        n.interruptionLevel = .timeSensitive
        n.categoryIdentifier = "dm.wake"
        n.userInfo = ["app": "dp", "wake": true]
        let trig = UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: t / 60, minute: t % 60), repeats: true)
        c.add(UNNotificationRequest(identifier: "dm|wake", content: n, trigger: trig))
    }

    /// Snooze: the same reminder again in the set number of minutes.
    static func snooze(_ r: UNNotificationRequest) {
        let n = (r.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        n.sound = sound   // it rings this time even if the first one was quiet (it had also rung as an alarm)
        let mins = max(1, Prefs.int("notif.snooze", 10))
        let trig = UNTimeIntervalNotificationTrigger(timeInterval: Double(mins * 60), repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "dm|snz|\(Int(Date().timeIntervalSince1970))", content: n, trigger: trig))
    }
}
