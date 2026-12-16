// Polished Dynamic Island (compact, minimal, expanded) and Lock Screen timer presentation
// views with a live progress ring, distinct DayPulse vs PG27 colours, stealth names,
// and rounded monospaced digits with numeric text transitions.
import SwiftUI
import WidgetKit

// MARK: - Plain Input Models

public struct LiveTimerActionInput: Identifiable, Hashable, Sendable {
    public let id: String
    public let label: String
    public let symbolName: String
    public let kind: String
    public let note: String
    public let effect: String
    public let isProminent: Bool

    public init(
        id: String,
        label: String,
        symbolName: String,
        kind: String,
        note: String = "",
        effect: String = "end",
        isProminent: Bool = false
    ) {
        self.id = id
        self.label = label
        self.symbolName = symbolName
        self.kind = kind
        self.note = note
        self.effect = effect
        self.isProminent = isProminent
    }
}

public struct LiveTimerSlotInput: Identifiable, Hashable, Sendable {
    /// `"dp"`, `"pg"`, `"urge"`, `"routine"`, or `"order"`.
    public let id: String
    public let app: WidgetUIApp
    /// Stealth, neutral title.
    public let title: String
    public let subtitle: String
    public let symbolName: String
    public let accentHex: String?
    public let startedAt: Date
    public let isPaused: Bool
    public let elapsedSeconds: TimeInterval
    /// Target minutes (`0` if open-ended).
    public let targetMinutes: Double
    /// True when the target is an upper allowance (amber at 80%, red at 100%).
    public let isAllowance: Bool
    public let fixedEndDate: Date?
    public let countdownEndDate: Date?
    public let countdownLabel: String
    public let countValue: Int
    public let countTemplate: String
    public let rightCount: Int
    public let wrongCount: Int
    public let actions: [LiveTimerActionInput]
    public let isPrivate: Bool

    public init(
        id: String,
        app: WidgetUIApp,
        title: String,
        subtitle: String = "",
        symbolName: String,
        accentHex: String? = nil,
        startedAt: Date,
        isPaused: Bool = false,
        elapsedSeconds: TimeInterval = 0,
        targetMinutes: Double = 0,
        isAllowance: Bool = false,
        fixedEndDate: Date? = nil,
        countdownEndDate: Date? = nil,
        countdownLabel: String = "",
        countValue: Int = 0,
        countTemplate: String = "",
        rightCount: Int = 0,
        wrongCount: Int = 0,
        actions: [LiveTimerActionInput] = [],
        isPrivate: Bool = false
    ) {
        self.id = id
        self.app = app
        self.title = title
        self.subtitle = subtitle
        self.symbolName = symbolName
        self.accentHex = accentHex
        self.startedAt = startedAt
        self.isPaused = isPaused
        self.elapsedSeconds = elapsedSeconds
        self.targetMinutes = targetMinutes
        self.isAllowance = isAllowance
        self.fixedEndDate = fixedEndDate
        self.countdownEndDate = countdownEndDate
        self.countdownLabel = countdownLabel
        self.countValue = countValue
        self.countTemplate = countTemplate
        self.rightCount = rightCount
        self.wrongCount = wrongCount
        self.actions = actions
        self.isPrivate = isPrivate
    }

    public func effectiveTint(isStale: Bool = false, referenceDate: Date = .now) -> Color {
        let base = WidgetUIPalette.accent(for: app, hexOverride: accentHex)
        guard isAllowance, targetMinutes > 0 else { return base }
        let used = isPaused ? elapsedSeconds : max(0, referenceDate.timeIntervalSince(startedAt))
        let limit = targetMinutes * 60
        if isStale || used >= limit { return WidgetUIPalette.danger }
        if used >= limit * 0.8 { return WidgetUIPalette.warning }
        return base
    }

    public func isPrimaryCountdown(referenceDate: Date = .now) -> Bool {
        id != "dp" && !isPaused && countdownEndDate.map { $0 > referenceDate } ?? false
    }

