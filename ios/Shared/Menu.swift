// Menus inside a widget: tap an option, then pick a sub-option, all on the Home Screen.
// The tree is built from each app's snapshot (stealth names; the private habit is never in it). Which
// branch is open is kept in the shared store (App Group, or the Keychain on a free Apple ID), so the
// app, which runs every tap, and the widget, which draws it, see the same thing. Each tap reloads
// the widget.
import AppIntents
import WidgetKit
import Foundation

struct MenuNode {
    let id: String          // its path: "habits/cigs/cigs:10"
    let title: String
    var sub: String? = nil
    var symbol: String? = nil
    var color: String? = nil
    var kind: String = ""   // what a leaf logs
    var note: String = ""
    var fx: String = ""     // how a Lock Screen card changes at once (PG27 session buttons)
    var children: [MenuNode] = []
}

enum Menu {
    static let kind = "dm.menu"

    // MARK: The tree

    static func root(_ app: String) -> [MenuNode] { app == "pg" ? pgRoot(Store.snap("pg")) : dpRoot(Store.snap("dp")) }

    static func dpRoot(_ s: J) -> [MenuNode] {
        var out: [MenuNode] = []
        let btn = s["btn"].arr
        // Water: one glass, two, three.
        if let w = btn.first(where: { $0["k"].str == "water" }) {
            let g = max(50, w["step"].int)
            out.append(MenuNode(id: "water", title: "Water", sub: "\(w["cnt"].int) ml today", symbol: "drop.fill", color: "#38bdf8",
                                children: [1, 2, 3].map { n in MenuNode(id: "water/\(g * n)", title: "+\(g * n) ml", symbol: "drop.fill", kind: "water:\(g * n)") }))
        }
        // Habits: a price, or minutes, to pick; one with neither logs at once.
        let habits = btn.filter { $0["ty"].str == "c" && !["water", "urge_resisted"].contains($0["k"].str ?? "") }
        if !habits.isEmpty {
            out.append(MenuNode(id: "habits", title: "Habits", sub: "\(habits.count)", symbol: "plus.circle.fill", children: habits.compactMap { b in
                guard let k = b["k"].str else { return nil }
                let id = "habits/\(k)", n = b["n"].str ?? k, cnt = b["cnt"].int, cap = b["cap"].int
                let sub = b["u"].str == "min" ? "\(cnt) min today" : cap > 0 ? "\(cnt) of \(cap) today" : "\(cnt) today"
                var node = MenuNode(id: id, title: n, sub: sub, symbol: LogButton.symbol(k), color: b["c"].str, kind: k)
                if b["u"].str == "min" {
                    let st = max(5, b["step"].int)
                    node.children = [1, 2, 3].map { x in MenuNode(id: "\(id)/\(st * x)", title: "+\(st * x) min", symbol: "hourglass", kind: "\(k):\(st * x)") }
                } else {
                    let pr = b["pr"].arr.compactMap { $0.num }.filter { $0 > 0 }
                    if pr.count > 1 { node.children = pr.prefix(6).map { p in MenuNode(id: "\(id)/\(Int(p))", title: "₹\(Int(p))", symbol: "indianrupeesign.circle", kind: "\(k):\(Int(p))") } }
                }
                return node
            }))
        }
        // Timers: start one, or stop the one running.
        let timers = btn.filter { $0["ty"].str == "t" }
        if !timers.isEmpty {
            let on = timers.first { $0["on"].bool }
            out.append(MenuNode(id: "timers", title: "Timers", sub: on.map { "\($0["n"].str ?? "") running" } ?? "Start one", symbol: "timer",
                                children: timers.prefix(6).compactMap { b in
                guard let k = b["k"].str else { return nil }
                return MenuNode(id: "timers/\(k)", title: b["n"].str ?? k, sub: b["on"].bool ? "Running · tap to stop" : nil, symbol: LogButton.symbol(k), color: b["c"].str, kind: k)
            }))
        }
        // Floor: what's left today.
        let floor = s["floor"].arr.filter { !$0["ok"].bool }
        if !floor.isEmpty {
            out.append(MenuNode(id: "floor", title: "Floor", sub: "\(floor.count) left", symbol: "checklist", children: floor.prefix(6).compactMap { f in
                f["k"].str.map { MenuNode(id: "floor/\($0)", title: f["n"].str ?? $0, symbol: "circle", kind: $0) }
            }))
        }
        // Food: one of your foods.
        let food = s["food"].arr
        if !food.isEmpty {
            out.append(MenuNode(id: "food", title: "Food", sub: "Log a meal", symbol: "fork.knife", color: "#f97316", children: food.prefix(6).compactMap { f in
                f["k"].str.map { MenuNode(id: "food/\($0)", title: f["n"].str ?? "Meal", sub: f["p"].int > 0 ? "\(f["p"].int) g protein" : nil, symbol: "fork.knife", kind: $0) }
            }))
        }
        // An urge: ridden out, or gum instead.
        var urge = [MenuNode(id: "urge/beat", title: "Urge beaten", symbol: "checkmark.shield.fill", kind: "urge_resisted")]
        if s["gum"].bool { urge.append(MenuNode(id: "urge/gum", title: "Gum instead", symbol: "pills.fill", kind: "urge_resisted:nrt")) }
        out.append(MenuNode(id: "urge", title: "Urge", sub: "\(btn.first { $0["k"].str == "urge_resisted" }?["cnt"].int ?? 0) beaten today", symbol: "checkmark.shield.fill", color: "#22c55e", children: urge))
        return Array(out.prefix(6))
    }

