// DoctorMe's own Settings (in place of DayPulse's Widgets & Shortcuts menu, in the app only):
// haptics, reminders and the wake alarm, Apple Health (food and water), places (hospital and gym
// start and end Duty and Gym), what still needs a Shortcut, and the Setup check.
import SwiftUI
import UIKit
import UserNotifications
import ActivityKit
import HealthKit
import CoreLocation
import MapKit

// MARK: - Settings values (this phone only)

enum Prefs {
    static let d = UserDefaults.standard
    static func bool(_ k: String, _ def: Bool = true) -> Bool { d.object(forKey: k) == nil ? def : d.bool(forKey: k) }
    static func int(_ k: String, _ def: Int) -> Int { d.object(forKey: k) == nil ? def : d.integer(forKey: k) }
    static func str(_ k: String, _ def: String) -> String { d.string(forKey: k) ?? def }
}

// MARK: - Haptics

enum Haptics {
    /// Events the apps send, with their default feel.
    static let events: [(String, String, String)] = [
        ("log", "Log", "tap"), ("done", "Done", "success"), ("floor", "Floor complete", "double"), ("cap", "Cap passed", "warning"),
        ("undo", "Undo", "rigid"), ("timer", "Timer start / stop", "medium"), ("sprint", "Sprint end", "heavy"),
    ]
    static let patterns: [(String, String)] = [("tap", "Tap"), ("medium", "Medium"), ("heavy", "Heavy"), ("rigid", "Rigid"), ("double", "Double"), ("success", "Success"), ("warning", "Warning"), ("error", "Error")]

    static func play(_ event: String) {
        guard Prefs.bool("hap.on") else { return }
        let def = events.first { $0.0 == event }?.2 ?? "tap"
        run(Prefs.str("hap.\(event)", def))
    }
    static func run(_ p: String) {
        let k = CGFloat([0.45, 0.75, 1.0][min(2, max(0, Prefs.int("hap.strength", 1)))])
        switch p {
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred(intensity: k)
        case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred(intensity: k)
        case "rigid": UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: k)
        case "double":
            let g = UIImpactFeedbackGenerator(style: .medium); g.impactOccurred(intensity: k)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { g.impactOccurred(intensity: k) }
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: k)
        }
    }
}

// MARK: - Apple Health: each meal (calories, protein, carbs, fat) and each glass of water

enum Health {
    static let store = HKHealthStore()
    static let types: [HKQuantityTypeIdentifier] = [.dietaryEnergyConsumed, .dietaryProtein, .dietaryCarbohydrates, .dietaryFatTotal, .dietaryWater]
    static var shareTypes: Set<HKSampleType> { Set(types.compactMap { HKObjectType.quantityType(forIdentifier: $0) }) }
    static var available: Bool { HKHealthStore.isHealthDataAvailable() }
    /// "on", "off", "denied" or an error (for example when this install was signed without HealthKit).
    static var lastError = ""

