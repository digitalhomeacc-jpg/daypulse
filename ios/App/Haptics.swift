// Settings → Haptics: on or off, how strong, and which pattern each of DayPulse's moments plays.
// The patterns themselves are HapticPatterns' (Core Haptics, app only: never in the widgets).
import Foundation

enum Haptics {
    /// The moments the page sends (js/ui.js haptic), with the pattern each plays unless changed.
    static let events: [(key: String, name: String, def: HapticPattern)] = [
        ("log", "Log", .log), ("done", "Done", .done), ("floor", "All done (Floor, bag packed)", .floorComplete), ("undo", "Undo", .undo),
        ("swipeDetent", "Swipe to finish or move", .swipeDetent), ("batFill", "Whole day done", .batFill), ("urgeBreath", "Urge breathing", .urgeBreath),
    ]
    static let strengths: [HapticStrength] = [.subtle, .standard, .strong]
    static var strength: HapticStrength { strengths[min(2, max(0, Prefs.int("hap.strength", 1)))] }

    static func pattern(_ event: String) -> HapticPattern {
        let def = events.first { $0.key == event }?.def ?? HapticPatterns.resolve(named: event) ?? .log
        return HapticPattern(rawValue: Prefs.str("hap.\(event)", def.rawValue)) ?? def
    }
    static func play(_ event: String) {
        guard Prefs.bool("hap.on") else { return }
        HapticPatterns.play(pattern(event), strength: strength)
    }
}
