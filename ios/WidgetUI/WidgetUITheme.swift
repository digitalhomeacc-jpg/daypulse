// Shared presentation tokens, adaptive rendering styles, SF Symbol mappings, formatters, and
// preview containers for DoctorMe's Home Screen widgets, Lock Screen widgets, and Live Activities.
// Presentation-only: zero dependencies on Store, TapIntent, or ActivityKit.
import SwiftUI
import WidgetKit

// MARK: - App Identity & Palette

/// Identifies which web app inside DoctorMe owns a widget or timer tile.
public enum WidgetUIApp: String, Hashable, Sendable, CaseIterable {
    case dayPulse
    case pg27

    public var displayName: String {
        switch self {
        case .dayPulse: return "DayPulse"
        case .pg27: return "PG27"
        }
    }

    public var shortLabel: String {
        switch self {
        case .dayPulse: return "DP"
        case .pg27: return "PG27"
        }
    }

    public var accentHex: String {
        switch self {
        case .dayPulse: return "#4cc9c0"
        case .pg27: return "#818cf8"
        }
    }

    public var accent: Color {
        switch self {
        case .dayPulse: return WidgetUIPalette.dayPulse
        case .pg27: return WidgetUIPalette.pg27
        }
    }
}

/// Colour palette matching DayPulse (css/app.css, js/core.js) and PG27 (js/native.js).
public enum WidgetUIPalette {
    /// Matches existing `widgetBG` (#121214) in ios/Widgets/Common.swift.
    public static let surfaceBase = Color(red: 0.07, green: 0.07, blue: 0.08)

    /// App accents.
    public static let dayPulse = color(hex: "#4cc9c0")
    public static let pg27 = color(hex: "#818cf8")

    /// Semantic accents used across habits, moments, and actions.
    public static let positive = color(hex: "#30d158")
    public static let water = color(hex: "#38bdf8")
    public static let warning = color(hex: "#ff9f0a")
    public static let danger = color(hex: "#ff453a")
    public static let violet = color(hex: "#a78bfa")
    public static let slate = color(hex: "#64748b")

    /// Parses `#RRGGBB` or `#RGB` hex strings safely without colliding with `Color(hex:)`.
    public static func color(
        hex: String?,
        fallback: Color = Color(red: 76.0 / 255.0, green: 201.0 / 255.0, blue: 192.0 / 255.0)
    ) -> Color {
        guard let raw = hex?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else {
            return fallback
        }
        var cleaned = raw.hasPrefix("#") ? String(raw.dropFirst()) : raw
        if cleaned.count == 3 {
            cleaned = cleaned.map { "\($0)\($0)" }.joined()
        }
        guard cleaned.count == 6, let value = UInt64(cleaned, radix: 16) else {
            return fallback
        }
        return Color(
            red: Double((value >> 16) & 0xff) / 255.0,
            green: Double((value >> 8) & 0xff) / 255.0,
            blue: Double(value & 0xff) / 255.0
        )
    }

    public static func accent(for app: WidgetUIApp, hexOverride: String?) -> Color {
        color(hex: hexOverride, fallback: app.accent)
    }
}

// MARK: - Adaptive Rendering (Full Color, Tinted, Clear, Lock Screen)

private struct WidgetUIRenderingOverrideKey: EnvironmentKey {
    static let defaultValue: WidgetRenderingMode? = nil
}

extension EnvironmentValues {
    /// Internal preview hook so `#Preview` blocks can inspect `.accented` (Tinted / Clear)
    /// and `.vibrant` (Lock Screen) without writing to read-only `widgetRenderingMode`.
    var widgetUIRenderingOverride: WidgetRenderingMode? {
        get { self[WidgetUIRenderingOverrideKey.self] }
        set { self[WidgetUIRenderingOverrideKey.self] = newValue }
    }
}

/// Resolves adaptive fills, strokes, and ink colours for `.fullColor`, `.accented` (Tinted / Clear),
/// and `.vibrant` (Lock Screen) widget rendering modes.
public struct WidgetUIStyle: Sendable {
    public let renderingMode: WidgetRenderingMode
    public let accent: Color

    public init(renderingMode: WidgetRenderingMode, accent: Color) {
        self.renderingMode = renderingMode
        self.accent = accent
    }

    public var isFullColor: Bool { renderingMode == .fullColor }
    public var isAccentedOrVibrant: Bool { renderingMode != .fullColor }

    /// Primary ink inside widget surfaces.
    public var primaryInk: Color {
        isFullColor ? .white : .primary
    }

    /// Muted secondary ink that keeps hierarchy even when Clear/Tinted flattens hues.
    public var secondaryInk: Color {
        isFullColor ? Color.white.opacity(0.64) : .secondary
    }