    public func progressInterval(referenceDate: Date = .now) -> ClosedRange<Date>? {
        if id != "dp", let cd = countdownEndDate, cd > startedAt {
            return startedAt...cd
        }
        if let end = fixedEndDate, end > startedAt {
            return startedAt...end
        }
        if targetMinutes > 0 {
            let targetEnd = startedAt.addingTimeInterval(targetMinutes * 60)
            if targetEnd > startedAt {
                return startedAt...targetEnd
            }
        }
        return nil
    }

    public var pausedProgressFraction: Double? {
        guard targetMinutes > 0 else { return nil }
        return min(1.0, max(0.0, elapsedSeconds / (targetMinutes * 60)))
    }

    public var countSummary: String {
        let total = rightCount + wrongCount
        if total > 0 {
            let pct = Int((Double(rightCount) / Double(total) * 100.0).rounded())
            return "\(rightCount) ✓  \(wrongCount) ✗  ·  \(pct)%"
        }
        if !countTemplate.isEmpty {
            return countTemplate.replacingOccurrences(of: "#", with: "\(countValue)")
        }
        return ""
    }

    public func subtitleLine(isStale: Bool = false) -> String {
        let lead = isPaused ? "Paused" : (isStale && isAllowance ? "Allowance reached" : subtitle)
        return [lead, countSummary].filter { !$0.isEmpty }.joined(separator: " · ")
    }
}

// MARK: - Sample Data

public extension LiveTimerSlotInput {
    static func samplePG27QBank(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "pg",
            app: .pg27,
            title: "Q-bank · sprint 2",
            subtitle: "Pathology",
            symbolName: WidgetUISymbols.symbol(forKey: "qbank"),
            accentHex: "#818cf8",
            startedAt: referenceDate.addingTimeInterval(-(28 * 60 + 15)),
            targetMinutes: 50,
            rightCount: 34,
            wrongCount: 6,
            actions: [
                LiveTimerActionInput(id: "pause", label: "Pause", symbolName: "pause.fill", kind: "focus-toggle", effect: "pause"),
                LiveTimerActionInput(id: "finish", label: "Finish", symbolName: "checkmark", kind: "focus-finish", effect: "end", isProminent: true),
                LiveTimerActionInput(id: "right", label: "Right", symbolName: "checkmark.circle", kind: "focus-right", effect: "r"),
                LiveTimerActionInput(id: "wrong", label: "Wrong", symbolName: "xmark.circle", kind: "focus-wrong", effect: "w")
            ]
        )
    }

    static func samplePG27Paused(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "pg",
            app: .pg27,
            title: "Anki · Pharmacology",
            subtitle: "PG27",
            symbolName: WidgetUISymbols.symbol(forKey: "anki"),
            accentHex: "#818cf8",
            startedAt: referenceDate,
            isPaused: true,
            elapsedSeconds: 18 * 60 + 42,
            targetMinutes: 30,
            actions: [
                LiveTimerActionInput(id: "resume", label: "Pause", symbolName: "pause.fill", kind: "focus-toggle", effect: "pause", isProminent: true),
                LiveTimerActionInput(id: "finish", label: "Finish", symbolName: "checkmark", kind: "focus-finish", effect: "end")
            ]
        )
    }

    static func sampleDayPulseGym(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "dp",
            app: .dayPulse,
            title: "Strength",
            subtitle: "DayPulse",
            symbolName: WidgetUISymbols.symbol(forKey: "gym"),
            accentHex: "#10b981",
            startedAt: referenceDate.addingTimeInterval(-(41 * 60 + 8)),
            countdownEndDate: referenceDate.addingTimeInterval(68),
            countdownLabel: "Rest",
            countValue: 11,
            countTemplate: "# sets · Squat 100×5",
            actions: [
                LiveTimerActionInput(id: "set", label: "+ Set", symbolName: "plus", kind: "gym_set", note: "squat", effect: "set", isProminent: true),
                LiveTimerActionInput(id: "stop", label: "Stop", symbolName: "stop.fill", kind: "stop", effect: "end")
            ]
        )
    }

    static func sampleDayPulseDuty(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "dp",
            app: .dayPulse,
            title: "Clinical Duty",
            subtitle: "Shift ends 8:00p",
            symbolName: WidgetUISymbols.symbol(forKey: "duty"),
            accentHex: "#38bdf8",
            startedAt: referenceDate.addingTimeInterval(-(4 * 3600 + 25 * 60)),
            fixedEndDate: referenceDate.addingTimeInterval(3 * 3600 + 35 * 60),
            actions: [
                LiveTimerActionInput(id: "off", label: "Off duty now", symbolName: "figure.walk", kind: "stop", effect: "end", isProminent: true)
            ]
        )
    }

    static func sampleAllowanceWarning(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "dp",
            app: .dayPulse,
            title: "Social",
            subtitle: "60 min allowance",
            symbolName: WidgetUISymbols.symbol(forKey: "social"),
            accentHex: "#f59e0b",
            startedAt: referenceDate.addingTimeInterval(-52 * 60),
            targetMinutes: 60,
            isAllowance: true,
            actions: [
                LiveTimerActionInput(id: "stop", label: "Stop", symbolName: "stop.fill", kind: "stop", effect: "end", isProminent: true)
            ]
        )
    }

    static func sampleUrgeShield(referenceDate: Date = .now) -> LiveTimerSlotInput {
        LiveTimerSlotInput(
            id: "urge",
            app: .dayPulse,
            title: "Urge Shield",
            subtitle: "Ride it out: 90s wave",
            symbolName: WidgetUISymbols.symbol(forKey: "urge"),
            accentHex: "#22c55e",
            startedAt: referenceDate.addingTimeInterval(-28),
            countdownEndDate: referenceDate.addingTimeInterval(62),
            countdownLabel: "Breathe",
            actions: [
                LiveTimerActionInput(id: "beat", label: "I beat it", symbolName: "checkmark.shield.fill", kind: "urge_resisted", effect: "end", isProminent: true)
            ]
        )
    }
}

