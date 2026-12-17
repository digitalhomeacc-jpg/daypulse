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
    /// An SF Symbol, or "" to show `emoji` (each timer keeps its own icon).
    public let symbolName: String
    public let emoji: String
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
        emoji: String = "",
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
        self.emoji = emoji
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

    /// How far a paused timer got, against the same span its running ring uses: a fixed end (Duty's
    /// shift) or a countdown first, else the target.
    public var pausedProgressFraction: Double? {
        let span: TimeInterval
        if let end = fixedEndDate ?? countdownEndDate, end.timeIntervalSince(startedAt) > 0 {
            span = end.timeIntervalSince(startedAt)
        } else if targetMinutes > 0 {
            span = targetMinutes * 60
        } else {
            return nil
        }
        return min(1.0, max(0.0, elapsedSeconds / span))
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

// MARK: - Shared Formatting & Timer Text

private func liveTimerValueText(slot: LiveTimerSlotInput, referenceDate: Date = .now) -> some View {
    // One line, tabular digits, shrinking rather than wrapping or cutting off (0:59:59 → 1:00:00).
    Group { liveTimerValueBody(slot: slot, referenceDate: referenceDate) }
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.72)
}

/// A countdown as one Text ("Rest 1:23"), so it measures and shrinks as a whole.
private func liveCountdownText(_ label: String, to end: Date, referenceDate: Date) -> Text {
    (label.isEmpty ? Text("") : Text("\(label) ")) + Text(timerInterval: referenceDate...end, countsDown: true)
}

