// What the app and the widgets share: the last snapshot each web app sent (what the widgets show)
// and the taps made on a widget that the web app hasn't taken in yet. Both live in the App Group,
// whose name is read from this build's own provisioning profile (a signing tool may rename it).
import Foundation
import WidgetKit

enum DM {
    static let host = "digitalhomeacc-jpg.github.io"
    static let dpURL = URL(string: "https://digitalhomeacc-jpg.github.io/daypulse/")!
    static let pgURL = URL(string: "https://digitalhomeacc-jpg.github.io/neetpg-2027/")!
    static let fallbackGroup = "group.io.github.digitalhomeacc.doctorme"

    static let groupID: String = provisionedGroups().first ?? fallbackGroup

    static func provisionedGroups() -> [String] {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let s = data.range(of: Data("<?xml".utf8)),
              let e = data.range(of: Data("</plist>".utf8), in: s.lowerBound..<data.endIndex) else { return [] }
        let xml = data.subdata(in: s.lowerBound..<e.upperBound)
        guard let pl = try? PropertyListSerialization.propertyList(from: xml, format: nil) as? [String: Any],
              let ent = pl["Entitlements"] as? [String: Any],
              let groups = ent["com.apple.security.application-groups"] as? [String] else { return [] }
        return groups.filter { !$0.contains("*") }
    }

    static var defaults: UserDefaults { UserDefaults(suiteName: groupID) ?? .standard }
    /// False when the build was signed without the App Group: the widgets can't see the app's data then.
    static var groupWorks: Bool { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID) != nil }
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

enum Store {
    private static let lock = NSLock()

    static func snapObject(_ app: String) -> [String: Any] {
        guard let d = DM.defaults.data(forKey: "snap.\(app)"),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }
    static func snap(_ app: String) -> J { J(snapObject(app)) }
    static func setSnap(_ app: String, _ obj: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(obj), let d = try? JSONSerialization.data(withJSONObject: obj) else { return }
        DM.defaults.set(d, forKey: "snap.\(app)")
    }

    static func taps() -> [[String: Any]] {
        guard let d = DM.defaults.data(forKey: "taps"),
              let a = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
        return a
    }
    private static func setTaps(_ a: [[String: Any]]) {
        if let d = try? JSONSerialization.data(withJSONObject: Array(a.suffix(500))) { DM.defaults.set(d, forKey: "taps") }
    }
    @discardableResult
    static func addTap(app: String, kind: String, val: Double, note: String) -> String {
        lock.lock(); defer { lock.unlock() }
        let id = UUID().uuidString.lowercased()
        var a = taps()
        a.append(["id": id, "app": app, "kind": kind, "val": val, "note": note, "at": Date().timeIntervalSince1970 * 1000])
        setTaps(a)
        return id
    }
    static func ack(_ ids: [String]) {
        lock.lock(); defer { lock.unlock() }
        let s = Set(ids)
        setTaps(taps().filter { !s.contains(($0["id"] as? String) ?? "") })
    }
}

/// A widget tap shows at once: the snapshot is changed the way the app will change it, until the
/// app sends its own.
enum Optimistic {
    static func apply(app: String, kind: String, val: Double, note: String) {
        let now = Date().timeIntervalSince1970 * 1000
        if app == "pg" {
            var s = Store.snapObject("pg")
            var f = s["focus"] as? [String: Any]
            let parts = kind.split(separator: ":", maxSplits: 1).map(String.init)
            if parts.first == "focus", f == nil {
                let k = parts.count > 1 ? parts[1] : "qbank"
                f = ["kind": k, "n": PG.kindName(k), "run": 1, "a": now, "el": 0]
            } else if kind == "focus-toggle", var x = f {
                if J(x)["run"].bool { x["el"] = max(0, (now - (J(x)["a"].num ?? now)) / 1000); x["run"] = 0; x["a"] = 0 }
                else { x["a"] = now - (J(x)["el"].num ?? 0) * 1000; x["run"] = 1 }
                f = x
            }
            s["focus"] = f ?? NSNull()
            Store.setSnap("pg", s)
            return
        }
        var s = Store.snapObject("dp")
        var btn = (s["btn"] as? [[String: Any]]) ?? []
        var todo = (s["todo"] as? [[String: Any]]) ?? []
        var floor = (s["floor"] as? [[String: Any]]) ?? []
        let run = s["run"] as? [String: Any]
        func timersOff() { for i in btn.indices where (btn[i]["ty"] as? String) == "t" { btn[i]["on"] = 0 } }
        let key = note.split(separator: "@").first.map(String.init) ?? ""
        if kind.hasPrefix("toggle:") {
            if let i = btn.firstIndex(where: { ($0["k"] as? String) == kind }) {
                let wasOn = J(btn[i])["on"].bool
                timersOff()
                if wasOn { s["run"] = NSNull() }
                else {
                    btn[i]["on"] = 1; btn[i]["a"] = now
                    s["run"] = ["i": btn[i]["i"] ?? "⏱", "n": btn[i]["n"] ?? "Timer", "c": btn[i]["c"] ?? "#4cc9c0", "a": now, "task": 0]
                }
            }
        } else if kind == "stop" || kind == "task_stop" {
            timersOff(); s["run"] = NSNull()
        } else if kind == "task_done" {
            let k = key == "*" ? (run?["k"] as? String ?? "") : key
            if let i = todo.firstIndex(where: { ($0["k"] as? String) == k }) { todo[i]["ok"] = 1 }
            if key == "*" || (run?["k"] as? String) == k { timersOff(); s["run"] = NSNull() }
        } else if kind == "task" {
            if let t = todo.first(where: { ($0["k"] as? String) == key }) {
                timersOff()
                s["run"] = ["i": t["i"] ?? "⏱", "n": t["n"] ?? "Task", "c": "#4cc9c0", "a": now, "task": 1, "k": key, "e": t["e"] ?? NSNull()]
            }
        } else if kind.hasPrefix("floor:") {
            if let i = floor.firstIndex(where: { ($0["k"] as? String) == kind }) { floor[i]["ok"] = 1 }
        } else if let i = btn.firstIndex(where: { ($0["k"] as? String) == kind && ($0["ty"] as? String) == "c" }) {
            let step = J(btn[i])["step"].num ?? 1
            let by = kind == "water" || J(btn[i])["u"].str == "min" ? step : 1
            btn[i]["cnt"] = (J(btn[i])["cnt"].num ?? 0) + by
        }
        s["btn"] = btn; s["todo"] = todo; s["floor"] = floor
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