    static func ask(_ done: @escaping (Bool) -> Void) {
        guard available else { lastError = "Health isn't available on this device"; done(false); return }
        store.requestAuthorization(toShare: shareTypes, read: []) { ok, err in
            lastError = err.map { $0.localizedDescription } ?? ""
            DispatchQueue.main.async { done(ok && err == nil) }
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
        guard available, !saving, Prefs.bool("health.food", false) || Prefs.bool("health.water", false) else { return }
        let h = Store.snap("dp")["health"]
        guard !h.isNil else { return }
        var want: [String: [HKQuantitySample]] = [:], dayOf: [String: String] = [:]
        func q(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ v: Double, _ at: Date, _ key: String, _ name: String) -> HKQuantitySample? {
            guard v > 0, let t = HKObjectType.quantityType(forIdentifier: id), store.authorizationStatus(for: t) == .sharingAuthorized else { return nil }
            var md: [String: Any] = [HKMetadataKeySyncIdentifier: key, HKMetadataKeySyncVersion: 1]
            if !name.isEmpty { md[HKMetadataKeyFoodType] = name }
            return HKQuantitySample(type: t, quantity: HKQuantity(unit: unit, doubleValue: v), start: at, end: at, metadata: md)
        }
        if Prefs.bool("health.food", false) {
            for m in h["meals"].arr {
                guard let id = m["id"].str, let ms = m["at"].num else { continue }
                let at = Date(ms: ms), n = m["n"].str ?? ""
                dayOf["m.\(id)"] = m["d"].str
                want["m.\(id)"] = [q(.dietaryEnergyConsumed, .kilocalorie(), m["kcal"].num ?? 0, at, "dm.m.\(id).k", n),
                                   q(.dietaryProtein, .gram(), m["p"].num ?? 0, at, "dm.m.\(id).p", n),
                                   q(.dietaryCarbohydrates, .gram(), m["cb"].num ?? 0, at, "dm.m.\(id).c", n),
                                   q(.dietaryFatTotal, .gram(), m["ft"].num ?? 0, at, "dm.m.\(id).f", n)].compactMap { $0 }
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
        // Only for the kinds still switched on: switching one off leaves what was saved in Health.
        let food = Prefs.bool("health.food", false), drink = Prefs.bool("health.water", false)
        let gone = written.filter { days.contains($0.value) && want[$0.key] == nil && ($0.key.hasPrefix("m.") ? food : drink) }.map(\.key)
        if !gone.isEmpty {
            let keys = gone.flatMap { k -> [String] in k.hasPrefix("m.") ? ["k", "p", "c", "f"].map { "dm.\(k).\($0)" } : ["dm.\(k)"] }
            for id in types { if let t = HKObjectType.quantityType(forIdentifier: id) {
                store.deleteObjects(of: t, predicate: HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: keys)) { _, _, _ in }
            } }
            for k in gone { written[k] = nil }
        }
        let new = want.filter { written[$0.key] == nil && !$0.value.isEmpty }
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
                for k in new.keys { w[k] = dayOf[k] ?? DateFormatter.dmDay.string(from: new[k]?.first?.startDate ?? Date()) }
                Prefs.d.set(w, forKey: "health.written")
                let ids = new.keys.filter { $0.hasPrefix("m.") }.map { String($0.dropFirst(2)) }
                if !ids.isEmpty { onSaved?(ids) }
            }
        }
    }
}

extension DateFormatter {
    static let dmDay: DateFormatter = { let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f }()
}

// MARK: - Places: arriving at the hospital starts Duty, leaving ends it (and the same for the gym)

final class Places: NSObject, CLLocationManagerDelegate {
    static let shared = Places()
    let lm = CLLocationManager()
    static let spots: [(id: String, name: String, timer: String, icon: String)] = [("hospital", "Hospital", "duty", "cross.case.fill"), ("gym", "Gym", "gym", "dumbbell.fill")]
    var onFix: ((CLLocation?) -> Void)?

    override init() { super.init(); lm.delegate = self }