// MARK: - Shared Formatting & Timer Text

@ViewBuilder
private func liveTimerValueText(slot: LiveTimerSlotInput, referenceDate: Date = .now) -> some View {
    if slot.isPaused {
        Text(WidgetUIFormat.clock(seconds: slot.elapsedSeconds))
            .contentTransition(.numericText())
    } else if slot.isPrimaryCountdown(referenceDate: referenceDate),
              let cd = slot.countdownEndDate, cd > referenceDate {
        Text(timerInterval: referenceDate...cd, countsDown: true)
            .contentTransition(.numericText(countsDown: true))
    } else {
        let start = min(slot.startedAt, referenceDate)
        let ceiling = start.addingTimeInterval(24 * 3600)
        Text(timerInterval: start...ceiling, countsDown: false)
            .contentTransition(.numericText())
    }
}

// MARK: - Progress Ring

public struct LiveTimerProgressRing: View {
    public let slot: LiveTimerSlotInput
    public let tint: Color
    public let diameter: CGFloat
    public let lineWidth: CGFloat
    public let referenceDate: Date

    public init(
        slot: LiveTimerSlotInput,
        tint: Color,
        diameter: CGFloat = 40,
        lineWidth: CGFloat = 3.5,
        referenceDate: Date = .now
    ) {
        self.slot = slot
        self.tint = tint
        self.diameter = diameter
        self.lineWidth = lineWidth
        self.referenceDate = referenceDate
    }

    public var body: some View {
        ZStack {
            ringLayer
            Image(systemName: slot.symbolName)
                .font(.system(size: diameter * 0.38, weight: .semibold))
                .foregroundStyle(slot.isPaused ? tint.opacity(0.75) : tint)
        }
        .frame(width: diameter, height: diameter)
    }

