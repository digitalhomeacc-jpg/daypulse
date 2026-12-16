// Small Next up widget: the next scheduled to-do or study block, live countdown,
// and a big Start button area. Uses stealth names and respects privacy flags.
import SwiftUI
import WidgetKit

// MARK: - Input Model

public struct NextUpItemInput: Identifiable, Hashable, Sendable {
    public let id: String
    /// Stealth, neutral title of the next to-do or study block.
    public let title: String
    public let symbolName: String
    public let scheduledAt: Date?
    public let plannedMinutes: Int?
    public let app: WidgetUIApp
    public let accentHex: String?
    public let isPrivate: Bool

    public init(
        id: String,
        title: String,
        symbolName: String,
        scheduledAt: Date? = nil,
        plannedMinutes: Int? = nil,
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil,
        isPrivate: Bool = false
    ) {
        self.id = id
        self.title = title
        self.symbolName = symbolName
        self.scheduledAt = scheduledAt
        self.plannedMinutes = plannedMinutes
        self.app = app
        self.accentHex = accentHex
        self.isPrivate = isPrivate
    }
}

// MARK: - Sample Data

public extension NextUpItemInput {
    static func sampleDayPulseTask(referenceDate: Date = .now) -> NextUpItemInput {
        NextUpItemInput(
            id: "r:gym",
            title: "Gym / Barbell",
            symbolName: WidgetUISymbols.symbol(forKey: "gym"),
            scheduledAt: referenceDate.addingTimeInterval(22 * 60 + 15),
            plannedMinutes: 75,
            app: .dayPulse
        )
    }

    static func samplePG27Block(referenceDate: Date = .now) -> NextUpItemInput {
        NextUpItemInput(
            id: "focus:qbank",
            title: "Q-bank · Pathology",
            symbolName: WidgetUISymbols.symbol(forKey: "qbank"),
            scheduledAt: referenceDate.addingTimeInterval(14 * 60 + 40),
            plannedMinutes: 50,
            app: .pg27
        )
    }

    static func sampleDueNow(referenceDate: Date = .now) -> NextUpItemInput {
        NextUpItemInput(
            id: "r:study",
            title: "Evening Revision",
            symbolName: WidgetUISymbols.symbol(forKey: "study"),
            scheduledAt: referenceDate.addingTimeInterval(-120),
            plannedMinutes: 45,
            app: .dayPulse
        )
    }

    static var sampleUnscheduled: NextUpItemInput {
        NextUpItemInput(
            id: "focus:anki",
            title: "Anki · 48 due",
            symbolName: WidgetUISymbols.symbol(forKey: "anki"),
            scheduledAt: nil,
            plannedMinutes: 25,
            app: .pg27
        )
    }
}

// MARK: - Start Button Label

public struct NextUpStartLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let accent: Color
    public let title: String

    public init(accent: Color = WidgetUIPalette.dayPulse, title: String = "Start") {
        self.accent = accent
        self.title = title
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: accent)
    }

    public var body: some View {
        HStack(spacing: 6) {
            Image(systemName: "play.fill")
                .font(.system(size: 12, weight: .bold))
            Text(title)
                .font(.system(size: 13.5, weight: .bold, design: .rounded))
        }
        .foregroundStyle(style.primaryInk)
        .widgetAccentable()
        .frame(maxWidth: .infinity, minHeight: 38)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(style.pillFill(prominent: true))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(style.pillBorder(prominent: true), lineWidth: 1.25)
                .widgetAccentable()
        )
    }
}

// MARK: - Small Next Up Widget View

