// The Lock Screen and Dynamic Island (Live Activities).
// - "timers": one card for what's running in both apps: DayPulse on the left of the Island, PG27 on
//   the right. A DayPulse Study timer that only mirrors a running PG27 session isn't shown twice.
// - Short ones, each its own card: the Urge Shield's 90 seconds, a routine's current step, and the
//   dinner order.
// The pages describe each card (title, look, target, buttons) in their snapshots; this keeps the
// activities in step with them. Clocks and countdowns are drawn by the system, so they tick alone.
import Foundation
import ActivityKit

struct LiveBtn: Codable, Hashable {
    var l: String   // label
    var s: String   // SF Symbol
    var k: String   // tap kind sent to the page
    var n: String   // note
    var fx: String  // how the card changes at once: end, pause, r, w, set, next, +5, brk, sprint
}

struct LiveSlot: Codable, Hashable {
    var id: String          // dp, pg, urge, routine, order
    var app: String         // dp or pg (who gets the taps)
    var t: String
    var i: String
    var c: String
    var sub: String
    var a: Date             // when it started (with pauses taken out)
    var p: Bool             // paused
    var el: Double          // seconds so far, shown while paused
    var g: Double           // target minutes (0 = none)
    var al: Bool            // the target is an allowance: amber near it, red past it
    var end: Date?          // a fixed end (the duty shift)
    var cd: Date?           // a countdown (rest, break, the shield, a routine step, the meal)
    var cdl: String
    var n: Int              // a count (gym sets)
    var nl: String          // how to show it ("#" is the count)
    var r: Int              // right / wrong (Q-bank, PYQs)
    var w: Int
    var k: Int              // routine step k of `of`
    var of: Int
    var rs: Double          // rest seconds after + Set
    var mir: Bool           // DayPulse Study, which a running PG27 session already shows
    var kind: String
    var b: [LiveBtn]

    static func from(_ j: J, app: String) -> LiveSlot? {
        guard let id = j["id"].str, let a = j["a"].num else { return nil }
        let btns = j["b"].arr.compactMap { b -> LiveBtn? in
            guard let l = b["l"].str, let k = b["k"].str else { return nil }
            return LiveBtn(l: l, s: b["s"].str ?? "circle", k: k, n: b["n"].str ?? "", fx: b["fx"].str ?? "end")
        }
        return LiveSlot(id: id, app: app, t: j["t"].str ?? "Timer", i: j["i"].str ?? "⏱", c: j["c"].str ?? "#4cc9c0", sub: j["sub"].str ?? "",
                        a: Date(ms: a), p: j["p"].bool, el: j["el"].num ?? 0, g: j["g"].num ?? 0, al: j["al"].bool,
                        end: j["end"].num.map { Date(ms: $0) }, cd: j["cd"].num.map { Date(ms: $0) }, cdl: j["cdl"].str ?? "",
                        n: j["n"].int, nl: j["nl"].str ?? "", r: j["r"].int, w: j["w"].int, k: j["k"].int, of: j["of"].int,
                        rs: j["rs"].num ?? 90, mir: j["mir"].bool, kind: j["kind"].str ?? "", b: btns)
    }

    /// The count line: right/wrong with accuracy, or sets.
    var countText: String {
        if r + w > 0 { return "\(r) ✓  \(w) ✗  ·  \(Int((Double(r) / Double(r + w) * 100).rounded()))%" }
        if !nl.isEmpty { return nl.replacingOccurrences(of: "#", with: "\(n)") }
        return ""
    }
}

struct TimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var dp: LiveSlot?
        var pg: LiveSlot?
    }
    var app: String   // "timers", or the id of a short one
}

enum Live {
    static func slots(_ app: String) -> [LiveSlot] {
        let now = Date().timeIntervalSince1970 * 1000
        return Store.snap(app)["live"].arr.filter { ($0["x"].num ?? .infinity) > now }.compactMap { LiveSlot.from($0, app: app) }
    }

