// Reminders from both apps (timed to-dos, the dinner order, study blocks, duty) as this phone's own
// notifications. The pages send the full list with every snapshot; this keeps exactly that set
// pending (each id once, so DayPulse's alarms that PG27 also lists aren't set twice).
//
// Zero-miss: a notification is only silenced when AlarmKit has verifiably armed the same reminder
// (Ring.syncAndVerify); otherwise it keeps its sound. Settings → Scheduled alarms & reminders shows
// the schedule checked against what AlarmKit and iOS really hold (scheduledItems).
import Foundation
import UserNotifications

/// One alarm or reminder as the Settings inspector shows it.
struct ScheduledItem: Identifiable {
    let id: String
    let date: Date
    let title: String
    let body: String
    /// "Wake", "DayPulse", "PG27" or "Snooze".
    let source: String
    /// Meant to ring as an AlarmKit alarm (Ring as alarms on, and it has a slot).
    let ringsAsAlarm: Bool
    /// AlarmKit holds it right now.
    let confirmedInAlarmKit: Bool
    /// In quiet hours: arrives silently.
    let quiet: Bool
    /// Why it doesn't ring, or anything else worth knowing.
    let note: String?
    let ringUUID: UUID?
    let notifID: String?
}

enum Alarms {
    struct A { let ms: Double; let title: String; let body: String; let app: String; let act: J; var ck: J = J(nil) }

    /// The schedule worked out from the snapshots and Settings.
    struct Plan {
        /// Reminders as notifications, soonest first.
        var want: [(key: String, value: A)]
        /// What rings in AlarmKit: wake alarms first (they get the front slots), then reminders.
        var rings: [Ring.Want]
        /// The upcoming wake alarms (up to three).
        var wakes: [Date]
        /// Why a reminder doesn't ring as an alarm, by its key.
        var notes: [String: String]
    }

    /// Each sync takes a number; a sync that a newer one has overtaken leaves the rest to it.
    private static let gen = RingLocked<Int>(0)

    /// After a setting changes: drops every reminder this app set, then sets them again.
    static func reset() { Task { await resetNow() } }

