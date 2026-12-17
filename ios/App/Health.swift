// Apple Health: each meal (calories, protein, carbs, fat) and each glass of water logged in DayPulse
// is saved to Health once, switched on in Settings → Apple Health. A log undone in DayPulse comes out
// of Health too. Replaces the DP Food to Health Shortcut. With "Read from Health" on, food and water
// from other apps (Google Health…), steps, sleep and workouts come back in (a HealthKit-signed build;
// a free Apple ID's install gets the same through the Health data Shortcut action).
import Foundation
import HealthKit

enum Health {
    static let store = HKHealthStore()
    static let types: [HKQuantityTypeIdentifier] = [.dietaryEnergyConsumed, .dietaryProtein, .dietaryCarbohydrates, .dietaryFatTotal, .dietaryWater]
    static var shareTypes: Set<HKSampleType> { Set(types.compactMap { HKObjectType.quantityType(forIdentifier: $0) }) }
    static var available: Bool { HKHealthStore.isHealthDataAvailable() }
    /// "on", "off", "denied" or an error (for example when this install was signed without HealthKit).
    static var lastError = ""

    /// Whether this install may use Apple Health at all. Sideloadly with a free Apple ID signs the app
    /// without Health (Apple doesn't give it to free IDs), and every Health call then fails.
    /// nil until checked; checked again on each new build.
    static var allowed: Bool? {
        guard available else { return false }
        if lastError.localizedCaseInsensitiveContains("entitlement") { return false }
        guard let v = Prefs.d.object(forKey: "health.allowed") as? [String] , v.count == 2, v[0] == Build.time else { return nil }
        return v[1] == "1"
    }
    static func check(_ done: @escaping (Bool) -> Void) {
        guard available else { done(false); return }
        store.getRequestStatusForAuthorization(toShare: shareTypes, read: []) { _, err in
            let ok = !(err.map { "\($0.localizedDescription) \($0)".localizedCaseInsensitiveContains("entitlement") } ?? false)
            DispatchQueue.main.async {
                Prefs.d.set([Build.time, ok ? "1" : "0"], forKey: "health.allowed")
                if !ok {
                    // Nothing can be saved on this install: switch the two off so nothing tries.
                    Prefs.d.set(false, forKey: "health.food"); Prefs.d.set(false, forKey: "health.water")
                }
                done(ok)
            }
        }
    }

    static func ask(_ done: @escaping (Bool) -> Void) {
        guard available else { lastError = "Health isn't available on this device"; done(false); return }
        store.requestAuthorization(toShare: shareTypes, read: []) { ok, err in
            lastError = err.map { $0.localizedDescription } ?? ""
            DispatchQueue.main.async {
                if lastError.localizedCaseInsensitiveContains("entitlement") {
                    // Signed without Health (a free Apple ID): remember it and switch both off.
                    Prefs.d.set([Build.time, "0"], forKey: "health.allowed")
                    Prefs.d.set(false, forKey: "health.food"); Prefs.d.set(false, forKey: "health.water")
                }
                done(ok && err == nil)
            }
        }
    }
    static func status() -> String {
        guard available else { return "not available" }
        // On when either kind it saves is allowed (meals or water).
        let ts = [HKQuantityTypeIdentifier.dietaryEnergyConsumed, .dietaryWater].compactMap { HKObjectType.quantityType(forIdentifier: $0) }
        guard !ts.isEmpty else { return "not available" }
        let st = ts.contains { store.authorizationStatus(for: $0) == .sharingAuthorized } ? HKAuthorizationStatus.sharingAuthorized
            : ts.contains { store.authorizationStatus(for: $0) == .sharingDenied } ? .sharingDenied : .notDetermined
        switch st {
        case .sharingAuthorized: return "on"
        case .sharingDenied: return "denied"
        default: return lastError.isEmpty ? "not asked yet" : lastError
        }
    }