    /// Every card that should be up, by its key.
    static func wanted() -> [String: TimerAttributes.ContentState] {
        let dpL = slots("dp"), pgL = slots("pg")
        var dp = dpL.first { $0.id == "dp" }
        let pg = pgL.first { $0.id == "pg" }
        // Study mirrored from PG27: PG27's own card shows it (paused or on a break too), never two study cards.
        if let d = dp, d.mir, pg != nil { dp = nil }
        var out: [String: TimerAttributes.ContentState] = [:]
        if dp != nil || pg != nil { out["timers"] = .init(dp: dp, pg: pg) }
        for s in dpL where s.id != "dp" { out[s.id] = .init(dp: s, pg: nil) }
        return out
    }

    /// One sync at a time, in order: quick taps never race each other into two cards.
    private static var chain: Task<Void, Never>?
    private static let chainLock = NSLock()
    static func sync() async {
        chainLock.lock()
        let prev = chain
        let t = Task { await prev?.value; await syncNow() }
        chain = t
        chainLock.unlock()
        await t.value
    }
    private static func syncNow() async {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let want = wanted()
        // Ended or dismissed cards are cleared away and don't count as showing (a long shift comes back).
        for a in Activity<TimerAttributes>.activities where a.activityState == .ended || a.activityState == .dismissed { await a.end(nil, dismissalPolicy: .immediate) }
        let all = Activity<TimerAttributes>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
        for a in all where want[a.attributes.app] == nil { await a.end(nil, dismissalPolicy: .immediate) }
        for (key, st) in want {
            let mine = all.filter { $0.attributes.app == key }
            // The card is redrawn at its next milestone (stale): an allowance at 80% and 100%, a rest or
            // a routine step reaching 0:00, a PG27 sprint's 50 minutes.
            let stale = milestones(st).first
            if let a = mine.first {
                if a.content.state != st {
                    // A milestone that passed while nothing redrew (a rest or step reaching 0:00, an
                    // allowance used up): the update lights the screen with a short alert and a tap.
                    await a.update(ActivityContent(state: st, staleDate: stale), alertConfiguration: alert(passedIn: a.content.state))
                }
                for extra in mine.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
            } else {
                _ = try? Activity.request(attributes: TimerAttributes(app: key), content: ActivityContent(state: st, staleDate: stale), pushType: nil)
            }
        }
    }

    /// The moments a card's look changes by itself, soonest first (only those still ahead).
    static func milestones(_ st: TimerAttributes.ContentState) -> [Date] {
        var out: [Date] = []
        for x in [st.dp, st.pg].compactMap({ $0 }) where !x.p {
            if x.al && x.g > 0 { out += [x.a.addingTimeInterval(x.g * 48), x.a.addingTimeInterval(x.g * 60)] }
            if let cd = x.cd { out.append(cd) }
            if let end = x.end { out.append(end) }
            if x.app == "pg" && !x.al && x.g > 0 { out.append(x.a.addingTimeInterval(x.g * 60)) }
        }
        let now = Date()
        return out.filter { $0 > now.addingTimeInterval(1) }.sorted()
    }

    /// The alert for a card whose milestone just passed (in the last two minutes), else none.
    static func alert(passedIn old: TimerAttributes.ContentState) -> AlertConfiguration? {
        let now = Date()
        for x in [old.dp, old.pg].compactMap({ $0 }) where !x.p {
            if let cd = x.cd, cd <= now, now.timeIntervalSince(cd) < 120 {
                let what = x.cdl.isEmpty ? "Time" : x.cdl
                return AlertConfiguration(title: "\(what) over", body: "\(x.t)", sound: .default)
            }
            if x.al && x.g > 0 {
                let end = x.a.addingTimeInterval(x.g * 60)
                if end <= now && now.timeIntervalSince(end) < 120 { return AlertConfiguration(title: "Allowance used", body: "\(x.t)", sound: .default) }
            }
        }
        return nil
    }

