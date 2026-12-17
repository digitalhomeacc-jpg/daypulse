import UIKit
import UserNotifications

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        SoundFollow.install()
        UNUserNotificationCenter.current().delegate = self
        // Places: set up at every launch, also when iOS wakes the app in the background for one.
        Places.shared.start()
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default", sessionRole: connectingSceneSession.role)
        c.delegateClass = SceneDelegate.self
        return c
    }

    // Reminders show even while the app is open.
    // The rest timer's is the exception: the app's own bar says it.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        notification.request.identifier == "dmrest" ? [] : [.banner, .sound, .list]
    }

    // Tapping a reminder opens the app it came from.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        let app = (info["app"] as? String) ?? "dp"
        // Snooze: the same reminder again later. I'm up (wake alarm): ends Sleep, which logs the wake.
        if response.actionIdentifier == "dm.snooze" { Alarms.snooze(response.notification.request); return }
        // The hourly check-in, answered on the notification: a button, or typed.
        if response.actionIdentifier.hasPrefix("dm.ck."), let d = info["ckd"] as? String, let h = info["ckh"] as? Int {
            var v = ""
            if let t = response as? UNTextInputNotificationResponse {
                let s = t.userText.trimmingCharacters(in: .whitespacesAndNewlines)
                if !s.isEmpty { v = "t:" + s }
            } else if let i = Int(response.actionIdentifier.dropFirst(6)), let vs = info["ckv"] as? [String], i < vs.count {
                v = vs[i]
            }
            if !v.isEmpty { await recordTap(app: "dp", kind: "ck", val: 1, note: "\(d)|\(h)|\(v)") }
            return
        }
        // I'm up: Sleep ends (the wake time) and the 30-minute morning starts.
        if response.actionIdentifier == "dm.up" { await recordTap(app: "dp", kind: "im_up", val: 1, note: ""); return }
        if (info["wake"] as? Bool) == true, response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            await recordTap(app: "dp", kind: "im_up", val: 1, note: "")
        }
        // The reminder's own button (Start, Stop, Ordered, Start break…): logged at the tap's time.
        if response.actionIdentifier == "dm.go" {
            await recordTap(app: (info["tapApp"] as? String) ?? app, kind: (info["k"] as? String) ?? "", val: 1, note: (info["n"] as? String) ?? "", fx: (info["fx"] as? String) ?? "")
            if (info["fg"] as? Bool) != true { return }
        }
        await MainActor.run { WebHost.current?.show(app == "pg" ? .pg : .dp, url: nil) }
    }
}
