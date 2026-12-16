// The Menu widget: DayPulse's or PG27's options, opened in place. Small shows the level you're on;
// medium shows it next to the one above it; large shows up to three. A pick logs at once and the
// menu closes with "✓" on it. Back and Done step out. The tree is in ios/Shared/Menu.swift.
import SwiftUI
import WidgetKit
import AppIntents

struct MenuWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: Menu.kind, intent: AppPickConfig.self, provider: AppPickProvider()) { e in
            gate(e) { MenuWidgetView(e: e) }
                .containerBackground(for: .widget) { WidgetUIBackground(app: e.app.ui) }
                .widgetURL(URL(string: "doctorme://\(e.app.key)"))
        }
        .configurationDisplayName("Menu")
        .description("Tap an option, then pick: water, a habit and its price, a timer, the Floor, food. Or a PG27 session.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct MenuWidgetView: View {
    let e: PickEntry

    var body: some View {
        let app = e.app.key, st = Menu.state(app), root = Menu.root(app)
        let state = WidgetMenuStateInput(app: e.app.ui, levels: levels(root: root, open: st.open, notice: Menu.notice(st)))
        WidgetMenuView(state: state) { level, label in
            if level.canGoBack { Button(intent: MenuIntent(app: app, act: "back", node: level.id)) { label }.buttonStyle(.plain) }
            else { label }
        } doneButton: { _, label in
            Button(intent: MenuIntent(app: app, act: "done", node: "")) { label }.buttonStyle(.plain)
        } optionButton: { _, opt, label in
            if let n = Menu.node(opt.id, in: root) {
                if n.children.isEmpty {
                    Button(intent: MenuIntent(app: app, act: "log", node: n.id, kind: n.kind, note: n.note, fx: n.fx, label: n.title)) { label }.buttonStyle(.plain)
                } else {
                    Button(intent: MenuIntent(app: app, act: "open", node: n.id)) { label }.buttonStyle(.plain)
                }
            } else {
                label
            }
        }
    }

    /// The root, then each open branch below it. A branch that's gone (done, renamed) just closes.
    private func levels(root: [MenuNode], open: String, notice: String?) -> [WidgetMenuLevelInput] {
        let name = e.app.ui.displayName
        let parts = open.split(separator: "/").map(String.init)
        func path(_ i: Int) -> String { parts[0...i].joined(separator: "/") }
        func options(_ nodes: [MenuNode], selected: String?) -> [WidgetMenuOptionInput] {
            nodes.map { WidgetMenuOptionInput(id: $0.id, title: $0.title, subtitle: $0.sub, symbolName: $0.symbol, accentHex: $0.color,
                                              isSelected: $0.id == selected, hasChildren: !$0.children.isEmpty) }
        }
        var out = [WidgetMenuLevelInput(id: "", title: name, breadcrumb: [name], options: options(root, selected: parts.isEmpty ? nil : path(0)),
                                        canGoBack: false, app: e.app.ui)]
        var nodes = root, trail = [name]
        for i in parts.indices {
            guard let n = nodes.first(where: { $0.id == path(i) }), !n.children.isEmpty else { break }
            trail.append(n.title)
            nodes = n.children
            out.append(WidgetMenuLevelInput(id: n.id, title: n.title, breadcrumb: trail,
                                            options: options(n.children, selected: i + 1 < parts.count ? path(i + 1) : nil), canGoBack: true, app: e.app.ui))
        }
        // The pick's "✓" shows on the level you're looking at.
        if let notice, let last = out.popLast() {
            out.append(WidgetMenuLevelInput(id: last.id, title: last.title, breadcrumb: last.breadcrumb, loggedNotice: notice,
                                            options: last.options, canGoBack: last.canGoBack, app: last.app))
        }
        return out
    }
}
