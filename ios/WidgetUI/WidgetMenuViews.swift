// Multi-level interactive menu presentation views for Home Screen widgets (Small: 1 level,
// Medium: up to 2 levels, Large: up to 3 levels). Designed for instant first-tap logging
// followed by optional detail drill-down, with back arrow, breadcrumb, Done button, and
// big tap targets that adapt cleanly across Full Color, Tinted, and Clear Home Screen styles.
import SwiftUI
import WidgetKit

// MARK: - Plain Input Models

public struct WidgetMenuOptionInput: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let subtitle: String?
    public let symbolName: String?
    public let accentHex: String?
    public let isSelected: Bool
    public let hasChildren: Bool
    public let isPrivate: Bool

    public init(
        id: String,
        title: String,
        subtitle: String? = nil,
        symbolName: String? = nil,
        accentHex: String? = nil,
        isSelected: Bool = false,
        hasChildren: Bool = false,
        isPrivate: Bool = false
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.symbolName = symbolName
        self.accentHex = accentHex
        self.isSelected = isSelected
        self.hasChildren = hasChildren
        self.isPrivate = isPrivate
    }
}

public struct WidgetMenuLevelInput: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let breadcrumb: [String]
    /// Short confirmation shown after the first tap logs immediately (e.g. `"Logged +250 ml"`).
    public let loggedNotice: String?
    public let options: [WidgetMenuOptionInput]
    public let canGoBack: Bool
    public let app: WidgetUIApp
    public let accentHex: String?

    public init(
        id: String,
        title: String,
        breadcrumb: [String],
        loggedNotice: String? = nil,
        options: [WidgetMenuOptionInput],
        canGoBack: Bool = true,
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil
    ) {
        self.id = id
        self.title = title
        self.breadcrumb = breadcrumb
        self.loggedNotice = loggedNotice
        self.options = options
        self.canGoBack = canGoBack
        self.app = app
        self.accentHex = accentHex
    }
}

public struct WidgetMenuStateInput: Hashable, Sendable {
    public let app: WidgetUIApp
    public let accentHex: String?
    /// Ordered from shallowest visible level to deepest active level.
    public let levels: [WidgetMenuLevelInput]

    public init(
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil,
        levels: [WidgetMenuLevelInput]
    ) {
        self.app = app
        self.accentHex = accentHex
        self.levels = levels
    }
}

public enum WidgetMenuLayoutSize: Hashable, Sendable {
    case automatic
    case small
    case medium
    case large

    func maxLevels(for widgetFamily: WidgetFamily) -> Int {
        switch self {
        case .automatic:
            switch widgetFamily {
            case .systemSmall: return 1
            case .systemMedium: return 2
            case .systemLarge, .systemExtraLarge: return 3
            default: return 1
            }
        case .small: return 1
        case .medium: return 2
        case .large: return 3
        }
    }
}

// MARK: - Chrome & Option Labels

public struct WidgetMenuBackLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let enabled: Bool
    public let accent: Color

    public init(enabled: Bool = true, accent: Color = WidgetUIPalette.dayPulse) {
        self.enabled = enabled
        self.accent = accent
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: accent)
    }

    public var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .fill(style.pillFill(prominent: false))
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .stroke(style.pillBorder(prominent: false), lineWidth: 0.75)
            Image(systemName: "chevron.left")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(enabled ? style.primaryInk : style.tertiaryInk)
        }
        .frame(width: 26, height: 26)
        .opacity(enabled ? 1.0 : 0.5)
        .accessibilityLabel("Back")
    }
}

public struct WidgetMenuDoneLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let title: String
    public let accent: Color

    public init(title: String = "Done", accent: Color = WidgetUIPalette.dayPulse) {
        self.title = title
        self.accent = accent
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: accent)
    }

    public var body: some View {
        Text(title)
            .font(.system(size: 11, weight: .bold, design: .rounded))
            .foregroundStyle(style.primaryInk)
            .widgetAccentable()
            .padding(.horizontal, 9)
            .frame(minHeight: 26)
            .background(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(style.pillFill(prominent: true))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(style.pillBorder(prominent: true), lineWidth: 1.0)
                    .widgetAccentable()
            )
            .accessibilityLabel(title)
    }
}

