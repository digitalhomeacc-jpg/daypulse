// Steps from the iPhone's own step counter (Core Motion). It needs no Apple Health, so it works on
// an install signed with a free Apple ID. DayPulse's "8k steps" goal ticks itself from the highest
// count it has: this, the Watch via the Health Shortcut, or PG27's Health.
import Foundation
import CoreMotion

enum Steps {
    private static let ped = CMPedometer()
    private static var busy = false
    private static var last = Date.distantPast

    /// The last 7 days, "yyyy-MM-dd" → steps. At most once every 2 minutes unless forced.
    static func read(force: Bool = false, _ done: @escaping ([String: Int]) -> Void) {
        guard CMPedometer.isStepCountingAvailable(), !busy else { return }
        let st = CMPedometer.authorizationStatus()
        guard st != .denied, st != .restricted else { return }
        guard force || Date().timeIntervalSince(last) > 120 else { return }
        busy = true; last = Date()
        let cal = Calendar.current, start = cal.startOfDay(for: Date())
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        var out: [String: Int] = [:]
        let g = DispatchGroup(), lock = NSLock()
        for i in 0..<7 {
            guard let a = cal.date(byAdding: .day, value: -i, to: start), let end = cal.date(byAdding: .day, value: 1, to: a) else { continue }
            let key = f.string(from: a)
            g.enter()
            ped.queryPedometerData(from: a, to: min(end, Date())) { data, _ in
                if let n = data?.numberOfSteps.intValue { lock.lock(); out[key] = n; lock.unlock() }
                g.leave()
            }
        }
        g.notify(queue: .main) { busy = false; if !out.isEmpty { done(out) } }
    }

    /// The iPhone's motion, last 7 days: [[startMs, endMs, kind]] for walking, running, cycling and
    /// in a vehicle (stretches of the same kind joined across gaps under 3 minutes). DayPulse fills
    /// untimed time with them (a walk, a ride) and never counts time twice.
    private static let act = CMMotionActivityManager()
    private static var lastMotion = Date.distantPast
    static func motion(force: Bool = false, _ done: @escaping ([[Any]]) -> Void) {
        guard CMMotionActivityManager.isActivityAvailable() else { return }
        let st = CMMotionActivityManager.authorizationStatus()
        guard st != .denied, st != .restricted else { return }
        guard force || Date().timeIntervalSince(lastMotion) > 300 else { return }
        lastMotion = Date()
        let from = Calendar.current.date(byAdding: .day, value: -7, to: Date()) ?? Date()
        act.queryActivityStarting(from: from, to: Date(), to: .main) { list, _ in
            guard let list = list, !list.isEmpty else { return }
            func kind(_ a: CMMotionActivity) -> String? {
                if a.confidence == .low { return nil }
                if a.automotive { return "automotive" }
                if a.cycling { return "cycling" }
                if a.running { return "running" }
                if a.walking { return "walking" }
                return nil
            }
            var segs: [(Double, Double, String)] = []
            for (i, a) in list.enumerated() {
                // The newest record is still going (no record after it yet): it counts once it ends.
                guard let k = kind(a), i + 1 < list.count else { continue }
                let s = a.startDate.timeIntervalSince1970 * 1000
                let e = list[i + 1].startDate.timeIntervalSince1970 * 1000
                guard e > s else { continue }
                if let l = segs.last, l.2 == k, s - l.1 < 180_000 { segs[segs.count - 1].1 = max(l.1, e) } else { segs.append((s, e, k)) }
            }
            let out: [[Any]] = segs.filter { $0.1 - $0.0 >= 300_000 }.map { [$0.0 as Any, $0.1 as Any, $0.2 as Any] }
            if !out.isEmpty { done(out) }
        }
    }
}
