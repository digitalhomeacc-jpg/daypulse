// The app's one screen: DayPulse and PG27, each in its own web view, loaded from the same site as
// the Home Screen apps (so every update reaches here too). Both share one store: same sign-ins,
// same data. A link from one to the other switches views instead of leaving. The pages talk to the
// app through window.webkit.messageHandlers.dm (see js/native.js in each repo).
import UIKit
import WebKit
import WidgetKit
import SwiftUI
import UserNotifications

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

private struct BatEmblemShape: Shape {
    private static let pts: [CGPoint] = [
        (2, 11), (12, 6), (22, 5), (29, 10), (31, 3), (33, 8), (35, 8), (37, 3), (39, 10), (46, 5), (56, 6), (66, 11),
        (61, 21), (56, 19), (52, 29), (46, 25), (40, 37), (34, 41), (28, 37), (22, 25), (16, 29), (12, 19), (7, 21),
    ].map { CGPoint(x: $0.0, y: $0.1) }
    func path(in r: CGRect) -> Path {
        let s = min(r.width / 68, r.height / 42), ox = r.minX + (r.width - 68 * s) / 2, oy = r.minY + (r.height - 42 * s) / 2
        var p = Path()
        for (i, q) in Self.pts.enumerated() {
            let c = CGPoint(x: ox + q.x * s, y: oy + q.y * s)
            if i == 0 { p.move(to: c) } else { p.addLine(to: c) }
        }
        p.closeSubpath()
        return p
    }
}

private struct ColdLaunchBackdrop: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false
    private let goldLo = Color(red: 0.898, green: 0.722, blue: 0.294)
    private let goldHi = Color(red: 0.965, green: 0.827, blue: 0.396)

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            BatEmblemShape()
                .fill(LinearGradient(colors: [goldLo, goldHi], startPoint: .bottom, endPoint: .top))
                .overlay(BatEmblemShape().stroke(Color.white.opacity(0.14), lineWidth: 0.8))
                .frame(width: 96, height: 60)
                .shadow(color: goldLo.opacity(pulse ? 0.52 : 0.22), radius: pulse ? 18 : 8)
                .scaleEffect(reduceMotion ? 1.0 : (pulse ? 1.05 : 0.96))
                .opacity(reduceMotion ? 0.88 : (pulse ? 1.0 : 0.68))
        }
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 1.15).repeatForever(autoreverses: true)) { pulse = true }
        }
    }
}

