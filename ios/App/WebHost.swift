// The app's one screen: DayPulse and PG27, each in its own web view, loaded from the same site as
// the Home Screen apps (so every update reaches here too). Both share one store: same sign-ins,
// same data. A link from one to the other switches views instead of leaving. The pages talk to the
// app through window.webkit.messageHandlers.dm (see js/native.js in each repo).
import UIKit
import WebKit
import WidgetKit

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

final class WebHost: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    enum Side { case dp, pg }
    static weak var current: WebHost?

    private var views: [Side: WKWebView] = [:]
    private(set) var side: Side = .dp
    private var downloads: [ObjectIdentifier: URL] = [:]
    private var reloadTimer: Timer?

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        WebHost.current = self
        NotificationCenter.default.addObserver(self, selector: #selector(tapsArrived), name: .dmTaps, object: nil)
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
        w.navigationDelegate = self
        w.uiDelegate = self
        if #available(iOS 16.4, *) { w.isInspectable = true }
        view.addSubview(w)
        w.load(URLRequest(url: url ?? (s == .dp ? DM.dpURL : DM.pgURL)))
        return w
    }

    func show(_ s: Side, url: URL?) {
        if let w = views[s] {
            // A plain "open the app" link doesn't reload it; one that points somewhere does.
            if let u = url, u.query != nil || u.fragment != nil { w.load(URLRequest(url: u)) }
        } else {
            views[s] = make(s, url: url)
        }
        side = s
        for (k, v) in views { v.isHidden = k != s }
        if let w = views[s] { view.bringSubviewToFront(w) }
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
        let s: Side = u.host == "pg" ? .pg : .dp
        var c = URLComponents(url: s == .dp ? DM.dpURL : DM.pgURL, resolvingAgainstBaseURL: false)!
        c.query = URLComponents(url: u, resolvingAgainstBaseURL: false)?.query
        c.fragment = u.fragment
        show(s, url: c.url)
    }
    func open(shortcut type: String) { show(type.hasSuffix(".pg") ? .pg : .dp, url: nil) }

    // Back from the background: each page takes in widget taps and sends a fresh snapshot.
    func foreground() {
        setupCheck(force: false)
        poke()
        Task { await Live.sync() }
    }
    @objc private func tapsArrived() { poke() }

    // Setup check: can the widgets and Controls see the app's data on this install? Shown once a
    // launch when they can't (and at doctorme://check any time), with what this install allows.
    private var checked = false
    func setupCheck(force: Bool) {
        if !force && (checked || DM.shared) { return }
        checked = true
        let ok = DM.shared
        let head = ok ? (DM.channel == "group" ? "Widgets connected through the App Group." : "Widgets connected through the shared Keychain (this install has no App Group).")
            : "The widgets and Controls can't see the app's data on this install: the signing gave it no App Group and no shared Keychain. The app, the Lock Screen timers and the reminders still work."
        let fix = ok ? "" : "\n\nFix: install DoctorMe.ipa with AltStore or SideStore (free, same Apple ID). They register the App Group for a free Apple ID; Sideloadly doesn't offer that. Delete this copy first: your data is on the server and in each app's own storage, so sign in again after."
        let a = UIAlertController(title: ok ? "Setup check: OK" : "Setup check: widgets not connected", message: "\(head)\(fix)\n\n\(DM.diagnosis)", preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Copy details", style: .default) { _ in UIPasteboard.general.string = DM.diagnosis })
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
            Alarms.sync()
            Task { await Live.sync() }
            reloadSoon()
        case "drain":
            guard let app = d["app"] as? String, let w = m.webView else { return }
            let list = Store.taps().filter { ($0["app"] as? String) == app }
            guard !list.isEmpty, let data = try? JSONSerialization.data(withJSONObject: list), let js = String(data: data, encoding: .utf8) else { return }
            w.evaluateJavaScript("window.__dmTaps && window.__dmTaps(\(js))", completionHandler: nil)
        case "ack":
            if let ids = d["ids"] as? [String] { Store.ack(ids) }
        case "haptic":
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        default:
            break
        }
    }

    private func reloadSoon() {
        reloadTimer?.invalidate()
        reloadTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: false) { _ in
            WidgetCenter.shared.reloadAllTimelines()
            ControlCenter.shared.reloadAllControls()
        }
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

    // MARK: - alert / confirm / prompt

    private func present(_ a: UIAlertController) {
        var top: UIViewController = self
        while let p = top.presentedViewController { top = p }
        top.present(a, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text ?? "") })
        present(a)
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
