// Lock Screen accessory widgets (circular & rectangular) for DayPulse's three quick actions:
// + Water, Urge beaten, and Shutdown. Uses monochrome-friendly SF Symbols, Gauges, and
// AccessoryWidgetBackground so every layout renders crisply in vibrant Lock Screen mode.
import SwiftUI
import WidgetKit

// MARK: - 1. + Water

public struct WaterActionInput: Hashable, Sendable {
    public let consumedMl: Int
    public let goalMl: Int
    public let stepMl: Int
    public let app: WidgetUIApp

    public init(
        consumedMl: Int,
        goalMl: Int = 3000,
        stepMl: Int = 250,
        app: WidgetUIApp = .dayPulse
    ) {
        self.consumedMl = consumedMl
        self.goalMl = goalMl
        self.stepMl = stepMl
        self.app = app
    }

    public static var sampleMidday: WaterActionInput {
        WaterActionInput(consumedMl: 1750, goalMl: 3000, stepMl: 250)
    }

    public static var sampleGoalReached: WaterActionInput {
        WaterActionInput(consumedMl: 3000, goalMl: 3000, stepMl: 250)
    }
}

public struct WaterAccessoryCircularView: View {
    public let input: WaterActionInput

    public init(input: WaterActionInput) {
        self.input = input
    }

