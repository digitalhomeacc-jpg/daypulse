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

    /// One answer. kind "entries": a diary note → a JSON list of { what, start, mins }.
    static func ask(_ prompt: String, inst: String, kind: String = "text") async -> (ok: Bool, text: String) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), state().ok {
            do {
                let session = LanguageModelSession(instructions: inst)
                if kind == "entries" {
                    let r = try await session.respond(to: prompt, generating: DiaryList.self)
                    let list: [[String: Any]] = r.content.items.map { ["what": $0.what, "start": $0.start, "mins": $0.mins] }
                    let data = try JSONSerialization.data(withJSONObject: list)
                    return (true, String(data: data, encoding: .utf8) ?? "[]")
                }
                let r = try await session.respond(to: prompt)
                return (true, r.content.trimmingCharacters(in: .whitespacesAndNewlines))
            } catch {
                return (false, "The model couldn't answer that (\(error.localizedDescription)).")
            }
        }
        #endif
        return (false, state().why)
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
struct DiaryList {
    @Guide(description: "Each activity, in the order it happened")
    var items: [DiaryItem]
}
#endif
