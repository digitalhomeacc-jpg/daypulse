// Distinct, short Core Haptics patterns with automatic UIFeedbackGenerator fallback for
// DoctorMe's app actions and LiveActivityIntent handlers. Each pattern has an independent
// strength setting (.off / .subtle / .standard / .strong) and a simple play(_:) entry point.
import Foundation
import CoreHaptics
import UIKit
import SwiftUI

// MARK: - Strength & Pattern Definitions

/// Tactile intensity preset applied to a pattern globally or per pattern.
public enum HapticStrength: String, CaseIterable, Identifiable, Hashable, Sendable {
    case off
    case subtle
    case standard
    case strong

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .off: return "Off"
        case .subtle: return "Subtle"
        case .standard: return "Standard"
        case .strong: return "Strong"
        }
    }

    /// Scale factor applied to Core Haptics event intensities (always clamped to 0...1).
    public var multiplier: Float {
        switch self {
        case .off: return 0.0
        case .subtle: return 0.55
        case .standard: return 1.0
        case .strong: return 1.25
        }
    }

    /// Intensity passed to `UIImpactFeedbackGenerator.impactOccurred(intensity:)`.
    public var impactIntensity: CGFloat {
        switch self {
        case .off: return 0.0
        case .subtle: return 0.55
        case .standard: return 0.85
        case .strong: return 1.0
        }
    }
}

/// The 8 distinct tactile signatures across DayPulse and PG27.
public enum HapticPattern: String, CaseIterable, Identifiable, Hashable, Sendable {
    case log
    case done
    case floorComplete
    case capPassed
    case undo
    case timerStart
    case timerStop
    case sprintEnd

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .log: return "Log"
        case .done: return "Done"
        case .floorComplete: return "Floor complete"
        case .capPassed: return "Cap passed"
        case .undo: return "Undo"
        case .timerStart: return "Timer start"
        case .timerStop: return "Timer stop"
        case .sprintEnd: return "Sprint end"
        }
    }

    public var summary: String {
        switch self {
        case .log: return "Single crisp confirmation tap"
        case .done: return "Quick ascending double-tap"
        case .floorComplete: return "Three-tap rising flourish"
        case .capPassed: return "Two firm low cautionary thuds"
        case .undo: return "Short descending rewind flick"
        case .timerStart: return "Snappy ignition lock-in"
        case .timerStop: return "Brief settling drop"
        case .sprintEnd: return "Three-pulse milestone cadence"
        }
    }

    /// Default strength used unless overridden globally or per pattern.
    public var defaultStrength: HapticStrength {
        .standard
    }

    /// Total duration of the Core Haptics sequence in seconds.
    public var duration: TimeInterval {
        switch self {
        case .log: return 0.05
        case .done: return 0.14
        case .floorComplete: return 0.32
        case .capPassed: return 0.20
        case .undo: return 0.12
        case .timerStart: return 0.11
        case .timerStop: return 0.14
        case .sprintEnd: return 0.40
        }
    }

    /// Convenience playback call on a pattern value.
    public func play(strength: HapticStrength? = nil) {
        HapticPatterns.play(self, strength: strength)
    }

    fileprivate var steps: [HapticEventStep] {
        switch self {
        case .log:
            // Single clean, crisp tick.
            return [
                .transient(at: 0.0, intensity: 0.56, sharpness: 0.72)
            ]
        case .done:
            // Ascending double-tap: soft primer -> bright completion click.
            return [
                .transient(at: 0.0, intensity: 0.46, sharpness: 0.60),
                .transient(at: 0.09, intensity: 0.86, sharpness: 0.88)
            ]
        case .floorComplete:
            // Celebratory 3-step rising triad + warm short tail.
            return [
                .transient(at: 0.0, intensity: 0.45, sharpness: 0.55),
                .transient(at: 0.085, intensity: 0.70, sharpness: 0.74),
                .transient(at: 0.18, intensity: 0.96, sharpness: 0.90),
                .continuous(at: 0.18, duration: 0.14, intensity: 0.42, sharpness: 0.36)
            ]
        case .capPassed:
            // Distinct dull, heavy warning double-thud.
            return [
                .transient(at: 0.0, intensity: 0.88, sharpness: 0.22),
                .transient(at: 0.14, intensity: 0.96, sharpness: 0.16)
            ]
        case .undo:
            // Short descending "step back" feel.
            return [
                .transient(at: 0.0, intensity: 0.68, sharpness: 0.82),
                .transient(at: 0.075, intensity: 0.36, sharpness: 0.30)
            ]
        case .timerStart:
            // Light prime immediately followed by sharp lock-in click.
            return [
                .transient(at: 0.0, intensity: 0.38, sharpness: 0.48),
                .transient(at: 0.065, intensity: 0.84, sharpness: 0.92)
            ]
        case .timerStop:
            // Crisp stop click followed by soft release settle.
            return [
                .transient(at: 0.0, intensity: 0.76, sharpness: 0.58),
                .transient(at: 0.09, intensity: 0.40, sharpness: 0.22)
            ]
        case .sprintEnd:
            // Crisp triple cadence + resonant finish tail.
            return [
                .transient(at: 0.0, intensity: 0.74, sharpness: 0.84),
                .transient(at: 0.11, intensity: 0.74, sharpness: 0.84),
                .transient(at: 0.24, intensity: 0.96, sharpness: 0.78),
                .continuous(at: 0.24, duration: 0.16, intensity: 0.46, sharpness: 0.34)
            ]
        }
    }
}

