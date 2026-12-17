// Places: arriving at the hospital or the gym starts Duty or Strength in DayPulse, and leaving ends
// it, at the moment it happened, with the app closed. iOS watches the place itself (region
// monitoring, which needs "Always" location) and wakes the app in the background for a moment.
// This replaces the DP At Hospital / DP Left Hospital / DP At Gym / DP Left Gym automations.
import Foundation
import CoreLocation
import UIKit
import UserNotifications
import WidgetKit

/// The app's own settings (this phone only).
enum Prefs {
    static let d = UserDefaults.standard
    private static func flag(_ k: String, _ def: Bool) -> Bool { d.object(forKey: k) as? Bool ?? def }
    // The rest of Settings (haptics, wake alarm, each reminder kind, quiet hours, Health) by key,
    // the same keys the screen's @AppStorage switches write.
    static func bool(_ k: String, _ def: Bool = true) -> Bool { d.object(forKey: k) == nil ? def : d.bool(forKey: k) }
    static func int(_ k: String, _ def: Int) -> Int { d.object(forKey: k) == nil ? def : d.integer(forKey: k) }
    static func str(_ k: String, _ def: String) -> String { d.string(forKey: k) ?? def }
    static var remindDP: Bool { get { flag("p.remind.dp", true) } set { d.set(newValue, forKey: "p.remind.dp") } }
    static var remindPG: Bool { get { flag("p.remind.pg", true) } set { d.set(newValue, forKey: "p.remind.pg") } }
    /// Reminders also ring as alarms (through silent mode and Focus), on iOS 26.
    static var ring: Bool { get { flag("p.ring", false) } set { d.set(newValue, forKey: "p.ring") } }
    /// A silent banner when a place starts or ends something.
    static var placeBanner: Bool { get { flag("p.place.banner", true) } set { d.set(newValue, forKey: "p.place.banner") } }
}

struct Place: Codable, Identifiable, Equatable {
    var id: String          // the DayPulse timer it starts: "duty", "gym"
    var name: String        // "Hospital"
    var does: String        // "Duty"
    var on = false
    var lat: Double?
    var lon: Double?
    var radius: Double = 150
    var setAt: Double?
    var isSet: Bool { lat != nil && lon != nil }
}

@MainActor
final class Places: NSObject, ObservableObject, CLLocationManagerDelegate {
    static let shared = Places()
    private static let key = "p.places"
    private let lm = CLLocationManager()
    private var pending: String?
    @Published var places: [Place] { didSet { save(); apply() } }
    @Published var auth: CLAuthorizationStatus
    @Published var note = ""

    override init() {
        let def = [Place(id: "duty", name: "Hospital", does: "Duty"), Place(id: "gym", name: "Gym", does: "Strength")]
        var have = (UserDefaults.standard.data(forKey: Places.key).flatMap { try? JSONDecoder().decode([Place].self, from: $0) }) ?? []
        for p in def where !have.contains(where: { $0.id == p.id }) { have.append(p) }
        // A place set in the earlier Settings screen (keys place.hospital.* and place.gym.*) carries over once.
        let ud = UserDefaults.standard
        if ud.data(forKey: Places.key) == nil {
            for (old, id) in [("hospital", "duty"), ("gym", "gym")] {
                let la = ud.double(forKey: "place.\(old).lat"), lo = ud.double(forKey: "place.\(old).lon")
                guard la != 0 || lo != 0, let i = have.firstIndex(where: { $0.id == id }) else { continue }
                have[i].lat = la; have[i].lon = lo; have[i].on = ud.bool(forKey: "place.\(old).on")
                if ud.object(forKey: "place.\(old).r") != nil { have[i].radius = Double(ud.integer(forKey: "place.\(old).r")) }
            }
        }
        places = have
        auth = .notDetermined
        super.init()
        auth = lm.authorizationStatus
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyBest
    }

