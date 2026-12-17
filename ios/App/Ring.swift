// Reminders that ring like a Clock alarm: through silent mode and Focus, full screen on the Lock
// Screen, with Stop. iOS 26's AlarmKit; earlier iOS keeps the ordinary notification only.
// This replaces the DP Alarms Shortcut. The notification is still sent too, for its button.
//
// Zero-miss rules:
// - Every sync goes through one actor (RingCoordinator), so two syncs never interleave and cancel
//   each other's freshly set alarms; rapid calls collapse to the latest list.
// - An alarm's id carries its minute, so a moved reminder or wake time always replaces the old one.
// - syncAndVerify reads AlarmKit back after scheduling: Alarms only silences a notification for a
//   reminder AlarmKit really holds. Anything that failed keeps its sound as the failsafe.
// - Snoozes and alarms that are ringing right now are never cancelled by a regular sync.
import Foundation
import CryptoKit
#if canImport(AlarmKit)
import AlarmKit
import AppIntents
import SwiftUI
#endif

enum Ring {
    struct Want {
        let id: String; let ms: Double; let title: String
        /// The AlarmKit id: the reminder's id plus the minute it rings, so a moved one is a new alarm.
        var ringUUID: UUID { Ring.uuid("\(id)|@\(Int(ms / 60_000))") }
    }

    /// AlarmKit holds at most this many alarms per app.
    static let cap = 20

    static var available: Bool {
        if #available(iOS 26.0, *) { return canRing }
        return false
    }

    /// Whether AlarmKit may ring right now (iOS 26 and allowed).
    static var isAuthorized: Bool {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { return AlarmManager.shared.authorizationState == .authorized }
        #endif
        return false
    }

    /// The last error AlarmKit gave while setting an alarm (nil once a sync sets everything).
    static private(set) var lastError: String? {
        get { box.get() }
        set { box.set(newValue) }
    }
    private static let box = RingLocked<String?>(nil)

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

    /// Keeps exactly these alarms set (the next ones only); an empty list cancels them all
    /// (snoozes and a ringing alarm excepted). Fire-and-forget; see syncAndVerify.
    static func sync(_ want: [Want]) {
        Task { _ = await syncAndVerify(want) }
    }

    /// Sets these alarms (serialized with every other sync) and returns the ids (`Want.id`) that
    /// AlarmKit really holds afterwards. Empty when AlarmKit is unavailable, not allowed, or failed.
    static func syncAndVerify(_ want: [Want]) async -> Set<String> {
        await RingCoordinator.shared.submit(want)
    }

    /// A one-shot alarm for a snoozed reminder. True only when AlarmKit holds it afterwards.
    static func scheduleSnooze(id: String, fireAt: Date, title: String, isWake: Bool) async -> Bool {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { return await setSnooze(id: id, fireAt: fireAt, title: title, isWake: isWake) }
        #endif
        return false
    }

    /// What AlarmKit holds right now: the ground truth for the Settings inspector.
    static func liveSnapshot() async -> [(uuid: UUID, fireAt: Date?, isSnooze: Bool)] {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { return live() }
        #endif
        return []
    }

    /// Cancels one alarm (the inspector's swipe).
    static func cancelOne(uuid: UUID) async {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { try? AlarmManager.shared.cancel(id: uuid) }
        #endif
        Snoozes.remove(uuid)
    }

    /// A snooze alarm's title (for the inspector), if this app set it.
    static func snoozeTitle(_ uuid: UUID) -> String? { Snoozes.all()[uuid]?.title }

    /// How many snooze alarms are still ahead (they keep their AlarmKit slots).
    static var activeSnoozeCount: Int {
        let now = Date().timeIntervalSince1970
        return Snoozes.all().values.filter { $0.at > now }.count
    }

