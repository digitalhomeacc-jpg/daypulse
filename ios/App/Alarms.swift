// Reminders from both apps (timed to-dos, the dinner order, study blocks, duty) as this phone's own
// notifications. The pages send the full list with every snapshot; this keeps exactly that set
// pending (each id once, so DayPulse's alarms that PG27 also lists aren't set twice).
import Foundation
import UserNotifications

enum Alarms {
    struct A { let ms: Double; let title: String; let body: String; let app: String; let act: J; var ck: J = J(nil) }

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
                all[id] = A(ms: ms, title: a["title"].str ?? "DoctorMe", body: a["body"].str ?? "", app: id.contains("|dp|") ? "dp" : app, act: a["act"], ck: a["ck"])
            }
        }
        let now = Date().timeIntervalSince1970 * 1000
        // Settings: each kind on or off, and quiet hours.
        // Quiet hours don't drop a reminder: it arrives silently (in Notification Center, no sound or
        // buzz). Only the hourly check-in is skipped at night.
        all = all.filter { on(kind($0.key)) && !(quiet($0.value.ms) && $0.key.contains("|dp|ck|")) }
        // The hourly check-in: while a timer runs, the next one is held back (that hour is on a
        // timer); it comes back with the next snapshot once the timer stops.
        if !Store.snap("dp")["run"].isNil, let nx = all.filter({ $0.key.contains("|dp|ck|") && $0.value.ms > now }).min(by: { $0.value.ms < $1.value.ms }) { all.removeValue(forKey: nx.key) }
        let want = Array(all.filter { $0.value.ms > now + 30_000 }.sorted { $0.value.ms < $1.value.ms }.prefix(55))   // iOS keeps 64: room for the wake alarms and a snooze
        // Settings → Ring as alarms: the same reminders also ring through silent mode (iOS 26).
        // The wake alarm rings too, at its next time (quiet hours never hold it).
        var rings = want.filter { !$0.key.contains("|dp|ck|") && !quiet($0.value.ms) }.map { Ring.Want(id: $0.key, ms: $0.value.ms, title: $0.value.title + ($0.value.body.isEmpty ? "" : " · " + $0.value.body)) }
        // Its id carries the time, so a changed wake time replaces the old alarm instead of keeping it.
        // One alarm at a time: a reminder within 20 minutes of the wake alarm, or within 5 of another
        // alarm, doesn't ring as a second alarm; its notification sounds instead (the Watch shows it).
        let wakeMs = nextWake().map { $0.timeIntervalSince1970 * 1000 }
        var kept: [Ring.Want] = []
        for r in rings.sorted(by: { $0.ms < $1.ms }) {
            if let w = wakeMs, abs(r.ms - w) < 20 * 60_000 { continue }
            if let l = kept.last, r.ms - l.ms < 5 * 60_000 { continue }
            kept.append(r)
        }
        rings = kept
        if let ms = wakeMs { rings.insert(Ring.Want(id: "wake|\(Int(ms))", ms: ms, title: "Wake up"), at: 0) }
        let ringIDs = Set(rings.map(\.id))
        Ring.sync(Prefs.ring ? rings : [])
        let c = UNUserNotificationCenter.current()
        // One category per button label: the button runs the tap (in the background, or opening the app to start something).
        var cats: [String: UNNotificationCategory] = [:]
        for (_, a) in want where !a.act.isNil {
            let l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
            let id = "dm.act.\(l).\(fg ? 1 : 0)"
            cats[id] = UNNotificationCategory(identifier: id, actions: [UNNotificationAction(identifier: "dm.go", title: l, options: fg ? [.foreground] : []), snoozeAct], intentIdentifiers: [], options: [])
        }
        // Check-ins: up to three answers as buttons, and Type it (answered without opening the app).
        for (_, a) in want where !a.ck.isNil {
            let ls = a.ck["c"].arr.prefix(3).compactMap { $0["l"].str }
            let id = ckCat(ls)
            var acts = ls.enumerated().map { UNNotificationAction(identifier: "dm.ck.\($0.offset)", title: $0.element, options: []) }
            acts.append(UNTextInputNotificationAction(identifier: "dm.ck.t", title: "Type it…", options: [], textInputButtonTitle: "Save", textInputPlaceholder: "Scrolling, reading, lunch…"))
            cats[id] = UNNotificationCategory(identifier: id, actions: acts, intentIdentifiers: [], options: [])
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
                let mine = reqs.map(\.identifier).filter { $0.hasPrefix("dm|") && !$0.hasPrefix("dm|wake") && !$0.hasPrefix("dm|snz|") }
                // The id carries the minute it's set for: a moved to-do replaces its old reminder.
                func nid(_ k: String, _ a: A) -> String { "dm|\(k)|@\(Int(a.ms / 60_000))" }
                let wantIDs = Set(want.map { nid($0.key, $0.value) })
                c.removePendingNotificationRequests(withIdentifiers: mine.filter { !wantIDs.contains($0) })
                let have = Set(mine)
                for (id, a) in want where !have.contains(nid(id, a)) {
                    let n = UNMutableNotificationContent()
                    n.title = a.title
                    n.body = a.body
                    // When it also rings as an alarm, the banner stays quiet (no sound twice).
                    n.sound = Prefs.ring && Ring.available && ringIDs.contains(id) ? nil : sound
                    n.interruptionLevel = quiet(a.ms) ? .passive : .timeSensitive
                    if quiet(a.ms) { n.sound = nil }
                    n.categoryIdentifier = "dm.snooze"
                    n.userInfo = ["app": a.app]
                    if !a.act.isNil {
                        let k = a.act["k"].str ?? "", l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
                        let card = a.app == "pg" ? "pg" : k == "ordered" ? "order" : "dp"
                        let fx = a.act["fx"].str ?? (["stop", "ordered", "focus-finish"].contains(k) ? "end" : "")
                        n.categoryIdentifier = "dm.act.\(l).\(fg ? 1 : 0)"
                        n.userInfo = ["app": a.app, "tapApp": a.app, "k": k, "n": a.act["n"].str ?? "", "fx": fx.isEmpty ? "" : "\(card)|\(fx)", "fg": fg]
                    }
                    if !a.ck.isNil {
                        let ls = a.ck["c"].arr.prefix(3)
                        n.categoryIdentifier = ckCat(ls.compactMap { $0["l"].str })
                        n.userInfo = ["app": "dp", "ckd": a.ck["d"].str ?? "", "ckh": a.ck["h"].int, "ckv": ls.compactMap { $0["v"].str }]
                        n.interruptionLevel = .active
                        n.sound = sound
                    }
                    n.threadIdentifier = a.app
                    let trig = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (a.ms - now) / 1000), repeats: false)
                    c.add(UNNotificationRequest(identifier: nid(id, a), content: n, trigger: trig))
                }
            }
        }
    }

    /// One category per set of answers (stable across launches, so pending ones keep their buttons).
    static func ckCat(_ labels: [String]) -> String { "dm.ck." + labels.joined(separator: "~") }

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

    /// The wake times DayPulse's ideal day sets (7:45 until 22 Dec, then 7:15, Sunday 8:15), still ahead.
    static func planWakes() -> [Date] {
        let now = Date()
        return Store.snap("dp")["wk"].arr.compactMap { $0["ms"].num.map { Date(ms: $0) } }.filter { $0 > now.addingTimeInterval(30) }.sorted()
    }

    /// The next time the wake alarm rings, if it's on: the ideal day's, else the fixed time.
    static func nextWake() -> Date? {
        guard Prefs.bool("wake.on", false) else { return nil }
        if let w = planWakes().first { return w }
        // The ideal day on: its times only (a skipped day has none), never the old fixed time.
        if Store.snap("dp")["wkI"].bool { return nil }
        let t = Prefs.int("wake.time", 6 * 60 + 30)
        return Calendar.current.nextDate(after: Date(), matching: DateComponents(hour: t / 60, minute: t % 60), matchingPolicy: .nextTime)
    }

    /// The wake alarm, with I'm up (ends Sleep, logs the wake, starts the morning) and Snooze: at the
    /// ideal day's next times when DayPulse sends them, else every day at the fixed time.
    static func wake(_ c: UNUserNotificationCenter) {
        c.getPendingNotificationRequests { reqs in
            c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("dm|wake") })
            guard Prefs.bool("wake.on", false) else { return }
            func content(_ body: String) -> UNMutableNotificationContent {
                let n = UNMutableNotificationContent()
                n.title = "Wake up"
                n.body = body
                // Always with a sound, even when it also rings as an alarm: the alarm rings on the
                // iPhone only, and this notification is what the Apple Watch plays on your wrist.
                n.sound = .default   // (critical alerts need an entitlement a free Apple ID can't have)
                n.interruptionLevel = .timeSensitive
                n.categoryIdentifier = "dm.wake"
                n.userInfo = ["app": "dp", "wake": true]
                return n
            }
            let plan = planWakes()
            if plan.isEmpty && Store.snap("dp")["wkI"].bool { return }
            if plan.isEmpty {
                let t = Prefs.int("wake.time", 6 * 60 + 30)
                let trig = UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: t / 60, minute: t % 60), repeats: true)
                c.add(UNNotificationRequest(identifier: "dm|wake", content: content("Tap I'm up: Sleep ends and your morning starts."), trigger: trig))
                return
            }
            for (i, w) in plan.prefix(3).enumerated() {
                let trig = UNTimeIntervalNotificationTrigger(timeInterval: max(1, w.timeIntervalSinceNow), repeats: false)
                c.add(UNNotificationRequest(identifier: "dm|wake|\(i)|\(Int(w.timeIntervalSince1970))", content: content("Your ideal day starts now. Tap I'm up: Sleep ends and the 30-minute morning starts."), trigger: trig))
            }
        }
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