final class WebHost: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    enum Side { case dp, pg }
    static weak var current: WebHost?

    private var views: [Side: WKWebView] = [:]
    private(set) var side: Side = .dp
    private var downloads: [ObjectIdentifier: URL] = [:]
    private var reloadTimer: Timer?
    private var lastReload = Date.distantPast
    private var launchHost: UIHostingController<ColdLaunchBackdrop>?
    private var revealTimers: [ObjectIdentifier: DispatchWorkItem] = [:]

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let host = UIHostingController(rootView: ColdLaunchBackdrop())
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        host.view.backgroundColor = .black
        host.view.isUserInteractionEnabled = false
        view.insertSubview(host.view, at: 0)
        host.didMove(toParent: self)
        launchHost = host
        WebHost.current = self
        NotificationCenter.default.addObserver(self, selector: #selector(tapsArrived), name: .dmTaps, object: nil)
        // A widget logged something in its own process: take it in now if the app is open.
        CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), nil, { _, _, _, _, _ in
            DispatchQueue.main.async { NotificationCenter.default.post(name: .dmTaps, object: nil) }
        }, Taps.name, nil, .deliverImmediately)
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        pushSafeArea()
    }

    private func pushSafeArea(to target: WKWebView? = nil) {
        let ins = view.safeAreaInsets
        let js = "document.documentElement.style.setProperty('--ios-sat','\(Int(round(ins.top)))px');document.documentElement.style.setProperty('--ios-sab','\(Int(round(ins.bottom)))px');"
        if let target { target.evaluateJavaScript(js, completionHandler: nil); return }
        for w in views.values { w.evaluateJavaScript(js, completionHandler: nil) }
    }

    private func reveal(_ webView: WKWebView) {
        let id = ObjectIdentifier(webView)
        revealTimers.removeValue(forKey: id)?.cancel()
        guard webView.alpha < 1 else {
            if webView === views[side] { launchHost?.view.isHidden = true }
            return
        }
        if UIAccessibility.isReduceMotionEnabled || webView.isHidden {
            webView.alpha = 1
            if webView === views[side] { launchHost?.view.isHidden = true }
        } else {
            UIView.animate(withDuration: 0.24, delay: 0, options: [.curveEaseOut, .allowUserInteraction]) {
                webView.alpha = 1
            } completion: { [weak self, weak webView] _ in
                guard let self, let webView, webView === self.views[self.side] else { return }
                self.launchHost?.view.isHidden = true
            }
        }
    }

    // MARK: - Views

    private func make(_ s: Side, url: URL?) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        // Only our own site loads in here: that is what lets its service worker run (offline use).
        cfg.limitsNavigationsToAppBoundDomains = true
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let uc = WKUserContentController()
        uc.add(WeakHandler(self), name: "dm")
        uc.addUserScript(WKUserScript(source: "window.DoctorMe={ios:1,v:1};", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = uc
        let w = WKWebView(frame: view.bounds, configuration: cfg)
        w.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        w.isOpaque = false
        w.backgroundColor = .black
        w.scrollView.backgroundColor = .black
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.allowsBackForwardNavigationGestures = false
        w.alpha = 0
        w.navigationDelegate = self
        w.uiDelegate = self
        if #available(iOS 16.4, *) { w.isInspectable = true }
        view.addSubview(w)
        let id = ObjectIdentifier(w)
        let failsafe = DispatchWorkItem { [weak self, weak w] in
            guard let self, let w else { return }
            self.reveal(w)
        }
        revealTimers[id] = failsafe
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2, execute: failsafe)
        w.load(URLRequest(url: url ?? (s == .dp ? DM.dpURL : DM.pgURL)))
        return w
    }

    func show(_ s: Side, url: URL?) {
        if let w = views[s] {
            // A plain "open the app" link doesn't reload it; one that points somewhere does. A link
            // that only changes the screen (#flow) moves the page there without reloading it.
            if let u = url, u.query != nil || u.fragment != nil {
                if s == .dp, u.query == nil, let f = u.fragment, let cur = w.url, cur.host == u.host, cur.path == u.path, !w.isLoading,
                   let js = try? String(data: JSONSerialization.data(withJSONObject: ["#" + f], options: [.fragmentsAllowed]), encoding: .utf8) {
                    w.evaluateJavaScript("location.hash = \(js)[0]", completionHandler: nil)
                } else { w.load(URLRequest(url: u)) }
            }
        } else {
            views[s] = make(s, url: url)
        }
        let was = side
        side = s
        for (k, v) in views { v.isHidden = k != s }
        if let w = views[s] {
            launchHost?.view.isHidden = w.alpha >= 1
            view.bringSubviewToFront(w)
            pushSafeArea(to: w)
            // Back on this side: the page takes in what the other one just changed (PG27's plan in
            // DayPulse's card), since a hidden web view never gets a visibility change of its own.
            if was != s { w.evaluateJavaScript("window.dispatchEvent(new Event('dm-shown'))", completionHandler: nil) }
        }
    }

    /// Loads the other app out of sight, so its widgets and timers have data without opening it first.
    func preload(_ s: Side) {
        guard views[s] == nil else { return }
        let w = make(s, url: nil)
        views[s] = w
        w.isHidden = s != side
        if let cur = views[side] { view.bringSubviewToFront(cur) }
    }

    private func sideOf(_ w: WKWebView) -> Side? { views.first { $0.value === w }?.key }
    private func sideFor(_ u: URL) -> Side? {
        guard u.host == DM.host else { return nil }
        if u.path.hasPrefix("/neetpg-2027") { return .pg }
        if u.path.hasPrefix("/daypulse") { return .dp }
        return nil
    }

    /// doctorme://dp, doctorme://pg?open=focus, doctorme://dp#quick?kind=water
    func open(deepLink u: URL) {
        if u.host == "check" { setupCheck(force: true); return }
        if u.host == "settings" { openSettings(); return }
        let s: Side = u.host == "pg" ? .pg : .dp
        var c = URLComponents(url: s == .dp ? DM.dpURL : DM.pgURL, resolvingAgainstBaseURL: false)!
        c.query = URLComponents(url: u, resolvingAgainstBaseURL: false)?.query
        c.fragment = u.fragment
        show(s, url: c.url)
    }
    func open(shortcut type: String) {
        if type == "dm.settings" { if views.isEmpty { show(.dp, url: nil) }; openSettings(); return }
        show(type.hasSuffix(".pg") ? .pg : .dp, url: nil)
    }

    /// DoctorMe's own Settings (Places, reminders, Controls, the Setup check), over the page.
    func openSettings() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            var top: UIViewController = self
            while let p = top.presentedViewController { top = p }
            if top is UIHostingController<SettingsView> { return }
            weak var shown: UIViewController?
            let h = UIHostingController(rootView: SettingsView(m: SettingsModel(), places: Places.shared, openInDayPulse: { [weak self] act in
                // A DayPulse screen (its Widgets & Shortcuts): closes this, then opens it in the page.
                shown?.dismiss(animated: true) {
                    self?.show(.dp, url: nil)
                    self?.views[.dp]?.evaluateJavaScript("window.__dmOpen && window.__dmOpen('\(act)')", completionHandler: nil)
                }
            }) { shown?.dismiss(animated: true) })
            shown = h
            h.overrideUserInterfaceStyle = .dark
            top.present(h, animated: true)
        }
    }

    // Back from the background: each page takes in widget taps and sends a fresh snapshot.
    func foreground() {
        setupCheck(force: false)
        pushSafeArea()
        poke()
        Task { await Live.sync() }
    }
    @objc private func tapsArrived() { poke() }

    // Setup check: can the widgets and Controls see the app's data on this install? The widgets leave
    // a report of what they could read; this shows it next to the app's own. It pops up by itself
    // only when a widget has reported that it can't connect; doctorme://check shows it any time.
    private var checked = false
    func setupCheck(force: Bool) {
        let r = SetupCheck.report(), ok = r.ok, text = r.text
        if !force && (checked || ok || !r.hasReport) { return }
        checked = true
        let a = UIAlertController(title: ok ? "Setup check: OK" : "Setup check: widgets not connected", message: text, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "DoctorMe settings", style: .default) { [weak self] _ in self?.openSettings() })
        a.addAction(UIAlertAction(title: "Copy details", style: .default) { _ in UIPasteboard.general.string = text })
        a.addAction(UIAlertAction(title: "OK", style: .cancel))
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
            guard let self, self.presentedViewController == nil else { return }
            self.present(a, animated: true)
        }
    }
    private func poke() {
        for w in views.values { w.evaluateJavaScript("window.dispatchEvent(new Event('dm-foreground'))", completionHandler: nil) }
    }

    // MARK: - Messages from the pages

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any], let t = body["t"] as? String else { return }
        let d = body["d"] as? [String: Any] ?? [:]
        switch t {
        case "snap":
            guard let app = d["app"] as? String, app == "dp" || app == "pg", let snap = d["snap"] as? [String: Any] else { return }
            Store.setSnap(app, snap)
            // The page can send its picture before it has taken in a tap from the background (a
            // geofence arrival while the app is asleep): put those taps back on top, so the widgets
            // never go back to "Start". The page acks a tap before its next picture, so none counts twice.
            for x in Store.taps() where (x["app"] as? String) == app {
                let k = x["kind"] as? String ?? ""
                Optimistic.apply(app: app, kind: k, val: (x["val"] as? Double) ?? 1, note: x["note"] as? String ?? "", atMs: x["at"] as? Double)
                // The Lock Screen card follows it too, so a Stop not taken in yet doesn't bring the card back.
                Live.followWidget(app: app, kind: k)
            }
            Alarms.sync()
            if app == "dp" {
                Health.onSaved = { [weak self] ids in
                    guard let data = try? JSONSerialization.data(withJSONObject: ids), let js = String(data: data, encoding: .utf8) else { return }
                    self?.views[.dp]?.evaluateJavaScript("window.__dmHealthSent && window.__dmHealthSent(\(js))", completionHandler: nil)
                }
                Health.sync()
                // Food and water from other apps (Google Health…), steps, sleep, workouts: read back in.
                Health.read { [weak self] list in
                    guard let data = try? JSONSerialization.data(withJSONObject: list), let js = String(data: data, encoding: .utf8) else { return }
                    self?.views[.dp]?.evaluateJavaScript("window.__dmHealthIn && window.__dmHealthIn(\(js))", completionHandler: nil)
                }
            }
            if app == "dp", let w = m.webView { sendSteps(to: w) }
            if app == "dp" { Spotlight.refresh(); SoundFollow.cur = Store.snap("dp")["run"]["mid"].str }
            Task { await Live.sync() }
            let immediate = (d["now"] as? Int == 1) || (d["now"] as? Bool == true)
            reloadSoon(immediate: immediate)
        case "drain":
            guard let app = d["app"] as? String, let w = m.webView else { return }
            if app == "dp" { sendSteps(to: w, force: true) }
            let list = Store.taps().filter { ($0["app"] as? String) == app }
            // Always answered (an empty list too), so the page knows the drain is over.
            guard let data = try? JSONSerialization.data(withJSONObject: list), let js = String(data: data, encoding: .utf8) else { return }
            w.evaluateJavaScript("window.__dmTaps && window.__dmTaps(\(js))", completionHandler: nil)
        case "ack":
            if let ids = d["ids"] as? [String] { Store.ack(ids) }
        case "settings":
            openSettings()
        case "rest":
            // The gym's rest between sets: a notification when it's up, so a locked iPhone (and the
            // Watch) still says "Go". In the app the page's own bar dings instead. at = 0 cancels it.
            let c = UNUserNotificationCenter.current()
            c.removePendingNotificationRequests(withIdentifiers: ["dmrest"])
            guard let at = d["at"] as? Double, at > 0 else { return }
            let s = at / 1000 - Date().timeIntervalSince1970
            guard s > 1 else { return }
            let n = UNMutableNotificationContent()
            n.title = (d["title"] as? String) ?? "Rest's up"
            n.body = (d["body"] as? String) ?? ""
            n.sound = .default
            n.interruptionLevel = .timeSensitive
            n.userInfo = ["app": "dp"]
            c.add(UNNotificationRequest(identifier: "dmrest", content: n, trigger: UNTimeIntervalNotificationTrigger(timeInterval: s, repeats: false)))
        case "cal":
            // Calendar and Reminders: one round (access, events, the plan's calendar, reminders both ways).
            let web = m.webView
            Task { @MainActor [weak web] in
                let r = await Cal.run(d)
                guard let data = try? JSONSerialization.data(withJSONObject: r), let js = String(data: data, encoding: .utf8) else { return }
                web?.evaluateJavaScript("window.__dmCal && window.__dmCal(\(js))", completionHandler: nil)
            }
        case "noise":
            // Brown noise or rain that keeps playing with the phone locked; mins > 0 fades it out then.
            let web = m.webView
            Sound.onStop = { [weak web] in web?.evaluateJavaScript("window.__dmNoise && window.__dmNoise('')", completionHandler: nil) }
            Sound.noise((d["k"] as? String) ?? "off", vol: Float((d["vol"] as? Double) ?? 0.5), mins: (d["mins"] as? Double) ?? 0)
        case "sfx":
            // A short UI sound (tick, done, bat100, gong), mixed in: never stops your music.
            if let k = d["k"] as? String { Sound.sfx(k) }
        case "music":
            // Your study playlist from the Music app: the list to pick from, play, pause.
            let op = (d["op"] as? String) ?? ""
            if op == "pause" { Music.pause(); return }
            let web = m.webView, id = (d["id"] as? String) ?? "", sh = (d["sh"] as? Bool) ?? false
            Task { @MainActor [weak web] in
                let ok = await Music.allowed()
                var o: [String: Any] = ["ok": ok, "op": op]
                if !ok { o["why"] = "Allow DoctorMe in iPhone Settings → Privacy & Security → Media & Apple Music." }
                else if op == "list" { o["pl"] = Music.playlists() }
                else if op == "play" { o["played"] = Music.play(id, shuffle: sh) }
                guard let data = try? JSONSerialization.data(withJSONObject: o), let js = String(data: data, encoding: .utf8) else { return }
                web?.evaluateJavaScript("window.__dmMusic && window.__dmMusic(\(js))", completionHandler: nil)
            }
        case "wxloc":
            // Roughly where you are (the hospital in Places, else one fix), for weather and daylight.
            let web = m.webView
            Where.shared.find { [weak web] la, lo, src in
                web?.evaluateJavaScript("window.__dmLoc && window.__dmLoc({lat:\(la),lon:\(lo),src:'\(src)'})", completionHandler: nil)
            }
        case "pdf":
            // The weekly report: lay it out as A4 pages and open the share sheet.
            guard let html = d["html"] as? String, let url = Report.pdf(html: html, name: (d["name"] as? String) ?? "DayPulse week.pdf") else { return }
            let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = view
            (presentedViewController ?? self).present(share, animated: true)
        case "aiq":
            // Can this iPhone run Apple's on-device model? The page shows the reason when it can't.
            let st = AI.state()
            let o: [String: Any] = ["ok": st.ok, "why": st.why]
            guard let data = try? JSONSerialization.data(withJSONObject: o), let js = String(data: data, encoding: .utf8) else { return }
            m.webView?.evaluateJavaScript("window.__dmAIState && window.__dmAIState(\(js))", completionHandler: nil)
        case "ai":
            // One question to the on-device model; the answer goes back to the page by its id.
            guard let id = d["id"] as? String, let prompt = d["prompt"] as? String else { return }
            let inst = (d["inst"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? AI.coach
            let kind = (d["kind"] as? String) ?? "text"
            let web = m.webView
            Task { @MainActor [weak web] in
                let r = await AI.ask(prompt, inst: inst, kind: kind)
                let o: [String: Any] = r.ok ? ["ok": true, "text": r.text] : ["ok": false, "err": r.text]
                guard let data = try? JSONSerialization.data(withJSONObject: o), let js = String(data: data, encoding: .utf8),
                      let idj = try? JSONSerialization.data(withJSONObject: [id]), let ids = String(data: idj, encoding: .utf8) else { return }
                web?.evaluateJavaScript("window.__dmAI && window.__dmAI(\(ids)[0], \(js))", completionHandler: nil)
            }
        case "haptic":
            // The page's events (log, done, floor, undo…) play the pattern chosen in Settings → Haptics.
            Haptics.play((d["k"] as? String) ?? (d["p"] as? String) ?? "log")
        default:
            break
        }
    }

    /// The iPhone's step counts (last 7 days) to DayPulse, for its steps goal.
    private func sendSteps(to w: WKWebView, force: Bool = false) {
        Steps.read(force: force) { [weak w] map in
            guard let data = try? JSONSerialization.data(withJSONObject: map), let js = String(data: data, encoding: .utf8) else { return }
            w?.evaluateJavaScript("window.__dmSteps && window.__dmSteps(\(js))", completionHandler: nil)
        }
        Steps.motion(force: force) { [weak w] list in
            guard let data = try? JSONSerialization.data(withJSONObject: list), let js = String(data: data, encoding: .utf8) else { return }
            w?.evaluateJavaScript("window.__dmMotion && window.__dmMotion(\(js))", completionHandler: nil)
        }
    }

    private func reloadWidgetsNow() {
        reloadTimer?.invalidate()
        reloadTimer = nil
        lastReload = Date()
        WidgetCenter.shared.reloadAllTimelines()
        ControlCenter.shared.reloadAllControls()
    }

    private func reloadSoon(immediate: Bool = false) {
        reloadTimer?.invalidate()
        if immediate && Date().timeIntervalSince(lastReload) >= 0.35 {
            reloadWidgetsNow()
            return
        }
        reloadTimer = Timer.scheduledTimer(withTimeInterval: 0.35, repeats: false) { [weak self] _ in
            self?.reloadWidgetsNow()
        }
    }

    func background() {
        reloadWidgetsNow()
        Task { await Live.sync() }
    }

    // MARK: - Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url, let scheme = u.scheme?.lowercased() else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        if ["about", "blob", "data"].contains(scheme) { return decisionHandler(.allow) }
        let main = action.targetFrame?.isMainFrame ?? true
        if scheme == "https" || scheme == "http" {
            if u.host == DM.host {
                if main, let other = sideFor(u), let mine = sideOf(webView), other != mine {
                    decisionHandler(.cancel)
                    show(other, url: u)
                    return
                }
                return decisionHandler(.allow)
            }
            if !main { return decisionHandler(.allow) }
        }
        // Everything else (Shortcuts, the App Store, Supabase, mail, phone) opens where it belongs.
        decisionHandler(.cancel)
        UIApplication.shared.open(u)
    }

    func webView(_ webView: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if let h = r.response as? HTTPURLResponse, let cd = h.value(forHTTPHeaderField: "Content-Disposition"), cd.lowercased().contains("attachment") {
            return decisionHandler(.download)
        }
        decisionHandler(r.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url {
            if let s = sideFor(u) { show(s, url: u) } else { UIApplication.shared.open(u) }
        }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pushSafeArea(to: webView)
        reveal(webView)
    }

    // No connection and nothing saved yet (the first open, or the site's offline copy was cleared):
    // a plain screen that says so and tries again, instead of a blank black page.
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        guard e.domain == NSURLErrorDomain, e.code != NSURLErrorCancelled else { return }
        let side = sideOf(webView) ?? .dp
        let home = (side == .dp ? DM.dpURL : DM.pgURL).absoluteString
        let target = (e.userInfo[NSURLErrorFailingURLStringErrorKey] as? String).flatMap { $0.hasPrefix("https://\(DM.host)/") ? $0 : nil } ?? home
        let name = side == .dp ? "DayPulse" : "PG27"
        let html = """
        <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
        body{background:#0b0f14;color:#e5e7eb;font:17px -apple-system,system-ui;display:flex;min-height:90vh;align-items:center;justify-content:center;text-align:center;margin:0;padding:24px}
        h1{font-size:22px;margin:0 0 8px}p{color:#9ca3af;margin:0 0 22px}a{display:inline-block;background:#2dd4bf;color:#04201c;padding:12px 26px;border-radius:14px;font-weight:600;text-decoration:none}
        </style><div><h1>\(name) can't load</h1><p>You're offline, and it hasn't been saved on this iPhone yet. Connect once and it works offline after.</p>
        <a href="\(target)">Try again</a></div><script>addEventListener('online',()=>location.href=\(String(reflecting: target)))</script>
        """
        webView.loadHTMLString(html, baseURL: nil)
        reveal(webView)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.domain == NSURLErrorDomain, e.code == NSURLErrorCancelled { return }
        reveal(webView)
    }

    // MARK: - alert / confirm / prompt

    /// Shown once nothing else is coming or going. The page waits for its answer, so a pop-up that
    /// can't be shown (a screen still sliding in or out) answers by itself instead of freezing it.
    private func present(_ a: UIAlertController, tries: Int = 0, fallback: @escaping () -> Void) {
        var top: UIViewController = self
        while let p = top.presentedViewController, !p.isBeingDismissed { top = p }
        if top.isBeingPresented || top.isBeingDismissed || top.presentedViewController != nil || view.window == nil {
            if tries >= 12 { fallback(); return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                guard let self else { fallback(); return }
                self.present(a, tries: tries + 1, fallback: fallback)
            }
            return
        }
        top.present(a, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a) { completionHandler() }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a) { completionHandler(false) }
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text ?? "") })
        present(a) { completionHandler(nil) }
    }

    // MARK: - Downloads (backups, exports): saved, then the share sheet

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let u = dir.appendingPathComponent(suggestedFilename.isEmpty ? "download" : suggestedFilename)
        downloads[ObjectIdentifier(download)] = u
        completionHandler(u)
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let u = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let vc = UIActivityViewController(activityItems: [u], applicationActivities: nil)
        vc.popoverPresentationController?.sourceView = view
        vc.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        var top: UIViewController = self
        while let p = top.presentedViewController { top = p }
        top.present(vc, animated: true)
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: ObjectIdentifier(download))
    }
}