    /// Called at every launch (also the background launches iOS makes for a place), so events reach us.
    /// It also asks iOS where you are now for each place: arriving while the app wasn't watching yet
    /// (or an entry iOS missed) still starts the timer.
    func start() {
        // Location off: stop watching, so nothing fires from a stale circle.
        let st = lm.authorizationStatus
        if st == .denied || st == .restricted {
            for r in lm.monitoredRegions where r.identifier.hasPrefix("dm.place.") { lm.stopMonitoring(for: r) }
            return
        }
        apply()
        for r in lm.monitoredRegions where r.identifier.hasPrefix("dm.place.") { lm.requestState(for: r) }
    }

    private func save() {
        if let d = try? JSONEncoder().encode(places) { UserDefaults.standard.set(d, forKey: Places.key) }
    }

    /// Watches exactly the places that are on and set. Only what changed is touched, so a launch
    /// iOS made for a place doesn't drop the event it launched for.
    private func apply() {
        guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        var want: [String: CLCircularRegion] = [:]
        for p in places where p.on {
            guard let la = p.lat, let lo = p.lon else { continue }
            let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: la, longitude: lo),
                                     radius: min(max(100, p.radius), lm.maximumRegionMonitoringDistance), identifier: "dm.place." + p.id)
            r.notifyOnEntry = true
            r.notifyOnExit = true
            want[r.identifier] = r
        }
        func same(_ a: CLCircularRegion, _ b: CLCircularRegion) -> Bool {
            abs(a.center.latitude - b.center.latitude) < 1e-6 && abs(a.center.longitude - b.center.longitude) < 1e-6 && abs(a.radius - b.radius) < 1
        }
        var kept = Set<String>()
        for r in lm.monitoredRegions where r.identifier.hasPrefix("dm.place.") {
            if let c = r as? CLCircularRegion, let w = want[r.identifier], same(c, w) { kept.insert(r.identifier) }
            else { lm.stopMonitoring(for: r) }
        }
        for (id, r) in want where !kept.contains(id) { lm.startMonitoring(for: r) }
        if !want.isEmpty { askAlways() }
    }

    func askAlways() {
        switch lm.authorizationStatus {
        case .notDetermined: lm.requestWhenInUseAuthorization()
        case .authorizedWhenInUse: lm.requestAlwaysAuthorization()
        default: break
        }
    }

    /// "Use where I am now": the next location fix becomes the place.
    func setHere(_ id: String) {
        // Location turned off for DoctorMe (or for the whole phone): say so, instead of a fix that never comes.
        let st = lm.authorizationStatus
        if st == .denied || st == .restricted {
            pending = nil; note = "Location is off for DoctorMe. Turn it on in Settings → Privacy & Security → Location Services → DoctorMe."; return
        }
        pending = id
        note = "Finding where you are…"
        if st == .notDetermined { lm.requestWhenInUseAuthorization(); return }
        lm.requestLocation()
    }

    // The location manager calls in from outside the main actor; each hands its facts over.
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let st = m.authorizationStatus
        Task { @MainActor in self.authChanged(st) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last else { return }
        let la = l.coordinate.latitude, lo = l.coordinate.longitude, acc = l.horizontalAccuracy
        Task { @MainActor in self.located(la, lo, acc) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.failed() }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didEnterRegion r: CLRegion) {
        let id = r.identifier
        Task { @MainActor in self.fire(id, enter: true) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didDetermineState st: CLRegionState, for r: CLRegion) {
        let id = r.identifier, inside = st == .inside, known = st != .unknown
        Task { @MainActor in if known { self.settle(id, inside: inside) } }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didExitRegion r: CLRegion) {
        let id = r.identifier
        Task { @MainActor in self.fire(id, enter: false) }
    }

    private func authChanged(_ st: CLAuthorizationStatus) {
        auth = st
        if pending != nil, st == .authorizedWhenInUse || st == .authorizedAlways { lm.requestLocation() }
        if st == .authorizedWhenInUse, places.contains(where: { $0.on }) { lm.requestAlwaysAuthorization() }
        if pending != nil, st == .denied || st == .restricted { pending = nil; note = "Location is off for DoctorMe. Turn it on in the iPhone's Settings." }
    }

    private func located(_ la: Double, _ lo: Double, _ acc: Double) {
        guard let id = pending, let i = places.firstIndex(where: { $0.id == id }) else { return }
        pending = nil
        var p = places[i]
        p.lat = la; p.lon = lo; p.setAt = Date().timeIntervalSince1970; p.on = true
        // A rough fix (Precise Location off, or indoors): the circle grows to cover it, so arriving still counts.
        if acc > p.radius { p.radius = min(1000, (acc / 50).rounded(.up) * 50) }
        places[i] = p
        note = acc > 500 ? "\(p.name) set, but only roughly (\(Int(acc.rounded())) m). Turn on Precise Location for DoctorMe for a tighter circle." : "\(p.name) set (within \(Int(acc.rounded())) m)."
    }

    private func failed() {
        if pending != nil { pending = nil; note = "Couldn't find where you are. Try again outdoors or near a window." }
    }

    /// Where you are for a place, as last seen: "in" / "out". A change found at launch counts as
    /// arriving or leaving (only a change: never twice for the same visit).
    private func settle(_ rid: String, inside: Bool) {
        let k = "p.state." + rid, was = UserDefaults.standard.string(forKey: k)
        if was == nil { UserDefaults.standard.set(inside ? "in" : "out", forKey: k); return }
        if (was == "in") != inside { fire(rid, enter: inside) }
    }

    private func fire(_ rid: String, enter: Bool) {
        // Location turned off since: an old region event isn't a real arrival or departure.
        let st = lm.authorizationStatus
        guard st != .denied, st != .restricted else { return }
        guard rid.hasPrefix("dm.place."), let p = places.first(where: { "dm.place." + $0.id == rid }), p.on else { return }
        UserDefaults.standard.set(enter ? "in" : "out", forKey: "p.state." + rid)
        // Leaving the hospital pauses Duty (a lunch break, a walk to another block): coming back
        // carries on, and DayPulse shows the pause. Leaving the gym ends Strength.
        let kind = (enter ? "start:" : p.id == "duty" ? "away:" : "stop:") + p.id
        // The edge of a place can flicker: one log per direction every 5 minutes.
        let k = "p.last." + kind, now = Date().timeIntervalSince1970
        if now - UserDefaults.standard.double(forKey: k) < 300 { return }
        UserDefaults.standard.set(now, forKey: k)
        let app = UIApplication.shared
        let bg = app.beginBackgroundTask(withName: "dm.place", expirationHandler: nil)
        Task {
            await recordTap(app: "dp", kind: kind, val: 1, note: "place")
            if Prefs.placeBanner {
                let n = UNMutableNotificationContent()
                n.title = enter ? "At \(p.name.lowercased())" : "Left \(p.name.lowercased())"
                n.body = enter ? "\(p.does) started in DayPulse" : p.id == "duty" ? "\(p.does) paused in DayPulse. It carries on when you're back." : "\(p.does) stopped in DayPulse, if it was running"
                n.userInfo = ["app": "dp"]
                n.threadIdentifier = "dp"
                try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "dm.place." + UUID().uuidString, content: n, trigger: nil))
            }
            // Stay awake until DayPulse has taken it in (it starts the Duty timer, and Drift stops
            // counting the phone on duty), and a moment more for its new picture to reach the widgets.
            for i in 0..<24 {
                let waiting = Store.taps().contains { ($0["kind"] as? String) == kind && ($0["note"] as? String) == "place" }
                if !waiting { try? await Task.sleep(for: .milliseconds(1500)); break }
                if i % 4 == 3 { await MainActor.run { NotificationCenter.default.post(name: .dmTaps, object: nil) } }
                try? await Task.sleep(for: .milliseconds(500))
            }
            WidgetCenter.shared.reloadAllTimelines()
            app.endBackgroundTask(bg)
        }
    }
}