    /// Subtle tertiary ink for low-priority labels.
    public var tertiaryInk: Color {
        isFullColor ? Color.white.opacity(0.42) : Color.primary.opacity(0.42)
    }

    /// Foreground colour for accented numbers, rings, and active icons.
    public var accentInk: Color {
        isFullColor ? accent : .primary
    }

    /// Background for interactive tiles (checklist rows, timer switchboard tiles).
    public func tileFill(active: Bool) -> Color {
        if isFullColor {
            return active ? accent.opacity(0.20) : Color.white.opacity(0.07)
        }
        return active ? Color.primary.opacity(0.18) : Color.primary.opacity(0.08)
    }

    /// Crisp border around interactive tiles.
    public func tileBorder(active: Bool) -> Color {
        if isFullColor {
            return active ? accent.opacity(0.75) : Color.white.opacity(0.10)
        }
        return active ? Color.primary.opacity(0.42) : Color.primary.opacity(0.14)
    }

    /// Background for prominent action buttons (+, Start, Stop).
    public func pillFill(prominent: Bool = true) -> Color {
        if isFullColor {
            return prominent ? accent.opacity(0.24) : Color.white.opacity(0.10)
        }
        return prominent ? Color.primary.opacity(0.20) : Color.primary.opacity(0.09)
    }

    /// Border around prominent action buttons.
    public func pillBorder(prominent: Bool = true) -> Color {
        if isFullColor {
            return prominent ? accent.opacity(0.70) : Color.white.opacity(0.14)
        }
        return prominent ? Color.primary.opacity(0.45) : Color.primary.opacity(0.16)
    }

    /// Unfilled track behind progress bars, pips, and rings.
    public var trackColor: Color {
        isFullColor ? Color.white.opacity(0.14) : Color.primary.opacity(0.18)
    }

    /// Subtle badge background used in Lock Screen / Live Activity headers.
    public func badgeFill(tint: Color) -> Color {
        isFullColor ? tint.opacity(0.20) : Color.primary.opacity(0.16)
    }
}

/// Adaptive container background for `.containerBackground(for: .widget)`.
/// Renders the charcoal card with a subtle app-tinted glow in `.fullColor`, and clears out
/// cleanly in Tinted / Clear / Vibrant modes so system glass & wallpaper tints take over.
public struct WidgetUIBackground: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let app: WidgetUIApp
    public let accentOverride: Color?

    public init(app: WidgetUIApp, accentOverride: Color? = nil) {
        self.app = app
        self.accentOverride = accentOverride
    }

    private var effectiveMode: WidgetRenderingMode {
        renderingOverride ?? systemRenderingMode
    }

    public var body: some View {
        if effectiveMode == .fullColor {
            let tint = accentOverride ?? app.accent
            ZStack {
                WidgetUIPalette.surfaceBase
                RadialGradient(
                    colors: [tint.opacity(0.16), tint.opacity(0.03), .clear],
                    center: .topLeading,
                    startRadius: 4,
                    endRadius: 210
                )
            }
        } else {
            Color.clear
        }
    }
}

// MARK: - SF Symbol Mapping

