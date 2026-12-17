// Calendar and Reminders for DayPulse (EventKit: no special entitlement, so it works on a free Apple ID).
// DayPulse sends what it wants ({ read, write, rem, ask, blocks, ops }) and gets back
// { st, ev, rem, full, made } through window.__dmCal:
// - ev: your events from yesterday to a week ahead (not DayPulse's own calendar);
// - blocks: today's and tomorrow's plan, kept on a "DayPulse" calendar (added, moved, taken off);
// - rem: the "DayPulse" list in Reminders, plus anything due today in your other lists;
//   ops add new to-dos there and pass ticks both ways.
import EventKit
import UIKit

enum Cal {
    static let store = EKEventStore()
    private static let name = "DayPulse"
    private static let ud = UserDefaults.standard

    static func word(_ t: EKEntityType) -> String {
        switch EKEventStore.authorizationStatus(for: t) {
        case .fullAccess: return "ok"
        case .writeOnly: return "write"
        case .denied, .restricted: return "denied"
        case .notDetermined: return "ask"
        default: return "ok"
        }
    }

    private static func ask(_ t: EKEntityType) async -> Bool {
        do {
            if t == .event { return try await store.requestFullAccessToEvents() }
            return try await store.requestFullAccessToReminders()
        } catch { return false }
    }

    private static func ms(_ d: Date?) -> Double { (d?.timeIntervalSince1970 ?? 0) * 1000 }
    private static func hex(_ c: CGColor?) -> String {
        guard let c, let srgb = CGColorSpace(name: CGColorSpace.sRGB), let comps = c.converted(to: srgb, intent: .defaultIntent, options: nil)?.components, comps.count >= 3 else { return "#64748b" }
        return String(format: "#%02x%02x%02x", Int(comps[0] * 255), Int(comps[1] * 255), Int(comps[2] * 255))
    }

    /// Rounds go one at a time: two at once would both add the same new event or reminder.
    @MainActor private static var last: Task<[String: Any], Never>?
    @MainActor static func run(_ d: [String: Any]) async -> [String: Any] {
        let prev = last
        let t = Task { @MainActor () -> [String: Any] in
            _ = await prev?.value
            return await round(d)
        }
        last = t
        return await t.value
    }

    /// One round: ask for access if DayPulse asked, then read, write and sync what's switched on.
    @MainActor private static func round(_ d: [String: Any]) async -> [String: Any] {
        let read = d["read"] as? Bool ?? false, write = d["write"] as? Bool ?? false, rem = d["rem"] as? Bool ?? false
        let asking = d["ask"] as? Bool ?? false
        if asking && (read || write) && word(.event) == "ask" { _ = await ask(.event) }
        if asking && rem && word(.reminder) == "ask" { _ = await ask(.reminder) }
        if (read || write) && word(.event) == "ok" || rem && word(.reminder) == "ok" { store.refreshSourcesIfNecessary() }
        var out: [String: Any] = ["st": ["cal": word(.event), "rem": word(.reminder)]]
        if read && word(.event) == "ok" { out["ev"] = events() }
        if write && word(.event) == "ok", let b = d["blocks"] as? [[String: Any]] { writeBlocks(b) }
        if !write, ud.object(forKey: "dm.cal.map") != nil, word(.event) == "ok" { writeBlocks([]) } // switched off: take ours off
        if rem && word(.reminder) == "ok" {
            let ops = d["ops"] as? [String: Any] ?? [:]
            let made = await apply(ops)
            out["rem"] = await reminders()
            out["full"] = true
            out["made"] = made
        }
        return out
    }

    // MARK: - Calendar → DayPulse

