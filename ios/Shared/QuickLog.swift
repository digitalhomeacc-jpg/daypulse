// One button you choose, for Control Center, the Lock Screen's bottom buttons, the Action button
// and Shortcuts. The list is what DayPulse's widget shows (stealth names; the private habit is never
// in it), plus the Floor and the shutdown. It replaces the "DP ..." button Shortcuts.
import AppIntents
import Foundation

struct LogButton: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Button"
    static var defaultQuery = LogButtonQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }

    /// An SF Symbol for the kind (Controls can't show the emoji the widgets use).
    var symbol: String { LogButton.symbol(id) }
    static func symbol(_ k: String) -> String {
        if k == "water" { return "drop.fill" }
        if k.hasPrefix("urge_resisted") { return "checkmark.shield.fill" }
        if k == "shutdown" { return "moon.zzz.fill" }
        if k.hasPrefix("floor:") { return "checkmark.circle" }
        if k.hasPrefix("meal:") { return "fork.knife" }
        if k == "toggle:study" { return "book.fill" }
        if k == "toggle:gym" { return "dumbbell.fill" }
        if k == "toggle:duty" { return "cross.case.fill" }
        if k.hasPrefix("toggle:") { return "timer" }
        return "plus.circle.fill"
    }

    /// Everything that can be a button, from DayPulse's last snapshot.
    static func all() -> [LogButton] {
        let s = Store.snap("dp")
        var out: [LogButton] = []
        for b in s["btn"].arr {
            guard let k = b["k"].str, !k.isEmpty else { continue }
            let n = b["n"].str ?? k
            out.append(LogButton(id: k, name: b["ty"].str == "t" ? "\(n) timer" : k == "water" ? "Water \(b["step"].int) ml" : b["l"].str ?? n))
        }
        for f in s["floor"].arr {
            guard let k = f["k"].str else { continue }
            out.append(LogButton(id: k, name: "Floor: \(f["n"].str ?? k)"))
        }
        // Your foods (one tap logs the meal).
        for f in s["food"].arr {
            guard let k = f["k"].str else { continue }
            out.append(LogButton(id: k, name: "Food: \(f["n"].str ?? k)"))
        }
        out.append(LogButton(id: "shutdown", name: "Shutdown"))
        return out
    }
}

struct LogButtonQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [LogButton] {
        let all = LogButton.all()
        return identifiers.map { id in all.first { $0.id == id } ?? LogButton(id: id, name: id) }
    }
    func suggestedEntities() async throws -> [LogButton] { LogButton.all() }
}
