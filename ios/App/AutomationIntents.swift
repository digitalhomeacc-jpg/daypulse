// The app's own actions in the Shortcuts app, for what only an iOS automation can notice (the
// charger, another app opening or closing) and for Back Tap. Each is one step with no key and no
// "DP Core": the tap is kept with its time and DayPulse takes it in, like a widget tap.
// They run in the background, without opening the app.
import AppIntents
import Foundation

/// Charger connected → this. Replaces DP Night Charger.
struct NightChargerIntent: AppIntent {
    static var title: LocalizedStringResource = "Night charger"
    static var description = IntentDescription("Between 10:30 pm and 4 am: logs your shutdown and starts Sleep in DayPulse. Any other time it does nothing.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult {
        let c = Calendar.current.dateComponents([.hour, .minute], from: Date())
        let t = (c.hour ?? 12) * 100 + (c.minute ?? 0)
        if t >= 2230 || t < 400 { await recordTap(app: "dp", kind: "shutdown", val: 1, note: "") }
        return .result()
    }
}

/// App → Is Opened → this. Replaces DP App Opened.
struct AppOpenedIntent: AppIntent {
    static var title: LocalizedStringResource = "App opened"
    static var description = IntentDescription("Counts an app being opened, for DayPulse's screen map. Shows nothing.")
    static var openAppWhenRun = false
    @Parameter(title: "App name", default: "") var name: String
    func perform() async throws -> some IntentResult {
        await recordTap(app: "dp", kind: "app_open", val: 1, note: String(name.prefix(40)))
        return .result()
    }
}

/// App → Is Closed → this. Replaces DP App Closed.
struct AppClosedIntent: AppIntent {
    static var title: LocalizedStringResource = "App closed"
    static var description = IntentDescription("Counts an app being closed, for DayPulse's screen map. Shows nothing.")
    static var openAppWhenRun = false
    @Parameter(title: "App name", default: "") var name: String
    func perform() async throws -> some IntentResult {
        await recordTap(app: "dp", kind: "app_close", val: 1, note: String(name.prefix(40)))
        return .result()
    }
}

/// Any DayPulse button, for Back Tap or a Shortcut of your own. Replaces the "DP ..." buttons.
struct QuickLogIntent: AppIntent {
    static var title: LocalizedStringResource = "Quick log"
    static var description = IntentDescription("Logs one DayPulse button (water, a counter, a timer, a Floor item or the shutdown) at this moment.")
    static var openAppWhenRun = false
    @Parameter(title: "Button") var button: LogButton
    static var parameterSummary: some ParameterSummary { Summary("Log \(\.$button)") }
    func perform() async throws -> some IntentResult {
        await recordTap(app: "dp", kind: button.id, val: 1, note: "")
        return .result()
    }
}

/// Started or ended, for the Watch workout action.
enum WorkoutEvent: String, AppEnum {
    case started, ended
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Workout event"
    static var caseDisplayRepresentations: [WorkoutEvent: DisplayRepresentation] = [.started: "started", .ended: "ended"]
}

/// For a Shortcuts automation "When an Apple Watch workout starts / ends": DayPulse starts or stops
/// that sport's timer at that minute (Table tennis, Running, Strength…), so the time is on the day.
struct WorkoutIntent: AppIntent {
    static var title: LocalizedStringResource = "Watch workout"
    static var description = IntentDescription("Starts or stops a sport's timer in DayPulse when an Apple Watch workout starts or ends. Use it in a Shortcuts automation.")
    static var openAppWhenRun = false
    @Parameter(title: "Event", default: .started) var event: WorkoutEvent
    @Parameter(title: "Workout", description: "Table Tennis, Running, Strength… Leave empty for any workout.") var workout: String?
    static var parameterSummary: some ParameterSummary { Summary("Workout \(\.$event): \(\.$workout)") }
    func perform() async throws -> some IntentResult {
        await recordTap(app: "dp", kind: event == .started ? "wk_start" : "wk_end", val: 1, note: String((workout ?? "").prefix(40)))
        return .result()
    }
}


/// For a Shortcut that reads Apple Health (Find Health Samples → Calculate Statistics): hands today's
/// numbers to DayPulse on this iPhone, no internet needed. Food and water logged in other apps
/// (Google Health…) count in DayPulse's day; DayPulse's own meals already in Health are not counted twice.
/// Works on any install, including one signed with a free Apple ID (the Shortcut does the reading).
struct HealthDataIntent: AppIntent {
    static var title: LocalizedStringResource = "Health data"
    static var description = IntentDescription("Gives DayPulse today's numbers from Apple Health: calories, protein, carbs, fat, water, steps, sleep and workouts. Use it after Find Health Samples in a Shortcut or automation.")
    static var openAppWhenRun = false
    @Parameter(title: "Calories (kcal)") var calories: Double?
    @Parameter(title: "Protein (g)") var protein: Double?
    @Parameter(title: "Carbs (g)") var carbs: Double?
    @Parameter(title: "Fat (g)") var fat: Double?
    @Parameter(title: "Water (ml)") var water: Double?
    @Parameter(title: "Steps") var steps: Double?
    @Parameter(title: "Sleep starts", description: "Sleep Analysis start dates (ISO 8601), as the Health Shortcut sends them.") var sleepStarts: String?
    @Parameter(title: "Sleep ends", description: "Sleep Analysis end dates (ISO 8601).") var sleepEnds: String?
    @Parameter(title: "Workouts", description: "One per line: Name|Start Date|End Date (ISO 8601).") var workouts: String?
    static var parameterSummary: some ParameterSummary {
        Summary("Health data: \(\.$calories) kcal, \(\.$protein) g protein") {
            \.$carbs; \.$fat; \.$water; \.$steps; \.$sleepStarts; \.$sleepEnds; \.$workouts
        }
    }
    func perform() async throws -> some IntentResult {
        var p: [String: Any] = [:]
        if let v = calories { p["kcal"] = v }
        if let v = protein { p["protein"] = v }
        if let v = carbs { p["carbs"] = v }
        if let v = fat { p["fat"] = v }
        if let v = water { p["water"] = v }
        if let v = steps { p["steps"] = v }
        if let v = sleepStarts, !v.isEmpty { p["ss"] = v }
        if let v = sleepEnds, !v.isEmpty { p["se"] = v }
        if let v = workouts, !v.isEmpty { p["wk"] = v }
        guard !p.isEmpty, let data = try? JSONSerialization.data(withJSONObject: p), let note = String(data: data, encoding: .utf8) else { return .result() }
        await recordTap(app: "dp", kind: "health", val: 1, note: note)
        return .result()
    }
}