public struct NextUpWidgetView<StartButton: View>: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let item: NextUpItemInput?
    public let app: WidgetUIApp
    public let emptyTitle: String
    public let emptySubtitle: String
    public let referenceDate: Date
    private let startButton: (NextUpItemInput, NextUpStartLabel) -> StartButton

    public init(
        item: NextUpItemInput?,
        app: WidgetUIApp = .dayPulse,
        emptyTitle: String = "All caught up",
        emptySubtitle: String = "Nothing queued next",
        referenceDate: Date = .now,
        @ViewBuilder startButton: @escaping (NextUpItemInput, NextUpStartLabel) -> StartButton
    ) {
        self.item = item
        self.app = app
        self.emptyTitle = emptyTitle
        self.emptySubtitle = emptySubtitle
        self.referenceDate = referenceDate
        self.startButton = startButton
    }

    private var effectiveApp: WidgetUIApp {
        item?.app ?? app
    }

    private var effectiveAccent: Color {
        WidgetUIPalette.accent(for: effectiveApp, hexOverride: item?.accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: effectiveAccent)
    }

    public var body: some View {
        if let item {
            if item.isPrivate {
                WidgetUIPrivatePlaceholderView()
            } else {
                content(for: item)
            }
        } else {
            emptyState
        }
    }

    private func content(for item: NextUpItemInput) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 5) {
                Image(systemName: item.symbolName)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()

                Text("NEXT UP")
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .tracking(0.5)
                    .foregroundStyle(style.secondaryInk)

                Spacer(minLength: 4)

                if let scheduledAt = item.scheduledAt {
                    Text(WidgetUIFormat.shortTime(scheduledAt))
                        .font(.system(size: 11, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(style.secondaryInk)
                } else if let mins = item.plannedMinutes, mins > 0 {
                    Text(WidgetUIFormat.shortDuration(minutes: mins))
                        .font(.system(size: 11, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(style.secondaryInk)
                }
            }

            Text(item.title)
                .font(.system(size: 14, weight: .semibold, design: .rounded))
                .foregroundStyle(style.primaryInk)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .fixedSize(horizontal: false, vertical: true)

            Spacer(minLength: 2)

            countdownBlock(for: item)

            Spacer(minLength: 2)

            startButton(item, NextUpStartLabel(accent: effectiveAccent))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder
    private func countdownBlock(for item: NextUpItemInput) -> some View {
        if let scheduledAt = item.scheduledAt, scheduledAt > referenceDate {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("IN")
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .foregroundStyle(style.secondaryInk)
                Text(timerInterval: referenceDate...scheduledAt, countsDown: true)
                    .font(.system(size: 25, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText(countsDown: true))
                    .foregroundStyle(style.accentInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
                    .widgetAccentable()
            }
        } else if item.scheduledAt != nil {
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text("DUE NOW")
                    .font(.system(size: 18, weight: .bold, design: .rounded))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                if let mins = item.plannedMinutes, mins > 0 {
                    Text("· \(WidgetUIFormat.shortDuration(minutes: mins))")
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(style.secondaryInk)
                }
            }
        } else if let mins = item.plannedMinutes, mins > 0 {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(WidgetUIFormat.shortDuration(minutes: mins))
                    .font(.system(size: 24, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
                Text("planned")
                    .font(.system(size: 11, weight: .medium, design: .rounded))
                    .foregroundStyle(style.secondaryInk)
            }
        }
    }

    private var emptyState: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(style.accentInk)
                .widgetAccentable()
            Spacer(minLength: 0)
            Text(emptyTitle)
                .font(.system(size: 16, weight: .bold, design: .rounded))
                .foregroundStyle(style.primaryInk)
                .lineLimit(1)
            Text(emptySubtitle)
                .font(.system(size: 12, weight: .medium, design: .rounded))
                .foregroundStyle(style.secondaryInk)
                .lineLimit(2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

public extension NextUpWidgetView where StartButton == NextUpStartLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(
        item: NextUpItemInput?,
        app: WidgetUIApp = .dayPulse,
        emptyTitle: String = "All caught up",
        emptySubtitle: String = "Nothing queued next",
        referenceDate: Date = .now
    ) {
        self.init(
            item: item,
            app: app,
            emptyTitle: emptyTitle,
            emptySubtitle: emptySubtitle,
            referenceDate: referenceDate
        ) { _, label in label }
    }
}

// MARK: - Previews

#Preview("Small Next Up · DayPulse vs PG27") {
    VStack(spacing: 12) {
        HStack(spacing: 12) {
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                NextUpWidgetView(item: .sampleDayPulseTask())
            }
            WidgetUIPreviewCard(app: .pg27, size: .small, mode: .fullColor) {
                NextUpWidgetView(item: .samplePG27Block())
            }
        }
        HStack(spacing: 12) {
            WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .fullColor) {
                NextUpWidgetView(item: .sampleDueNow())
            }
            WidgetUIPreviewCard(app: .pg27, size: .small, mode: .fullColor) {
                NextUpWidgetView(item: nil, app: .pg27)
            }
        }
    }
    .padding()
    .background(Color.black)
}

#Preview("Small Next Up · Tinted & Clear") {
    HStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .small, mode: .tinted(WidgetUIPalette.dayPulse)) {
            NextUpWidgetView(item: .sampleDayPulseTask())
        }
        WidgetUIPreviewCard(app: .pg27, size: .small, mode: .clear) {
            NextUpWidgetView(item: .samplePG27Block())
        }
    }
    .padding()
    .background(Color.black)
}