    @ViewBuilder
    private var ringLayer: some View {
        if !slot.isPaused, let interval = slot.progressInterval(referenceDate: referenceDate) {
            ProgressView(
                timerInterval: interval,
                countsDown: slot.isPrimaryCountdown(referenceDate: referenceDate)
            ) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .progressViewStyle(.circular)
            .tint(tint)
        } else if let fraction = slot.pausedProgressFraction {
            ZStack {
                Circle()
                    .stroke(Color.white.opacity(0.16), lineWidth: lineWidth)
                Circle()
                    .trim(from: 0, to: fraction)
                    .stroke(
                        tint.opacity(slot.isPaused ? 0.65 : 1.0),
                        style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
                    )
                    .rotationEffect(.degrees(-90))
            }
        } else {
            ZStack {
                Circle()
                    .stroke(tint.opacity(0.20), lineWidth: lineWidth)
                Circle()
                    .trim(from: 0, to: 0.72)
                    .stroke(
                        tint,
                        style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
                    )
                    .rotationEffect(.degrees(-90))
            }
        }
    }
}

// MARK: - Linear Target Progress Bar & Action Pill Label

public struct LiveTimerProgressBar: View {
    public let slot: LiveTimerSlotInput
    public let tint: Color
    public let referenceDate: Date

    public init(slot: LiveTimerSlotInput, tint: Color, referenceDate: Date = .now) {
        self.slot = slot
        self.tint = tint
        self.referenceDate = referenceDate
    }

    public var body: some View {
        if !slot.isPaused, let interval = slot.progressInterval(referenceDate: referenceDate) {
            ProgressView(
                timerInterval: interval,
                countsDown: slot.isPrimaryCountdown(referenceDate: referenceDate)
            ) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .tint(tint)
        } else if let fraction = slot.pausedProgressFraction {
            ProgressView(value: fraction)
                .tint(tint.opacity(0.75))
        }
    }
}

public struct LiveTimerActionButtonLabel: View {
    public let slot: LiveTimerSlotInput
    public let action: LiveTimerActionInput
    public let tint: Color

    public init(slot: LiveTimerSlotInput, action: LiveTimerActionInput, tint: Color) {
        self.slot = slot
        self.action = action
        self.tint = tint
    }

    private var resolvedLabel: (title: String, symbol: String) {
        if action.effect == "pause" {
            return slot.isPaused ? ("Resume", "play.fill") : ("Pause", "pause.fill")
        }
        return (action.label, action.symbolName)
    }

    public var body: some View {
        let resolved = resolvedLabel
        Label(resolved.title, systemImage: resolved.symbol)
            .font(.system(size: 11.5, weight: .semibold, design: .rounded))
            .lineLimit(1)
            .minimumScaleFactor(0.75)
            .foregroundStyle(.white)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 33)
            .background(
                Capsule()
                    .fill(tint.opacity(action.isProminent ? 0.36 : 0.22))
            )
            .overlay(
                Capsule()
                    .stroke(tint.opacity(action.isProminent ? 0.85 : 0.35), lineWidth: action.isProminent ? 1.1 : 0.75)
            )
    }
}

// MARK: - Lock Screen Live Activity Banner

