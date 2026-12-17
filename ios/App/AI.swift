// On-device AI: Apple's Foundation Models (iOS 26, Apple Intelligence on). Everything runs on the
// iPhone, offline. DayPulse writes the facts and the question; this asks the model and hands the
// text back. Without the model it says exactly why, and DayPulse writes the review plainly instead.
import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

enum AI {
    /// Whether the model can answer on this iPhone, and if not, why (in words for a person).
    static func state() -> (ok: Bool, why: String) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available:
                return (true, "")
            case .unavailable(.deviceNotEligible):
                return (false, "This iPhone can't run Apple Intelligence (it needs an iPhone 15 Pro or newer). The review is written plainly instead.")
            case .unavailable(.appleIntelligenceNotEnabled):
                return (false, "Turn on Apple Intelligence in Settings → Apple Intelligence & Siri, then come back.")
            case .unavailable(.modelNotReady):
                return (false, "Apple Intelligence is still getting its model ready (Wi-Fi and charging help). Try again later.")
            default:
                return (false, "Apple Intelligence isn't available right now.")
            }
        }
        #endif
        return (false, "Needs iOS 26 with Apple Intelligence.")
    }

    /// A session made ahead for the next question with these instructions, already warmed up (the
    /// model loaded), so the answer starts sooner. A used session is never reused: its transcript
    /// would fill the context window.
    private static var ready: [String: Any] = [:]
    private static let lock = NSLock()

    /// Load the model ahead of a question (when the page or Siri is about to ask).
    static func prewarm(inst: String = coach) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), state().ok {
            lock.lock(); defer { lock.unlock() }
            if ready[inst] == nil {
                let s = LanguageModelSession(instructions: inst)
                s.prewarm()
                ready[inst] = s
            }
        }
        #endif
    }

    #if canImport(FoundationModels)
    @available(iOS 26.0, *)
    private static func session(_ inst: String) -> LanguageModelSession {
        lock.lock(); defer { lock.unlock() }
        if let s = ready.removeValue(forKey: inst) as? LanguageModelSession { return s }
        return LanguageModelSession(instructions: inst)
    }
    #endif

    /// One answer. kind "entries": a diary note → a JSON list of { what, start, mins }.
    /// Fails with a plain reason (never a raw error) so the page writes its own version instead.
    static func ask(_ prompt: String, inst: String, kind: String = "text") async -> (ok: Bool, text: String) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), state().ok {
            defer { prewarm(inst: inst) }
            // Short answers: a review or a reply is a few sentences; a diary list a few rows.
            let options = GenerationOptions(maximumResponseTokens: kind == "entries" ? 500 : kind == "widget" ? 140 : 400)
            var p = prompt
            for attempt in 0..<2 {
                do {
                    let s = session(inst)
                    if kind == "entries" {
                        let r = try await s.respond(to: p, generating: DiaryList.self, options: options)
                        let list: [[String: Any]] = r.content.items.map { ["what": $0.what, "start": $0.start, "mins": $0.mins] }
                        let data = try JSONSerialization.data(withJSONObject: list)
                        return (true, String(data: data, encoding: .utf8) ?? "[]")
                    }
                    if kind == "widget" {
                        // Five widget lines, each a few words: JSON the page checks before showing.
                        let r = try await s.respond(to: p, generating: WidgetInsights.self, options: options)
                        let c = r.content
                        let o: [String: String] = ["move": c.move, "day": c.day, "now": c.now, "pg": c.pg, "di": c.di]
                        let data = try JSONSerialization.data(withJSONObject: o)
                        return (true, String(data: data, encoding: .utf8) ?? "{}")
                    }
                    let r = try await s.respond(to: p, options: options)
                    return (true, r.content.trimmingCharacters(in: .whitespacesAndNewlines))
                } catch let e as LanguageModelSession.GenerationError {
                    switch e {
                    case .exceededContextWindowSize where attempt == 0:
                        // Too long for the model: keep the question (the end) and half the facts.
                        p = shorten(p)
                        continue
                    case .guardrailViolation:
                        return (false, "The model wouldn't answer that one.")
                    case .rateLimited:
                        return (false, "The model is busy. Try again in a minute.")
                    default:
                        return (false, "The model couldn't answer this time.")
                    }
                } catch {
                    return (false, "The model couldn't answer this time.")
                }
            }
            return (false, "The model couldn't answer this time.")
        }
        #endif
        return (false, state().why)
    }

    /// The prompt at about half its length: the facts are cut, the last part (the question) kept whole.
    static func shorten(_ p: String) -> String {
        let tailStart = p.range(of: "\n\nQuestion:", options: .backwards)?.lowerBound ?? p.range(of: "\n\n", options: .backwards)?.lowerBound ?? p.endIndex
        let head = String(p[..<tailStart]), tail = String(p[tailStart...])
        return String(head.prefix(max(200, head.count / 2))) + "\n…" + tail
    }

    /// The coach's voice, shared by Siri and the app.
    static let coach = "You are a frank, warm coach inside DayPulse, the day planner of an Indian doctor (intern) preparing for NEET PG while doing hospital duty. Use only the facts given; never invent numbers. Be specific: name the activities and times. Short sentences, no lists, no preamble, no emojis. Answer in at most 4 sentences, because it will be read aloud."
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct DiaryItem {
    @Guide(description: "What was done, in a few words, e.g. anatomy lecture, nap, lunch, gym")
    var what: String
    @Guide(description: "Start time in 24-hour HH:MM")
    var start: String
    @Guide(description: "How many minutes it lasted")
    var mins: Int
}

@available(iOS 26.0, *)
@Generable
struct WidgetInsights {
    @Guide(description: "The one next step to take now, at most 12 words")
    var move: String
    @Guide(description: "How today is going so far, at most 12 words")
    var day: String
    @Guide(description: "What matters this hour, at most 12 words")
    var now: String
    @Guide(description: "NEET PG study today against the week, at most 12 words")
    var pg: String
    @Guide(description: "A nudge for the Dynamic Island, at most 6 words")
    var di: String
}

@available(iOS 26.0, *)
@Generable
struct DiaryList {
    @Guide(description: "Each activity, in the order it happened")
    var items: [DiaryItem]
}
#endif
