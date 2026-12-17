// What the app and the widgets share: the last snapshot each web app sent (what the widgets show)
// and the taps made on a widget that the web app hasn't taken in yet. Both live in the App Group,
// whose name is read from this build's own provisioning profile (a signing tool may rename it).
import Foundation
import Darwin
import Security
import WidgetKit

enum DM {
    static let host = "digitalhomeacc-jpg.github.io"
    static let dpURL = URL(string: "https://digitalhomeacc-jpg.github.io/daypulse/")!
    static let pgURL = URL(string: "https://digitalhomeacc-jpg.github.io/neetpg-2027/")!
    static let fallbackGroup = "group.io.github.digitalhomeacc.doctorme"

    /// This build's own provisioning profile (the signing tool writes one into the app and one into the widgets).
    static let profile: [String: Any] = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let s = data.range(of: Data("<?xml".utf8)),
              let e = data.range(of: Data("</plist>".utf8), in: s.lowerBound..<data.endIndex) else { return [:] }
        let xml = data.subdata(in: s.lowerBound..<e.upperBound)
        return (try? PropertyListSerialization.propertyList(from: xml, format: nil) as? [String: Any]) ?? [:]
    }()
    static var entitlements: [String: Any] { profile["Entitlements"] as? [String: Any] ?? [:] }
    static var teamID: String { (profile["TeamIdentifier"] as? [String])?.first ?? (profile["ApplicationIdentifierPrefix"] as? [String])?.first ?? "" }
    static func provisionedGroups() -> [String] { (entitlements["com.apple.security.application-groups"] as? [String]) ?? [] }

    /// The app's bundle id, also when read from inside the widgets (whose id is the app's plus one part).
    static let appBundle: String = {
        let b = Bundle.main.bundleIdentifier ?? ""
        guard Bundle.main.bundleURL.pathExtension == "appex", let i = b.lastIndex(of: ".") else { return b }
        return String(b[..<i])
    }()

    /// Every App Group name this install might have been given, in the same order in the app and in the
    /// widgets, so both settle on the same one: names built from the app's id first (a signing tool that
    /// changes the bundle id renames the group the same way), then whatever the profile lists.
    static let groupCandidates: [String] = {
        var out: [String] = []
        let t = teamID
        for g in ["group." + appBundle, fallbackGroup, "group." + appBundle + "." + t, fallbackGroup + "." + t] + provisionedGroups().sorted()
        where !g.contains("*") && !g.hasSuffix(".") && !out.contains(g) { out.append(g) }
        return out
    }()
    static let groupID: String? = (signedAG + groupCandidates).first { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil }
    static var groupWorks: Bool { groupID != nil }
    static var defaults: UserDefaults? { groupID.flatMap { UserDefaults(suiteName: $0) } }

    // MARK: What this part was really signed with (not only what the profile allows).
    static let isWidget = Bundle.main.bundleURL.pathExtension == "appex"
    static let signedID: String = (Ent.value("application-identifier") as? String) ?? ""
    static let signedKAG: [String] = (Ent.value("keychain-access-groups") as? [String]) ?? []
    static let signedAG: [String] = (Ent.value("com.apple.security.application-groups") as? [String]) ?? []
    static var prefix: String { signedID.firstIndex(of: ".").map { String(signedID[..<$0]) } ?? teamID }
    /// The widgets' bundle id, also when read from inside the app (from the widgets' own Info.plist).
    static let extBundle: String = {
        if isWidget { return Bundle.main.bundleIdentifier ?? "" }
        let u = Bundle.main.bundleURL.appendingPathComponent("PlugIns/Widgets.appex/Info.plist")
        return (NSDictionary(contentsOf: u)?["CFBundleIdentifier"] as? String) ?? appBundle + ".widgets"
    }()

    /// Keychain groups the two parts might share. The app writes to every one it may; the widgets
    /// look in every group they may open, so they meet wherever the signing allows it.
    static let keychainCandidates: [String] = {
        let t = prefix; guard !t.isEmpty else { return [] }
        let out = ["\(t).\(extBundle)", "\(t).io.github.digitalhomeacc.doctorme.shared", "\(t).\(appBundle)"] + signedKAG.filter { !$0.contains("*") }
        return out.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    }()

    /// The widgets: can they read what the app wrote? The app: did a widget leave its report?
    static var widgetSeesApp: Bool { groupWorks || KC.find("hello").data != nil }
    static var shared: Bool { isWidget ? widgetSeesApp : (groupWorks || KC.find("diag.widget.ok").data != nil) }
    static var channel: String { groupWorks ? "group" : KC.find("hello").data != nil ? "keychain" : "none" }

    /// What this part allows and what happened, for the Setup check and the widget (no personal data).
    static var diagnosis: String {
        let r = KC.find("hello")
        return """
        Build: \(Build.time)
        Part: \(isWidget ? "widgets" : "app") · signed as \(signedID.isEmpty ? "?" : signedID)
        App Groups signed: \(signedAG.isEmpty ? "none" : signedAG.joined(separator: ", ")) · in profile: \(provisionedGroups().isEmpty ? "none" : provisionedGroups().joined(separator: ", "))
        App Group in use: \(groupID ?? "none")
        Keychain groups signed: \(signedKAG.isEmpty ? "none" : signedKAG.joined(separator: ", "))
        Keychain writes: \(KC.lastWrite.isEmpty ? "none yet" : KC.lastWrite.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value == 0 ? "ok" : "error \($0.value)")" }.joined(separator: "; "))
        Keychain read of the app's data: \(r.data != nil ? "found in \(r.group ?? "?")" : "not found (\(r.status))")
        """
    }
}