/// Maps DayPulse / PG27 snapshot keys or emojis to crisp monochrome SF Symbols
/// that adapt cleanly across Full Color, Tinted, Clear, and Lock Screen rendering modes.
public enum WidgetUISymbols {
    public static func symbol(forKey key: String?, emoji: String? = nil, fallback: String = "circle.fill") -> String {
        if let rawKey = key?.lowercased().trimmingCharacters(in: .whitespacesAndNewlines), !rawKey.isEmpty {
            let normalized = rawKey
                .replacingOccurrences(of: "toggle:", with: "")
                .replacingOccurrences(of: "focus:", with: "")
            switch normalized {
            // DayPulse tracked items (neutral keys)
            case "coffee", "break": return "cup.and.saucer.fill"
            case "walk": return "figure.walk"
            case "drift": return "hourglass"
            case "habit": return "checkmark.circle.fill"
            case "water": return "drop.fill"
            case "urge_resisted", "urge": return "shield.checkmark.fill"
            case "shutdown": return "moon.stars.fill"
            // DayPulse moments
            case "duty": return "stethoscope"
            case "study": return "book.fill"
            case "gym": return "dumbbell.fill"
            case "craft": return "guitars.fill"
            case "social": return "person.2.fill"
            case "games": return "gamecontroller.fill"
            case "sleep": return "bed.double.fill"
            case "routine": return "shower.fill"
            // DayPulse Floor items
            case "floor:up", "up": return "bed.double.fill"
            case "floor:brush", "brush": return "sparkles"
            case "floor:shower", "shower": return "shower.fill"
            case "floor:room", "room": return "square.grid.2x2.fill"
            case "floor:am", "am": return "sun.max.fill"
            case "floor:pm", "pm": return "moon.fill"
            case "floor:fuel", "fuel": return "fork.knife"
            // PG27 study modes & Live Activities
            case "qbank": return "checklist"
            case "anki": return "rectangle.stack.fill"
            case "pyq": return "doc.text.fill"
            case "notes": return "book.closed.fill"
            case "other": return "books.vertical.fill"
            case "lecture": return "play.rectangle.fill"
            case "order": return "bag.fill"
            default: break
            }
        }

        if let e = emoji?.trimmingCharacters(in: .whitespacesAndNewlines), !e.isEmpty {
            switch e {
            case "🚶": return "figure.walk"
            case "⏳": return "hourglass"
            case "💧": return "drop.fill"
            case "🛡️", "🛡": return "shield.checkmark.fill"
            case "🌙": return "moon.stars.fill"
            case "🩺": return "stethoscope"
            case "📚": return "book.fill"
            case "🏋️", "🏋": return "dumbbell.fill"
            case "🎸": return "guitars.fill"
            case "🫂": return "person.2.fill"
            case "🚿": return "shower.fill"
            case "✅": return "checklist"
            case "🗂️", "🗂": return "rectangle.stack.fill"
            case "📄": return "doc.text.fill"
            case "📒": return "book.closed.fill"
            case "🎬": return "play.rectangle.fill"
            case "☕": return "cup.and.saucer.fill"
            case "🛵": return "bag.fill"
            case "🛏️", "🛏": return "bed.double.fill"
            case "🪥": return "sparkles"
            case "🧹": return "square.grid.2x2.fill"
            case "☀️", "☀": return "sun.max.fill"
            case "🍛", "🍱": return "fork.knife"
            case "⏱", "⏱️": return "timer"
            default: break
            }
        }

        return fallback
    }
}

// MARK: - Formatting Helpers

public enum WidgetUIFormat {
    public static func shortDuration(minutes: Int) -> String {
        let clamped = max(0, minutes)
        if clamped >= 60 {
            let h = clamped / 60
            let m = clamped % 60
            return m > 0 ? "\(h)h \(String(format: "%02d", m))m" : "\(h)h"
        }
        return "\(clamped)m"
    }

    public static func count(_ value: Double, unit: String = "") -> String {
        switch unit {
        case "ml":
            return waterLiters(Int(value.rounded()))
        case "min":
            return shortDuration(minutes: Int(value.rounded()))
        default:
            if abs(value - value.rounded()) < 0.05 {
                return "\(Int(value.rounded()))"
            }
            return String(format: "%.1f", value)
        }
    }

    public static func waterLiters(_ ml: Int) -> String {
        let clamped = max(0, ml)
        if clamped >= 1000 {
            let liters = Double(clamped) / 1000.0
            if clamped % 1000 == 0 {
                return "\(clamped / 1000)L"
            }
            if clamped % 100 == 0 {
                return String(format: "%.1fL", liters)
            }
            return String(format: "%.2fL", liters)
        }
        return "\(clamped)ml"
    }

    public static func waterCompact(_ ml: Int) -> String {
        let clamped = max(0, ml)
        let liters = Double(clamped) / 1000.0
        return String(format: "%.1fL", liters)
    }

    public static func clock(seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded(.down)))
        let h = total / 3600
        let m = (total / 60) % 60
        let s = total % 60
        if h > 0 {
            return "\(h):\(String(format: "%02d", m)):\(String(format: "%02d", s))"
        }
        return "\(m):\(String(format: "%02d", s))"
    }

    public static func shortTime(_ date: Date) -> String {
        let comps = Calendar.current.dateComponents([.hour, .minute], from: date)
        let hour24 = comps.hour ?? 0
        let minute = comps.minute ?? 0
        let hour12 = hour24 % 12 == 0 ? 12 : hour24 % 12
        let suffix = hour24 < 12 ? "a" : "p"
        return "\(hour12):\(String(format: "%02d", minute))\(suffix)"
    }
}

// MARK: - Privacy Guard Fallback

/// Neutral fallback shown if a private item (`isPrivate == true`) is ever passed directly
/// into a single-item widget view. Private items are always omitted from multi-item widgets.
public struct WidgetUIPrivatePlaceholderView: View {
    public init() {}

    public var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "lock.shield.fill")
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(.secondary)
            Text("Hidden")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - Preview Support (Internal)

enum WidgetUIPreviewSize {
    case small
    case medium
    case large
    case accessoryCircular
    case accessoryRectangular