/// Snapshot of a pattern's resolved playback settings.
public struct HapticPatternSpec: Hashable, Sendable {
    public let pattern: HapticPattern
    public let strength: HapticStrength
    public let duration: TimeInterval

    public var isEnabled: Bool { strength != .off }

    public init(pattern: HapticPattern, strength: HapticStrength) {
        self.pattern = pattern
        self.strength = strength
        self.duration = pattern.duration
    }
}

// MARK: - Internal Event Building

private struct HapticEventStep: Sendable {
    let isContinuous: Bool
    let time: TimeInterval
    let duration: TimeInterval
    let intensity: Float
    let sharpness: Float

    static func transient(at time: TimeInterval, intensity: Float, sharpness: Float) -> HapticEventStep {
        HapticEventStep(isContinuous: false, time: time, duration: 0, intensity: intensity, sharpness: sharpness)
    }

    static func continuous(
        at time: TimeInterval,
        duration: TimeInterval,
        intensity: Float,
        sharpness: Float
    ) -> HapticEventStep {
        HapticEventStep(isContinuous: true, time: time, duration: duration, intensity: intensity, sharpness: sharpness)
    }

    func chEvent(multiplier: Float) -> CHHapticEvent {
        let scaledIntensity = min(1.0, max(0.0, intensity * multiplier))
        let clampedSharpness = min(1.0, max(0.0, sharpness))
        let params = [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: scaledIntensity),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: clampedSharpness)
        ]
        if isContinuous {
            return CHHapticEvent(
                eventType: .hapticContinuous,
                parameters: params,
                relativeTime: time,
                duration: duration
            )
        }
        return CHHapticEvent(
            eventType: .hapticTransient,
            parameters: params,
            relativeTime: time
        )
    }
}

// MARK: - Public Controller & Entry Point

public enum HapticPatterns {
    private static let lock = NSLock()
    private static var storedDefaultStrength: HapticStrength = .standard
    private static var perPatternStrength: [HapticPattern: HapticStrength] = [:]

    /// Global fallback strength for patterns without an explicit per-pattern setting.
    public static var defaultStrength: HapticStrength {
        get {
            lock.lock()
            defer { lock.unlock() }
            return storedDefaultStrength
        }
        set {
            lock.lock()
            storedDefaultStrength = newValue
            lock.unlock()
        }
    }