/// Reads this process's own signed entitlements (Security's SecTask functions, looked up at run time).
enum Ent {
    private typealias CreateFn = @convention(c) (CFAllocator?) -> Unmanaged<AnyObject>?
    private typealias CopyFn = @convention(c) (AnyObject, CFString, UnsafeMutablePointer<Unmanaged<CFError>?>?) -> Unmanaged<AnyObject>?
    private static let fns: (CreateFn, CopyFn)? = {
        guard let h = dlopen("/System/Library/Frameworks/Security.framework/Security", RTLD_NOW),
              let c = dlsym(h, "SecTaskCreateFromSelf"), let v = dlsym(h, "SecTaskCopyValueForEntitlement") else { return nil }
        return (unsafeBitCast(c, to: CreateFn.self), unsafeBitCast(v, to: CopyFn.self))
    }()
    static func value(_ key: String) -> Any? {
        guard let f = fns, let task = f.0(nil)?.takeRetainedValue() else { return nil }
        return f.1(task, key as CFString, nil)?.takeRetainedValue()
    }
}

/// The Keychain as the shared store when there's no App Group.
enum KC {
    static var lastWrite: [String: OSStatus] = [:]
    private static func base(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "doctorme.shared", kSecAttrAccount as String: key,
         kSecUseDataProtectionKeychain as String: true]
    }
    /// Looks in every Keychain group this process may open; the newest copy wins.
    static func find(_ key: String) -> (data: Data?, group: String?, status: OSStatus) {
        var x = base(key)
        x[kSecReturnData as String] = true; x[kSecReturnAttributes as String] = true; x[kSecMatchLimit as String] = kSecMatchLimitAll
        var out: AnyObject?
        let st = SecItemCopyMatching(x as CFDictionary, &out)
        guard st == errSecSuccess, let items = out as? [[String: Any]] else { return (nil, nil, st) }
        let best = items.max { (($0[kSecAttrModificationDate as String] as? Date) ?? .distantPast) < (($1[kSecAttrModificationDate as String] as? Date) ?? .distantPast) }
        return (best?[kSecValueData as String] as? Data, best?[kSecAttrAccessGroup as String] as? String, st)
    }
    @discardableResult
    static func set(_ group: String, _ key: String, _ data: Data) -> OSStatus {
        var q = base(key); q[kSecAttrAccessGroup as String] = group
        var st = SecItemUpdate(q as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if st == errSecItemNotFound {
            var add = q; add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            st = SecItemAdd(add as CFDictionary, nil)
            // The other part may have added it a moment ago: then update that one.
            if st == errSecDuplicateItem { st = SecItemUpdate(q as CFDictionary, [kSecValueData as String: data] as CFDictionary) }
        }
        return st
    }
    /// Writes to every candidate group; remembers which worked (for the Setup check).
    static func setAll(_ key: String, _ data: Data) {
        for g in DM.keychainCandidates { lastWrite[g] = set(g, key, data) }
    }
}

/// One place to read and write what the app and the widgets share, whichever channel this install has.
enum Box {
    static func data(_ key: String) -> Data? {
        if let d = DM.defaults, let v = d.data(forKey: key) { return v }
        if let v = KC.find(key).data { return v }
        return DM.isWidget ? nil : UserDefaults.standard.data(forKey: key)
    }
    static func set(_ key: String, _ v: Data) {
        if let d = DM.defaults { d.set(v, forKey: key) }
        KC.setAll(key, v)
        if !DM.isWidget { UserDefaults.standard.set(v, forKey: key) }
    }
    /// The app says hello (with its build) so the widgets can tell they reach it; the widgets leave a
    /// report the app's Setup check can show.
    static func hello() {
        let d = Data("\(Build.time) \(Date().timeIntervalSince1970)".utf8)
        if DM.isWidget {
            // Once every 15 minutes at most: a Keychain write on every redraw made taps slow.
            let u = UserDefaults.standard, now = Date().timeIntervalSince1970
            if now - u.double(forKey: "hello.at") < 900 { return }
            u.set(now, forKey: "hello.at")
            KC.setAll("diag.widget", Data(DM.diagnosis.utf8))
            if DM.widgetSeesApp { KC.setAll("diag.widget.ok", d) }
        } else {
            DM.defaults?.set(d, forKey: "hello")
            KC.setAll("hello", d)
        }
    }
}

