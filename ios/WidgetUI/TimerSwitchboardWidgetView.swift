// Medium timer switchboard: 4 tactile timer tiles showing name, SF Symbol icon,
// live ticking or today's elapsed time, and a start/stop tap area.
import SwiftUI
import WidgetKit

// MARK: - Input Model

public struct TimerSwitchboardTileInput: Identifiable, Hashable, Sendable {
    public let id: String
    /// Stealth, neutral timer name.
    public let name: String
    public let symbolName: String
    public let app: WidgetUIApp
    public let accentHex: String?
    public let isRunning: Bool
    public let isPaused: Bool
    public let startedAt: Date?
    public let elapsedSeconds: TimeInterval
    public let isPrivate: Bool

    public init(
        id: String,
        name: String,
        symbolName: String,
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil,
        isRunning: Bool = false,
        isPaused: Bool = false,
        startedAt: Date? = nil,
        elapsedSeconds: TimeInterval = 0,
        isPrivate: Bool = false
    ) {
        self.id = id
        self.name = name
        self.symbolName = symbolName
        self.app = app
        self.accentHex = accentHex
        self.isRunning = isRunning
        self.isPaused = isPaused
        self.startedAt = startedAt
        self.elapsedSeconds = elapsedSeconds
        self.isPrivate = isPrivate
    }
}

// MARK: - Sample Data

public extension TimerSwitchboardTileInput {
    static func sampleDayPulseRunning(referenceDate: Date = .now) -> [TimerSwitchboardTileInput] {
        [
            TimerSwitchboardTileInput(
                id: "toggle:duty",
                name: "Clinical Duty",
                symbolName: WidgetUISymbols.symbol(forKey: "duty"),
                app: .dayPulse,
                accentHex: "#38bdf8",
                elapsedSeconds: 5 * 3600 + 20 * 60
            ),
            TimerSwitchboardTileInput(
                id: "toggle:study",
                name: "Study Focus",
                symbolName: WidgetUISymbols.symbol(forKey: "study"),
                app: .dayPulse,
                accentHex: "#4cc9c0",
                isRunning: true,
                startedAt: referenceDate.addingTimeInterval(-(38 * 60 + 14))
            ),
            TimerSwitchboardTileInput(
                id: "toggle:gym",
                name: "Strength",
                symbolName: WidgetUISymbols.symbol(forKey: "gym"),
                app: .dayPulse,
                accentHex: "#10b981",
                elapsedSeconds: 55 * 60
            ),
            TimerSwitchboardTileInput(
                id: "toggle:craft",
                name: "Craft",
                symbolName: WidgetUISymbols.symbol(forKey: "craft"),
                app: .dayPulse,
                accentHex: "#2dd4bf",
                elapsedSeconds: 0
            )
        ]
    }

    static func samplePG27Running(referenceDate: Date = .now) -> [TimerSwitchboardTileInput] {
        [
            TimerSwitchboardTileInput(
                id: "focus:qbank",
                name: "Q-bank",
                symbolName: WidgetUISymbols.symbol(forKey: "qbank"),
                app: .pg27,
                accentHex: "#818cf8",
                isRunning: true,
                startedAt: referenceDate.addingTimeInterval(-(24 * 60 + 42))
            ),
            TimerSwitchboardTileInput(
                id: "focus:anki",
                name: "Anki",
                symbolName: WidgetUISymbols.symbol(forKey: "anki"),
                app: .pg27,
                accentHex: "#818cf8",
                elapsedSeconds: 35 * 60
            ),
            TimerSwitchboardTileInput(
                id: "focus:pyq",
                name: "PYQs",
                symbolName: WidgetUISymbols.symbol(forKey: "pyq"),
                app: .pg27,
                accentHex: "#818cf8",
                elapsedSeconds: 50 * 60
            ),
            TimerSwitchboardTileInput(
                id: "focus:notes",
                name: "Notes",
                symbolName: WidgetUISymbols.symbol(forKey: "notes"),
                app: .pg27,
                accentHex: "#818cf8",
                elapsedSeconds: 0
            )
        ]
    }