public struct LiveTimerLockScreenView<ActionButton: View>: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date
    private let actionButton: (LiveTimerSlotInput, LiveTimerActionInput, LiveTimerActionButtonLabel) -> ActionButton

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now,
        @ViewBuilder actionButton: @escaping (LiveTimerSlotInput, LiveTimerActionInput, LiveTimerActionButtonLabel) -> ActionButton
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
        self.actionButton = actionButton
    }

    public var body: some View {
        let both = dp != nil && pg != nil
        VStack(spacing: both ? 10 : 8) {
            if let dp {
                row(for: dp, compact: both)
            }
            if both {
                Divider()
                    .overlay(Color.white.opacity(0.16))
            }
            if let pg {
                row(for: pg, compact: both)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, both ? 11 : 13)
    }

    private func row(for slot: LiveTimerSlotInput, compact: Bool) -> some View {
        let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
        let sub = slot.subtitleLine(isStale: isStale)
        let ringSize: CGFloat = compact ? 38 : 46

        return VStack(alignment: .leading, spacing: compact ? 6 : 8) {
            HStack(spacing: 10) {
                LiveTimerProgressRing(
                    slot: slot,
                    tint: tint,
                    diameter: ringSize,
                    lineWidth: compact ? 3.0 : 3.6,
                    referenceDate: referenceDate
                )

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Text(slot.app.displayName.uppercased())
                            .font(.system(size: 9, weight: .bold, design: .rounded))
                            .tracking(0.5)
                            .foregroundStyle(tint)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 1.5)
                            .background(Capsule().fill(tint.opacity(0.18)))

                        Text(slot.title)
                            .font(.system(size: compact ? 14 : 15.5, weight: .semibold, design: .rounded))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }

                    if !sub.isEmpty {
                        Text(sub)
                            .font(.system(size: 11.5, weight: .medium, design: .rounded))
                            .foregroundStyle(slot.isAllowance && tint == WidgetUIPalette.danger ? WidgetUIPalette.danger : Color.white.opacity(0.68))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                }

                Spacer(minLength: 4)

                VStack(alignment: .trailing, spacing: 1) {
                    liveTimerValueText(slot: slot, referenceDate: referenceDate)
                        .font(.system(size: compact ? 22 : 28, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(slot.isPaused ? Color.white.opacity(0.85) : tint)
                        .multilineTextAlignment(.trailing)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .frame(maxWidth: 104, alignment: .trailing)

                    if slot.id == "dp", let cd = slot.countdownEndDate, cd > referenceDate {
                        HStack(spacing: 3) {
                            Text(slot.countdownLabel)
                            Text(timerInterval: referenceDate...cd, countsDown: true)
                                .monospacedDigit()
                                .contentTransition(.numericText(countsDown: true))
                        }
                        .font(.system(size: 11, weight: .semibold, design: .rounded))
                        .foregroundStyle(tint)
                        .frame(maxWidth: 104, alignment: .trailing)
                    } else if slot.targetMinutes > 0, !slot.isPrimaryCountdown(referenceDate: referenceDate) {
                        Text("of \(WidgetUIFormat.shortDuration(minutes: Int(slot.targetMinutes.rounded())))")
                            .font(.system(size: 10.5, weight: .medium, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(Color.white.opacity(0.58))
                    }
                }
            }

            LiveTimerProgressBar(slot: slot, tint: tint, referenceDate: referenceDate)

            if !slot.actions.isEmpty {
                HStack(spacing: 6) {
                    ForEach(Array(slot.actions.prefix(4))) { action in
                        actionButton(slot, action, LiveTimerActionButtonLabel(slot: slot, action: action, tint: tint))
                    }
                }
            }
        }
    }
}

public extension LiveTimerLockScreenView where ActionButton == LiveTimerActionButtonLabel {
    init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.init(dp: dp, pg: pg, isStale: isStale, referenceDate: referenceDate) { _, _, label in label }
    }
}

// MARK: - Dynamic Island Compact & Minimal Views

public struct LiveTimerCompactLeadingView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        let primary = dp ?? pg
        if let slot = primary {
            let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            HStack(spacing: 4) {
                LiveTimerProgressRing(
                    slot: slot,
                    tint: tint,
                    diameter: 20,
                    lineWidth: 2.2,
                    referenceDate: referenceDate
                )
                if dp != nil && pg != nil {
                    liveTimerValueText(slot: slot, referenceDate: referenceDate)
                        .font(.system(size: 11.5, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(tint)
                        .frame(maxWidth: 42, alignment: .leading)
                }
            }
        }
    }
}

public struct LiveTimerCompactTrailingView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        let primary = pg ?? dp
        if let slot = primary {
            let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            HStack(spacing: 4) {
                liveTimerValueText(slot: slot, referenceDate: referenceDate)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(tint)
                    .frame(maxWidth: dp != nil && pg != nil ? 42 : 52, alignment: .trailing)

                if dp != nil && pg != nil {
                    LiveTimerProgressRing(
                        slot: slot,
                        tint: tint,
                        diameter: 20,
                        lineWidth: 2.2,
                        referenceDate: referenceDate
                    )
                }
            }
        }
    }
}