    /// Cards whose source has gone: the to-do/timer card once nothing runs, the routine card once
    /// nothing plays (Stop on a routine, its last step done, a to-do ticked from a widget).
    static func prune(_ s: [String: Any], _ list: [[String: Any]]) -> [[String: Any]] {
        list.filter { x in
            let id = x["id"] as? String ?? ""
            if id == "dp" && J(s["run"]).isNil && (J(s["lt"]).isNil) { return false }
            if id == "routine" && J(s["pl"]).isNil { return false }
            return true
        }
    }

    /// A Lock Screen button changes its card at once, the way the page will when it takes the tap in.
    /// fx is "<card id>|<change>".
    static func applyFx(app: String, fx: String) {
        let parts = fx.split(separator: "|", maxSplits: 1).map(String.init)
        guard parts.count == 2 else { return }
        let id = parts[0], f = parts[1]
        var s = Store.snapObject(app)
        var list = (s["live"] as? [[String: Any]]) ?? []
        guard let i = list.firstIndex(where: { ($0["id"] as? String) == id }) else { return }
        let now = Date().timeIntervalSince1970 * 1000
        var x = list[i]
        let j = J(x)
        switch f {
        case "end":
            list.remove(at: i); s["live"] = prune(s, list); Store.setSnap(app, s); return
        case "pause":
            if j["p"].bool { x["a"] = now - (j["el"].num ?? 0) * 1000; x["p"] = 0 }
            else { x["el"] = max(0, (now - (j["a"].num ?? now)) / 1000); x["p"] = 1 }
        case "r": x["r"] = j["r"].int + 1
        case "w": x["w"] = j["w"].int + 1
        case "set":
            x["n"] = j["n"].int + 1
            x["cd"] = now + (j["rs"].num ?? 90) * 1000; x["cdl"] = "Rest"
        case "next", "skip":
            // The routine in the snapshot has already moved on (Optimistic.apply runs first, past any
            // step already done): the card shows that step, or goes when nothing is left to play.
            let pl = J(s["pl"]), st = pl["s"].arr, c = pl["cur"].int
            if pl.isNil || c >= st.count { list.remove(at: i); s["live"] = prune(s, list); Store.setSnap(app, s); return }
            x["k"] = c + 1; x["of"] = st.count
            x["t"] = st[c]["n"].str ?? "Next step"; x["i"] = st[c]["i"].str ?? (j["i"].str ?? "▶"); x["a"] = now; x["cd"] = NSNull()
            if let m = st[c]["m"].num, m > 0 { x["cd"] = now + m * 60_000; x["cdl"] = "Step" }
            x["sub"] = "\(pl["n"].str.map { $0 + " · " } ?? "")step \(c + 1) of \(st.count)"
        case "+5":
            let el = ((now - (j["a"].num ?? now)) / 60000).rounded(.up)
            let g = max(j["g"].num ?? 0, el) + 5
            x["g"] = g; x["sub"] = "To-do · \(Int(g)) min planned"
        case "brk":
            x = ["id": id, "t": "Break · 10 min", "i": "☕", "c": "#94a3b8", "sub": "Stand up, water, look far away", "a": now, "g": 10, "cd": now + 600_000, "cdl": "Break",
                 "b": [["l": "Next sprint", "s": "play.fill", "k": "focus-next", "n": "", "fx": "sprint"], ["l": "Done", "s": "checkmark", "k": "focus-stop", "n": "", "fx": "end"]]]
        case "sprint":
            let kind = J(s["focus"])["kind"].str ?? (s["focusLast"] as? String) ?? "qbank"
            var b: [[String: Any]] = [["l": "Pause", "s": "pause.fill", "k": "focus-toggle", "n": "", "fx": "pause"], ["l": "Finish", "s": "checkmark", "k": "focus-finish", "n": "", "fx": "end"]]
            if kind == "qbank" || kind == "pyq" {
                b += [["l": "Right", "s": "checkmark.circle", "k": "focus-right", "n": "", "fx": "r"], ["l": "Wrong", "s": "xmark.circle", "k": "focus-wrong", "n": "", "fx": "w"]]
            }
            x = ["id": id, "kind": kind, "t": "\(PG.kindName(kind)) · next sprint", "i": "📚", "c": "#818cf8", "sub": "PG27", "a": now, "g": 50, "b": b]
        default: return
        }
        list[i] = x; s["live"] = prune(s, list); Store.setSnap(app, s)
    }