    public var body: some View {
        let goal = Double(max(1, input.goalMl))
        let current = min(goal, Double(max(0, input.consumedMl)))

        Gauge(value: current, in: 0...goal) {
            Image(systemName: "drop.fill")
        } currentValueLabel: {
            VStack(spacing: -1) {
                Text(WidgetUIFormat.waterCompact(input.consumedMl))
                    .font(.system(size: 11.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
                Text("+\(input.stepMl)")
                    .font(.system(size: 7.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .tint(WidgetUIPalette.water)
        .widgetAccentable()
        .accessibilityLabel("Water \(WidgetUIFormat.waterLiters(input.consumedMl)) of \(WidgetUIFormat.waterLiters(input.goalMl)), add \(input.stepMl) milliliters")
    }
}

public struct WaterAccessoryRectangularView: View {
    public let input: WaterActionInput

    public init(input: WaterActionInput) {
        self.input = input
    }

    public var body: some View {
        let goal = Double(max(1, input.goalMl))
        let current = min(goal, Double(max(0, input.consumedMl)))

        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Image(systemName: "drop.fill")
                    .font(.system(size: 10.5, weight: .semibold))
                    .widgetAccentable()
                Text("WATER")
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .tracking(0.4)
                    .foregroundStyle(.secondary)
                Spacer(minLength: 4)
                Text("+\(input.stepMl) ml")
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .padding(.horizontal, 6)
                    .padding(.vertical, 1.5)
                    .background(Capsule().fill(Color.primary.opacity(0.16)))
                    .widgetAccentable()
            }

            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(WidgetUIFormat.waterLiters(input.consumedMl))
                    .font(.system(size: 19, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .widgetAccentable()
                Text("/ \(WidgetUIFormat.waterLiters(input.goalMl))")
                    .font(.system(size: 11, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }

            Gauge(value: current, in: 0...goal) {
                EmptyView()
            }
            .gaugeStyle(.accessoryLinearCapacity)
            .tint(WidgetUIPalette.water)
            .widgetAccentable()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityLabel("Water \(WidgetUIFormat.waterLiters(input.consumedMl)) of \(WidgetUIFormat.waterLiters(input.goalMl)), tap to add \(input.stepMl) milliliters")
    }
}

// MARK: - 2. Urge beaten

public struct UrgeBeatenActionInput: Hashable, Sendable {
    public let beatenToday: Int
    public let lastBeatenAt: Date?
    public let app: WidgetUIApp

    public init(
        beatenToday: Int,
        lastBeatenAt: Date? = nil,
        app: WidgetUIApp = .dayPulse
    ) {
        self.beatenToday = beatenToday
        self.lastBeatenAt = lastBeatenAt
        self.app = app
    }

    public static func sampleActive(referenceDate: Date = .now) -> UrgeBeatenActionInput {
        UrgeBeatenActionInput(
            beatenToday: 3,
            lastBeatenAt: referenceDate.addingTimeInterval(-42 * 60)
        )
    }

    public static var sampleZero: UrgeBeatenActionInput {
        UrgeBeatenActionInput(beatenToday: 0, lastBeatenAt: nil)
    }
}

public struct UrgeBeatenAccessoryCircularView: View {
    public let input: UrgeBeatenActionInput

    public init(input: UrgeBeatenActionInput) {
        self.input = input
    }

    public var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: -1) {
                Image(systemName: "shield.checkmark.fill")
                    .font(.system(size: 13, weight: .semibold))
                    .widgetAccentable()
                Text("\(max(0, input.beatenToday))")
                    .font(.system(size: 18, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .widgetAccentable()
                Text("+1")
                    .font(.system(size: 8, weight: .bold, design: .rounded))
                    .foregroundStyle(.secondary)
            }
        }
        .accessibilityLabel("Urge beaten \(input.beatenToday) today, tap to log one")
    }
}

public struct UrgeBeatenAccessoryRectangularView: View {
    public let input: UrgeBeatenActionInput
    public let referenceDate: Date

    public init(input: UrgeBeatenActionInput, referenceDate: Date = .now) {
        self.input = input
        self.referenceDate = referenceDate
    }

    public var body: some View {
        HStack(spacing: 8) {
            ZStack {
                Circle()
                    .fill(Color.primary.opacity(0.16))
                Image(systemName: "shield.checkmark.fill")
                    .font(.system(size: 15, weight: .semibold))
            }
            .frame(width: 32, height: 32)
            .widgetAccentable()

            VStack(alignment: .leading, spacing: 1.5) {
                Text("Urge beaten")
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)

                if let last = input.lastBeatenAt, last <= referenceDate {
                    HStack(spacing: 3) {
                        Text("Last")
                        Text(last, style: .relative)
                    }
                    .font(.system(size: 10.5, weight: .medium, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.78)
                } else {
                    Text("Tap to log +1")
                        .font(.system(size: 10.5, weight: .medium, design: .rounded))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

            Spacer(minLength: 2)

            VStack(alignment: .trailing, spacing: 0) {
                Text("\(max(0, input.beatenToday))")
                    .font(.system(size: 22, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .widgetAccentable()
                Text("+1")
                    .font(.system(size: 9.5, weight: .bold, design: .rounded))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityLabel("Urge beaten \(input.beatenToday) today, tap to add one")
    }
}

// MARK: - 3. Shutdown

public struct ShutdownActionInput: Hashable, Sendable {
    public let targetTime: Date?
    public let targetLabel: String
    public let isDoneTonight: Bool
    public let onTimeNights: Int?
    public let trackedNights: Int?
    public let app: WidgetUIApp

    public init(
        targetTime: Date?,
        targetLabel: String,
        isDoneTonight: Bool,
        onTimeNights: Int? = nil,
        trackedNights: Int? = nil,
        app: WidgetUIApp = .dayPulse
    ) {
        self.targetTime = targetTime
        self.targetLabel = targetLabel
        self.isDoneTonight = isDoneTonight
        self.onTimeNights = onTimeNights
        self.trackedNights = trackedNights
        self.app = app
    }

    public static func samplePending(referenceDate: Date = .now) -> ShutdownActionInput {
        ShutdownActionInput(
            targetTime: referenceDate.addingTimeInterval(38 * 60 + 12),
            targetLabel: "12:30a",
            isDoneTonight: false,
            onTimeNights: 5,
            trackedNights: 7
        )
    }

    public static var sampleDone: ShutdownActionInput {
        ShutdownActionInput(
            targetTime: nil,
            targetLabel: "12:30a",
            isDoneTonight: true,
            onTimeNights: 6,
            trackedNights: 7
        )
    }
}

public struct ShutdownAccessoryCircularView: View {
    public let input: ShutdownActionInput

    public init(input: ShutdownActionInput) {
        self.input = input
    }

    public var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 1) {
                Image(systemName: input.isDoneTonight ? "moon.zzz.fill" : "moon.stars.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .widgetAccentable()
                Text(input.isDoneTonight ? "Done" : input.targetLabel)
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
        .accessibilityLabel(input.isDoneTonight ? "Shutdown logged for tonight" : "Shutdown target \(input.targetLabel), tap to start sleep")
    }
}

public struct ShutdownAccessoryRectangularView: View {
    public let input: ShutdownActionInput
    public let referenceDate: Date

    public init(input: ShutdownActionInput, referenceDate: Date = .now) {
        self.input = input
        self.referenceDate = referenceDate
    }

    public var body: some View {
        HStack(spacing: 8) {
            ZStack {
                Circle()
                    .fill(Color.primary.opacity(0.16))
                Image(systemName: input.isDoneTonight ? "moon.zzz.fill" : "moon.stars.fill")
                    .font(.system(size: 15, weight: .semibold))
            }
            .frame(width: 32, height: 32)
            .widgetAccentable()

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text("Shutdown")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .lineLimit(1)
                    Spacer(minLength: 2)
                    Text(input.isDoneTonight ? "Done ✓" : input.targetLabel)
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                        .widgetAccentable()
                }

                statusLine

                if let ok = input.onTimeNights, let total = input.trackedNights, total > 0 {
                    Text("\(ok)/\(total) nights on time")
                        .font(.system(size: 10, weight: .medium, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityLabel(input.isDoneTonight ? "Shutdown done tonight" : "Shutdown at \(input.targetLabel), tap to start sleep")
    }

    @ViewBuilder
    private var statusLine: some View {
        if input.isDoneTonight {
            Text("Charger · sleep on")
                .font(.system(size: 10.5, weight: .medium, design: .rounded))
                .foregroundStyle(.secondary)
                .lineLimit(1)
        } else if let target = input.targetTime, target > referenceDate {
            HStack(spacing: 3) {
                Text("In")
                Text(timerInterval: referenceDate...target, countsDown: true)
                    .monospacedDigit()
                    .contentTransition(.numericText(countsDown: true))
            }
            .font(.system(size: 11, weight: .semibold, design: .rounded))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        } else {
            Text("Tap to start sleep")
                .font(.system(size: 10.5, weight: .medium, design: .rounded))
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
    }
}

// MARK: - Previews

#Preview("Lock Screen Circular · Water, Urge Beaten, Shutdown") {
    HStack(spacing: 14) {
        WidgetUIPreviewCard(size: .accessoryCircular, mode: .lockScreen) {
            WaterAccessoryCircularView(input: .sampleMidday)
        }
        WidgetUIPreviewCard(size: .accessoryCircular, mode: .lockScreen) {
            UrgeBeatenAccessoryCircularView(input: .sampleActive())
        }
        WidgetUIPreviewCard(size: .accessoryCircular, mode: .lockScreen) {
            ShutdownAccessoryCircularView(input: .samplePending())
        }
        WidgetUIPreviewCard(size: .accessoryCircular, mode: .lockScreen) {
            ShutdownAccessoryCircularView(input: .sampleDone)
        }
    }
    .padding()
    .background(Color.black)
}

#Preview("Lock Screen Rectangular · Water, Urge Beaten, Shutdown") {
    VStack(spacing: 12) {
        WidgetUIPreviewCard(size: .accessoryRectangular, mode: .lockScreen) {
            WaterAccessoryRectangularView(input: .sampleMidday)
        }
        WidgetUIPreviewCard(size: .accessoryRectangular, mode: .lockScreen) {
            UrgeBeatenAccessoryRectangularView(input: .sampleActive())
        }
        WidgetUIPreviewCard(size: .accessoryRectangular, mode: .lockScreen) {
            ShutdownAccessoryRectangularView(input: .samplePending())
        }
        WidgetUIPreviewCard(size: .accessoryRectangular, mode: .lockScreen) {
            ShutdownAccessoryRectangularView(input: .sampleDone)
        }
    }
    .padding()
    .background(Color.black)
}
