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
}