public struct WidgetMenuOptionLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let option: WidgetMenuOptionInput
    public let fallbackAccent: Color
    public let isCompact: Bool

    public init(
        option: WidgetMenuOptionInput,
        fallbackAccent: Color = WidgetUIPalette.dayPulse,
        isCompact: Bool = false
    ) {
        self.option = option
        self.fallbackAccent = fallbackAccent
        self.isCompact = isCompact
    }

    private var effectiveAccent: Color {
        WidgetUIPalette.color(hex: option.accentHex, fallback: fallbackAccent)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: effectiveAccent)
    }

    public var body: some View {
        let highlighted = option.isSelected || option.accentHex != nil

        HStack(spacing: isCompact ? 4 : 6) {
            if let symbol = option.symbolName, !symbol.isEmpty {
                Image(systemName: symbol)
                    .font(.system(size: isCompact ? 11.5 : 12.5, weight: .semibold))
                    .foregroundStyle(highlighted ? style.accentInk : style.secondaryInk)
                    .widgetAccentable(highlighted)
            }

            VStack(alignment: .leading, spacing: 0) {
                Text(option.title)
                    .font(.system(size: isCompact ? 12 : 12.5, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.primaryInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.72)

                if let sub = option.subtitle, !sub.isEmpty {
                    Text(sub)
                        .font(.system(size: 9.5, weight: .medium, design: .rounded))
                        .foregroundStyle(style.secondaryInk)
                        .lineLimit(1)
                }
            }

            Spacer(minLength: 2)

            if option.isSelected {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: isCompact ? 11.5 : 12.5, weight: .semibold))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
            } else if option.hasChildren {
                Image(systemName: "chevron.right")
                    .font(.system(size: 9.5, weight: .semibold))
                    .foregroundStyle(style.tertiaryInk)
            }
        }
        .padding(.horizontal, isCompact ? 8 : 9)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: 11, style: .continuous)
                .fill(style.tileFill(active: option.isSelected))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 11, style: .continuous)
                .stroke(
                    option.isSelected
                        ? style.tileBorder(active: true)
                        : (option.accentHex != nil ? style.pillBorder(prominent: false) : style.tileBorder(active: false)),
                    lineWidth: option.isSelected ? 1.4 : 0.85
                )
                .widgetAccentable(option.isSelected)
        )
        .accessibilityLabel(option.isSelected ? "\(option.title), selected" : option.title)
    }
}

// MARK: - Single Menu Level Card