    var size: CGSize {
        switch self {
        case .small: return CGSize(width: 169, height: 169)
        case .medium: return CGSize(width: 360, height: 169)
        case .large: return CGSize(width: 360, height: 376)
        case .accessoryCircular: return CGSize(width: 60, height: 60)
        case .accessoryRectangular: return CGSize(width: 164, height: 60)
        }
    }

    var cornerRadius: CGFloat {
        switch self {
        case .small, .medium, .large: return 24
        case .accessoryCircular: return 30
        case .accessoryRectangular: return 14
        }
    }

    var padding: CGFloat {
        switch self {
        case .small, .medium, .large: return 14
        case .accessoryCircular, .accessoryRectangular: return 0
        }
    }
}

enum WidgetUIPreviewMode {
    case fullColor
    case tinted(Color)
    case clear
    case lockScreen
}

struct WidgetUIPreviewCard<Content: View>: View {
    let app: WidgetUIApp
    let size: WidgetUIPreviewSize
    let mode: WidgetUIPreviewMode
    @ViewBuilder let content: () -> Content

    init(
        app: WidgetUIApp = .dayPulse,
        size: WidgetUIPreviewSize,
        mode: WidgetUIPreviewMode = .fullColor,
        @ViewBuilder content: @escaping () -> Content
    ) {
        self.app = app
        self.size = size
        self.mode = mode
        self.content = content
    }

    var body: some View {
        ZStack {
            backdrop
            cardContent
                .padding(size.padding)
                .frame(width: size.size.width, height: size.size.height)
                .background(cardBackground)
                .clipShape(RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous))
                .overlay(cardStroke)
        }
        .frame(width: size.size.width + 32, height: size.size.height + 32)
    }

    @ViewBuilder
    private var backdrop: some View {
        switch mode {
        case .fullColor:
            Color.black
        case .tinted(let tint):
            LinearGradient(
                colors: [tint.opacity(0.28), Color(white: 0.08)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        case .clear:
            LinearGradient(
                colors: [
                    Color(red: 0.14, green: 0.24, blue: 0.36),
                    Color(red: 0.10, green: 0.14, blue: 0.24)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        case .lockScreen:
            LinearGradient(
                colors: [Color(red: 0.08, green: 0.11, blue: 0.18), Color.black],
                startPoint: .top,
                endPoint: .bottom
            )
        }
    }

    @ViewBuilder
    private var cardContent: some View {
        switch mode {
        case .fullColor:
            content()
                .environment(\.colorScheme, .dark)
                .environment(\.widgetUIRenderingOverride, .fullColor)
        case .tinted(let tint):
            content()
                .foregroundStyle(tint)
                .environment(\.colorScheme, .dark)
                .environment(\.widgetUIRenderingOverride, .accented)
        case .clear:
            content()
                .foregroundStyle(.white)
                .environment(\.colorScheme, .dark)
                .environment(\.widgetUIRenderingOverride, .accented)
        case .lockScreen:
            content()
                .foregroundStyle(.white)
                .environment(\.colorScheme, .dark)
                .environment(\.widgetUIRenderingOverride, .vibrant)
        }
    }

    @ViewBuilder
    private var cardBackground: some View {
        switch mode {
        case .fullColor:
            WidgetUIBackground(app: app)
                .environment(\.widgetUIRenderingOverride, .fullColor)
        case .tinted(let tint):
            RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous)
                .fill(tint.opacity(0.16))
        case .clear:
            RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous)
                .fill(.ultraThinMaterial)
        case .lockScreen:
            Color.clear
        }
    }

    @ViewBuilder
    private var cardStroke: some View {
        switch mode {
        case .fullColor:
            RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous)
                .stroke(Color.white.opacity(0.08), lineWidth: 0.5)
        case .tinted(let tint):
            RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous)
                .stroke(tint.opacity(0.35), lineWidth: 1)
        case .clear:
            RoundedRectangle(cornerRadius: size.cornerRadius, style: .continuous)
                .stroke(Color.white.opacity(0.28), lineWidth: 0.75)
        case .lockScreen:
            EmptyView()
        }
    }
}

#Preview("WidgetUI Theme Preview Check") {
    HStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
            VStack(alignment: .leading, spacing: 6) {
                Label("DayPulse", systemImage: WidgetUISymbols.symbol(forKey: "study"))
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(WidgetUIPalette.dayPulse)
                Spacer()
                Text("3:45")
                    .font(.system(size: 32, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        WidgetUIPreviewCard(app: .pg27, size: .small, mode: .fullColor) {
            VStack(alignment: .leading, spacing: 6) {
                Label("PG27", systemImage: WidgetUISymbols.symbol(forKey: "qbank"))
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(WidgetUIPalette.pg27)
                Spacer()
                Text("42m")
                    .font(.system(size: 32, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
    .padding()
    .background(Color.black)
}