public struct LiveTimerMinimalView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        if let slot = dp ?? pg {
            LiveTimerProgressRing(
                slot: slot,
                tint: slot.effectiveTint(isStale: isStale, referenceDate: referenceDate),
                diameter: 22,
                lineWidth: 2.4,
                referenceDate: referenceDate
            )
        } else {
            Image(systemName: "timer")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(WidgetUIPalette.dayPulse)
        }
    }
}

// MARK: - Dynamic Island Expanded Views

public struct LiveTimerExpandedLeadingView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        if let dp, pg != nil {
            let tint = dp.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            HStack(spacing: 6) {
                LiveTimerProgressRing(slot: dp, tint: tint, diameter: 28, lineWidth: 2.6, referenceDate: referenceDate)
                VStack(alignment: .leading, spacing: 0) {
                    Text(dp.app.shortLabel)
                        .font(.system(size: 9, weight: .bold, design: .rounded))
                        .foregroundStyle(tint)
                    liveTimerValueText(slot: dp, referenceDate: referenceDate)
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .frame(maxWidth: 58, alignment: .leading)
                }
            }
        } else if let slot = dp ?? pg {
            let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            LiveTimerProgressRing(slot: slot, tint: tint, diameter: 42, lineWidth: 3.5, referenceDate: referenceDate)
        }
    }
}