/// A forgiving view of JSON: missing or odd values read as nil, never a crash.
struct J {
    let v: Any?
    init(_ v: Any?) { self.v = v }
    subscript(_ k: String) -> J { J((v as? [String: Any])?[k]) }
    var str: String? { if let s = v as? String { return s }; if let n = v as? NSNumber { return n.stringValue }; return nil }
    var num: Double? { if let n = v as? NSNumber { return n.doubleValue }; if let s = v as? String { return Double(s) }; return nil }
    var int: Int { Int(num ?? 0) }
    var bool: Bool { if let b = v as? Bool { return b }; return (num ?? 0) != 0 }
    var arr: [J] { (v as? [Any])?.map(J.init) ?? [] }
    var isNil: Bool { v == nil || v is NSNull }
    var dict: [String: Any] { v as? [String: Any] ?? [:] }
}

/// The on-device model's widget lines (move, day, now, pg, di), written by the app for the day as it
/// was. Only the model's own (src "ai") and only under 2 hours old; else nil and the widget keeps its own text.
enum AIW {
    static func line(_ s: J, _ k: String, now: Date = Date()) -> String? {
        let a = s["aiw"]
        guard a["src"].str == "ai", let at = a["at"].num, now.timeIntervalSince1970 * 1000 - at < 7_200_000,
              let t = a[k].str?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
        return t
    }
}

enum Store {
    private static let lock = NSLock()

    static func snapObject(_ app: String) -> [String: Any] {
        guard let d = Box.data("snap.\(app)"),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }
    static func snap(_ app: String) -> J { J(snapObject(app)) }
    static func isStale(_ s: J, now: Date = Date()) -> Bool {
        if let de = s["de"].num, de > 0 { return now.timeIntervalSince1970 * 1000 >= de }
        if let d = s["d"].str { return d < DateFormatter.dmDay.string(from: now) }
        return false
    }
    static func setSnap(_ app: String, _ obj: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(obj), let d = try? JSONSerialization.data(withJSONObject: obj) else { return }
        Box.set("snap.\(app)", d)
    }

    /// Taps still to take in. The list is shared by two processes (the app, the widgets) with no lock
    /// between them, so the app never rewrites it: it remembers what it took in on its own side.
    static func taps() -> [[String: Any]] {
        let done = Set(UserDefaults.standard.stringArray(forKey: "taps.acked") ?? [])
        return rawTaps().filter { !done.contains(($0["id"] as? String) ?? "") }
    }
    private static func rawTaps() -> [[String: Any]] {
        guard let d = Box.data("taps"),
              let a = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
        return a
    }
    private static func setTaps(_ a: [[String: Any]]) {
        if let d = try? JSONSerialization.data(withJSONObject: Array(a.suffix(500))) { Box.set("taps", d) }
    }
    private static var lastOnce: [String: Double] = [:]
    @discardableResult
    static func addTap(app: String, kind: String, val: Double, note: String) -> String {
        lock.lock(); defer { lock.unlock() }
        let id = UUID().uuidString.lowercased()
        var a = rawTaps()
        let now = Date().timeIntervalSince1970 * 1000
        // A double tap on Stop, Next or a timer within 0.6 s counts once (never a 0-second block or a toggle back).
        let once = ["stop", "task_stop", "task_done", "task_cancel", "task_undo", "routine_next", "routine_skip", "routine_end", "focus-next", "focus-toggle", "focus-finish", "focus-stop"].contains(kind) || kind.hasPrefix("toggle:") || kind.hasPrefix("stop:") || kind.hasPrefix("start:")
        if once, let l = a.last(where: { ($0["app"] as? String) == app && ($0["kind"] as? String) == kind && ($0["note"] as? String ?? "") == note }),
           now - ((l["at"] as? Double) ?? 0) < 600 { return "" }
        if once, let t = lastOnce[app + "|" + kind + "|" + note], now - t < 600 { return "" }
        if once { lastOnce[app + "|" + kind + "|" + note] = now }
        // A habit log tapped twice within 1.2 s (the widget hadn't redrawn yet) counts once. Water and
        // other amounts can be tapped twice on purpose, so they're left alone.
        let amount = kind == "water" || kind.hasPrefix("water") || kind == "drift" || kind.hasPrefix("food") || kind.hasPrefix("meal")
        if !once, !amount, let l = a.last(where: { ($0["app"] as? String) == app && ($0["kind"] as? String) == kind && ($0["note"] as? String ?? "") == note }),
           now - ((l["at"] as? Double) ?? 0) < 1200 { return "" }
        let tap: [String: Any] = ["id": id, "app": app, "kind": kind, "val": val, "note": note, "at": now]
        a.append(tap)
        setTaps(a)
        // The other process may have written its own list at the same moment: check ours is in, else add it again.
        for _ in 0..<3 {
            var b = rawTaps()
            if b.contains(where: { ($0["id"] as? String) == id }) { break }
            usleep(30_000)
            b = rawTaps(); b.append(tap); setTaps(b)
        }
        return id
    }
    /// Taken in by the app: remembered here only (the shared list just keeps its newest 500).
    static func ack(_ ids: [String]) {
        lock.lock(); defer { lock.unlock() }
        var done = UserDefaults.standard.stringArray(forKey: "taps.acked") ?? []
        let have = Set(done)
        done.append(contentsOf: ids.filter { !have.contains($0) })
        UserDefaults.standard.set(Array(done.suffix(1500)), forKey: "taps.acked")
    }
}

