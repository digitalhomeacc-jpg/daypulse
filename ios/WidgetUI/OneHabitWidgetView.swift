// Small one-habit widget: today's count against its cap in large rolling digits,
// time since the last log, and a large + tap area. Uses stealth names and never renders
// habits marked as private.
import SwiftUI
import WidgetKit

// MARK: - Input Model

public struct OneHabitInput: Identifiable, Hashable, Sendable {
    public let id: String
    /// Stealth, neutral name (never a private or sensitive title).
    public let name: String
    /// SF Symbol name (resolved via `WidgetUISymbols`).
    public let symbolName: String
    public let count: Double
    /// Daily cap (`0` means no cap).
    public let cap: Double
    /// Unit: `""`, `"min"`, or `"ml"`.
    public let unit: String
    /// Increment added by tapping `+` (e.g., `1`, `15`, or `250`).
    public let step: Double
    public let lastLoggedAt: Date?
    public let accentHex: String?
    public let app: WidgetUIApp
    /// Defensive guard: if true, view renders a neutral hidden placeholder instead of habit data.
    public let isPrivate: Bool

    public init(
        id: String,
        name: String,
        symbolName: String,
        count: Double,
        cap: Double = 0,
        unit: String = "",
        step: Double = 1,
        lastLoggedAt: Date? = nil,
        accentHex: String? = nil,
        app: WidgetUIApp = .dayPulse,
        isPrivate: Bool = false
    ) {
        self.id = id
        self.name = name
        self.symbolName = symbolName
        self.count = count
        self.cap = cap
        self.unit = unit
        self.step = step
        self.lastLoggedAt = lastLoggedAt
        self.accentHex = accentHex
        self.app = app
        self.isPrivate = isPrivate
    }
}

// MARK: - Sample Data

public extension OneHabitInput {
    static func sampleAirBreak(referenceDate: Date = .now) -> OneHabitInput {
        OneHabitInput(
            id: "cigs",
            name: "Air Break · C",
            symbolName: WidgetUISymbols.symbol(forKey: "cigs"),
            count: 2,
            cap: 3,
            unit: "",
            step: 1,
            lastLoggedAt: referenceDate.addingTimeInterval(-(2 * 3600 + 18 * 60)),
            accentHex: "#f43f5e",
            app: .dayPulse
        )
    }

    static func sampleAtCap(referenceDate: Date = .now) -> OneHabitInput {
        OneHabitInput(
            id: "cigs",
            name: "Air Break · C",
            symbolName: WidgetUISymbols.symbol(forKey: "cigs"),
            count: 3,
            cap: 3,
            unit: "",
            step: 1,
            lastLoggedAt: referenceDate.addingTimeInterval(-34 * 60),
            accentHex: "#f43f5e",
            app: .dayPulse
        )
    }

    static func sampleDrift(referenceDate: Date = .now) -> OneHabitInput {
        OneHabitInput(
            id: "drift",
            name: "Idle / Drift",
            symbolName: WidgetUISymbols.symbol(forKey: "drift"),
            count: 30,
            cap: 45,
            unit: "min",
            step: 15,
            lastLoggedAt: referenceDate.addingTimeInterval(-75 * 60),
            accentHex: "#eab308",
            app: .dayPulse
        )
    }

    static var sampleCleanEvening: OneHabitInput {
        OneHabitInput(
            id: "evening-j",
            name: "Evening Break · J",
            symbolName: WidgetUISymbols.symbol(forKey: nil, emoji: "🌫️"),
            count: 0,
            cap: 1,
            unit: "",
            step: 1,
            lastLoggedAt: nil,
            accentHex: "#fb923c",
            app: .dayPulse
        )
    }
}

// MARK: - Reusable + Tap Label

public struct OneHabitAddLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let unit: String
    public let step: Double
    public let accent: Color

    public init(unit: String = "", step: Double = 1, accent: Color = WidgetUIPalette.dayPulse) {
        self.unit = unit
        self.step = step
        self.accent = accent
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: accent)
    }

    private var showsStepLabel: Bool {
        unit == "min" && step > 1
    }

    public var body: some View {
        HStack(spacing: 2) {
            Image(systemName: "plus")
                .font(.system(size: showsStepLabel ? 14 : 19, weight: .bold))
            if showsStepLabel {
                Text("\(Int(step.rounded()))m")
                    .font(.system(size: 13, weight: .bold, design: .rounded))
                    .monospacedDigit()
            }
        }
        .foregroundStyle(style.primaryInk)
        .widgetAccentable()
        .padding(.horizontal, showsStepLabel ? 11 : 0)
        .frame(minWidth: 50, minHeight: 44)
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(style.pillFill(prominent: true))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(style.pillBorder(prominent: true), lineWidth: 1.25)
                .widgetAccentable()
        )
        .accessibilityLabel(showsStepLabel ? "Add \(Int(step.rounded())) minutes" : "Add one")
    }
}

// MARK: - Small One-Habit Widget View