    /// A tap on a Home Screen widget or a Control (not on the card itself): the timers card follows it.
    static func followWidget(app: String, kind: String) {
        var s = Store.snapObject(app)
        var list = ((s["live"] as? [[String: Any]]) ?? []).filter { ($0["id"] as? String) != app }
        let now = Date().timeIntervalSince1970 * 1000
        if app == "dp", kind.hasPrefix("routine_") || (kind == "task" && !J(s["pl"]).isNil) {
            // A routine started (or moved on) from a widget: its step-by-step card at once, with the
            // step's countdown, before the app has even woken up to send its own.
            list = list.filter { ($0["id"] as? String) != "routine" }
            let pl = J(s["pl"]), st = pl["s"].arr, c = pl["cur"].int
            if kind != "routine_end", !pl.isNil, c < st.count {
                let a = pl["a"].num ?? now
                var bts: [[String: Any]] = [["l": "Next step", "s": "forward.end.fill", "k": "routine_next", "n": "", "fx": "next"], ["l": "Skip", "s": "arrow.uturn.forward", "k": "routine_skip", "n": "", "fx": "skip"], ["l": "Stop", "s": "stop.fill", "k": "routine_end", "n": "", "fx": "end"]]
                // A to-do started by mistake: Undo takes it back without a trace.
                if pl["src"].str == "run", let tk = st[c]["k"].str { bts.append(["l": "Undo", "s": "arrow.uturn.backward", "k": "task_cancel", "n": tk, "fx": "end"]) }
                var x: [String: Any] = ["id": "routine", "t": st[c]["n"].str ?? "Step", "i": st[c]["i"].str ?? (pl["i"].str ?? "▶"), "c": "#a78bfa",
                                        "sub": "\(pl["n"].str.map { $0 + " · " } ?? "")step \(c + 1) of \(st.count)", "a": a, "k": c + 1, "of": st.count,
                                        "b": bts]
                if let m = st[c]["m"].num, m > 0 { x["cd"] = a + m * 60_000; x["cdl"] = "Step" }
                list.insert(x, at: 0)
            }
            // Another timer still going alongside the routine keeps its card (a to-do's own step timer doesn't:
            // the routine card is its card).
            if !J(s["run"]).isNil, !J(s["run"])["task"].bool, let old = ((s["live"] as? [[String: Any]]) ?? []).first(where: { ($0["id"] as? String) == "dp" }) { list.append(old) }
        } else if app == "dp" {
            if kind == "shutdown" || kind == "task_cancel" { list = list.filter { ($0["id"] as? String) != "routine" } }
            let run = J(s["run"])
            // Sleep never gets a Lock Screen card.
            if !run.isNil, kind.hasPrefix("toggle:") || kind.hasPrefix("start:") || kind == "task", !kind.hasSuffix(":sleep"), kind != "shutdown" {
                let task = run["task"].bool
                // Each button names its own timer, so a card left on screen can't stop a later one.
                let tk = run["k"].str ?? "*", mid = String(kind.drop(while: { $0 != ":" }).dropFirst()), stopK = mid.isEmpty ? "stop" : "stop:" + mid
                let b: [[String: Any]] = task
                    ? [["l": "Done", "s": "checkmark", "k": "task_done", "n": tk, "fx": "end"], ["l": "Stop", "s": "stop.fill", "k": "task_stop", "n": tk, "fx": "end"], ["l": "Undo", "s": "arrow.uturn.backward", "k": "task_cancel", "n": tk, "fx": "end"]]
                    : [["l": "Stop", "s": "stop.fill", "k": stopK, "n": "", "fx": "end"]]
                var x: [String: Any] = ["id": "dp", "t": run["n"].str ?? "Timer", "i": run["i"].str ?? "⏱", "c": run["c"].str ?? "#4cc9c0", "sub": task ? "To-do" : "DayPulse",
                             "a": run["a"].num ?? now, "g": run["e"].num ?? 0, "mir": kind == "toggle:study" || kind == "start:study" ? 1 : 0, "b": b]
                // Which timer it is (gym, duty, study…): its symbol and where a tap on the card opens.
                if !task, let c = kind.split(separator: ":").last.map(String.init), kind.contains(":") { x["kind"] = c }
                // Duty: counts down to the end of the shift, as the app's own card does.
                if !task, let end = run["end"].num, end > now {
                    let d = Date(ms: end), c = Calendar.current
                    let m = Double(c.component(.hour, from: d) * 60 + c.component(.minute, from: d)), h = Int(m) / 60
                    x["end"] = end
                    x["sub"] = "Shift ends \(h % 12 == 0 ? 12 : h % 12)\(Int(m) % 60 == 0 ? "" : ":" + String(format: "%02d", Int(m) % 60))\(h < 12 ? "a" : "p")"
                    x["b"] = [["l": "Off duty now", "s": "figure.walk", "k": "stop:duty", "n": "", "fx": "end"]]
                }
                list.insert(x, at: 0)
            } else if !run.isNil, var old = ((s["live"] as? [[String: Any]]) ?? []).first(where: { ($0["id"] as? String) == "dp" }) {
                // + Set on the Gym widget: the card counts the set and the rest countdown starts at once.
                if kind == "gym_set" {
                    let o = J(old)
                    old["n"] = o["n"].int + 1; old["cd"] = now + (o["rs"].num ?? 90) * 1000; old["cdl"] = "Rest"
                }
                list.insert(old, at: 0)
            }
        } else {
            let f = J(s["focus"])
            if !f.isNil, let old = ((s["live"] as? [[String: Any]]) ?? []).first(where: { ($0["id"] as? String) == "pg" }), !kind.hasPrefix("focus:") {
                var x = old
                if kind == "focus-toggle" { x["p"] = f["run"].bool ? 0 : 1; x["a"] = f["run"].bool ? (f["a"].num ?? now) : now; x["el"] = f["el"].num ?? 0 }
                list.insert(x, at: 0)
            } else if !f.isNil {
                let k = f["kind"].str ?? "qbank"
                var b: [[String: Any]] = [["l": "Pause", "s": "pause.fill", "k": "focus-toggle", "n": "", "fx": "pause"], ["l": "Finish", "s": "checkmark", "k": "focus-finish", "n": "", "fx": "end"]]
                if k == "qbank" || k == "pyq" {
                    b += [["l": "Right", "s": "checkmark.circle", "k": "focus-right", "n": "", "fx": "r"], ["l": "Wrong", "s": "xmark.circle", "k": "focus-wrong", "n": "", "fx": "w"]]
                }
                list.insert(["id": "pg", "kind": k, "t": f["n"].str ?? PG.kindName(k), "i": "📚", "c": "#818cf8", "sub": "PG27", "a": f["a"].num ?? now,
                             "p": f["run"].bool ? 0 : 1, "el": f["el"].num ?? 0, "g": f["goal"].num ?? 50, "b": b], at: 0)
            }
        }
        s["live"] = prune(s, list)
        Store.setSnap(app, s)
    }
}