    /// Returns the effective configured strength for `pattern`.
    public static func strength(for pattern: HapticPattern) -> HapticStrength {
        lock.lock()
        defer { lock.unlock() }
        return perPatternStrength[pattern] ?? storedDefaultStrength
    }

    /// Sets an independent strength level for `pattern` (pass `nil` to inherit `defaultStrength`).
    public static func setStrength(_ strength: HapticStrength?, for pattern: HapticPattern) {
        lock.lock()
        if let strength {
            perPatternStrength[pattern] = strength
        } else {
            perPatternStrength.removeValue(forKey: pattern)
        }
        lock.unlock()
    }

    /// Clears all per-pattern overrides and resets `defaultStrength` to `.standard`.
    public static func resetStrengths() {
        lock.lock()
        storedDefaultStrength = .standard
        perPatternStrength.removeAll()
        lock.unlock()
    }

    /// Returns the resolved pattern configuration (strength and duration).
    public static func spec(for pattern: HapticPattern) -> HapticPatternSpec {
        HapticPatternSpec(pattern: pattern, strength: strength(for: pattern))
    }

    /// Pre-warms Core Haptics hardware so the next tap has minimal latency.
    public static func prepare() {
        runOnMain {
            HapticEngineDriver.shared.prepare()
        }
    }

    /// Plays `pattern` using Core Haptics when supported, falling back to `UIFeedbackGenerator`.
    /// Passing `strength` overrides the configured strength for this call only.
    public static func play(_ pattern: HapticPattern, strength overrideStrength: HapticStrength? = nil) {
        let resolved = overrideStrength ?? strength(for: pattern)
        guard resolved != .off else { return }
        runOnMain {
            HapticEngineDriver.shared.play(pattern, strength: resolved)
        }
    }

    /// Plays a pattern by string identifier (useful for JS bridge messages).
    @discardableResult
    public static func play(named key: String, strength overrideStrength: HapticStrength? = nil) -> Bool {
        guard let pattern = resolve(named: key) else { return false }
        play(pattern, strength: overrideStrength)
        return true
    }

    public static func resolve(named key: String) -> HapticPattern? {
        let normalized = key
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .replacingOccurrences(of: "-", with: "")
            .replacingOccurrences(of: "_", with: "")
        switch normalized {
        case "log": return .log
        case "done": return .done
        case "floorcomplete", "floor": return .floorComplete
        case "cappassed", "cap": return .capPassed
        case "undo": return .undo
        case "timerstart", "start": return .timerStart
        case "timerstop", "stop": return .timerStop
        case "sprintend", "sprint": return .sprintEnd
        default: return nil
        }
    }

    private static func runOnMain(_ work: @escaping @MainActor () -> Void) {
        if Thread.isMainThread {
            MainActor.assumeIsolated(work)
        } else {
            DispatchQueue.main.async {
                MainActor.assumeIsolated(work)
            }
        }
    }
}

// MARK: - Core Haptics & UIFeedbackGenerator Driver

@MainActor
private final class HapticEngineDriver {
    static let shared = HapticEngineDriver()

    private var engine: CHHapticEngine?
    private var engineRunning = false
    private var activePlayer: CHHapticPatternPlayer?

    private init() {}

    func prepare() {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        _ = ensureEngineStarted()
    }

    func play(_ pattern: HapticPattern, strength: HapticStrength) {
        guard strength != .off else { return }

        if CHHapticEngine.capabilitiesForHardware().supportsHaptics,
           ensureEngineStarted(),
           let engine {
            do {
                let events = pattern.steps.map { $0.chEvent(multiplier: strength.multiplier) }
                let chPattern = try CHHapticPattern(events: events, parameters: [])
                let player = try engine.makePlayer(with: chPattern)
                activePlayer = player
                try player.start(atTime: CHHapticTimeImmediate)
                return
            } catch {
                engineRunning = false
            }
        }

        playFallback(pattern, strength: strength)
    }