public struct OneHabitWidgetView<AddButton: View>: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let habit: OneHabitInput
    public let referenceDate: Date
    private let addButton: (OneHabitAddLabel) -> AddButton

    public init(
        habit: OneHabitInput,
        referenceDate: Date = .now,
        @ViewBuilder addButton: @escaping (OneHabitAddLabel) -> AddButton
    ) {
        self.habit = habit
        self.referenceDate = referenceDate
        self.addButton = addButton
    }

    private var effectiveRenderingMode: WidgetRenderingMode {
        renderingOverride ?? systemRenderingMode
    }

    private var isOverCap: Bool {
        habit.cap > 0 && habit.count > habit.cap
    }

    private var isAtCap: Bool {
        habit.cap > 0 && habit.count >= habit.cap
    }

    private var effectiveAccent: Color {
        if isOverCap { return WidgetUIPalette.danger }
        if isAtCap { return WidgetUIPalette.warning }
        return WidgetUIPalette.accent(for: habit.app, hexOverride: habit.accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: effectiveRenderingMode, accent: effectiveAccent)
    }

    public var body: some View {
        if habit.isPrivate {
            WidgetUIPrivatePlaceholderView()
        } else {
            VStack(alignment: .leading, spacing: 6) {
                header
                Spacer(minLength: 0)
                counterSection
                Spacer(minLength: 0)
                footer
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var header: some View {
        HStack(spacing: 5) {
            Image(systemName: habit.symbolName)
                .font(.system(size: 12.5, weight: .semibold))
                .foregroundStyle(style.accentInk)
                .widgetAccentable()
            Text(habit.name)
                .font(.system(size: 12, weight: .semibold, design: .rounded))
                .foregroundStyle(style.secondaryInk)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            Spacer(minLength: 2)
            if isAtCap {
                Image(systemName: isOverCap ? "exclamationmark.octagon.fill" : "exclamationmark.triangle.fill")
                    .font(.system(size: 11.5, weight: .semibold))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
            }
        }
    }

    private var counterSection: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(WidgetUIFormat.count(habit.count, unit: habit.unit))
                    .font(.system(size: 38, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.accentInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .widgetAccentable()
                if habit.cap > 0 {
                    Text("/ \(WidgetUIFormat.count(habit.cap, unit: habit.unit))")
                        .font(.system(size: 15, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                        .foregroundStyle(style.secondaryInk)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
            }

            if habit.cap > 0 {
                capProgressBar
            }
        }
    }

    @ViewBuilder
    private var capProgressBar: some View {
        let discreteCap = Int(habit.cap.rounded())
        if habit.unit.isEmpty, discreteCap > 0, discreteCap <= 6 {
            let filled = min(discreteCap, max(0, Int(habit.count.rounded(.down))))
            HStack(spacing: 4) {
                ForEach(0..<discreteCap, id: \.self) { index in
                    Capsule()
                        .fill(index < filled ? style.accentInk : style.trackColor)
                        .frame(height: 5)
                        .widgetAccentable(index < filled)
                }
            }
        } else {
            let progress = min(1.0, max(0.0, habit.count / max(1.0, habit.cap)))
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(style.trackColor)
                    Capsule()
                        .fill(style.accentInk)
                        .frame(width: max(progress > 0 ? 6 : 0, proxy.size.width * progress))
                        .widgetAccentable()
                }
            }
            .frame(height: 5)
        }
    }

    private var footer: some View {
        HStack(alignment: .bottom, spacing: 6) {
            VStack(alignment: .leading, spacing: 1) {
                Text("SINCE LAST")
                    .font(.system(size: 9, weight: .bold, design: .rounded))
                    .tracking(0.4)
                    .foregroundStyle(style.tertiaryInk)
                sinceLastText
            }
            Spacer(minLength: 4)
            addButton(OneHabitAddLabel(unit: habit.unit, step: habit.step, accent: effectiveAccent))
        }
    }

    @ViewBuilder
    private var sinceLastText: some View {
        if let last = habit.lastLoggedAt, last <= referenceDate {
            let elapsed = referenceDate.timeIntervalSince(last)
            if elapsed < 24 * 3600 {
                let ceiling = last.addingTimeInterval(24 * 3600)
                Text(timerInterval: last...ceiling, countsDown: false)
                    .font(.system(size: 14, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.primaryInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            } else {
                Text(last, style: .relative)
                    .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(style.primaryInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            }
        } else {
            Text("Clean today")
                .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                .foregroundStyle(style.secondaryInk)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}

public extension OneHabitWidgetView where AddButton == OneHabitAddLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(habit: OneHabitInput, referenceDate: Date = .now) {
        self.init(habit: habit, referenceDate: referenceDate) { label in label }
    }
}

// MARK: - Previews

#Preview("Small One-Habit · Full Color") {
    VStack(spacing: 12) {
        HStack(spacing: 12) {
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                OneHabitWidgetView(habit: .sampleAirBreak())
            }
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                OneHabitWidgetView(habit: .sampleAtCap())
            }
        }
        HStack(spacing: 12) {
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                OneHabitWidgetView(habit: .sampleDrift())
            }
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                OneHabitWidgetView(habit: .sampleCleanEvening)
            }
        }
    }
    .padding()
    .background(Color.black)
}

#Preview("Small One-Habit · Tinted & Clear") {
    HStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .tinted(WidgetUIPalette.dayPulse)) {
            OneHabitWidgetView(habit: .sampleAirBreak())
        }
        WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .clear) {
            OneHabitWidgetView(habit: .sampleDrift())
        }
    }
    .padding()
    .background(Color.black)
}