public struct WidgetMenuLevelCard<BackButton: View, DoneButton: View, OptionButton: View>: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let level: WidgetMenuLevelInput
    public let isWide: Bool
    public let showContainer: Bool
    private let backButton: (WidgetMenuLevelInput, WidgetMenuBackLabel) -> BackButton
    private let doneButton: (WidgetMenuLevelInput, WidgetMenuDoneLabel) -> DoneButton
    private let optionButton: (WidgetMenuLevelInput, WidgetMenuOptionInput, WidgetMenuOptionLabel) -> OptionButton

    public init(
        level: WidgetMenuLevelInput,
        isWide: Bool = true,
        showContainer: Bool = false,
        @ViewBuilder backButton: @escaping (WidgetMenuLevelInput, WidgetMenuBackLabel) -> BackButton,
        @ViewBuilder doneButton: @escaping (WidgetMenuLevelInput, WidgetMenuDoneLabel) -> DoneButton,
        @ViewBuilder optionButton: @escaping (WidgetMenuLevelInput, WidgetMenuOptionInput, WidgetMenuOptionLabel) -> OptionButton
    ) {
        self.level = level
        self.isWide = isWide
        self.showContainer = showContainer
        self.backButton = backButton
        self.doneButton = doneButton
        self.optionButton = optionButton
    }

    private var effectiveAccent: Color {
        WidgetUIPalette.accent(for: level.app, hexOverride: level.accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: effectiveAccent)
    }

    private var visibleOptions: [WidgetMenuOptionInput] {
        Array(level.options.filter { !$0.isPrivate }.prefix(6))
    }

    private var breadcrumbText: String {
        let joined = level.breadcrumb.filter { !$0.isEmpty }.joined(separator: " › ")
        return joined.isEmpty ? level.title : joined
    }

    private var columnCount: Int {
        let count = visibleOptions.count
        if count <= 1 { return 1 }
        if isWide {
            if count <= 3 { return count }
            if count == 4 {
                let allShort = visibleOptions.allSatisfy { $0.title.count <= 6 && $0.symbolName == nil }
                return allShort ? 4 : 2
            }
            return 3
        } else {
            return count <= 3 ? 1 : 2
        }
    }

    public var body: some View {
        let opts = visibleOptions
        let cols = max(1, columnCount)
        let rows = max(1, (opts.count + cols - 1) / cols)
        let compactTiles = !isWide && cols >= 2

        VStack(alignment: .leading, spacing: showContainer ? 5 : 6) {
            headerRow
            VStack(spacing: 5) {
                ForEach(0..<rows, id: \.self) { row in
                    HStack(spacing: 5) {
                        ForEach(0..<cols, id: \.self) { col in
                            let idx = row * cols + col
                            if idx < opts.count {
                                let opt = opts[idx]
                                optionButton(
                                    level,
                                    opt,
                                    WidgetMenuOptionLabel(
                                        option: opt,
                                        fallbackAccent: effectiveAccent,
                                        isCompact: compactTiles
                                    )
                                )
                            } else {
                                Color.clear
                                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                            }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .padding(showContainer ? 7 : 0)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(showContainer ? style.tileFill(active: false).opacity(0.65) : .clear)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(showContainer ? style.tileBorder(active: false) : .clear, lineWidth: 0.75)
        )
    }

    private var headerRow: some View {
        HStack(spacing: 5) {
            backButton(level, WidgetMenuBackLabel(enabled: level.canGoBack, accent: effectiveAccent))

            VStack(alignment: .leading, spacing: 0) {
                Text(breadcrumbText)
                    .font(.system(size: 10.5, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(style.secondaryInk)
                    .lineLimit(1)
                    .truncationMode(.head)

                if !isWide, let notice = level.loggedNotice, !notice.isEmpty {
                    HStack(spacing: 3) {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 8.5, weight: .bold))
                        Text(notice)
                            .font(.system(size: 9.5, weight: .semibold, design: .rounded))
                            .monospacedDigit()
                            .lineLimit(1)
                    }
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
                }
            }

            Spacer(minLength: 2)

            if isWide, let notice = level.loggedNotice, !notice.isEmpty {
                HStack(spacing: 3) {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.system(size: 9, weight: .bold))
                    Text(notice)
                        .font(.system(size: 10, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .lineLimit(1)
                }
                .foregroundStyle(style.accentInk)
                .padding(.horizontal, 6)
                .padding(.vertical, 3)
                .background(Capsule().fill(style.badgeFill(tint: effectiveAccent)))
                .widgetAccentable()
            }

            doneButton(level, WidgetMenuDoneLabel(accent: effectiveAccent))
        }
    }
}

public extension WidgetMenuLevelCard
where BackButton == WidgetMenuBackLabel,
      DoneButton == WidgetMenuDoneLabel,
      OptionButton == WidgetMenuOptionLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(
        level: WidgetMenuLevelInput,
        isWide: Bool = true,
        showContainer: Bool = false
    ) {
        self.init(
            level: level,
            isWide: isWide,
            showContainer: showContainer,
            backButton: { _, label in label },
            doneButton: { _, label in label },
            optionButton: { _, _, label in label }
        )
    }
}

// MARK: - Multi-Level Widget Menu Container

public struct WidgetMenuView<BackButton: View, DoneButton: View, OptionButton: View>: View {
    @Environment(\.widgetFamily) private var widgetFamily
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let state: WidgetMenuStateInput
    public let layout: WidgetMenuLayoutSize
    private let backButton: (WidgetMenuLevelInput, WidgetMenuBackLabel) -> BackButton
    private let doneButton: (WidgetMenuLevelInput, WidgetMenuDoneLabel) -> DoneButton
    private let optionButton: (WidgetMenuLevelInput, WidgetMenuOptionInput, WidgetMenuOptionLabel) -> OptionButton

    public init(
        state: WidgetMenuStateInput,
        layout: WidgetMenuLayoutSize = .automatic,
        @ViewBuilder backButton: @escaping (WidgetMenuLevelInput, WidgetMenuBackLabel) -> BackButton,
        @ViewBuilder doneButton: @escaping (WidgetMenuLevelInput, WidgetMenuDoneLabel) -> DoneButton,
        @ViewBuilder optionButton: @escaping (WidgetMenuLevelInput, WidgetMenuOptionInput, WidgetMenuOptionLabel) -> OptionButton
    ) {
        self.state = state
        self.layout = layout
        self.backButton = backButton
        self.doneButton = doneButton
        self.optionButton = optionButton
    }

    private var maxVisibleLevels: Int {
        layout.maxLevels(for: widgetFamily)
    }

    private var visibleLevels: [WidgetMenuLevelInput] {
        Array(state.levels.suffix(maxVisibleLevels))
    }

    private var effectiveAccent: Color {
        WidgetUIPalette.accent(for: state.app, hexOverride: state.accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: effectiveAccent)
    }

    public var body: some View {
        let levels = visibleLevels
        if levels.isEmpty {
            VStack(spacing: 6) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
                Text("Logged")
                    .font(.system(size: 14, weight: .semibold, design: .rounded))
                    .foregroundStyle(style.primaryInk)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if maxVisibleLevels == 1, let current = levels.last {
            levelCard(current, isWide: false, showContainer: false)
        } else if maxVisibleLevels == 2 {
            if levels.count == 1, let only = levels.first {
                levelCard(only, isWide: true, showContainer: false)
            } else {
                HStack(spacing: 7) {
                    ForEach(levels) { level in
                        levelCard(level, isWide: false, showContainer: true)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        } else {
            let showBoxes = levels.count > 1
            VStack(spacing: 7) {
                ForEach(levels) { level in
                    levelCard(level, isWide: true, showContainer: showBoxes)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func levelCard(_ level: WidgetMenuLevelInput, isWide: Bool, showContainer: Bool) -> some View {
        WidgetMenuLevelCard(
            level: level,
            isWide: isWide,
            showContainer: showContainer,
            backButton: backButton,
            doneButton: doneButton,
            optionButton: optionButton
        )
    }
}

public extension WidgetMenuView
where BackButton == WidgetMenuBackLabel,
      DoneButton == WidgetMenuDoneLabel,
      OptionButton == WidgetMenuOptionLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(state: WidgetMenuStateInput, layout: WidgetMenuLayoutSize = .automatic) {
        self.init(
            state: state,
            layout: layout,
            backButton: { _, label in label },
            doneButton: { _, label in label },
            optionButton: { _, _, label in label }
        )
    }
}
