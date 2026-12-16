// Reminders that ring like a Clock alarm: through silent mode and Focus, full screen on the Lock
// Screen, with Stop. iOS 26's AlarmKit; earlier iOS keeps the ordinary notification only.
// This replaces the DP Alarms Shortcut. The notification is still sent too, for its button.
import Foundation
import CryptoKit
#if canImport(AlarmKit)
import AlarmKit
import AppIntents
import SwiftUI
#endif

enum Ring {
    struct Want { let id: String; let ms: Double; let title: String }

    static var available: Bool {
        if #available(iOS 26.0, *) { return canRing }
        return false
    }

    /// "On", "Not allowed yet", "Turned off in the iPhone's Settings" or why it can't.
    static var stateText: String {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            switch AlarmManager.shared.authorizationState {
            case .authorized: return "Allowed"
            case .denied: return "Turned off in the iPhone's Settings → DoctorMe → Alarms"
            default: return "Not allowed yet"
            }
        }
        #endif
        return "Needs iOS 26"
    }

    static func ask() async {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { _ = try? await AlarmManager.shared.requestAuthorization() }
        #endif
    }

    /// Keeps exactly these alarms set (the next ones only); an empty list cancels them all.
    static func sync(_ want: [Want]) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { Task { await setAlarms(want) } }
        #endif
    }

    /// The same reminder always gets the same alarm id, so it's set once.
    static func uuid(_ s: String) -> UUID {
        let d = Array(Insecure.MD5.hash(data: Data(s.utf8)))
        return UUID(uuid: (d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11], d[12], d[13], d[14], d[15]))
    }
}

#if canImport(AlarmKit)
@available(iOS 26.0, *)
struct RingMeta: AlarmMetadata {}

@available(iOS 26.0, *)
extension Ring {
    static var canRing: Bool { true }

    static func setAlarms(_ want: [Want]) async {
        let m = AlarmManager.shared
        if m.authorizationState == .notDetermined && !want.isEmpty { _ = try? await m.requestAuthorization() }
        let have = (try? m.alarms) ?? []
        guard m.authorizationState == .authorized || !have.isEmpty else { return }
        var byID: [UUID: Want] = [:]
        for w in want.prefix(20) { byID[uuid(w.id)] = w }
        for a in have where byID[a.id] == nil { try? m.cancel(id: a.id) }
        guard m.authorizationState == .authorized else { return }
        let haveIDs = Set(have.map(\.id))
        for (id, w) in byID where !haveIDs.contains(id) {
            // The wake alarm has I'm up beside Stop: Sleep ends, the wake is logged, the morning starts.
            let isWake = w.id.hasPrefix("wake")
            let alert = isWake
                ? AlarmPresentation.Alert(title: "\(w.title)", stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"),
                                          secondaryButton: AlarmButton(text: "I'm up", textColor: .black, systemImageName: "sun.max.fill"), secondaryButtonBehavior: .custom)
                : AlarmPresentation.Alert(title: "\(w.title)", stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"))
            let attrs = AlarmAttributes<RingMeta>(presentation: AlarmPresentation(alert: alert), metadata: RingMeta(), tintColor: .orange)
            let cfg = AlarmManager.AlarmConfiguration<RingMeta>(countdownDuration: nil, schedule: .fixed(Date(ms: w.ms)), attributes: attrs,
                                                                stopIntent: nil, secondaryIntent: isWake ? (TapIntent(app: "dp", kind: "im_up") as any LiveActivityIntent) : nil, sound: .default)
            _ = try? await m.schedule(id: id, configuration: cfg)
        }
    }
}
#else
extension Ring { static var canRing: Bool { false } }
#endif