    /// The same reminder always gets the same alarm id, so it's set once.
    static func uuid(_ s: String) -> UUID {
        let d = Array(Insecure.MD5.hash(data: Data(s.utf8)))
        return UUID(uuid: (d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11], d[12], d[13], d[14], d[15]))
    }

    /// Runs one sync for the coordinator.
    fileprivate static func apply(_ want: [Want]) async -> Set<String> {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { return await setAlarms(want) }
        #endif
        return []
    }

    /// Snooze alarms this app set (AlarmKit ids are hashes, so they're remembered here): kept
    /// through regular syncs until their time has passed.
    enum Snoozes {
        struct S { let title: String; let at: Double; let wake: Bool }
        private static let key = "ring.snz"
        private static let lock = NSLock()

        static func all() -> [UUID: S] {
            lock.lock(); defer { lock.unlock() }
            return read()
        }
        static func add(_ u: UUID, _ s: S) {
            lock.lock(); defer { lock.unlock() }
            var d = read(); d[u] = s; write(d)
        }
        static func remove(_ u: UUID) {
            lock.lock(); defer { lock.unlock() }
            var d = read(); d[u] = nil; write(d)
        }
        /// Forgets the ones AlarmKit no longer holds.
        static func keepOnly(_ live: Set<UUID>) {
            lock.lock(); defer { lock.unlock() }
            write(read().filter { live.contains($0.key) })
        }
        private static func read() -> [UUID: S] {
            let raw = UserDefaults.standard.dictionary(forKey: key) as? [String: [String: Any]] ?? [:]
            var out: [UUID: S] = [:]
            for (k, v) in raw {
                guard let u = UUID(uuidString: k), let at = v["at"] as? Double else { continue }
                out[u] = S(title: v["t"] as? String ?? "Snoozed", at: at, wake: v["w"] as? Bool ?? false)
            }
            return out
        }
        private static func write(_ d: [UUID: S]) {
            var raw: [String: [String: Any]] = [:]
            for (u, s) in d { raw[u.uuidString] = ["t": s.title, "at": s.at, "w": s.wake] }
            UserDefaults.standard.set(raw, forKey: key)
        }
    }
}

/// A value behind a lock (Ring.lastError is written by the coordinator and read by Settings;
/// Alarms' sync generation).
final class RingLocked<T>: @unchecked Sendable {
    private let lock = NSLock()
    private var value: T
    init(_ v: T) { value = v }
    func get() -> T { lock.lock(); defer { lock.unlock() }; return value }
    func set(_ v: T) { lock.lock(); defer { lock.unlock() }; value = v }
    @discardableResult func mutate(_ f: (inout T) -> Void) -> T { lock.lock(); defer { lock.unlock() }; f(&value); return value }
}

/// One sync at a time. Each call queues behind the one before it; a queued call that a newer one
/// has replaced is skipped (coalesced), and its caller gets the verified ids of the newest sync.
private actor RingCoordinator {
    static let shared = RingCoordinator()
    private var gen = 0
    private var tail: Task<Set<String>, Never>?

    func submit(_ want: [Ring.Want]) async -> Set<String> {
        gen += 1
        let mine = gen, prev = tail
        let t = Task { await self.run(mine, want, after: prev) }
        tail = t
        var seen = mine
        var r = await t.value
        // Replaced while waiting: the newest sync covers this call too.
        while seen != gen, let last = tail {
            seen = gen
            r = await last.value
        }
        return r
    }

    private func run(_ g: Int, _ want: [Ring.Want], after prev: Task<Set<String>, Never>?) async -> Set<String> {
        _ = await prev?.value
        guard g == gen else { return [] }   // a newer list is queued right behind: only it is set
        return await Ring.apply(want)
    }
}

#if canImport(AlarmKit)
@available(iOS 26.0, *)
struct RingMeta: AlarmMetadata {}

@available(iOS 26.0, *)
extension Ring {
    static var canRing: Bool { true }

    /// The date a fixed alarm rings at (relative and countdown-only alarms have none).
    private static func fixedDate(_ s: Alarm.Schedule?) -> Date? {
        guard let s else { return nil }
        if case .fixed(let d) = s { return d }
        return nil
    }

    private static func isAlerting(_ a: Alarm) -> Bool {
        if case .alerting = a.state { return true }
        return false
    }