/// A widget tap shows at once: the snapshot is changed the way the app will change it, until the
/// app sends its own.
enum Optimistic {
    static func apply(app: String, kind: String, val: Double, note: String, atMs: Double? = nil) {
        // I'm up on the wake alarm: on the widgets, Sleep stops (the morning arrives with the app's snapshot).
        if app == "dp" && kind == "im_up" { apply(app: "dp", kind: "stop:sleep", val: val, note: note, atMs: atMs); return }
        let now = atMs ?? Date().timeIntervalSince1970 * 1000
        if app == "pg" {
            var s = Store.snapObject("pg")
            var f = s["focus"] as? [String: Any]
            let parts = kind.split(separator: ":", maxSplits: 1).map(String.init)
            if parts.first == "focus", parts.count > 1 || f == nil, (f == nil || J(f)["kind"].str != (parts.count > 1 ? parts[1] : "qbank")) {
                // A mode tapped (or another one while a session runs): that mode's session, from now.
                let k = parts.count > 1 ? parts[1] : "qbank"
                f = ["kind": k, "n": PG.kindName(k), "run": 1, "a": now, "el": 0]
            } else if kind == "focus-finish" || kind == "focus-stop" || kind == "focus-break" {
                // Finished (or asking for the question count in PG27): the timer leaves the widgets at once.
                // Its mode is kept, so "Next sprint" after a break starts the same one.
                if let k = J(f)["kind"].str { s["focusLast"] = k }
                f = nil
            } else if kind == "focus-next" {
                // Next sprint from the break card: the same mode, from now.
                let k = J(f)["kind"].str ?? (s["focusLast"] as? String) ?? "qbank"
                f = ["kind": k, "n": PG.kindName(k), "run": 1, "a": now, "el": 0]
            } else if kind == "focus-toggle", var x = f {
                if J(x)["run"].bool { x["el"] = max(0, (now - (J(x)["a"].num ?? now)) / 1000); x["run"] = 0; x["a"] = 0 }
                else { x["a"] = now - (J(x)["el"].num ?? 0) * 1000; x["run"] = 1 }
                f = x
            }
            // ✓ on the PG27 list: ticked, and moved below the ones still to do.
            if kind == "pg_done", var rv = s["rv"] as? [[String: Any]], let i = rv.firstIndex(where: { ($0["k"] as? String) == note && !J($0)["ok"].bool }) {
                var x = rv.remove(at: i); x["ok"] = 1; rv.append(x)
                s["rv"] = rv; s["rvDone"] = (J(s)["rvDone"].num ?? 0) + 1
            }
            s["focus"] = f ?? NSNull()
            Store.setSnap("pg", s)
            return
        }
        var s = Store.snapObject("dp")
        // A snapshot from yesterday (no app open since midnight): today's counts start from zero.
        // "de" is when the snapshot's day ends: midnight, or later when a night shift keeps it on.
        let stale = Store.isStale(J(s))
        if stale {
            if var b = s["btn"] as? [[String: Any]] { for i in b.indices where (b[i]["ty"] as? String) == "c" { b[i]["cnt"] = 0 }; s["btn"] = b }
            if var f = s["fuel"] as? [String: Any] { f["w"] = 0; s["fuel"] = f }
            if var fl = s["floor"] as? [[String: Any]] { for i in fl.indices { fl[i]["ok"] = 0 }; s["floor"] = fl }
            if var hb = s["hab"] as? [[String: Any]] { for i in hb.indices { hb[i]["cnt"] = 0; hb[i]["ub"] = 0; hb[i]["sp"] = 0 }; s["hab"] = hb }
            if var rts = s["rt"] as? [[String: Any]] {
                for ri in rts.indices {
                    rts[ri]["ok"] = 0; rts[ri]["ms"] = 0
                    if var rs = rts[ri]["s"] as? [[String: Any]] { for j in rs.indices { rs[j]["ok"] = 0 }; rts[ri]["s"] = rs }
                }
                s["rt"] = rts
            }
            s["pl"] = NSNull()
            if var tl = s["tl"] as? [[String: Any]] { for i in tl.indices { tl[i]["ok"] = 0; tl[i]["run"] = 0; tl[i]["ms"] = 0 }; s["tl"] = tl }
            if var dl = s["day"] as? [[String: Any]] { for i in dl.indices { dl[i]["ok"] = 0; dl[i]["run"] = 0; dl[i]["tk"] = 0 }; s["day"] = dl }
            s["d"] = DateFormatter.dmDay.string(from: Date())
            s["de"] = (Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: Date()))?.timeIntervalSince1970 ?? 0) * 1000
        }
        var btn = (s["btn"] as? [[String: Any]]) ?? []
        var todo = (s["todo"] as? [[String: Any]]) ?? []
        var floor = (s["floor"] as? [[String: Any]]) ?? []
        var dayL = (s["day"] as? [[String: Any]]) ?? []
        let run = s["run"] as? [String: Any]
        /// The running to-do or Floor item stops: its minutes so far go on its row.
        func endLive(done: Bool, key k: String) {
            if let lt = s["lt"] as? [String: Any], let lk = lt["k"] as? String, lk == k || k == "*" {
                let mins = ((now - (J(lt)["a"].num ?? now)) / 60000).rounded()
                if let i = dayL.firstIndex(where: { ($0["k"] as? String) == lk }) { dayL[i]["tk"] = (J(dayL[i])["b"].num ?? J(lt)["b"].num ?? 0) + mins; dayL[i]["run"] = 0; if done { dayL[i]["ok"] = 1 } }
                s["lt"] = NSNull()
            }
        }
        func timersOff() { for i in btn.indices where (btn[i]["ty"] as? String) == "t" { btn[i]["on"] = 0 } }
        /// The player moves past the step it's on (done or skipped) to the next one not done yet; past
        /// the last, it ends. Live.applyFx reads the result, so the card and the widgets agree.
        func advance(done: Bool) {
            guard var pl = s["pl"] as? [String: Any], var st = pl["s"] as? [[String: Any]] else { return }
            let c = J(pl)["cur"].int, src = pl["src"] as? String ?? ""
            if c < st.count { st[c]["st"] = done ? "done" : "skip" }
            var rts = (s["rt"] as? [[String: Any]]) ?? []
            let ri = rts.firstIndex { ($0["k"] as? String) == src }
            if done, let ri, var rs = rts[ri]["s"] as? [[String: Any]], c < rs.count { rs[c]["ok"] = 1; rts[ri]["s"] = rs }
            var nx = c + 1
            while nx < st.count && ["done", "skip"].contains(st[nx]["st"] as? String ?? "") { nx += 1 }
            if nx >= st.count {
                s["pl"] = NSNull()
                let allDone = st.allSatisfy { ($0["st"] as? String) == "done" }
                if allDone {
                    if let ri { rts[ri]["ok"] = 1 }
                    if var tl = s["tl"] as? [[String: Any]], let i = tl.firstIndex(where: { ($0["k"] as? String) == src }) { tl[i]["ok"] = 1; s["tl"] = tl }
                }
            } else {
                pl["s"] = st; pl["cur"] = nx; pl["a"] = now; pl["e"] = 0; s["pl"] = pl
            }
            if !rts.isEmpty { s["rt"] = rts }
        }
        let key = note.split(separator: "@").first.map(String.init) ?? ""
        let rawKind = kind
        // Arriving at or leaving a place ("start:gym" / "stop:gym"): a toggle, but only one way.
        var kind = kind
        if let c = kind.firstIndex(of: ":"), ["start", "stop", "away"].contains(String(kind[..<c])) {
            let tk = "toggle:" + kind[kind.index(after: c)...]
            guard let b = btn.first(where: { ($0["k"] as? String) == tk }) else { return }
            if J(b)["on"].bool == kind.hasPrefix("start:") { return }
            kind = tk
        }
        // Water with an amount ("water:500", Siri's and the Water widget's): that many ml.
        var val = val
        if kind.hasPrefix("water:"), let ml = Double(kind.dropFirst(6)) { val = ml; kind = "water" }
        // A habit logged at a price ("cigs:10", "cigs:25"): the count moves like a plain +1, and sp rises by that price.
        var price: Double = 0
        if let c = kind.firstIndex(of: ":"), let pr = Double(kind[kind.index(after: c)...]),
           btn.contains(where: { ($0["k"] as? String) == String(kind[..<c]) && ($0["ty"] as? String) == "c" }) {
            price = pr
            kind = String(kind[..<c])
        }
        // A bare "Urge beaten" (an old button or Shortcut) goes to the habit the app guessed for now.
        if kind == "urge_resisted", let g = s["ug"] as? String, !g.isEmpty { kind = "urge_resisted:" + g }
        // The Habit widget's numbers and the Next move list move with the tap too.
        if var hab = s["hab"] as? [[String: Any]] {
            let arg = kind.hasPrefix("urge_resisted:") ? String(kind.dropFirst(14)) : ""
            for i in hab.indices {
                let id = hab[i]["id"] as? String ?? ""
                // "+1", or a price button ("cigs:10": one at that price).
                if kind == id || kind.hasPrefix(id + ":") {
                    let by = kind == id && val > 0 ? val : 1
                    let tapPrice = price > 0 ? price : (kind.hasPrefix(id + ":") ? (Double(kind.dropFirst(id.count + 1)) ?? 0) : 0)
                    hab[i]["cnt"] = (J(hab[i])["cnt"].num ?? 0) + by; hab[i]["la"] = now; hab[i]["nx"] = NSNull()
                    if tapPrice > 0 { hab[i]["sp"] = (J(hab[i])["sp"].num ?? 0) + tapPrice }
                    // What's left on pace goes down with it (it read "7 / 15 · 9 left" after a tap).
                    if let l = J(hab[i])["left"].num { hab[i]["left"] = max(0, l - by) }
                }
                if arg == id { hab[i]["ub"] = (J(hab[i])["ub"].num ?? 0) + 1 }
                if arg == "nrt" && J(hab[i])["gum"].bool { hab[i]["gb"] = (J(hab[i])["gb"].num ?? 0) + 1 }
            }
            s["hab"] = hab
        }
        if let mv = s["mv"] as? [[String: Any]] {
            s["mv"] = mv.filter { m in
                let t = J(m)["tap"], tk = t["k"].str
                return !((tk == rawKind || tk == kind) && (t["n"].isNil || t["n"].str == key))
            }
        }
        if kind.hasPrefix("toggle:") {
            if let i = btn.firstIndex(where: { ($0["k"] as? String) == kind }) {
                let wasOn = J(btn[i])["on"].bool
                timersOff(); endLive(done: false, key: "*")
                if wasOn { s["run"] = NSNull() }
                else {
                    btn[i]["on"] = 1; btn[i]["a"] = now
                    var run: [String: Any] = ["i": btn[i]["i"] ?? "⏱", "n": btn[i]["n"] ?? "Timer", "c": btn[i]["c"] ?? "#4cc9c0", "a": now, "task": 0, "mid": String(kind.dropFirst(7))]
                    // Duty: the shift's end, so the Lock Screen counts down to it at once.
                    if let end = J(btn[i])["end"].num, end > now { run["end"] = end }
                    s["run"] = run
                }
            }
        } else if kind == "task_stop", key != "*", let rk = run?["k"] as? String, rk != key {
            // A Stop from an old card for a to-do that isn't the one running: nothing changes.
        } else if kind == "task_cancel" {
            // Started by mistake: its timer and card go at once, no minutes added; the to-do stays open
            // (the app takes its block off Flow and the Map when it wakes).
            if key == "*" || (run?["k"] as? String) == key || J(s["lt"])["k"].str == key {
                timersOff(); s["run"] = NSNull(); s["lt"] = NSNull(); s["pl"] = NSNull()
                for i in dayL.indices { dayL[i]["run"] = 0 }
            }
        } else if kind == "task_undo" {
            // Done by mistake: open again (the minutes it ran stay).
            if let i = todo.firstIndex(where: { ($0["k"] as? String) == key }) { todo[i]["ok"] = 0 }
            if let i = dayL.firstIndex(where: { ($0["k"] as? String) == key }) { dayL[i]["ok"] = 0 }
            s["undo"] = NSNull()
        } else if kind == "stop" || kind == "task_stop" {
            timersOff(); s["run"] = NSNull(); endLive(done: false, key: "*")
        } else if kind == "task_done" {
            let k = key == "*" ? (run?["k"] as? String ?? (J(s["lt"])["k"].str ?? "")) : key
            if let i = todo.firstIndex(where: { ($0["k"] as? String) == k }) { todo[i]["ok"] = 1 }
            if let i = dayL.firstIndex(where: { ($0["k"] as? String) == k }) { dayL[i]["ok"] = 1 }
            let fk = "floor:" + String(k.dropFirst(2))
            if k.hasPrefix("f:"), let i = floor.firstIndex(where: { ($0["k"] as? String) == fk }) { floor[i]["ok"] = 1 }
            endLive(done: true, key: k)
            // For 30 seconds the widgets offer Undo on it.
            if !k.isEmpty { s["undo"] = ["k": k, "at": now] as [String: Any] }
            if key == "*" || (run?["k"] as? String) == k { timersOff(); s["run"] = NSNull() }
            // Ticked while it plays (Timeline, Today, the card): the player goes to its next step, or ends,
            // so its Lock Screen card never outlives it.
            let pl = J(s["pl"]), cs = pl["s"].arr, c = pl["cur"].int
            if !pl.isNil, c < cs.count, cs[c]["k"].str == k || (pl["src"].str == "run" && cs.count == 1) { advance(done: true) }
        } else if kind == "task", s["pl"] == nil || s["pl"] is NSNull,
                  let t = todo.first(where: { ($0["k"] as? String) == key }) ?? dayL.first(where: { ($0["k"] as? String) == key }) {
            // A to-do has no timer of its own any more: it runs in the player, step by step, as a
            // routine does. Shown at once; the app fills in the rest of its mini plan when it wakes.
            timersOff(); endLive(done: false, key: "*")
            let e = J(t)["e"].num ?? J(t)["u"].num ?? 30
            s["pl"] = ["src": "run", "n": t["n"] ?? "To-do", "i": t["i"] ?? "▶", "cur": 0, "a": now, "e": 0, "p": 0,
                       "s": [["n": t["n"] ?? "To-do", "i": t["i"] ?? "•", "m": e, "st": "", "k": key] as [String: Any]]] as [String: Any]
            // Its step timer runs as the app will run it, so Today's live row, Now and the Action button
            // all see it straight away (they read run and lt).
            let before = dayL.first(where: { ($0["k"] as? String) == key }).flatMap { J($0)["tk"].num } ?? 0
            s["run"] = ["i": t["i"] ?? "⏱", "n": t["n"] ?? "To-do", "c": "#4cc9c0", "a": now, "task": 1, "k": key, "e": e] as [String: Any]
            s["lt"] = ["k": key, "i": t["i"] ?? "⏱", "n": t["n"] ?? "To-do", "a": now, "e": e, "b": before] as [String: Any]
            for i in dayL.indices { dayL[i]["run"] = (dayL[i]["k"] as? String) == key ? 1 : 0 }
            if let i = dayL.firstIndex(where: { ($0["k"] as? String) == key }) { dayL[i]["b"] = before }
        } else if kind == "task_legacy" {
            if let t = todo.first(where: { ($0["k"] as? String) == key }) ?? dayL.first(where: { ($0["k"] as? String) == key }) {
                timersOff(); endLive(done: false, key: "*")
                let e = J(t)["e"].num ?? J(t)["u"].num
                s["run"] = ["i": t["i"] ?? "⏱", "n": t["n"] ?? "Task", "c": "#4cc9c0", "a": now, "task": 1, "k": key, "e": e.map { $0 as Any } ?? NSNull()]
                let before = dayL.first(where: { ($0["k"] as? String) == key }).flatMap { J($0)["tk"].num } ?? 0
                s["lt"] = ["k": key, "i": t["i"] ?? "⏱", "n": t["n"] ?? "Task", "a": now, "e": e.map { $0 as Any } ?? NSNull(), "b": before]
                for i in dayL.indices { dayL[i]["run"] = (dayL[i]["k"] as? String) == key ? 1 : 0 }
                if let i = dayL.firstIndex(where: { ($0["k"] as? String) == key }) { dayL[i]["b"] = before }
            }
        } else if kind == "routine_start" {
            // The Routine widget: the routine starts at its first step not done.
            if let r = (s["rt"] as? [[String: Any]])?.first(where: { ($0["k"] as? String) == key }), s["pl"] == nil || s["pl"] is NSNull {
                let st = (r["s"] as? [[String: Any]]) ?? []
                let cur = st.firstIndex { !J($0)["ok"].bool } ?? 0
                s["pl"] = ["src": key, "n": r["n"] ?? "", "i": r["i"] ?? "🔁", "cur": cur, "a": now, "e": 0, "p": 0,
                           "s": st.map { ["n": $0["n"] ?? "", "i": $0["i"] ?? "•", "m": $0["m"] ?? 0, "st": J($0)["ok"].bool ? "done" : ""] as [String: Any] }] as [String: Any]
            }
        } else if kind == "routine_next" || kind == "routine_skip" {
            // Ticks (or skips) the step you're on and starts the next not done; the last one ends the routine.
            advance(done: kind == "routine_next")
        } else if kind == "routine_end" {
            // Stop on the routine's card: the routine and its step's timer end together.
            s["pl"] = NSNull(); timersOff(); s["run"] = NSNull(); endLive(done: false, key: "*")
        } else if kind.hasPrefix("floor:") {
            if let i = floor.firstIndex(where: { ($0["k"] as? String) == kind }) { floor[i]["ok"] = 1 }
            let dk = "f:" + String(kind.dropFirst(6))
            if let i = dayL.firstIndex(where: { ($0["k"] as? String) == dk }) { dayL[i]["ok"] = 1 }
        } else if let i = btn.firstIndex(where: { ($0["k"] as? String) == kind && ($0["ty"] as? String) == "c" }) {
            let step = J(btn[i])["step"].num ?? 1
            // Water: a glass, or the amount sent (+500 on the Water widget).
            let by = kind == "water" ? (val > 1 ? val : step) : J(btn[i])["u"].str == "min" ? step : 1
            btn[i]["cnt"] = (J(btn[i])["cnt"].num ?? 0) + by
            btn[i]["la"] = now
            if kind == "water", var f = s["fuel"] as? [String: Any] { f["w"] = (J(f)["w"].num ?? 0) + by; s["fuel"] = f }
        } else if kind == "mood" || kind.hasPrefix("mood:") {
            let v = kind.hasPrefix("mood:") ? (Int(kind.dropFirst(5)) ?? Int(val)) : Int(val)
            s["mood"] = max(1, min(5, v))
            if var m7 = s["m7"] as? [Any], !m7.isEmpty { m7[m7.count - 1] = max(1, min(5, v)); s["m7"] = m7 }
        } else if kind == "gym_set" {
            // + Set on the Gym widget: one more set of that exercise, the rest countdown starts now.
            var g = (s["gym"] as? [String: Any]) ?? [:]
            var ex = (g["ex"] as? [[String: Any]]) ?? []
            // Siri's set sends "exercise|kg|reps"; the widget sends the exercise alone; "" = the one on now.
            let xid = String(note.split(separator: "|", omittingEmptySubsequences: false).first ?? "")
            let cur = J(g)["cur"].isNil ? -1 : J(g)["cur"].int
            if let i = xid.isEmpty ? (cur >= 0 && cur < ex.count ? cur : nil) : ex.firstIndex(where: { ($0["x"] as? String) == xid }) {
                ex[i]["s"] = J(ex[i])["s"].int + 1; ex[i]["la"] = now; ex[i]["up"] = 0
                g["ex"] = ex; g["sets"] = J(g)["sets"].int + 1
                g["vol"] = J(g)["vol"].int + Int((J(ex[i])["kg"].num ?? 0) * (J(ex[i])["r"].num ?? 0))
                g["cur"] = ex.firstIndex(where: { J($0)["of"].int > 0 ? J($0)["s"].int < J($0)["of"].int : J($0)["s"].int == 0 }) ?? -1
                s["gym"] = g
            }
        } else if kind.hasPrefix("meal:") {
            // One of your foods: its protein & calories go on the Food widget straight away, and nx advances.
            let foods = (s["food"] as? [[String: Any]]) ?? []
            var f = (s["fuel"] as? [String: Any]) ?? [:]
            let match = foods.first { ($0["k"] as? String) == kind }
            let nxMatch = (J(f)["nx"]["k"].str ?? "") == kind ? J(f)["nx"] : nil
            let p = match.flatMap { J($0)["p"].num } ?? nxMatch?["p"].num ?? 0
            let kc = match.flatMap { J($0)["kc"].num } ?? nxMatch?["kc"].num ?? 0
            let newP = (J(f)["p"].num ?? 0) + p
            let pg = J(f)["pg"].num ?? 140
            f["p"] = newP
            f["k"] = (J(f)["k"].num ?? 0) + kc
            f["n"] = J(f)["n"].int + 1; f["la"] = now
            if nxMatch != nil {
                if newP >= pg - 10 {
                    f["nx"] = NSNull()
                    f["nxs"] = []
                } else if var nxs = f["nxs"] as? [[String: Any]], !nxs.isEmpty {
                    f["nx"] = nxs.removeFirst()
                    f["nxs"] = nxs
                } else if let alt = foods.first(where: { ($0["k"] as? String) != kind && (J($0)["p"].num ?? 0) > 0 }) {
                    f["nx"] = ["k": alt["k"] ?? "", "n": alt["n"] ?? "", "p": J(alt)["p"].num ?? 0, "kc": J(alt)["kc"].num ?? 0, "w": ""]
                } else {
                    f["nx"] = NSNull()
                }
            }
            s["fuel"] = f
        } else if kind == "shutdown" {
            var sh = (s["shut"] as? [String: Any]) ?? [:]
            sh["done"] = 1
            s["shut"] = sh
            timersOff(); s["run"] = NSNull(); s["pl"] = NSNull(); endLive(done: false, key: "*")
        }
        // The Timeline widget's rows follow: ticked, or the one now running.
        if var tl = s["tl"] as? [[String: Any]] {
            if kind == "task_done", let i = tl.firstIndex(where: { ($0["k"] as? String) == key }) { tl[i]["ok"] = 1; tl[i]["run"] = 0 }
            if kind == "task" { for i in tl.indices { let on = (tl[i]["k"] as? String) == key; tl[i]["run"] = on ? 1 : 0; tl[i]["ra"] = on ? now : 0 } }
            if kind == "task_cancel" { for i in tl.indices { tl[i]["run"] = 0 } }
            if kind == "task_undo", let i = tl.firstIndex(where: { ($0["k"] as? String) == key }) { tl[i]["ok"] = 0 }
            if kind.hasPrefix("floor:"), let i = tl.firstIndex(where: { ($0["k"] as? String) == "f:" + String(kind.dropFirst(6)) }) { tl[i]["ok"] = 1 }
            s["tl"] = tl
        }
        s["btn"] = btn; s["todo"] = todo; s["floor"] = floor; s["day"] = dayL
        Store.setSnap("dp", s)
    }
}

enum PG {
    static let kinds: [(String, String, String)] = [("qbank", "Q-bank", "checklist"), ("anki", "Anki", "rectangle.stack"), ("pyq", "PYQs", "doc.text"), ("notes", "Notes", "book")]
    static func kindName(_ k: String) -> String { kinds.first { $0.0 == k }?.1 ?? (k == "other" ? "Study" : "Focus") }
}

extension Date {
    init(ms: Double) { self.init(timeIntervalSince1970: ms / 1000) }
}

/// "yyyy-MM-dd" in the phone's time zone: DayPulse's day key (the app and the widgets both use it).
extension DateFormatter {
    static let dmDay: DateFormatter = { let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f }()
}