    static func pgRoot(_ s: J) -> [MenuNode] {
        var out: [MenuNode] = []
        let f = s["focus"]
        if !f.isNil {
            // The session going: the same buttons as on its Lock Screen card.
            let live = s["live"].arr.first { $0["id"].str == "pg" }
            let run = f["run"].bool
            var kids: [MenuNode] = live?["b"].arr.compactMap { b in
                guard let k = b["k"].str else { return nil }
                let pause = b["fx"].str == "pause"
                return MenuNode(id: "session/\(k)", title: pause ? (run ? "Pause" : "Resume") : (b["l"].str ?? k),
                                symbol: pause ? (run ? "pause.fill" : "play.fill") : b["s"].str, kind: k, note: b["n"].str ?? "", fx: b["fx"].str ?? "")
            } ?? []
            if kids.isEmpty {
                kids = [MenuNode(id: "session/focus-toggle", title: run ? "Pause" : "Resume", symbol: run ? "pause.fill" : "play.fill", kind: "focus-toggle", fx: "pause"),
                        MenuNode(id: "session/focus-finish", title: "Finish", symbol: "checkmark", kind: "focus-finish", fx: "end")]
            }
            out.append(MenuNode(id: "session", title: f["n"].str ?? PG.kindName(f["kind"].str ?? ""), sub: run ? "Focusing" : "Paused", symbol: "timer", color: "#818cf8", children: kids))
        } else {
            out.append(MenuNode(id: "start", title: "Start a session", sub: "Q-bank, Anki, PYQs, Notes", symbol: "play.fill", color: "#818cf8",
                                children: PG.kinds.map { k in MenuNode(id: "start/\(k.0)", title: k.1, symbol: k.2, kind: "focus:\(k.0)") }))
        }
        return out
    }

    static func node(_ id: String, in root: [MenuNode]) -> MenuNode? {
        var nodes = root, found: MenuNode?
        let parts = id.split(separator: "/").map(String.init)
        for i in parts.indices {
            let want = parts[0...i].joined(separator: "/")
            guard let n = nodes.first(where: { $0.id == want }) else { return nil }
            found = n; nodes = n.children
        }
        return found
    }

    // MARK: What's open (shared with the widget)

    struct State: Codable { var open = ""; var notice = ""; var at = 0.0 }

    static func state(_ app: String) -> State {
        Box.data("menu.\(app)").flatMap { try? JSONDecoder().decode(State.self, from: $0) } ?? State()
    }
    static func save(_ app: String, _ st: State) {
        if let d = try? JSONEncoder().encode(st) { Box.set("menu.\(app)", d) }
    }
    /// "Logged" stays up for a few minutes after a pick.
    static func notice(_ st: State) -> String? {
        st.notice.isEmpty || Date().timeIntervalSince1970 - st.at > 300 ? nil : st.notice
    }
    static func parent(_ id: String) -> String {
        guard let i = id.lastIndex(of: "/") else { return "" }
        return String(id[..<i])
    }
}

/// A tap in a widget menu: open a branch, go back, close it, or log a pick. It runs in the app
/// (like every widget tap), keeps where the menu is, and reloads the widget.
struct MenuIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Widget menu"
    static var isDiscoverable: Bool = false

    @Parameter(title: "App") var app: String
    @Parameter(title: "Do") var act: String       // open, back, done, log
    @Parameter(title: "Node") var node: String
    @Parameter(title: "Kind") var kind: String
    @Parameter(title: "Note") var note: String
    @Parameter(title: "Change") var fx: String
    @Parameter(title: "Label") var label: String

    init() {}
    init(app: String, act: String, node: String, kind: String = "", note: String = "", fx: String = "", label: String = "") {
        self.app = app; self.act = act; self.node = node; self.kind = kind; self.note = note; self.fx = fx; self.label = label
    }

    func perform() async throws -> some IntentResult {
        var st = Menu.state(app)
        switch act {
        case "open": st.open = node
        case "back": st.open = Menu.parent(node)
        case "log":
            st.open = ""
            st.notice = label.isEmpty ? "Logged" : "\(label) ✓"
            st.at = Date().timeIntervalSince1970
        default: st.open = ""; st.notice = ""
        }
        Menu.save(app, st)
        if act == "log", !kind.isEmpty {
            // A PG27 session button changes its Lock Screen card at once, as it does there.
            await recordTap(app: app, kind: kind, val: 1, note: note, fx: fx.isEmpty ? "" : "\(app)|\(fx)")
        } else {
            WidgetCenter.shared.reloadTimelines(ofKind: Menu.kind)
        }
        return .result()
    }
}