    func start() { _ = lm; refresh() }
    /// Keeps exactly the regions that are switched on.
    func refresh() {
        for r in lm.monitoredRegions where r.identifier.hasPrefix("dm.") { lm.stopMonitoring(for: r) }
        for s in Places.spots where Prefs.bool("place.\(s.id).on", false) {
            let lat = Prefs.d.double(forKey: "place.\(s.id).lat"), lon = Prefs.d.double(forKey: "place.\(s.id).lon")
            guard lat != 0 || lon != 0 else { continue }
            let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lon), radius: Double(Prefs.int("place.\(s.id).r", 200)), identifier: "dm.\(s.id)")
            r.notifyOnEntry = true; r.notifyOnExit = true
            lm.startMonitoring(for: r)
        }
    }
    func askAlways() { lm.requestAlwaysAuthorization() }
    /// One location fix (nil if location is off or it fails). Asks for permission first if needed.
    func here(_ done: @escaping (CLLocation?) -> Void) {
        onFix = done
        switch lm.authorizationStatus {
        case .notDetermined: lm.requestWhenInUseAuthorization()   // the fix follows the answer
        case .denied, .restricted: finish(nil)
        default: lm.requestLocation()
        }
    }
    private func finish(_ l: CLLocation?) { let f = onFix; onFix = nil; DispatchQueue.main.async { f?(l) } }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard onFix != nil else { return }
        switch m.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse: m.requestLocation()
        case .denied, .restricted: finish(nil)
        default: break
        }
    }
    var status: String {
        switch lm.authorizationStatus {
        case .authorizedAlways: return "on (Always)"
        case .authorizedWhenInUse: return "only While Using: set Always for arrivals to count"
        case .denied, .restricted: return "off"
        default: return "not asked yet"
        }
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) { if let x = l.last { finish(x) } }
    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) { finish(nil) }
    func locationManager(_ m: CLLocationManager, didEnterRegion r: CLRegion) { arrive(r.identifier, true) }
    func locationManager(_ m: CLLocationManager, didExitRegion r: CLRegion) { arrive(r.identifier, false) }

    /// Starts the place's timer on arriving (if it isn't running) and stops it on leaving (if it is).
    private func arrive(_ id: String, _ inside: Bool) {
        guard let s = Places.spots.first(where: { "dm.\($0.id)" == id }) else { return }
        let on = Store.snap("dp")["btn"].arr.first { $0["k"].str == "toggle:\(s.timer)" }?["on"].bool ?? false
        Task {
            if inside && !on { await recordTap(app: "dp", kind: "toggle:\(s.timer)", val: 1, note: "") }
            if !inside && on { await recordTap(app: "dp", kind: "stop:\(s.timer)", val: 1, note: "") }
        }
    }
}

// MARK: - The screen

struct SettingsView: View {
    var openInDayPulse: (String) -> Void
    var showDetails: () -> Void
    var close: () -> Void

    @AppStorage("hap.on") private var hapOn = true
    @AppStorage("hap.strength") private var hapStrength = 1
    @AppStorage("notif.todo") private var nTodo = true
    @AppStorage("notif.order") private var nOrder = true
    @AppStorage("notif.block") private var nBlock = true
    @AppStorage("notif.duty") private var nDuty = true
    @AppStorage("notif.allow") private var nAllow = true
    @AppStorage("notif.sprint") private var nSprint = true
    @AppStorage("notif.sound") private var nSound = true
    @AppStorage("notif.snooze") private var snooze = 10
    @AppStorage("quiet.on") private var quietOn = false
    @AppStorage("quiet.from") private var quietFrom = 23 * 60
    @AppStorage("quiet.to") private var quietTo = 6 * 60
    @AppStorage("wake.on") private var wakeOn = false
    @AppStorage("wake.time") private var wakeTime = 6 * 60 + 30
    @AppStorage("health.food") private var hFood = false
    @AppStorage("health.water") private var hWater = false
    @State private var tick = 0
    @State private var notifStatus = "…"

    var body: some View {
        NavigationStack {
            Form {
                setupSection
                hapticsSection
                alarmsSection
                notificationsSection
                healthSection
                placesSection
                shortcutsSection
            }
            .navigationTitle("DoctorMe settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { Alarms.sync(); close() } } }
            .onAppear(perform: refresh)
        }
        .preferredColorScheme(.dark)
    }

    private func refresh() {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            let t: String
            switch s.authorizationStatus { case .authorized: t = "on"; case .provisional: t = "quiet"; case .denied: t = "off"; default: t = "not asked yet" }
            DispatchQueue.main.async { notifStatus = t; tick += 1 }
        }
    }