    static var samplePG27Paused: [TimerSwitchboardTileInput] {
        [
            TimerSwitchboardTileInput(
                id: "focus:qbank",
                name: "Q-bank",
                symbolName: WidgetUISymbols.symbol(forKey: "qbank"),
                app: .pg27,
                accentHex: "#818cf8",
                isPaused: true,
                elapsedSeconds: 31 * 60 + 18
            ),
            TimerSwitchboardTileInput(
                id: "focus:anki",
                name: "Anki",
                symbolName: WidgetUISymbols.symbol(forKey: "anki"),
                app: .pg27,
                accentHex: "#818cf8",
                elapsedSeconds: 20 * 60
            ),
            TimerSwitchboardTileInput(
                id: "focus:pyq",
                name: "PYQs",
                symbolName: WidgetUISymbols.symbol(forKey: "pyq"),
                app: .pg27,
                accentHex: "#818cf8"
            ),
            TimerSwitchboardTileInput(
                id: "focus:notes",
                name: "Notes",
                symbolName: WidgetUISymbols.symbol(forKey: "notes"),
                app: .pg27,
                accentHex: "#818cf8"
            )
        ]
    }
}

// MARK: - Switchboard Tile Label

public struct TimerSwitchboardTileLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let tile: TimerSwitchboardTileInput
    public let referenceDate: Date

    public init(tile: TimerSwitchboardTileInput, referenceDate: Date = .now) {
        self.tile = tile
        self.referenceDate = referenceDate
    }

    private var tileAccent: Color {
        if tile.isPaused {
            return WidgetUIPalette.warning
        }
        return WidgetUIPalette.accent(for: tile.app, hexOverride: tile.accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: tileAccent)
    }

    private var isHighlighted: Bool {
        tile.isRunning || tile.isPaused
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            topRow
            Spacer(minLength: 0)
            bottomRow
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(style.tileFill(active: isHighlighted))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(style.tileBorder(active: isHighlighted), lineWidth: isHighlighted ? 1.5 : 0.75)
                .widgetAccentable(isHighlighted)
        )
        .accessibilityLabel(accessibilityText)
    }

    private var topRow: some View {
        HStack(spacing: 5) {
            Image(systemName: tile.symbolName)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(isHighlighted ? style.accentInk : (style.isFullColor ? tileAccent : style.secondaryInk))
                .widgetAccentable(isHighlighted)

            Text(tile.name)
                .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                .foregroundStyle(style.primaryInk)
                .lineLimit(1)
                .minimumScaleFactor(0.76)

            Spacer(minLength: 4)

            controlBadge
        }
    }

    private var controlBadge: some View {
        ZStack {
            Circle()
                .fill(style.pillFill(prominent: isHighlighted))
            Circle()
                .stroke(style.pillBorder(prominent: isHighlighted), lineWidth: isHighlighted ? 1.1 : 0.75)
            Image(systemName: tile.isRunning ? "stop.fill" : "play.fill")
                .font(.system(size: 9.5, weight: .bold))
                .foregroundStyle(isHighlighted ? style.accentInk : style.secondaryInk)
        }
        .frame(width: 26, height: 26)
        .widgetAccentable(isHighlighted)
    }

    @ViewBuilder
    private var bottomRow: some View {
        if tile.isRunning {
            let start = min(tile.startedAt ?? referenceDate, referenceDate)
            let ceiling = start.addingTimeInterval(24 * 3600)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(timerInterval: start...ceiling, countsDown: false)
                    .font(.system(size: 20, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.accentInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
                    .widgetAccentable()

                Spacer(minLength: 2)

                Text("LIVE")
                    .font(.system(size: 8.5, weight: .bold, design: .rounded))
                    .tracking(0.4)
                    .padding(.horizontal, 5)
                    .padding(.vertical, 2)
                    .foregroundStyle(style.accentInk)
                    .background(Capsule().fill(style.badgeFill(tint: tileAccent)))
                    .widgetAccentable()
            }
        } else if tile.isPaused {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(WidgetUIFormat.clock(seconds: tile.elapsedSeconds))
                    .font(.system(size: 18, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.primaryInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)

                Spacer(minLength: 2)

                Text("PAUSED")
                    .font(.system(size: 8.5, weight: .bold, design: .rounded))
                    .tracking(0.3)
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()
            }
        } else if tile.elapsedSeconds >= 60 {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(WidgetUIFormat.shortDuration(minutes: Int((tile.elapsedSeconds / 60).rounded())))
                    .font(.system(size: 14.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundStyle(style.primaryInk)
                    .lineLimit(1)
                Text("today")
                    .font(.system(size: 10.5, weight: .medium, design: .rounded))
                    .foregroundStyle(style.secondaryInk)
            }
        } else {
            Text("Start")
                .font(.system(size: 12, weight: .medium, design: .rounded))
                .foregroundStyle(style.secondaryInk)
        }
    }

    private var accessibilityText: String {
        if tile.isRunning { return "\(tile.name), running, tap to stop" }
        if tile.isPaused { return "\(tile.name), paused, tap to resume" }
        return "\(tile.name), tap to start"
    }
}

// MARK: - Medium Timer Switchboard Widget View

public struct TimerSwitchboardWidgetView<TileButton: View>: View {
    public let tiles: [TimerSwitchboardTileInput]
    public let app: WidgetUIApp
    public let referenceDate: Date
    private let tileButton: (TimerSwitchboardTileInput, TimerSwitchboardTileLabel) -> TileButton

    public init(
        tiles: [TimerSwitchboardTileInput],
        app: WidgetUIApp = .dayPulse,
        referenceDate: Date = .now,
        @ViewBuilder tileButton: @escaping (TimerSwitchboardTileInput, TimerSwitchboardTileLabel) -> TileButton
    ) {
        self.tiles = tiles
        self.app = app
        self.referenceDate = referenceDate
        self.tileButton = tileButton
    }

    private var visibleTiles: [TimerSwitchboardTileInput] {
        Array(tiles.filter { !$0.isPrivate }.prefix(4))
    }

    public var body: some View {
        let items = visibleTiles
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                slotView(items, at: 0)
                slotView(items, at: 1)
            }
            HStack(spacing: 8) {
                slotView(items, at: 2)
                slotView(items, at: 3)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder
    private func slotView(_ items: [TimerSwitchboardTileInput], at index: Int) -> some View {
        if index < items.count {
            let tile = items[index]
            tileButton(tile, TimerSwitchboardTileLabel(tile: tile, referenceDate: referenceDate))
        } else {
            Color.clear
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

public extension TimerSwitchboardWidgetView where TileButton == TimerSwitchboardTileLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(
        tiles: [TimerSwitchboardTileInput],
        app: WidgetUIApp = .dayPulse,
        referenceDate: Date = .now
    ) {
        self.init(tiles: tiles, app: app, referenceDate: referenceDate) { _, label in label }
    }
}

// MARK: - Previews

#Preview("Medium Timer Switchboard · DayPulse vs PG27") {
    VStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .fullColor) {
            TimerSwitchboardWidgetView(
                tiles: TimerSwitchboardTileInput.sampleDayPulseRunning(),
                app: .dayPulse
            )
        }
        WidgetUIPreviewCard(app: .pg27, size: .medium, mode: .fullColor) {
            TimerSwitchboardWidgetView(
                tiles: TimerSwitchboardTileInput.samplePG27Running(),
                app: .pg27
            )
        }
    }
    .padding()
    .background(Color.black)
}

#Preview("Medium Timer Switchboard · Paused, Tinted & Clear") {
    VStack(spacing: 12) {
        WidgetUIPreviewCard(app: .pg27, size: .medium, mode: .fullColor) {
            TimerSwitchboardWidgetView(
                tiles: TimerSwitchboardTileInput.samplePG27Paused,
                app: .pg27
            )
        }
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .tinted(WidgetUIPalette.dayPulse)) {
            TimerSwitchboardWidgetView(
                tiles: TimerSwitchboardTileInput.sampleDayPulseRunning(),
                app: .dayPulse
            )
        }
        WidgetUIPreviewCard(app: .pg27, size: .medium, mode: .clear) {
            TimerSwitchboardWidgetView(
                tiles: TimerSwitchboardTileInput.samplePG27Running(),
                app: .pg27
            )
        }
    }
    .padding()
    .background(Color.black)
}