    static func events() -> [[String: Any]] {
        let start = Calendar.current.startOfDay(for: Date()).addingTimeInterval(-86_400)
        let end = start.addingTimeInterval(9 * 86_400)
        let cals = store.calendars(for: .event).filter { $0.title != name }
        guard !cals.isEmpty else { return [] }
        let list = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: cals))
        return list.prefix(250).map { e -> [String: Any] in
            [
                "id": "\(e.calendarItemIdentifier)@\(Int(e.startDate.timeIntervalSince1970))",
                "t": e.title ?? "",
                "a": ms(e.startDate), "b": ms(e.endDate),
                "all": e.isAllDay,
                "cal": e.calendar.title,
                "c": hex(e.calendar.cgColor),
                "loc": e.location ?? "",
            ]
        }
    }

    // MARK: - DayPulse → Calendar

    private static func ourCalendar() -> EKCalendar? {
        if let id = ud.string(forKey: "dm.cal.id"), let c = store.calendar(withIdentifier: id) { return c }
        if let c = store.calendars(for: .event).first(where: { $0.title == name && $0.allowsContentModifications }) {
            ud.set(c.calendarIdentifier, forKey: "dm.cal.id"); return c
        }
        let c = EKCalendar(for: .event, eventStore: store)
        c.title = name
        c.cgColor = UIColor(red: 0.30, green: 0.79, blue: 0.75, alpha: 1).cgColor
        let sources = [store.defaultCalendarForNewEvents?.source, store.sources.first { $0.sourceType == .local }].compactMap { $0 }
        for s in sources {
            c.source = s
            if (try? store.saveCalendar(c, commit: true)) != nil { ud.set(c.calendarIdentifier, forKey: "dm.cal.id"); return c }
        }
        return nil
    }

    /// Keeps the DayPulse calendar the same as the plan: k → event id, so a moved to-do moves its event.
    static func writeBlocks(_ blocks: [[String: Any]]) {
        guard let cal = ourCalendar() else { return }
        var map = (ud.dictionary(forKey: "dm.cal.map") as? [String: String]) ?? [:]
        var keep = Set<String>(), changed = false, fresh: [(String, EKEvent)] = []
        for b in blocks {
            guard let k = b["k"] as? String, let n = b["n"] as? String, let a = b["a"] as? Double, let z = b["b"] as? Double, z > a else { continue }
            keep.insert(k)
            let ok = (b["ok"] as? Double ?? 0) > 0 || (b["ok"] as? Bool ?? false)
            let title = ok ? "✓ \(n)" : n
            let s = Date(timeIntervalSince1970: a / 1000), e = Date(timeIntervalSince1970: z / 1000)
            let ev = map[k].flatMap { store.event(withIdentifier: $0) } ?? EKEvent(eventStore: store)
            if ev.title == title && ev.startDate == s && ev.endDate == e && ev.calendar == cal { continue }
            ev.calendar = cal; ev.title = title; ev.startDate = s; ev.endDate = e
            ev.url = URL(string: "doctorme://dp#s/flow")
            if (try? store.save(ev, span: .thisEvent, commit: false)) != nil { fresh.append((k, ev)); changed = true }
        }
        for (k, id) in map where !keep.contains(k) {
            // Only take off what's still to come or today's: past days stay as a record.
            if let ev = store.event(withIdentifier: id) {
                if ev.endDate > Calendar.current.startOfDay(for: Date()) { try? store.remove(ev, span: .thisEvent, commit: false); changed = true }
            }
            map[k] = nil
        }
        // A new event has its id only once it's committed: map it after, or the next round adds it again.
        if changed {
            if (try? store.commit()) == nil { store.reset(); return } // nothing half-saved; the next round tries again
            for (k, ev) in fresh { if let id = ev.eventIdentifier { map[k] = id } }
        }
        if blocks.isEmpty { ud.removeObject(forKey: "dm.cal.map") } else { ud.set(map, forKey: "dm.cal.map") }
    }

    // MARK: - Reminders, both ways

    private static func ourList() -> EKCalendar? {
        if let id = ud.string(forKey: "dm.rem.id"), let c = store.calendar(withIdentifier: id) { return c }
        if let c = store.calendars(for: .reminder).first(where: { $0.title == name && $0.allowsContentModifications }) {
            ud.set(c.calendarIdentifier, forKey: "dm.rem.id"); return c
        }
        let c = EKCalendar(for: .reminder, eventStore: store)
        c.title = name
        c.cgColor = UIColor(red: 0.30, green: 0.79, blue: 0.75, alpha: 1).cgColor
        let sources = [store.defaultCalendarForNewReminders()?.source, store.sources.first { $0.sourceType == .local }].compactMap { $0 }
        for s in sources {
            c.source = s
            if (try? store.saveCalendar(c, commit: true)) != nil { ud.set(c.calendarIdentifier, forKey: "dm.rem.id"); return c }
        }
        return nil
    }

    private static func fetch(_ p: NSPredicate) async -> [EKReminder] {
        await withCheckedContinuation { (k: CheckedContinuation<[EKReminder], Never>) in
            store.fetchReminders(matching: p) { k.resume(returning: $0 ?? []) }
        }
    }

    /// New to-dos into the list, and ticks from DayPulse. Returns DayPulse id → reminder id.
    private static func apply(_ ops: [String: Any]) async -> [String: String] {
        var made: [String: String] = [:], changed = false, fresh: [(String, EKReminder)] = []
        if let adds = ops["add"] as? [[String: Any]], !adds.isEmpty, let list = ourList() {
            for x in adds.prefix(30) {
                guard let k = x["k"] as? String, let n = x["n"] as? String else { continue }
                let r = EKReminder(eventStore: store)
                r.calendar = list; r.title = n
                if let at = x["at"] as? Double, at > 0 {
                    r.dueDateComponents = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: Date(timeIntervalSince1970: at / 1000))
                } else {
                    r.dueDateComponents = Calendar.current.dateComponents([.year, .month, .day], from: Date())
                }
                if (try? store.save(r, commit: false)) != nil { fresh.append((k, r)); changed = true }
            }
        }
        for (key, on) in [("done", true), ("undone", false)] {
            for id in (ops[key] as? [String]) ?? [] {
                guard let r = store.calendarItem(withIdentifier: id) as? EKReminder, r.isCompleted != on else { continue }
                r.isCompleted = on
                if (try? store.save(r, commit: false)) != nil { changed = true }
            }
        }
        if changed {
            if (try? store.commit()) == nil { store.reset(); return [:] }
            for (k, r) in fresh { made[k] = r.calendarItemIdentifier }
        }
        return made
    }

    /// The DayPulse list (open, and done since yesterday) and what's due by tonight in your other lists.
    static func reminders() async -> [[String: Any]] {
        let cal = Calendar.current, sod = cal.startOfDay(for: Date())
        let eod = sod.addingTimeInterval(86_400), since = sod.addingTimeInterval(-86_400)
        var all: [EKReminder] = []
        if let list = ourList() {
            all += await fetch(store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: [list]))
            all += await fetch(store.predicateForCompletedReminders(withCompletionDateStarting: since, ending: nil, calendars: [list]))
        }
        let others = store.calendars(for: .reminder).filter { $0.title != name }
        if !others.isEmpty {
            all += await fetch(store.predicateForIncompleteReminders(withDueDateStarting: since, ending: eod, calendars: others))
            all += await fetch(store.predicateForCompletedReminders(withCompletionDateStarting: since, ending: nil, calendars: others))
                .filter { r in r.dueDateComponents.flatMap { cal.date(from: $0) }.map { $0 >= since && $0 < eod } ?? false }
        }
        var seen = Set<String>()
        return all.prefix(200).compactMap { r -> [String: Any]? in
            guard seen.insert(r.calendarItemIdentifier).inserted else { return nil }
            let due = r.dueDateComponents.flatMap { cal.date(from: $0) }
            return [
                "id": r.calendarItemIdentifier,
                "t": r.title ?? "",
                "due": ms(due),
                "all": r.dueDateComponents?.hour == nil,
                "done": r.isCompleted,
                "doneAt": ms(r.completionDate),
                "l": r.calendar.title,
            ]
        }
    }
}