    static func resetNow() async {
        let c = UNUserNotificationCenter.current()
        let reqs = await c.pendingNotificationRequests()
        c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("dm|") && !$0.hasPrefix("dm|snz|") })
        await syncNow()
    }

    static func sync() { Task { await syncNow() } }

    /// The notification id carries the minute it's set for: a moved to-do replaces its old reminder.
    static func nid(_ k: String, _ ms: Double) -> String { "dm|\(k)|@\(Int(ms / 60_000))" }
    static func wakeID(_ d: Date) -> String { "wake|\(Int(d.timeIntervalSince1970 * 1000))" }
    /// The title DayPulse gave this wake alarm ("Wake up (1/3)", "Wake up · Final"), else "Wake up".
    static func wakeTitle(_ d: Date) -> String {
        let ms = d.timeIntervalSince1970 * 1000
        let t = Store.snap("dp")["wk"].arr.first { abs(($0["ms"].num ?? -1e18) - ms) < 1000 }?["t"].str
        return (t?.isEmpty == false ? t : nil) ?? "Wake up"
    }

    static func plan() -> Plan {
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
        let skipped = skips()
        // Settings: each kind on or off, and quiet hours.
        // Quiet hours don't drop a reminder: it arrives silently (in Notification Center, no sound or
        // buzz). Only the hourly check-in is skipped at night. One cancelled in the inspector stays off.
        all = all.filter { on(kind($0.key)) && !(quiet($0.value.ms) && $0.key.contains("|dp|ck|")) && skipped[nid($0.key, $0.value.ms)] == nil }
        // The hourly check-in: while a timer runs, the next one is held back (that hour is on a
        // timer); it comes back with the next snapshot once the timer stops.
        if !Store.snap("dp")["run"].isNil, let nx = all.filter({ $0.key.contains("|dp|ck|") && $0.value.ms > now }).min(by: { $0.value.ms < $1.value.ms }) { all.removeValue(forKey: nx.key) }
        // Anything at least 5 s ahead is still set (iOS keeps 64: room for the wake alarms and snoozes).
        // Up to 12 wake alarms each hold a notification too, so the rest share what is left of the 64.
        let wakes = upcomingWakes()
        let want = Array(all.filter { $0.value.ms > now + 5_000 }.sorted { $0.value.ms < $1.value.ms }.prefix(max(20, 58 - wakes.count)))
        var notes: [String: String] = [:]
        // Settings → Ring as alarms: the same reminders also ring through silent mode (iOS 26).
        // Only a true collision (under a minute apart) rings once; the other still sounds as a notification.
        let wakeMs = wakes.map { $0.timeIntervalSince1970 * 1000 }
        var kept: [Ring.Want] = []
        for (k, a) in want where !k.contains("|dp|ck|") && !quiet(a.ms) {
            let r = Ring.Want(id: k, ms: a.ms, title: a.title + (a.body.isEmpty ? "" : " · " + a.body))
            if wakeMs.contains(where: { abs(r.ms - $0) < 60_000 }) {
                notes[k] = "Under a minute from Wake up: the wake alarm rings for both; this one sounds as a notification."
                continue
            }
            if let l = kept.last, r.ms - l.ms < 60_000 {
                notes[k] = "Under a minute after “\(l.title)”: that alarm rings for both; this one sounds as a notification."
                continue
            }
            kept.append(r)
        }
        // Wake alarms and snoozes still ahead take the front of AlarmKit's 20 slots.
        var rings = wakes.map { Ring.Want(id: wakeID($0), ms: $0.timeIntervalSince1970 * 1000, title: wakeTitle($0)) }
        let room = max(0, Ring.cap - Ring.activeSnoozeCount - rings.count)
        for r in kept.dropFirst(room) {
            notes[r.id] = "Past AlarmKit's 20-alarm limit for now: it sounds as a notification, and is armed once nearer ones have rung."
        }
        rings += kept.prefix(room)
        for (k, _) in want where k.contains("|dp|ck|") { notes[k] = "Check-in: a notification, never an alarm." }
        return Plan(want: want, rings: rings, wakes: wakes, notes: notes)
    }

    static func syncNow() async {
        let g = gen.mutate { $0 += 1 }
        let p = plan()
        // Armed first, then read back: only what AlarmKit really holds may silence its notification.
        let confirmed = await Ring.syncAndVerify(Prefs.ring ? p.rings : [])
        guard g == gen.get() else { return }
        let ringing = Prefs.ring && Ring.isAuthorized
        let c = UNUserNotificationCenter.current()
        // One category per button label: the button runs the tap (in the background, or opening the app to start something).
        var cats: [String: UNNotificationCategory] = [:]
        for (_, a) in p.want where !a.act.isNil {
            let l = a.act["l"].str ?? "Open", fg = a.act["fg"].bool
            let id = "dm.act.\(l).\(fg ? 1 : 0)"
            cats[id] = UNNotificationCategory(identifier: id, actions: [UNNotificationAction(identifier: "dm.go", title: l, options: fg ? [.foreground] : []), snoozeAct], intentIdentifiers: [], options: [])
        }
        // Check-ins: up to three answers as buttons, and Type it (answered without opening the app).
        for (_, a) in p.want where !a.ck.isNil {
            let ls = a.ck["c"].arr.prefix(3).compactMap { $0["l"].str }
            let id = ckCat(ls)
            var acts = ls.enumerated().map { UNNotificationAction(identifier: "dm.ck.\($0.offset)", title: $0.element, options: []) }
            acts.append(UNTextInputNotificationAction(identifier: "dm.ck.t", title: "Type it…", options: [], textInputButtonTitle: "Save", textInputPlaceholder: "Scrolling, reading, lunch…"))
            cats[id] = UNNotificationCategory(identifier: id, actions: acts, intentIdentifiers: [], options: [])
        }
        cats["dm.snooze"] = UNNotificationCategory(identifier: "dm.snooze", actions: [snoozeAct], intentIdentifiers: [], options: [])
        cats["dm.wake"] = UNNotificationCategory(identifier: "dm.wake", actions: [UNNotificationAction(identifier: "dm.up", title: "I'm up", options: []), snoozeAct], intentIdentifiers: [], options: [])
        c.setNotificationCategories(Set(cats.values))
        let st = await c.notificationSettings()
        if st.authorizationStatus == .notDetermined {
            if p.want.isEmpty && !Prefs.bool("wake.on", false) { return }
            let ok = (try? await c.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if ok { await syncNow() }
            return
        }
        guard st.authorizationStatus == .authorized || st.authorizationStatus == .provisional else { return }
        await wake(c, p.wakes)
        let reqs = await c.pendingNotificationRequests()
        guard g == gen.get() else { return }
        let mine = reqs.filter { $0.identifier.hasPrefix("dm|") && !$0.identifier.hasPrefix("dm|wake") && !$0.identifier.hasPrefix("dm|snz|") }
        let wantIDs = Set(p.want.map { nid($0.key, $0.value.ms) })
        c.removePendingNotificationRequests(withIdentifiers: mine.map(\.identifier).filter { !wantIDs.contains($0) })
        let pending = Dictionary(mine.map { ($0.identifier, $0) }, uniquingKeysWith: { a, _ in a })
        for (id, a) in p.want {
            let n = UNMutableNotificationContent()
            n.title = a.title
            n.body = a.body
            // Silent only when AlarmKit verifiably holds the same reminder (no sound twice). Not allowed,
            // not available, or it failed: the notification keeps its sound as the failsafe.
            n.sound = ringing && confirmed.contains(id) ? nil : sound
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
            let key = nid(id, a.ms)
            // Already pending the same way: left alone. Pending silent but the alarm is gone (or the
            // other way round): replaced, so it sounds exactly when nothing else will.
            if let old = pending[key], (old.content.sound == nil) == (n.sound == nil) { continue }
            try? await c.add(UNNotificationRequest(identifier: key, content: n, trigger: trigger(Date(ms: a.ms))))
        }
    }

    /// More than a minute ahead: the exact wall-clock second (a calendar trigger doesn't drift).
    /// Within a minute: a time interval.
    static func trigger(_ d: Date) -> UNNotificationTrigger {
        let s = d.timeIntervalSinceNow
        if s > 60 {
            return UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: d), repeats: false)
        }
        return UNTimeIntervalNotificationTrigger(timeInterval: max(1, s), repeats: false)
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
        return Store.snap("dp")["wk"].arr.compactMap { $0["ms"].num.map { Date(ms: $0) } }.filter { $0 > now.addingTimeInterval(5) }.sorted()
    }

    /// The next `n` times of the fixed wake time.
    static func fixedWakes(_ n: Int) -> [Date] {
        let t = Prefs.int("wake.time", 6 * 60 + 30)
        var out: [Date] = []
        var after = Date().addingTimeInterval(5)
        for _ in 0..<n {
            guard let d = Calendar.current.nextDate(after: after, matching: DateComponents(hour: t / 60, minute: t % 60, second: 0), matchingPolicy: .nextTime) else { break }
            out.append(d)
            after = d.addingTimeInterval(1)
        }
        return out
    }

    /// The next wake alarms (up to 12: several each morning over the next days), if it's on: the ideal day's,
    /// else the fixed time on the next three days. The ideal day on with no times ahead (a skipped day): none, never the old fixed time.
    /// One cancelled in the inspector is left out.
    static func upcomingWakes(_ n: Int = 12) -> [Date] {
        guard Prefs.bool("wake.on", false) else { return [] }
        let plan = planWakes()
        let ds: [Date]
        if !plan.isEmpty { ds = Array(plan.prefix(n)) } else if Store.snap("dp")["wkI"].bool { return [] } else { ds = fixedWakes(min(n, 3)) }
        let skipped = skips()
        return ds.filter { skipped[wakeID($0)] == nil }
    }

    /// The next time the wake alarm rings, if it's on.
    static func nextWake() -> Date? { upcomingWakes().first }

    /// The wake alarm, with I'm up (ends Sleep, logs the wake, starts the morning) and Snooze: at the
    /// ideal day's next times when DayPulse sends them, else every day at the fixed time.
    static func wake(_ c: UNUserNotificationCenter, _ wakes: [Date]) async {
        let reqs = await c.pendingNotificationRequests()
        c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("dm|wake") })
        guard Prefs.bool("wake.on", false) else { return }
        func content(_ body: String, _ title: String = "Wake up") -> UNMutableNotificationContent {
            let n = UNMutableNotificationContent()
            n.title = title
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
            let body = "Tap I'm up: Sleep ends and your morning starts."
            // Every day at the fixed time, unless one of the next days was cancelled in the inspector:
            // then the next ones one by one (it goes back to daily once that day has passed).
            if wakes.count >= 3 {
                let t = Prefs.int("wake.time", 6 * 60 + 30)
                let trig = UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: t / 60, minute: t % 60), repeats: true)
                try? await c.add(UNNotificationRequest(identifier: "dm|wake", content: content(body), trigger: trig))
                return
            }
            for w in wakes {
                try? await c.add(UNNotificationRequest(identifier: "dm|wake|\(Int(w.timeIntervalSince1970))", content: content(body, wakeTitle(w)), trigger: trigger(w)))
            }
            return
        }
        for w in wakes {
            try? await c.add(UNNotificationRequest(identifier: "dm|wake|\(Int(w.timeIntervalSince1970))", content: content("Your ideal day starts now. Tap I'm up: Sleep ends and the 30-minute morning starts.", wakeTitle(w)), trigger: trigger(w)))
        }
    }

    /// Snooze: the same reminder again in the set number of minutes. It also rings as a one-shot
    /// alarm (through silent mode and Focus) when Ring as alarms is on.
    static func snooze(_ r: UNNotificationRequest) {
        let n = (r.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        let isWake = r.identifier.hasPrefix("dm|wake") || (r.content.userInfo["wake"] as? Bool ?? false)
        let mins = max(1, Prefs.int("notif.snooze", 10))
        let fireDate = Date().addingTimeInterval(Double(mins * 60))
        let nid = "dm|snz|\(Int(Date().timeIntervalSince1970))"
        // Set with its sound first, so the snooze sounds even if the alarm can't be set (or the
        // app is suspended before it is). A woken-up snooze always sounds, for the Watch.
        n.sound = isWake ? .default : sound
        let c = UNUserNotificationCenter.current()
        c.add(UNNotificationRequest(identifier: nid, content: n, trigger: trigger(fireDate)))
        guard Prefs.ring && Ring.isAuthorized else { return }
        let title = r.content.title
        Task {
            let ok = await Ring.scheduleSnooze(id: "snz|\(Int(fireDate.timeIntervalSince1970))", fireAt: fireDate, title: title, isWake: isWake)
            // Armed: the banner stays quiet (no sound twice). Not armed: it keeps its sound.
            guard ok, !isWake, fireDate.timeIntervalSinceNow > 1 else { return }
            let q = (n.mutableCopy() as? UNMutableNotificationContent) ?? n
            q.sound = nil
            try? await c.add(UNNotificationRequest(identifier: nid, content: q, trigger: trigger(fireDate)))
        }
    }

    // MARK: Inspector

    /// The schedule checked against what AlarmKit and iOS really hold, soonest first.
    static func scheduledItems() async -> [ScheduledItem] {
        let p = plan()
        let live = await Ring.liveSnapshot()
        let liveIDs = Set(live.map { $0.uuid })
        let reqs = await UNUserNotificationCenter.current().pendingNotificationRequests()
        let pendIDs = Set(reqs.map(\.identifier))
        let ringOn = Prefs.ring
        let ringIDs = Set(p.rings.map(\.id))
        var matched = Set<UUID>()
        var items: [ScheduledItem] = []
        func at(_ r: UNNotificationRequest) -> Date? {
            (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate() ?? (r.trigger as? UNTimeIntervalNotificationTrigger)?.nextTriggerDate()
        }

        let wakeReqs = reqs.filter { $0.identifier.hasPrefix("dm|wake") }
        let fromPlan = !planWakes().isEmpty
        for d in p.wakes {
            let w = Ring.Want(id: wakeID(d), ms: d.timeIntervalSince1970 * 1000, title: wakeTitle(d))
            let u = w.ringUUID
            let conf = liveIDs.contains(u)
            matched.insert(u)
            let notif = wakeReqs.first { r in r.identifier == "dm|wake" || at(r).map { abs($0.timeIntervalSince(d)) < 60 } == true }?.identifier
            items.append(ScheduledItem(id: w.id, date: d, title: wakeTitle(d), body: fromPlan ? "Ideal day" : "Every day",
                                       source: "Wake", ringsAsAlarm: ringOn && ringIDs.contains(w.id), confirmedInAlarmKit: conf, quiet: false,
                                       note: notif == nil ? "No wake notification pending: tap Re-sync now." : nil, ringUUID: u, notifID: notif))
        }

        for (k, a) in p.want {
            let key = nid(k, a.ms)
            let u = Ring.Want(id: k, ms: a.ms, title: a.title).ringUUID
            let conf = liveIDs.contains(u)
            matched.insert(u)
            let rings = ringOn && ringIDs.contains(k)
            let q = quiet(a.ms)
            var notes: [String] = []
            if let n = p.notes[k], ringOn || k.contains("|dp|ck|") { notes.append(n) }
            if q { notes.append("Quiet hours: arrives silently in Notification Center.") }
            if !pendIDs.contains(key) { notes.append("Not pending with iOS yet: tap Re-sync now.") }
            items.append(ScheduledItem(id: key, date: Date(ms: a.ms), title: a.title, body: a.body,
                                       source: a.app == "pg" ? "PG27" : "DayPulse", ringsAsAlarm: rings, confirmedInAlarmKit: conf, quiet: q,
                                       note: notes.isEmpty ? nil : notes.joined(separator: " "),
                                       ringUUID: rings || conf ? u : nil, notifID: pendIDs.contains(key) ? key : nil))
        }

        // Snoozes: the alarm and its notification as one row.
        let snz = reqs.filter { $0.identifier.hasPrefix("dm|snz|") }
        var used = Set<String>()
        for s in live where s.isSnooze {
            matched.insert(s.uuid)
            let fire = s.fireAt ?? Date()
            let req = snz.first { r in !used.contains(r.identifier) && at(r).map { abs($0.timeIntervalSince(fire)) < 90 } == true }
            if let req { used.insert(req.identifier) }
            items.append(ScheduledItem(id: "snz|\(s.uuid.uuidString)", date: fire, title: Ring.snoozeTitle(s.uuid) ?? req?.content.title ?? "Snoozed",
                                       body: req?.content.body ?? "", source: "Snooze", ringsAsAlarm: true, confirmedInAlarmKit: true, quiet: false,
                                       note: nil, ringUUID: s.uuid, notifID: req?.identifier))
        }
        for r in snz where !used.contains(r.identifier) {
            items.append(ScheduledItem(id: r.identifier, date: at(r) ?? Date(), title: r.content.title, body: r.content.body,
                                       source: "Snooze", ringsAsAlarm: ringOn, confirmedInAlarmKit: false, quiet: false,
                                       note: nil, ringUUID: nil, notifID: r.identifier))
        }

        // Alarms AlarmKit still holds that the schedule no longer has (or one ringing now).
        for s in live where !matched.contains(s.uuid) {
            items.append(ScheduledItem(id: "ak|\(s.uuid.uuidString)", date: s.fireAt ?? Date(), title: "Alarm from an earlier schedule", body: "",
                                       source: "DayPulse", ringsAsAlarm: true, confirmedInAlarmKit: true, quiet: false,
                                       note: "Not in the current schedule: the next sync removes it unless it's ringing. Swipe to cancel it now.",
                                       ringUUID: s.uuid, notifID: nil))
        }
        return items.sorted { $0.date < $1.date }
    }

    /// Cancels one item: its alarm and its notification. A reminder or wake alarm stays off for that
    /// time (a moved one comes back at its new time); everything else is set again around it.
    static func cancelItem(_ item: ScheduledItem) async {
        let planned = item.source != "Snooze" && !item.id.hasPrefix("ak|")
        if planned { skip(item.id, until: item.date.timeIntervalSince1970 * 1000 + 3_600_000) }
        if let u = item.ringUUID { await Ring.cancelOne(uuid: u) }
        // The daily wake notification is rebuilt by the sync below (one by one, without this day).
        if let n = item.notifID, n != "dm|wake" { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [n]) }
        if planned { await syncNow() }
    }

    // Cancelled in the inspector: key → until when (ms) it stays off.
    private static let skipKey = "alarm.skip"
    private static let skipLock = NSLock()

    static func skips() -> [String: Double] {
        skipLock.lock(); defer { skipLock.unlock() }
        let now = Date().timeIntervalSince1970 * 1000
        let d = (UserDefaults.standard.dictionary(forKey: skipKey) as? [String: Double] ?? [:]).filter { $0.value > now }
        return d
    }

    static func skip(_ id: String, until ms: Double) {
        skipLock.lock(); defer { skipLock.unlock() }
        let now = Date().timeIntervalSince1970 * 1000
        var d = (UserDefaults.standard.dictionary(forKey: skipKey) as? [String: Double] ?? [:]).filter { $0.value > now }
        d[id] = ms
        UserDefaults.standard.set(d, forKey: skipKey)
    }
}