public struct LiveTimerExpandedTrailingView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        if dp != nil, let pg {
            let tint = pg.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            HStack(spacing: 6) {
                VStack(alignment: .trailing, spacing: 0) {
                    Text(pg.app.shortLabel)
                        .font(.system(size: 9, weight: .bold, design: .rounded))
                        .foregroundStyle(tint)
                    liveTimerValueText(slot: pg, referenceDate: referenceDate)
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .frame(maxWidth: 58, alignment: .trailing)
                }
                LiveTimerProgressRing(slot: pg, tint: tint, diameter: 28, lineWidth: 2.6, referenceDate: referenceDate)
            }
        } else if let slot = dp ?? pg {
            let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            VStack(alignment: .trailing, spacing: 1) {
                liveTimerValueText(slot: slot, referenceDate: referenceDate)
                    .font(.system(size: 22, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(slot.isPaused ? Color.white.opacity(0.85) : tint)
                    .multilineTextAlignment(.trailing)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
                    .frame(maxWidth: 88, alignment: .trailing)

                if slot.id == "dp", let cd = slot.countdownEndDate, cd > referenceDate {
                    HStack(spacing: 3) {
                        Text(slot.countdownLabel)
                        Text(timerInterval: referenceDate...cd, countsDown: true)
                            .monospacedDigit()
                            .contentTransition(.numericText(countsDown: true))
                    }
                    .font(.system(size: 10.5, weight: .semibold, design: .rounded))
                    .foregroundStyle(tint)
                } else if slot.isPaused {
                    Text("Paused")
                        .font(.system(size: 10.5, weight: .semibold, design: .rounded))
                        .foregroundStyle(WidgetUIPalette.warning)
                } else if slot.targetMinutes > 0, !slot.isPrimaryCountdown(referenceDate: referenceDate) {
                    Text("of \(WidgetUIFormat.shortDuration(minutes: Int(slot.targetMinutes.rounded())))")
                        .font(.system(size: 10.5, weight: .medium, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Color.white.opacity(0.60))
                }
            }
        }
    }
}

public struct LiveTimerExpandedCenterView: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
    }

    public var body: some View {
        if let dp, let pg {
            VStack(spacing: 2) {
                Text("\(dp.title) · \(pg.title)")
                    .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                let details = [dp.countSummary, pg.countSummary].filter { !$0.isEmpty }.joined(separator: " · ")
                if !details.isEmpty {
                    Text(details)
                        .font(.system(size: 10.5, weight: .medium, design: .rounded))
                        .foregroundStyle(Color.white.opacity(0.68))
                        .lineLimit(1)
                }
            }
        } else if let slot = dp ?? pg {
            let tint = slot.effectiveTint(isStale: isStale, referenceDate: referenceDate)
            let sub = slot.subtitleLine(isStale: isStale)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text(slot.app.displayName.uppercased())
                        .font(.system(size: 8.5, weight: .bold, design: .rounded))
                        .tracking(0.5)
                        .foregroundStyle(tint)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1)
                        .background(Capsule().fill(tint.opacity(0.18)))
                    Text(slot.title)
                        .font(.system(size: 13.5, weight: .semibold, design: .rounded))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                if !sub.isEmpty {
                    Text(sub)
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundStyle(slot.isAllowance && tint == WidgetUIPalette.danger ? WidgetUIPalette.danger : Color.white.opacity(0.68))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

public struct LiveTimerExpandedBottomView<ActionButton: View>: View {
    public let dp: LiveTimerSlotInput?
    public let pg: LiveTimerSlotInput?
    public let isStale: Bool
    public let referenceDate: Date
    private let actionButton: (LiveTimerSlotInput, LiveTimerActionInput, LiveTimerActionButtonLabel) -> ActionButton

    public init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now,
        @ViewBuilder actionButton: @escaping (LiveTimerSlotInput, LiveTimerActionInput, LiveTimerActionButtonLabel) -> ActionButton
    ) {
        self.dp = dp?.isPrivate == true ? nil : dp
        self.pg = pg?.isPrivate == true ? nil : pg
        self.isStale = isStale
        self.referenceDate = referenceDate
        self.actionButton = actionButton
    }

    public var body: some View {
        VStack(spacing: 7) {
            if let dp {
                let tint = dp.effectiveTint(isStale: isStale, referenceDate: referenceDate)
                LiveTimerProgressBar(slot: dp, tint: tint, referenceDate: referenceDate)
                if !dp.actions.isEmpty {
                    actionRow(for: dp, tint: tint)
                }
            }
            if let pg {
                let tint = pg.effectiveTint(isStale: isStale, referenceDate: referenceDate)
                LiveTimerProgressBar(slot: pg, tint: tint, referenceDate: referenceDate)
                if !pg.actions.isEmpty {
                    actionRow(for: pg, tint: tint)
                }
            }
        }
    }

    private func actionRow(for slot: LiveTimerSlotInput, tint: Color) -> some View {
        HStack(spacing: 6) {
            ForEach(Array(slot.actions.prefix(4))) { action in
                actionButton(slot, action, LiveTimerActionButtonLabel(slot: slot, action: action, tint: tint))
            }
        }
    }
}

public extension LiveTimerExpandedBottomView where ActionButton == LiveTimerActionButtonLabel {
    init(
        dp: LiveTimerSlotInput?,
        pg: LiveTimerSlotInput?,
        isStale: Bool = false,
        referenceDate: Date = .now
    ) {
        self.init(dp: dp, pg: pg, isStale: isStale, referenceDate: referenceDate) { _, _, label in label }
    }
}

// MARK: - Previews

private struct DynamicIslandPreviewShowcase: View {
    let pg = LiveTimerSlotInput.samplePG27QBank()
    let dp = LiveTimerSlotInput.sampleDayPulseDuty()

    var body: some View {
        VStack(spacing: 16) {
            // Compact + Minimal pills
            HStack(spacing: 16) {
                HStack(spacing: 8) {
                    LiveTimerCompactLeadingView(dp: nil, pg: pg)
                    Capsule().fill(Color.white.opacity(0.18)).frame(width: 76, height: 18)
                    LiveTimerCompactTrailingView(dp: nil, pg: pg)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .background(Capsule().fill(Color.black))
                .overlay(Capsule().stroke(Color.white.opacity(0.14), lineWidth: 0.75))

                LiveTimerMinimalView(dp: nil, pg: pg)
                    .padding(7)
                    .background(Circle().fill(Color.black))
                    .overlay(Circle().stroke(Color.white.opacity(0.14), lineWidth: 0.75))
            }

            // Dual Compact pill
            HStack(spacing: 8) {
                LiveTimerCompactLeadingView(dp: dp, pg: pg)
                Capsule().fill(Color.white.opacity(0.18)).frame(width: 56, height: 18)
                LiveTimerCompactTrailingView(dp: dp, pg: pg)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(Capsule().fill(Color.black))
            .overlay(Capsule().stroke(Color.white.opacity(0.14), lineWidth: 0.75))

            // Expanded single (PG27 Q-bank)
            VStack(spacing: 10) {
                HStack(alignment: .center, spacing: 10) {
                    LiveTimerExpandedLeadingView(dp: nil, pg: pg)
                    LiveTimerExpandedCenterView(dp: nil, pg: pg)
                    LiveTimerExpandedTrailingView(dp: nil, pg: pg)
                }
                LiveTimerExpandedBottomView(dp: nil, pg: pg)
            }
            .padding(14)
            .frame(width: 360)
            .background(RoundedRectangle(cornerRadius: 34, style: .continuous).fill(Color.black))
            .overlay(RoundedRectangle(cornerRadius: 34, style: .continuous).stroke(Color.white.opacity(0.14), lineWidth: 0.75))

            // Expanded dual (DayPulse + PG27)
            VStack(spacing: 10) {
                HStack(alignment: .center, spacing: 8) {
                    LiveTimerExpandedLeadingView(dp: dp, pg: pg)
                    Spacer(minLength: 4)
                    LiveTimerExpandedTrailingView(dp: dp, pg: pg)
                }
                LiveTimerExpandedCenterView(dp: dp, pg: pg)
                LiveTimerExpandedBottomView(dp: dp, pg: pg)
            }
            .padding(14)
            .frame(width: 360)
            .background(RoundedRectangle(cornerRadius: 34, style: .continuous).fill(Color.black))
            .overlay(RoundedRectangle(cornerRadius: 34, style: .continuous).stroke(Color.white.opacity(0.14), lineWidth: 0.75))
        }
        .padding()
        .background(Color(white: 0.12))
    }
}

#Preview("Dynamic Island · Compact, Minimal & Expanded") {
    DynamicIslandPreviewShowcase()
}

#Preview("Lock Screen Timers · PG27, Gym, Dual & Warning") {
    ScrollView {
        VStack(spacing: 12) {
            LiveTimerLockScreenView(dp: nil, pg: .samplePG27QBank())
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.black.opacity(0.75)))

            LiveTimerLockScreenView(dp: .sampleDayPulseGym(), pg: nil)
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.black.opacity(0.75)))

            LiveTimerLockScreenView(dp: .sampleDayPulseDuty(), pg: .samplePG27Paused())
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.black.opacity(0.75)))

            LiveTimerLockScreenView(dp: .sampleAllowanceWarning(), pg: nil)
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.black.opacity(0.75)))

            LiveTimerLockScreenView(dp: .sampleUrgeShield(), pg: nil)
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.black.opacity(0.75)))
        }
        .padding()
        .frame(width: 376)
    }
    .background(
        LinearGradient(
            colors: [Color(red: 0.08, green: 0.12, blue: 0.20), Color.black],
            startPoint: .top,
            endPoint: .bottom
        )
    )
}