    private func ensureEngineStarted() -> Bool {
        if engine == nil {
            do {
                let created = try CHHapticEngine()
                created.playsHapticsOnly = true
                created.isAutoShutdownEnabled = true
                created.stoppedHandler = { [weak self] _ in
                    DispatchQueue.main.async {
                        MainActor.assumeIsolated {
                            self?.engineRunning = false
                        }
                    }
                }
                created.resetHandler = { [weak self] in
                    DispatchQueue.main.async {
                        MainActor.assumeIsolated {
                            guard let self else { return }
                            do {
                                try self.engine?.start()
                                self.engineRunning = true
                            } catch {
                                self.engineRunning = false
                            }
                        }
                    }
                }
                engine = created
            } catch {
                engine = nil
                return false
            }
        }

        guard let engine else { return false }
        if !engineRunning {
            do {
                try engine.start()
                engineRunning = true
            } catch {
                engineRunning = false
                return false
            }
        }
        return true
    }

    private func playFallback(_ pattern: HapticPattern, strength: HapticStrength) {
        let intensity = strength.impactIntensity
        switch pattern {
        case .log:
            impact(.light, intensity: intensity * 0.85)
        case .done:
            notification(.success)
        case .floorComplete:
            notification(.success)
            after(0.14) { self.impact(.medium, intensity: intensity) }
        case .capPassed:
            notification(.warning)
        case .undo:
            impact(.rigid, intensity: intensity * 0.85)
            after(0.075) { self.impact(.soft, intensity: intensity * 0.55) }
        case .timerStart:
            impact(.medium, intensity: intensity)
        case .timerStop:
            impact(.rigid, intensity: intensity * 0.85)
            after(0.09) { self.impact(.light, intensity: intensity * 0.55) }
        case .sprintEnd:
            notification(.success)
            after(0.16) { self.impact(.heavy, intensity: intensity) }
        }
    }

    private func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle, intensity: CGFloat) {
        let generator = UIImpactFeedbackGenerator(style: style)
        generator.prepare()
        generator.impactOccurred(intensity: min(1.0, max(0.0, intensity)))
    }

    private func notification(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        let generator = UINotificationFeedbackGenerator()
        generator.prepare()
        generator.notificationOccurred(type)
    }

    private func after(_ delay: TimeInterval, _ work: @escaping @MainActor () -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            MainActor.assumeIsolated(work)
        }
    }
}

// MARK: - Preview

private struct HapticPatternsPreviewView: View {
    @State private var strength: HapticStrength = .standard
    @State private var lastPlayed: HapticPattern?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("Haptic Patterns", systemImage: "waveform.path")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(WidgetUIPalette.dayPulse)
                Spacer()
                if let lastPlayed {
                    Text(lastPlayed.displayName)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Capsule().fill(WidgetUIPalette.dayPulse.opacity(0.24)))
                }
            }

            Picker("Strength", selection: $strength) {
                ForEach(HapticStrength.allCases) { level in
                    Text(level.displayName).tag(level)
                }
            }
            .pickerStyle(.segmented)

            VStack(spacing: 8) {
                ForEach(HapticPattern.allCases) { pattern in
                    Button {
                        lastPlayed = pattern
                        HapticPatterns.play(pattern, strength: strength)
                    } label: {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(pattern.displayName)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white)
                                Text(pattern.summary)
                                    .font(.caption)
                                    .foregroundStyle(Color.white.opacity(0.64))
                            }
                            Spacer()
                            Text("\(Int((pattern.duration * 1000).rounded())) ms")
                                .font(.caption.weight(.semibold).monospacedDigit())
                                .foregroundStyle(WidgetUIPalette.pg27)
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(Color.white.opacity(0.08))
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding()
        .background(WidgetUIPalette.surfaceBase)
        .preferredColorScheme(.dark)
    }
}

#Preview("Haptic Patterns") {
    HapticPatternsPreviewView()
}