    /// Writes what DayPulse logged that Health doesn't have yet. Each sample carries the log's id
    /// (a sync identifier), so nothing is written twice; a log removed in DayPulse is removed here.
    /// Told which DayPulse meals were just saved (so its Send to Health Shortcut skips them).
    static var onSaved: (([String]) -> Void)?
    private static var saving = false
    static func sync() {
        guard available, allowed != false, !saving, Prefs.bool("health.food", false) || Prefs.bool("health.water", false) else { return }
        let h = Store.snap("dp")["health"]
        guard !h.isNil else { return }
        var want: [String: [HKQuantitySample]] = [:], dayOf: [String: String] = [:]
        var ver: [String: Int] = [:]
        func q(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ v: Double, _ at: Date, _ key: String, _ name: String, _ sv: Int = 1) -> HKQuantitySample? {
            guard v > 0, let t = HKObjectType.quantityType(forIdentifier: id), store.authorizationStatus(for: t) == .sharingAuthorized else { return nil }
            // A higher sync version replaces the sample Health already has with this id (a corrected meal).
            var md: [String: Any] = [HKMetadataKeySyncIdentifier: key, HKMetadataKeySyncVersion: NSNumber(value: sv)]
            if !name.isEmpty { md[HKMetadataKeyFoodType] = name }
            return HKQuantitySample(type: t, quantity: HKQuantity(unit: unit, doubleValue: v), start: at, end: at, metadata: md)
        }
        if Prefs.bool("health.food", false) {
            for m in h["meals"].arr {
                guard let id = m["id"].str, let ms = m["at"].num else { continue }
                // v: the meal's numbers as one value; a change means it was corrected. The sync version is the
                // time of saving, so the corrected one always replaces the one Health has.
                let at = Date(ms: ms), n = m["n"].str ?? "", sv = Int(Date().timeIntervalSince1970)
                dayOf["m.\(id)"] = m["d"].str
                ver["m.\(id)"] = max(1, m["v"].int)
                want["m.\(id)"] = [q(.dietaryEnergyConsumed, .kilocalorie(), m["kcal"].num ?? 0, at, "dm.m.\(id).k", n, sv),
                                   q(.dietaryProtein, .gram(), m["p"].num ?? 0, at, "dm.m.\(id).p", n, sv),
                                   q(.dietaryCarbohydrates, .gram(), m["cb"].num ?? 0, at, "dm.m.\(id).c", n, sv),
                                   q(.dietaryFatTotal, .gram(), m["ft"].num ?? 0, at, "dm.m.\(id).f", n, sv)].compactMap { $0 }
            }
        }
        if Prefs.bool("health.water", false) {
            for w in h["water"].arr {
                guard let id = w["id"].str, let ms = w["at"].num else { continue }
                dayOf["w.\(id)"] = w["d"].str
                want["w.\(id)"] = [q(.dietaryWater, .literUnit(with: .milli), w["ml"].num ?? 0, Date(ms: ms), "dm.w.\(id)", "")].compactMap { $0 }
            }
        }
        // Logs from the days the snapshot covers that are gone (undone) come out of Health too.
        let days = Set(h["days"].arr.compactMap { $0.str })
        var written = (Prefs.d.dictionary(forKey: "health.written") as? [String: String]) ?? [:]
        // Saved as "<day>" (older) or "<day>|<version>": the day decides what can come out, the version what's out of date.
        func wDay(_ v: String) -> String { String(v.split(separator: "|").first ?? "") }
        func wVer(_ v: String) -> Int { v.split(separator: "|").count > 1 ? Int(v.split(separator: "|")[1]) ?? 1 : 1 }
        // Only for the kinds still switched on: switching one off leaves what was saved in Health.
        let food = Prefs.bool("health.food", false), drink = Prefs.bool("health.water", false)
        let gone = written.filter { days.contains(wDay($0.value)) && want[$0.key] == nil && ($0.key.hasPrefix("m.") ? food : drink) }.map(\.key)
        if !gone.isEmpty {
            let keys = gone.flatMap { k -> [String] in k.hasPrefix("m.") ? ["k", "p", "c", "f"].map { "dm.\(k).\($0)" } : ["dm.\(k)"] }
            // Marked removed only once Health has really removed them (a failure is tried again next time).
            let tl = types.compactMap { HKObjectType.quantityType(forIdentifier: $0) }
            let g = DispatchGroup(); var ok = true; let okLock = NSLock()
            for t in tl {
                g.enter()
                store.deleteObjects(of: t, predicate: HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: keys)) { done, _, _ in
                    okLock.lock(); if !done { ok = false }; okLock.unlock(); g.leave()
                }
            }
            g.notify(queue: .main) {
                guard ok else { return }
                var w = (Prefs.d.dictionary(forKey: "health.written") as? [String: String]) ?? [:]
                for k in gone { w[k] = nil }
                Prefs.d.set(w, forKey: "health.written")
            }
        }
        let new = want.filter { !$0.value.isEmpty && (written[$0.key] == nil || (ver[$0.key] ?? 1) != wVer(written[$0.key] ?? "")) }
        let samples = new.values.flatMap { $0 }
        guard !samples.isEmpty else { Prefs.d.set(written, forKey: "health.written"); return }
        // One save at a time (snapshots come quickly); the next snapshot picks up anything left.
        Prefs.d.set(written, forKey: "health.written")
        saving = true
        store.save(samples) { ok, err in
            DispatchQueue.main.async {
                saving = false
                lastError = err.map { $0.localizedDescription } ?? ""
                guard ok else { return }
                // Kept by DayPulse's own day (it can end after midnight), so only that day's list can take one out.
                var w = (Prefs.d.dictionary(forKey: "health.written") as? [String: String]) ?? [:]
                for k in new.keys { w[k] = (dayOf[k] ?? DateFormatter.dmDay.string(from: new[k]?.first?.startDate ?? Date())) + (ver[k].map { "|\($0)" } ?? "") }
                Prefs.d.set(w, forKey: "health.written")
                let ids = new.keys.filter { $0.hasPrefix("m.") }.map { String($0.dropFirst(2)) }
                if !ids.isEmpty { onSaved?(ids) }
            }
        }
    }

    // MARK: - Reading (needs a build signed with HealthKit; a free Apple ID's isn't)

    /// What DayPulse reads: food and water (Google Health and other apps write these), steps, sleep, workouts.
    static var readTypes: Set<HKObjectType> {
        var s = Set<HKObjectType>(types.compactMap { HKObjectType.quantityType(forIdentifier: $0) })
        if let t = HKObjectType.quantityType(forIdentifier: .stepCount) { s.insert(t) }
        if let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) { s.insert(t) }
        s.insert(HKObjectType.workoutType())
        return s
    }
    /// Asks to read (once; iOS shows its sheet only the first time). On a free Apple ID this fails
    /// with the entitlement error and reading stays off: the Health data Shortcut action does it instead.
    static func askRead(_ done: @escaping (Bool) -> Void) {
        guard available, allowed != false else { done(false); return }
        store.requestAuthorization(toShare: [], read: readTypes) { ok, err in
            lastError = err.map { $0.localizedDescription } ?? ""
            DispatchQueue.main.async {
                if lastError.localizedCaseInsensitiveContains("entitlement") {
                    Prefs.d.set([Build.time, "0"], forKey: "health.allowed"); Prefs.d.set(false, forKey: "health.read")
                }
                done(ok && err == nil)
            }
        }
    }

    /// Today's and yesterday's numbers, at most every 15 minutes, in the Health Shortcut's own shape
    /// (kcal, protein, carbs, fat, water, steps, ss/se, wk) with x = 1: DayPulse's own samples (and the
    /// DP Food to Health Shortcut's) are left out, so nothing is counted twice.
    private static var lastRead = Date.distantPast
    static func read(force: Bool = false, _ deliver: @escaping ([[String: Any]]) -> Void) {
        guard available, allowed != false, Prefs.bool("health.read", false), force || Date().timeIntervalSince(lastRead) > 15 * 60 else { return }
        lastRead = Date()
        let cal = Calendar.current, today0 = cal.startOfDay(for: Date())
        let days = [cal.date(byAdding: .day, value: -1, to: today0)!, today0]
        let own = Bundle.main.bundleIdentifier ?? ""
        func mine(_ x: HKSample) -> Bool {
            let b = x.sourceRevision.source.bundleIdentifier
            return b == own || b.hasPrefix("com.apple.shortcuts")
        }
        let g = DispatchGroup(), lock = NSLock()
        var out: [String: [String: Any]] = [:]
        func put(_ day: Date, _ k: String, _ v: Any) {
            lock.lock(); defer { lock.unlock() }
            out[DateFormatter.dmDay.string(from: day), default: ["x": 1, "date": DateFormatter.dmDay.string(from: day)]][k] = v
        }
        let food: [(HKQuantityTypeIdentifier, HKUnit, String)] = [(.dietaryEnergyConsumed, .kilocalorie(), "kcal"), (.dietaryProtein, .gram(), "protein"),
            (.dietaryCarbohydrates, .gram(), "carbs"), (.dietaryFatTotal, .gram(), "fat"), (.dietaryWater, .literUnit(with: .milli), "water")]
        for d in days {
            let end = cal.date(byAdding: .day, value: 1, to: d)!, pred = HKQuery.predicateForSamples(withStart: d, end: end, options: .strictStartDate)
            for (id, unit, key) in food {
                guard let t = HKObjectType.quantityType(forIdentifier: id) else { continue }
                g.enter()
                store.execute(HKSampleQuery(sampleType: t, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, res, _ in
                    let sum = (res as? [HKQuantitySample] ?? []).filter { !mine($0) }.reduce(0.0) { $0 + $1.quantity.doubleValue(for: unit) }
                    if sum > 0 { put(d, key, (sum * 10).rounded() / 10) }
                    g.leave()
                })
            }
            if let t = HKObjectType.quantityType(forIdentifier: .stepCount) {
                g.enter()
                store.execute(HKStatisticsQuery(quantityType: t, quantitySamplePredicate: pred, options: .cumulativeSum) { _, st, _ in
                    if let v = st?.sumQuantity()?.doubleValue(for: .count()), v > 0 { put(d, "steps", v.rounded()) }
                    g.leave()
                })
            }
        }
        // Sleep (asleep stages only) and workouts over the last 36 hours land on their own days.
        let since = Date().addingTimeInterval(-36 * 3600), recent = HKQuery.predicateForSamples(withStart: since, end: Date(), options: [])
        let iso = ISO8601DateFormatter()
        if let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            g.enter()
            store.execute(HKSampleQuery(sampleType: t, predicate: recent, limit: HKObjectQueryNoLimit, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, res, _ in
                let asleep = (res as? [HKCategorySample] ?? []).filter { $0.value != HKCategoryValueSleepAnalysis.inBed.rawValue && $0.value != HKCategoryValueSleepAnalysis.awake.rawValue }
                if !asleep.isEmpty {
                    put(today0, "ss", asleep.map { iso.string(from: $0.startDate) }.joined(separator: "\n"))
                    put(today0, "se", asleep.map { iso.string(from: $0.endDate) }.joined(separator: "\n"))
                }
                g.leave()
            })
        }
        g.enter()
        store.execute(HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: recent, limit: 20, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, res, _ in
            let w = (res as? [HKWorkout] ?? []).map { "\(sport($0.workoutActivityType))|\(iso.string(from: $0.startDate))|\(iso.string(from: $0.endDate))" }
            if !w.isEmpty { put(today0, "wk", w.joined(separator: "\n")) }
            g.leave()
        })
        g.notify(queue: .main) { if !out.isEmpty { deliver(Array(out.values)) } }
    }

    /// A workout's name as DayPulse's sport timers know them.
    static func sport(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .tableTennis: return "Table Tennis"
        case .running: return "Running"
        case .walking: return "Walking"
        case .cycling: return "Cycling"
        case .swimming: return "Swimming"
        case .badminton: return "Badminton"
        case .tennis: return "Tennis"
        case .soccer: return "Football"
        case .cricket: return "Cricket"
        case .basketball: return "Basketball"
        case .yoga: return "Yoga"
        case .hiking: return "Hiking"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "Strength"
        case .highIntensityIntervalTraining: return "HIIT"
        case .coreTraining: return "Core"
        default: return "Workout"
        }
    }
}