@ViewBuilder
private func liveTimerValueBody(slot: LiveTimerSlotInput, referenceDate: Date) -> some View {
    if slot.isPaused {
        Text(WidgetUIFormat.clock(seconds: slot.elapsedSeconds))
            .contentTransition(.numericText())
    } else if slot.isPrimaryCountdown(referenceDate: referenceDate),
              let cd = slot.countdownEndDate, cd > referenceDate {
        Text(timerInterval: referenceDate...cd, countsDown: true)
            .contentTransition(.numericText(countsDown: true))
    } else if let end = slot.fixedEndDate, end > referenceDate {
        // A fixed end (Duty's shift): the time left, counting down to it.
        Text(timerInterval: referenceDate...end, countsDown: true)
            .contentTransition(.numericText(countsDown: true))
    } else {
        let start = min(slot.startedAt, referenceDate)
        let ceiling = start.addingTimeInterval(72 * 3600)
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
            if slot.symbolName.isEmpty {
                Text(slot.emoji.isEmpty ? "⏱" : slot.emoji)
                    .font(.system(size: diameter * 0.42))
                    .opacity(slot.isPaused ? 0.7 : 1)
            } else {
                Image(systemName: slot.symbolName)
                    .font(.system(size: diameter * 0.38, weight: .semibold))
                    .foregroundStyle(slot.isPaused ? tint.opacity(0.75) : tint)
            }
        }
        .frame(width: diameter, height: diameter)
    }

    @ViewBuilder
    private var ringLayer: some View {
        if !slot.isPaused, let interval = slot.progressInterval(referenceDate: referenceDate) {
            let span = max(1, interval.upperBound.timeIntervalSince(interval.lowerBound))
            let elapsed = min(span, max(0, referenceDate.timeIntervalSince(interval.lowerBound)))
            let raw = elapsed / span
            let fraction = slot.isPrimaryCountdown(referenceDate: referenceDate) ? max(0, 1 - raw) : raw
            ZStack {
                Circle()
                    .stroke(Color.white.opacity(0.16), lineWidth: lineWidth)
                Circle()
                    .trim(from: 0, to: max(0.001, min(1, fraction)))
                    .stroke(tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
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
            // No target: a quiet full ring, not a made-up amount of progress.
            Circle()
                .stroke(tint.opacity(slot.isPaused ? 0.25 : 0.45), lineWidth: lineWidth)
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
    /// Two cards share the banner: shorter buttons.
    public let compact: Bool

    public init(slot: LiveTimerSlotInput, action: LiveTimerActionInput, tint: Color, compact: Bool = false) {
        self.slot = slot
        self.action = action
        self.tint = tint
        self.compact = compact
    }

    /// Four buttons on one card (PG27's Pause, Finish, Right, Wrong): each is its icon, and Right and
    /// Wrong carry their count, so none is cut to "Fi…".
    private var dense: Bool { slot.actions.count >= 4 }

    private var count: Int? {
        switch action.effect {
        case "r": return slot.rightCount
        case "w": return slot.wrongCount
        default: return nil
        }
    }

    private var resolvedLabel: (title: String, symbol: String) {
        if action.effect == "pause" {
            return slot.isPaused ? ("Resume", "play.fill") : ("Pause", "pause.fill")
        }
        return (action.label, action.symbolName)
    }

    public var body: some View {
        let resolved = resolvedLabel
        Group {
            if dense {
                HStack(spacing: 4) {
                    Image(systemName: resolved.symbol)
                    if let count { Text("\(count)").monospacedDigit() }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(count.map { "\(resolved.title), \($0)" } ?? resolved.title)
            } else {
                Label(resolved.title, systemImage: resolved.symbol)
            }
        }
            .font(.system(size: compact ? 11 : 11.5, weight: .semibold, design: .rounded))
            .lineLimit(1)
            .minimumScaleFactor(0.75)
            .foregroundStyle(.white)
            .padding(.horizontal, dense ? 6 : 10)
            .frame(maxWidth: .infinity, minHeight: compact ? 28 : 33)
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
    @Environment(\.isLuminanceReduced) private var isLuminanceReduced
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
                        liveCountdownText(slot.countdownLabel, to: cd, referenceDate: referenceDate)
                            .font(.system(size: 11, weight: .semibold, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(tint)
                            .multilineTextAlignment(.trailing)
                            .lineLimit(1)
                            .minimumScaleFactor(0.72)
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
                .opacity(isLuminanceReduced ? 0.5 : 1)

            // Always On: the buttons can't be tapped and only add glare, so the timer stands alone.
            if !slot.actions.isEmpty && !isLuminanceReduced {
                HStack(spacing: compact ? 5 : 6) {
                    ForEach(Array(slot.actions.prefix(4))) { action in
                        actionButton(slot, action, LiveTimerActionButtonLabel(slot: slot, action: action, tint: tint, compact: compact))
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
        if pg == nil, let slot = dp, !slot.isPaused, let cd = slot.countdownEndDate, cd > referenceDate {
            // A rest (gym) or a step's countdown: the seconds left are what matters at a glance.
            Text(timerInterval: referenceDate...cd, countsDown: true)
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.72)
                .foregroundStyle(WidgetUIPalette.warning)
                .frame(maxWidth: 52, alignment: .trailing)
        } else if let slot = primary {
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
            ZStack(alignment: .topTrailing) {
                LiveTimerProgressRing(
                    slot: slot,
                    tint: slot.effectiveTint(isStale: isStale, referenceDate: referenceDate),
                    diameter: 22,
                    lineWidth: 2.4,
                    referenceDate: referenceDate
                )
                // Both apps timing: a dot in the second one's colour says there's another card.
                if dp != nil, let pg {
                    Circle()
                        .fill(pg.effectiveTint(isStale: isStale, referenceDate: referenceDate))
                        .frame(width: 7, height: 7)
                        .overlay(Circle().stroke(Color.black, lineWidth: 1))
                        .offset(x: 2, y: -2)
                }
            }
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
                    liveCountdownText(slot.countdownLabel, to: cd, referenceDate: referenceDate)
                        .font(.system(size: 10.5, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(tint)
                        .multilineTextAlignment(.trailing)
                        .lineLimit(1)
                        .minimumScaleFactor(0.72)
                        .frame(maxWidth: 88, alignment: .trailing)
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
                actionButton(slot, action, LiveTimerActionButtonLabel(slot: slot, action: action, tint: tint, compact: dp != nil && pg != nil))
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
