import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    let host = WebHost()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.rootViewController = host
        w.backgroundColor = .black
        w.makeKeyAndVisible()
        window = w
        if let u = connectionOptions.urlContexts.first?.url { host.open(deepLink: u) }
        else if let s = connectionOptions.shortcutItem { host.open(shortcut: s.type) }
        else { host.show(.dp, url: nil) }
        // PG27 loads too, out of sight, so its widget and Lock Screen card work before it's opened.
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in self?.host.preload(.pg); self?.host.preload(.dp) }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        if let u = URLContexts.first?.url { host.open(deepLink: u) }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem) async -> Bool {
        host.open(shortcut: shortcutItem.type)
        return true
    }

    func sceneWillEnterForeground(_ scene: UIScene) { host.foreground() }
    func sceneDidEnterBackground(_ scene: UIScene) { Task { await Live.sync() } }
}