    // Setup check: each piece green or red.
    private var setupSection: some View {
        Section {
            row("Notifications", notifStatus, notifStatus == "on")
            row("Live Activities", ActivityAuthorizationInfo().areActivitiesEnabled ? "on" : "off (Settings → DoctorMe → Live Activities)", ActivityAuthorizationInfo().areActivitiesEnabled)
            row("Widgets", DM.shared ? (DM.groupWorks ? "connected (App Group)" : "connected (Keychain)") : "no report from a widget yet", DM.shared)
            row("Apple Health", Health.status(), Health.status() == "on")
            row("Location", Places.shared.status, Places.shared.status.hasPrefix("on"))
            row("Build", Build.time, true)
            Button("Full details") { showDetails() }
        } header: { Text("Setup check") } footer: {
            Text("Red means that piece isn't working on this install yet. Open it below, or in iPhone Settings → DoctorMe.").id(tick)
        }
    }
    private func row(_ name: String, _ value: String, _ ok: Bool) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Image(systemName: ok ? "checkmark.circle.fill" : "xmark.circle.fill").foregroundStyle(ok ? .green : .red)
            Text(name)
            Spacer()
            Text(value).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.trailing)
        }
    }

    private var hapticsSection: some View {
        Section("Haptics") {
            Toggle("Haptics", isOn: $hapOn)
            Picker("Strength", selection: $hapStrength) { Text("Light").tag(0); Text("Medium").tag(1); Text("Strong").tag(2) }
            ForEach(Haptics.events, id: \.0) { e in HapticRow(event: e.0, name: e.1, def: e.2) }
        }
    }

    private var alarmsSection: some View {
        Section {
            Toggle("Wake alarm", isOn: $wakeOn)
            if wakeOn { DatePicker("Time", selection: minutes($wakeTime), displayedComponents: .hourAndMinute) }
            Stepper("Snooze: \(snooze) min", value: $snooze, in: 5...30, step: 5)
        } header: { Text("Alarms") } footer: {
            Text("The wake alarm rings every day at that time. \"I'm up\" ends Sleep in DayPulse, which logs your wake time. To-dos, duty and order-ahead reminders come as notifications with a Snooze button. They can't ring through silent mode on a free Apple ID install.")
        }
    }

    private var notificationsSection: some View {
        Section {
            Toggle("Timed to-dos", isOn: $nTodo)
            Toggle("Order ahead (dinner)", isOn: $nOrder)
            Toggle("Study blocks", isOn: $nBlock)
            Toggle("Duty", isOn: $nDuty)
            Toggle("Allowance used up", isOn: $nAllow)
            Toggle("Sprint and break ends", isOn: $nSprint)
            Toggle("Sound", isOn: $nSound)
            Toggle("Quiet hours", isOn: $quietOn)
            if quietOn {
                DatePicker("From", selection: minutes($quietFrom), displayedComponents: .hourAndMinute)
                DatePicker("To", selection: minutes($quietTo), displayedComponents: .hourAndMinute)
            }
        } header: { Text("Notifications") } footer: {
            Text("Quiet hours hold every reminder except the wake alarm. Changes apply when you tap Done.")
        }
    }

    private var healthSection: some View {
        Section {
            Toggle("Meals: calories, protein, carbs, fat", isOn: Binding(get: { hFood }, set: { v in hFood = v; if v { Health.ask { _ in tick += 1; Health.sync() } } }))
            Toggle("Water", isOn: Binding(get: { hWater }, set: { v in hWater = v; if v { Health.ask { _ in tick += 1; Health.sync() } } }))
            if !Health.lastError.isEmpty { Text(Health.lastError).font(.footnote).foregroundStyle(.red) }
        } header: { Text("Apple Health") } footer: {
            Text("Each meal and glass logged in DayPulse goes to Health once. Undo one in DayPulse and it leaves Health too. If this install was signed without Health, it shows red above: keep using the food-to-Health Shortcut then.").id(tick)
        }
    }

    private var placesSection: some View {
        Section {
            ForEach(Places.spots, id: \.id) { s in PlaceRow(id: s.id, name: s.name, timer: s.timer, icon: s.icon) }
            Button("Allow location Always") { Places.shared.askAlways() }
        } header: { Text("Places") } footer: {
            Text("Arriving starts the timer and leaving stops it, even with the app closed. It needs location set to Always. If you made location automations in Shortcuts for these, turn them off once this works, so a visit isn't logged twice.")
        }
    }

    private var shortcutsSection: some View {
        Section {
            ShortcutRow(name: "Sleep Focus when you plug in at night", why: "Charger automations can only be made in the Shortcuts app.") { openInDayPulse("s-studio") }
            ShortcutRow(name: "Count opening the apps you pick", why: "Only a Shortcuts automation can see another app open.") { openInDayPulse("s-studio") }
            ShortcutRow(name: "Back Tap", why: "Settings → Accessibility → Touch → Back Tap runs a Shortcut.") { openInDayPulse("s-studio") }
            ShortcutRow(name: "Apple Watch", why: "DP Watch runs on the watch face as a Shortcut.") { openInDayPulse("s-studio") }
        } header: { Text("Still needs a Shortcut") } footer: {
            Text("Add opens DayPulse's own Widgets & Shortcuts screen, where each one is set up.")
        }
    }

    private func minutes(_ m: Binding<Int>) -> Binding<Date> {
        Binding(get: { Calendar.current.startOfDay(for: Date()).addingTimeInterval(Double(m.wrappedValue) * 60) },
                set: { d in let c = Calendar.current.dateComponents([.hour, .minute], from: d); m.wrappedValue = (c.hour ?? 0) * 60 + (c.minute ?? 0) })
    }
}