/// Can the widgets and Controls see the app's data on this install? Shown by the Setup check and in Settings.
enum SetupCheck {
    struct Report { let ok: Bool; let head: String; let text: String; let hasReport: Bool }
    static func report() -> Report {
        Box.hello()
        let report = KC.find("diag.widget").data.flatMap { String(data: $0, encoding: .utf8) }
        let ok = DM.shared
        let head: String
        if DM.groupWorks { head = "Widgets connected through the App Group." }
        else if ok { head = "Widgets connected through the shared Keychain (this install has no App Group)." }
        else if report != nil { head = "The widgets can't read the app's data on this install. The signing gave them no App Group and no Keychain group they share with the app." }
        else { head = "No report from the widgets yet, or they can't leave one here. Add a DoctorMe widget, wait a minute, then open this check again. If it still says this, the widgets can't share data with the app on this install." }
        let fix = ok ? "" : "\n\nIf the widgets show \"Not connected\": Sideloadly with a free Apple ID can't give them a shared space on this install. AltStore or SideStore can: they register an App Group for a free Apple ID."
        let text = "\(head)\(fix)\n\nTHE APP\n\(DM.diagnosis)\n\nTHE WIDGETS\n\(report ?? "no report")"
        return Report(ok: ok, head: head, text: text, hasReport: report != nil)
    }
}
