// Roughly where you are, for the weather and daylight in DayPulse: the hospital you set in Places, else
// one location fix now. Rounded to about a kilometre before it leaves the app.
import CoreLocation

@MainActor
final class Where: NSObject, CLLocationManagerDelegate {
    static let shared = Where()
    private let lm = CLLocationManager()
    private var waiting: [(Double, Double, String) -> Void] = []

    func find(_ done: @escaping (Double, Double, String) -> Void) {
        if let p = Places.shared.places.first(where: { $0.id == "duty" && $0.isSet }), let la = p.lat, let lo = p.lon {
            return done(r(la), r(lo), "hospital")
        }
        waiting.append(done)
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyKilometer
        switch lm.authorizationStatus {
        case .notDetermined: lm.requestWhenInUseAuthorization()
        case .denied, .restricted: finish(0, 0, "denied")
        default: lm.requestLocation()
        }
    }
    private func r(_ x: Double) -> Double { (x * 100).rounded() / 100 }
    private func finish(_ la: Double, _ lo: Double, _ src: String) {
        let w = waiting; waiting = []
        for f in w { f(r(la), r(lo), src) }
    }
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let st = m.authorizationStatus
        Task { @MainActor in self.authChanged(st) }
    }
    private func authChanged(_ st: CLAuthorizationStatus) {
        guard !waiting.isEmpty else { return }
        switch st {
        case .authorizedWhenInUse, .authorizedAlways: lm.requestLocation()
        case .denied, .restricted: finish(0, 0, "denied")
        default: break
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last else { return }
        let la = l.coordinate.latitude, lo = l.coordinate.longitude
        Task { @MainActor in self.finish(la, lo, "here") }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.finish(0, 0, "failed") }
    }
}