private struct HapticRow: View {
    let event: String, name: String, def: String
    @AppStorage private var pattern: String
    init(event: String, name: String, def: String) {
        self.event = event; self.name = name; self.def = def
        _pattern = AppStorage(wrappedValue: def, "hap.\(event)")
    }
    var body: some View {
        HStack {
            Picker(name, selection: $pattern) { ForEach(Haptics.patterns, id: \.0) { Text($0.1).tag($0.0) } }
            Button("Test") { Haptics.run(pattern) }.buttonStyle(.bordered)
        }
    }
}

private struct PlaceRow: View {
    let id: String, name: String, timer: String, icon: String
    @AppStorage private var on: Bool
    @AppStorage private var lat: Double
    @AppStorage private var lon: Double
    @AppStorage private var radius: Int
    @State private var busy = false
    @State private var failed = false
    init(id: String, name: String, timer: String, icon: String) {
        self.id = id; self.name = name; self.timer = timer; self.icon = icon
        _on = AppStorage(wrappedValue: false, "place.\(id).on")
        _lat = AppStorage(wrappedValue: 0, "place.\(id).lat")
        _lon = AppStorage(wrappedValue: 0, "place.\(id).lon")
        _radius = AppStorage(wrappedValue: 200, "place.\(id).r")
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Toggle(isOn: Binding(get: { on }, set: { on = $0; Places.shared.refresh() })) {
                Label("\(name): \(timer == "duty" ? "Duty" : "Gym") timer", systemImage: icon)
            }
            if lat != 0 || lon != 0 {
                let c = CLLocationCoordinate2D(latitude: lat, longitude: lon)
                Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: Double(radius) * 5, longitudinalMeters: Double(radius) * 5))) {
                    MapCircle(center: c, radius: Double(radius)).foregroundStyle(.teal.opacity(0.3)).stroke(.teal, lineWidth: 2)
                    Marker(name, coordinate: c)
                }
                .frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 10)).id("\(lat),\(lon),\(radius)")
            }
            Button(busy ? "Finding you…" : (lat == 0 && lon == 0 ? "Set to where I am now" : "Move to where I am now")) {
                busy = true
                Places.shared.here { l in
                    busy = false
                    guard let l else { failed = true; return }
                    failed = false; lat = l.coordinate.latitude; lon = l.coordinate.longitude; Places.shared.refresh()
                }
            }
            if failed { Text("Couldn't get your location. Allow it in iPhone Settings → DoctorMe → Location.").font(.footnote).foregroundStyle(.red) }
            Stepper("Radius: \(radius) m", value: Binding(get: { radius }, set: { radius = $0; Places.shared.refresh() }), in: 100...500, step: 50)
        }
    }
}

private struct ShortcutRow: View {
    let name: String, why: String
    let add: () -> Void
    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) { Text(name); Text(why).font(.footnote).foregroundStyle(.secondary) }
            Spacer()
            Button("Add", action: add).buttonStyle(.bordered)
        }
    }
}