    private static func config(title: String, at: Date, isWake: Bool) -> AlarmManager.AlarmConfiguration<RingMeta> {
        // The wake alarm has I'm up beside Stop: Sleep ends, the wake is logged, the morning starts.
        let alert = isWake
            ? AlarmPresentation.Alert(title: "\(title)", stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"),
                                      secondaryButton: AlarmButton(text: "I'm up", textColor: .black, systemImageName: "sun.max.fill"), secondaryButtonBehavior: .custom)
            : AlarmPresentation.Alert(title: "\(title)", stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"))
        let attrs = AlarmAttributes<RingMeta>(presentation: AlarmPresentation(alert: alert), metadata: RingMeta(), tintColor: .orange)
        return AlarmManager.AlarmConfiguration<RingMeta>(countdownDuration: nil, schedule: .fixed(at), attributes: attrs,
                                                         stopIntent: nil, secondaryIntent: isWake ? (TapIntent(app: "dp", kind: "im_up") as any LiveActivityIntent) : nil, sound: .default)
    }

    private static func describe(_ e: Error, _ title: String, _ at: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return "\(title) at \(f.string(from: at)): \(e.localizedDescription)"
    }

    static func setAlarms(_ want: [Want]) async -> Set<String> {
        let m = AlarmManager.shared
        if m.authorizationState == .notDetermined && !want.isEmpty { _ = try? await m.requestAuthorization() }
        let have: [Alarm]
        do { have = try m.alarms } catch {
            lastError = "Couldn't read the alarms: \(error.localizedDescription)"
            return []
        }
        guard m.authorizationState == .authorized || !have.isEmpty else { return [] }
        let now = Date()
        let snoozes = Snoozes.all()
        // Snoozes still ahead, and any alarm ringing right now, stay: they hold their slots.
        var keep = Set<UUID>()
        for a in have {
            if isAlerting(a) { keep.insert(a.id); continue }
            if let s = snoozes[a.id] {
                let at = fixedDate(a.schedule) ?? Date(timeIntervalSince1970: s.at)
                if at > now { keep.insert(a.id) }
            }
        }
        var byID: [UUID: Want] = [:]
        // The list comes wake alarms first, so they get the front slots.
        for w in want.prefix(max(0, cap - keep.count)) where byID[w.ringUUID] == nil { byID[w.ringUUID] = w }
        for a in have where byID[a.id] == nil && !keep.contains(a.id) { try? m.cancel(id: a.id) }
        guard m.authorizationState == .authorized else { return [] }
        if !want.isEmpty { lastError = nil }
        let haveIDs = Set(have.map(\.id))
        for (id, w) in byID where !haveIDs.contains(id) {
            let at = Date(ms: w.ms)
            do {
                _ = try await m.schedule(id: id, configuration: config(title: w.title, at: at, isWake: w.id.hasPrefix("wake")))
            } catch {
                lastError = describe(error, w.title, at)
            }
        }
        // Read it back: only what AlarmKit really holds counts as armed.
        let live = Set(((try? m.alarms) ?? []).map(\.id))
        Snoozes.keepOnly(live)
        return Set(byID.filter { live.contains($0.key) }.map(\.value.id))
    }

    static func setSnooze(id: String, fireAt: Date, title: String, isWake: Bool) async -> Bool {
        let m = AlarmManager.shared
        guard m.authorizationState == .authorized else { return false }
        let u = uuid(id)
        // Remembered before it's set, so a sync running meanwhile never takes it for a stale alarm.
        Snoozes.add(u, Snoozes.S(title: title, at: fireAt.timeIntervalSince1970, wake: isWake))
        do {
            _ = try await m.schedule(id: u, configuration: config(title: title, at: fireAt, isWake: isWake))
        } catch {
            lastError = describe(error, title, fireAt)
            Snoozes.remove(u)
            return false
        }
        let ok = ((try? m.alarms) ?? []).contains { $0.id == u }
        if !ok { Snoozes.remove(u) }
        return ok
    }

    static func live() -> [(uuid: UUID, fireAt: Date?, isSnooze: Bool)] {
        let snoozes = Snoozes.all()
        return ((try? AlarmManager.shared.alarms) ?? []).map { a in
            (uuid: a.id, fireAt: fixedDate(a.schedule) ?? snoozes[a.id].map { Date(timeIntervalSince1970: $0.at) }, isSnooze: snoozes[a.id] != nil)
        }
    }
}
#else
extension Ring { static var canRing: Bool { false } }
#endif
