// Siri, the Shortcuts app, Spotlight and the Action button: DayPulse by voice.
// Doing things (start a to-do, finish it, water, a gym set, "I'm up") goes through the same taps as
// the widgets: kept with their time, shown at once, taken in by DayPulse when it next runs.
// Questions ("How's my day", "How did I sleep") are answered from the last picture DayPulse sent.
// "Ask DoctorMe" and "Review my day" use Apple's on-device model when this iPhone has it.
// Nothing here ever names the private habit: DayPulse leaves it out of everything it sends.
import AppIntents
import SwiftUI
import CoreSpotlight
import WidgetKit

// MARK: - What the answers are read from

enum Snap {
    static var dp: J { Store.snap("dp") }
    /// "as of 2:31 pm" when DayPulse hasn't sent anything for 15 minutes.
    static var asOf: String {
        guard let at = dp["at"].num, at > 0 else { return " (open DayPulse once so I can see your day)" }
        let age = Date().timeIntervalSince1970 * 1000 - at
        if age < 15 * 60_000 { return "" }
        let f = DateFormatter(); f.dateFormat = "h:mm a"
        return " (as of \(f.string(from: Date(timeIntervalSince1970: at / 1000))))"
    }
    static func hm(_ mins: Double) -> String {
        let m = Int(mins.rounded()); if m < 60 { return "\(m) minutes" }
        let h = m / 60, r = m % 60
        return r == 0 ? "\(h) hour\(h == 1 ? "" : "s")" : "\(h) h \(r) min"
    }
    static func clock(ms: Double) -> String {
        let f = DateFormatter(); f.dateFormat = "h:mm a"; return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }
    /// A to-do's time as DayPulse sends it (minutes after midnight, or "HH:MM") → "HH:MM".
    static func at(_ x: J) -> String? {
        if let s = x["at"].str, s.contains(":") { return s }
        guard let m = x["at"].num, m >= 0 else { return nil }
        let v = Int(m.rounded()) % 1440
        return String(format: "%02d:%02d", v / 60, v % 60)
    }
    static func clock(hhmm: String) -> String {
        let p = hhmm.split(separator: ":").compactMap { Int($0) }; guard p.count == 2 else { return hhmm }
        var c = DateComponents(); c.hour = p[0]; c.minute = p[1]
        guard let d = Calendar.current.date(from: c) else { return hhmm }
        let f = DateFormatter(); f.dateFormat = "h:mm a"; return f.string(from: d)
    }
}

// MARK: - Entities: your to-dos, timers, foods and lifts, as Siri and Spotlight see them

struct TodoItem: AppEntity, IndexedEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "To-do"
    static var defaultQuery = TodoItemQuery()
    var id: String
    var name: String
    var icon: String
    var at: String?
    var done: Bool
    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(icon) \(name)", subtitle: "\(done ? "Done" : at.map { "At \(Snap.clock(hhmm: $0))" } ?? "Today")")
    }
    var attributeSet: CSSearchableItemAttributeSet {
        let a = CSSearchableItemAttributeSet()
        a.title = name
        a.contentDescription = done ? "Done today · DayPulse" : at.map { "Today at \(Snap.clock(hhmm: $0)) · DayPulse" } ?? "Today · DayPulse"
        a.keywords = ["DayPulse", "to-do", "today"]
        return a
    }
    static func all() -> [TodoItem] {
        Snap.dp["day"].arr.compactMap { x in
            guard let k = x["k"].str, let n = x["n"].str else { return nil }
            return TodoItem(id: k, name: n, icon: x["i"].str ?? "•", at: Snap.at(x), done: x["ok"].bool)
        }
    }
}
struct TodoItemQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [TodoItem] { TodoItem.all().filter { identifiers.contains($0.id) } }
    func entities(matching string: String) async throws -> [TodoItem] {
        let s = string.lowercased().trimmingCharacters(in: .whitespaces)
        return TodoItem.all().filter { $0.name.lowercased().contains(s) || s.contains($0.name.lowercased()) }
    }
    func suggestedEntities() async throws -> [TodoItem] { TodoItem.all().filter { !$0.done } }
}

struct TimerItem: AppEntity, IndexedEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Timer"
    static var defaultQuery = TimerItemQuery()
    var id: String          // "toggle:<moment>"
    var name: String
    var icon: String
    var on: Bool
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(icon) \(name)", subtitle: on ? "Running" : "Timer") }
    var attributeSet: CSSearchableItemAttributeSet {
        let a = CSSearchableItemAttributeSet(); a.title = name; a.contentDescription = "Timer · DayPulse"; a.keywords = ["DayPulse", "timer", "start"]; return a
    }
    static func all() -> [TimerItem] {
        Snap.dp["btn"].arr.compactMap { x in
            guard x["ty"].str == "t", let k = x["k"].str, let n = x["n"].str else { return nil }
            return TimerItem(id: k, name: n, icon: x["i"].str ?? "⏱", on: x["on"].bool)
        }
    }
}
struct TimerItemQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [TimerItem] { TimerItem.all().filter { identifiers.contains($0.id) } }
    func entities(matching string: String) async throws -> [TimerItem] { let s = string.lowercased(); return TimerItem.all().filter { $0.name.lowercased().contains(s) } }
    func suggestedEntities() async throws -> [TimerItem] { TimerItem.all() }
}

struct FoodItem: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Food"
    static var defaultQuery = FoodItemQuery()
    var id: String          // "meal:<food>"
    var name: String
    var protein: Int
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(protein) g protein") }
    static func all() -> [FoodItem] {
        Snap.dp["food"].arr.compactMap { x in
            guard let k = x["k"].str, let n = x["n"].str else { return nil }
            return FoodItem(id: k, name: n, protein: x["p"].int)
        }
    }
}
struct FoodItemQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [FoodItem] { FoodItem.all().filter { identifiers.contains($0.id) } }
    func entities(matching string: String) async throws -> [FoodItem] { let s = string.lowercased(); return FoodItem.all().filter { $0.name.lowercased().contains(s) } }
    func suggestedEntities() async throws -> [FoodItem] { FoodItem.all() }
}

struct LiftItem: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Exercise"
    static var defaultQuery = LiftItemQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static func all() -> [LiftItem] {
        Snap.dp["lifts"].arr.compactMap { x in
            guard let k = x["x"].str, let n = x["n"].str else { return nil }
            return LiftItem(id: k, name: n)
        }
    }
}
struct LiftItemQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [LiftItem] { LiftItem.all().filter { identifiers.contains($0.id) } }
    func entities(matching string: String) async throws -> [LiftItem] { let s = string.lowercased(); return LiftItem.all().filter { $0.name.lowercased().contains(s) } }
    func suggestedEntities() async throws -> [LiftItem] { Array(LiftItem.all().prefix(20)) }
}

struct PlanItem: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Workout"
    static var defaultQuery = PlanItemQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static func all() -> [PlanItem] {
        Snap.dp["plans"].arr.compactMap { x in
            guard let k = x["k"].str, let n = x["n"].str else { return nil }
            return PlanItem(id: k, name: n)
        }
    }
}
struct PlanItemQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [PlanItem] { PlanItem.all().filter { identifiers.contains($0.id) } }
    func entities(matching string: String) async throws -> [PlanItem] { let s = string.lowercased(); return PlanItem.all().filter { $0.name.lowercased().contains(s) } }
    func suggestedEntities() async throws -> [PlanItem] { PlanItem.all() }
}

// MARK: - Doing things

struct StartTodoIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Start a to-do"
    static var description = IntentDescription("Starts a to-do's timer in DayPulse (a routine plays step by step).")
    static var openAppWhenRun = false
    @Parameter(title: "To-do") var todo: TodoItem
    static var parameterSummary: some ParameterSummary { Summary("Start \(\.$todo)") }
    init() {}
    init(todo: TodoItem) { self.todo = todo }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let isRoutine = Snap.dp["rt"].arr.contains { $0["k"].str == todo.id }
        await recordTap(app: "dp", kind: isRoutine ? "routine_start" : "task", val: 1, note: todo.id)
        return .result(dialog: "\(todo.name) started.")
    }
}

struct FinishIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Done"
    static var description = IntentDescription("Finishes the to-do that's running (or the one you name) and ticks it. With nothing running, stops the timer.")
    static var openAppWhenRun = false
    @Parameter(title: "To-do") var todo: TodoItem?
    static var parameterSummary: some ParameterSummary { Summary("Finish \(\.$todo)") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        if let t = todo {
            await recordTap(app: "dp", kind: "task_done", val: 1, note: t.id)
            return .result(dialog: "\(t.name): done.")
        }
        let s = Snap.dp
        if let n = s["lt"]["n"].str {
            let mins = ((Date().timeIntervalSince1970 * 1000) - (s["lt"]["a"].num ?? 0)) / 60_000
            await recordTap(app: "dp", kind: "task_done", val: 1, note: "*")
            return .result(dialog: "\(n): done, after \(Snap.hm(mins)).")
        }
        if !s["run"].isNil {
            let n = s["run"]["n"].str ?? "The timer"
            await recordTap(app: "dp", kind: "stop", val: 1, note: "")
            return .result(dialog: "\(n) stopped.")
        }
        return .result(dialog: "Nothing is running.")
    }
}

struct StartTimerIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Start a timer"
    static var description = IntentDescription("Starts one of your DayPulse timers (it picks the to-do it runs now, if there is one).")
    static var openAppWhenRun = false
    @Parameter(title: "Timer") var timer: TimerItem
    static var parameterSummary: some ParameterSummary { Summary("Start \(\.$timer)") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        if timer.on { return .result(dialog: "\(timer.name) is already running.") }
        await recordTap(app: "dp", kind: timer.id, val: 1, note: "")
        return .result(dialog: "\(timer.name) started.")
    }
}

struct StopTimerIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Stop the timer"
    static var description = IntentDescription("Stops whatever DayPulse timer is running, at this minute. A to-do stays open (it isn't ticked).")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = Snap.dp
        guard !s["run"].isNil else { return .result(dialog: "Nothing is running.") }
        let n = s["run"]["n"].str ?? "The timer"
        await recordTap(app: "dp", kind: s["lt"].isNil ? "stop" : "task_stop", val: 1, note: s["lt"].isNil ? "" : "*")
        return .result(dialog: "\(n) stopped.")
    }
}

struct AddTodoIntent: AppIntent {
    static var title: LocalizedStringResource = "Add a to-do"
    static var description = IntentDescription("Adds a to-do to today in DayPulse, with a time and length if you give them.")
    static var openAppWhenRun = false
    @Parameter(title: "Name", requestValueDialog: "What's the to-do?") var name: String
    @Parameter(title: "Time") var time: Date?
    @Parameter(title: "Minutes") var minutes: Int?
    static var parameterSummary: some ParameterSummary {
        Summary("Add \(\.$name)") {
            \.$time
            \.$minutes
        }
    }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        var o: [String: Any] = ["n": String(name.prefix(80))]
        if let t = time { let c = Calendar.current.dateComponents([.hour, .minute], from: t); o["at"] = String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0) }
        if let m = minutes { o["m"] = m }
        let note = (try? JSONSerialization.data(withJSONObject: o)).flatMap { String(data: $0, encoding: .utf8) } ?? name
        await recordTap(app: "dp", kind: "task_add", val: 1, note: note)
        return .result(dialog: "Added \(name)\(o["at"].map { " at \(Snap.clock(hhmm: "\($0)"))" } ?? "").")
    }
}

struct WaterIntent: AppIntent {
    static var title: LocalizedStringResource = "Log water"
    static var description = IntentDescription("Adds water in DayPulse: a glass, or the millilitres you say.")
    static var openAppWhenRun = false
    @Parameter(title: "Millilitres") var ml: Int?
    static var parameterSummary: some ParameterSummary { Summary("Log \(\.$ml) ml of water") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = Snap.dp, glass = s["fuel"]["gl"].int > 0 ? s["fuel"]["gl"].int : 250, add = min(3000, max(1, ml ?? glass))
        quickTap(kind: "water:\(add)")
        // Read back after the tap: the snapshot has it now (and a new day starts from zero).
        let now = Snap.dp["fuel"]["w"].int, goal = Snap.dp["fuel"]["wg"].int
        return .result(dialog: "\(add) ml. \(goal > 0 ? (now >= goal ? "That's your \(goal) ml for today." : "\(now) of \(goal) ml today.") : "\(now) ml today.")")
    }
}

struct FoodIntent: AppIntent {
    static var title: LocalizedStringResource = "Log a food"
    static var description = IntentDescription("Logs one of your foods in DayPulse, with its protein.")
    static var openAppWhenRun = false
    @Parameter(title: "Food") var food: FoodItem
    static var parameterSummary: some ParameterSummary { Summary("Log \(\.$food)") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        quickTap(kind: food.id)
        let s = Snap.dp, p = s["fuel"]["p"].int + food.protein, g = s["fuel"]["pg"].int
        return .result(dialog: "\(food.name) logged. Protein \(p) of \(g) g.")
    }
}

struct GymSetIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Log a set"
    static var description = IntentDescription("Logs a set in today's workout: the exercise on now at its target, or what you say. The rest timer starts.")
    static var openAppWhenRun = false
    @Parameter(title: "Exercise") var lift: LiftItem?
    @Parameter(title: "Kilograms") var kg: Double?
    @Parameter(title: "Reps") var reps: Int?
    static var parameterSummary: some ParameterSummary {
        Summary("Log a set of \(\.$lift)") {
            \.$kg
            \.$reps
        }
    }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let g = Snap.dp["gym"], ex = g["ex"].arr, cur = g["cur"].isNil ? -1 : g["cur"].int
        let x = lift?.id ?? (cur >= 0 && cur < ex.count ? ex[cur]["x"].str : nil) ?? ""
        let e = ex.first { $0["x"].str == x }
        let k = kg ?? e?["kg"].num, r = reps ?? e?["r"].int
        if x.isEmpty && lift == nil { return .result(dialog: "No workout today yet. Say \"Start my workout\" first, or name the exercise.") }
        if k == nil && kg == nil { return .result(dialog: "How heavy? Say it with the weight, like 40 kilos for 8.") }
        await recordTap(app: "dp", kind: "gym_set", val: 1, note: "\(x)|\(k.map { String($0) } ?? "")|\(r.map { String($0) } ?? "")")
        let name = lift?.name ?? e?["n"].str ?? "Set"
        let done = (e?["s"].int ?? 0) + 1, of = e?["of"].int ?? 3
        return .result(dialog: "\(name): \(k.map { $0 == 0 ? "bodyweight" : "\($0.formatted()) kilos" } ?? "") for \(r ?? 0). Set \(done) of \(of). Rest starts now.")
    }
}

struct StartWorkoutIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Start my workout"
    static var description = IntentDescription("Loads a workout (the next in your rotation, or the one you name) and starts the Strength timer.")
    static var openAppWhenRun = false
    @Parameter(title: "Workout") var plan: PlanItem?
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let g = Snap.dp["gym"], k = plan?.id ?? g["np"]["k"].str ?? "", n = plan?.name ?? g["np"]["n"].str ?? "Workout"
        guard !k.isEmpty || !g["ex"].arr.isEmpty else { return .result(dialog: "There's no workout to load.") }
        await recordTap(app: "dp", kind: "gym_plan", val: 1, note: k)
        let first = g["np"]["x"].arr.first?.str
        return .result(dialog: "\(n) loaded and the timer's running.\(first.map { " First: \($0)." } ?? "")")
    }
}

struct WakeIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "I'm up"
    static var description = IntentDescription("Ends Sleep in DayPulse at this minute and starts your morning routine.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await recordTap(app: "dp", kind: "im_up", val: 1, note: "")
        return .result(dialog: "Good morning. Your morning routine is on.")
    }
}

struct BedIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Going to bed"
    static var description = IntentDescription("Logs your shutdown in DayPulse and starts Sleep.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await recordTap(app: "dp", kind: "shutdown", val: 1, note: "")
        return .result(dialog: "Shutdown logged. Sleep well.")
    }
}

struct BatteryIntent: AppIntent {
    static var title: LocalizedStringResource = "Log my battery"
    static var description = IntentDescription("How you feel today, 1 (empty) to 5 (full), in DayPulse.")
    static var openAppWhenRun = false
    @Parameter(title: "Level (1 to 5)", default: 3, inclusiveRange: (1, 5)) var level: Int
    func perform() async throws -> some IntentResult & ProvidesDialog {
        quickTap(kind: "mood:\(level)")
        return .result(dialog: "Battery \(level) of 5.")
    }
}

struct WeightIntent: AppIntent {
    static var title: LocalizedStringResource = "Log my weight"
    static var description = IntentDescription("Today's weight in kilograms, in DayPulse.")
    static var openAppWhenRun = false
    @Parameter(title: "Kilograms") var kg: Double
    func perform() async throws -> some IntentResult & ProvidesDialog {
        quickTap(kind: "weight", val: kg)
        return .result(dialog: "\(kg.formatted()) kilos logged.")
    }
}

struct DutyIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Duty"
    static var description = IntentDescription("Starts or ends hospital duty in DayPulse, at this minute.")
    static var openAppWhenRun = false
    @Parameter(title: "On duty", default: true) var on: Bool
    static var parameterSummary: some ParameterSummary { Summary("On duty: \(\.$on)") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await recordTap(app: "dp", kind: on ? "start:duty" : "stop:duty", val: 1, note: "")
        return .result(dialog: on ? "Duty started." : "Off duty.")
    }
}

// MARK: - Questions

struct NextIntent: AppIntent {
    static var title: LocalizedStringResource = "What's next"
    static var description = IntentDescription("The next to-do in DayPulse, with its time and how long it usually takes.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        let s = Snap.dp, D = s["day"].arr.filter { !$0["ok"].bool }
        if let r = s["lt"]["n"].str {
            let mins = ((Date().timeIntervalSince1970 * 1000) - (s["lt"]["a"].num ?? 0)) / 60_000
            let after = D.first { !$0["run"].bool }?["n"].str
            return .result(dialog: "You're on \(r), \(Snap.hm(mins)) in.\(after.map { " After that: \($0)." } ?? "")\(Snap.asOf)", view: TodoSnippet(rows: D))
        }
        guard let x = D.first else { return .result(dialog: "Everything for today is done.\(Snap.asOf)", view: TodoSnippet(rows: [])) }
        let n = x["n"].str ?? "", at = Snap.at(x).map { " at \(Snap.clock(hhmm: $0))" } ?? "", e = x["u"].num ?? x["e"].num
        return .result(dialog: "Next: \(n)\(at)\(e.map { ", usually \(Snap.hm($0))" } ?? ""). Say \"Start next in DoctorMe\" to begin.\(Snap.asOf)", view: TodoSnippet(rows: D))
    }
}

struct DayIntent: AppIntent {
    static var title: LocalizedStringResource = "How's my day"
    static var description = IntentDescription("Your day in DayPulse: score, study, to-dos, steps, water and protein.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        let s = Snap.dp, si = s["si"], f = s["fuel"]
        var parts: [String] = []
        if let sc = si["sc"].num { parts.append("Score \(Int(sc))") }
        parts.append("studied \(Snap.hm(si["st"].num ?? 0)), \(Snap.hm(si["sw"].num ?? 0)) of \(Snap.hm(si["sg"].num ?? 0)) this week")
        parts.append("\(si["ok"].int) of \(si["n"].int) to-dos done")
        if si["steps"].int > 0 { parts.append("\(si["steps"].int.formatted()) steps") }
        parts.append("water \(f["w"].int)\(f["wg"].int > 0 ? " of \(f["wg"].int)" : "") ml")
        parts.append("protein \(f["p"].int) of \(f["pg"].int) g")
        if let n = si["nx"]["n"].str { parts.append("next is \(n)") }
        return .result(dialog: "\(parts.joined(separator: ", ")).\(Snap.asOf)", view: DaySnippet(s: s))
    }
}

struct SleepIntent: AppIntent {
    static var title: LocalizedStringResource = "How did I sleep"
    static var description = IntentDescription("Last night from your Apple Watch, as Apple Health counts it.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let sl = Snap.dp["si"]["sl"]
        guard let m = sl["m"].num else { return .result(dialog: "I don't have last night yet. It comes with the Health Shortcut each morning.") }
        let bed = sl["b"].num.flatMap { $0 > 0 ? " Asleep \(Snap.clock(ms: $0))" : nil } ?? "", wake = sl["w"].num.flatMap { $0 > 0 ? ", up \(Snap.clock(ms: $0))." : nil } ?? ""
        let verdict = m >= 450 ? "A full night." : m >= 390 ? "A bit short of 7 and a half." : "Short: protect tonight."
        return .result(dialog: "\(Snap.hm(m)) asleep.\(bed)\(wake) \(verdict)")
    }
}

struct StudyIntent: AppIntent {
    static var title: LocalizedStringResource = "How much have I studied"
    static var description = IntentDescription("Today's and this week's study (PG27 and DayPulse) against your weekly goal.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let si = Snap.dp["si"], w = si["sw"].num ?? 0, g = si["sg"].num ?? 0
        let left = max(0, g - w)
        return .result(dialog: "\(Snap.hm(si["st"].num ?? 0)) today. \(Snap.hm(w)) of \(Snap.hm(g)) this week\(left > 0 ? ", \(Snap.hm(left)) to go" : ": goal reached").\(Snap.asOf)")
    }
}

struct GymNextIntent: AppIntent {
    static var title: LocalizedStringResource = "My next set"
    static var description = IntentDescription("The next set in today's workout, at its target weight and reps.")
    static var openAppWhenRun = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let g = Snap.dp["gym"], ex = g["ex"].arr, cur = g["cur"].isNil ? -1 : g["cur"].int
        guard !ex.isEmpty else { return .result(dialog: "No workout loaded today.\(g["np"]["n"].str.map { " Next in your rotation: \($0)." } ?? "")") }
        guard cur >= 0 && cur < ex.count else { return .result(dialog: "Workout done: \(g["sets"].int) sets.") }
        let e = ex[cur], kg = e["kg"].num
        return .result(dialog: "\(e["n"].str ?? "Next"): set \(e["s"].int + 1) of \(e["of"].int), \(kg.map { $0 == 0 ? "bodyweight" : "\($0.formatted()) kilos" } ?? "your weight") for \(e["r"].int). Exercise \(cur + 1) of \(ex.count).")
    }
}

/// "Ask DoctorMe": any question about your days, answered by the on-device model from DayPulse's
/// facts. With no question it reviews the day.
struct AskCoachIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask DoctorMe"
    static var description = IntentDescription("Ask about your day or week; or, with no question, get a review of today. Written by Apple's on-device model, offline.")
    static var openAppWhenRun = false
    @Parameter(title: "Question", requestValueDialog: "What would you like to know?") var question: String?
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let facts = Snap.dp["ai"].str ?? "", week = Snap.dp["aw"].str ?? ""
        guard !facts.isEmpty else { return .result(dialog: "Open DayPulse once today so I can see your day.") }
        // Facts from a while ago (DayPulse not opened since): the answer says as of when, and the model
        // is told, so it doesn't call an old "now" the present.
        let asOf = Snap.asOf, stale = !asOf.isEmpty
        let note = stale ? "\n(These facts were written\(asOf); things may have changed since.)" : ""
        let weekPart = week.isEmpty ? "" : "\n\nMy last 7 days:\n\(week)"
        let q = question?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let prompt = q.isEmpty
            ? "Facts about my day:\n\(facts)\(note)\n\nReview my day so far in at most 4 sentences: what went well, what slipped and why, and the one change for tomorrow with a time."
            : "Facts about my day:\n\(facts)\(note)\(weekPart)\n\nQuestion: \(q)\nAnswer from the facts only. If they don't say, say so."
        let r = await AI.ask(prompt.count > 6000 ? AI.shorten(prompt) : prompt, inst: AI.coach)
        if r.ok { return .result(dialog: "\(r.text)\(asOf)") }
        return .result(dialog: "\(r.text) Here's today\(asOf): \(facts.split(separator: "\n").dropFirst().prefix(4).joined(separator: " "))")
    }
}

// MARK: - Snippets (what Siri and Shortcuts show under the answer)

struct TodoSnippet: View {
    let rows: [J]
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(rows.prefix(5).enumerated()), id: \.offset) { _, x in
                HStack(spacing: 8) {
                    Text(x["i"].str ?? "•")
                    Text(x["n"].str ?? "").font(.subheadline.weight(x["run"].bool ? .bold : .regular)).lineLimit(1)
                    Spacer()
                    if x["run"].bool { Text("now").font(.caption.bold()).foregroundStyle(.teal) }
                    else if let at = Snap.at(x) { Text(Snap.clock(hhmm: at)).font(.caption).foregroundStyle(.secondary) }
                }
            }
            if rows.isEmpty { Text("All done for today ✓").font(.subheadline) }
        }.padding()
    }
}

struct DaySnippet: View {
    let s: J
    var body: some View {
        let si = s["si"], f = s["fuel"]
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                if let sc = si["sc"].num {
                    Text("\(Int(sc))").font(.system(size: 34, weight: .bold, design: .rounded))
                    Text("day score").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Text("\(si["ok"].int)/\(si["n"].int) to-dos").font(.subheadline.bold())
            }
            bar("📚 Study this week", si["sw"].num ?? 0, si["sg"].num ?? 1)
            bar("💧 Water", Double(f["w"].int), Double(max(1, f["wg"].int)))
            bar("🍗 Protein", Double(f["p"].int), Double(max(1, f["pg"].int)))
            if si["steps"].int > 0 { Text("👣 \(si["steps"].int.formatted()) steps").font(.caption) }
        }.padding()
    }
    func bar(_ t: String, _ v: Double, _ g0: Double) -> some View {
        let g = max(1, g0)
        return VStack(alignment: .leading, spacing: 3) {
            HStack { Text(t).font(.caption); Spacer(); Text("\(Int(min(100, v / g * 100)))%").font(.caption.monospacedDigit()) }
            ProgressView(value: min(1, v / g)).tint(.teal)
        }
    }
}

// MARK: - What Siri hears ("… in DoctorMe"), up to ten

struct DoctorMeShortcuts: AppShortcutsProvider {
    static var shortcutTileColor: ShortcutTileColor = .teal
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: NextIntent(), phrases: [
            "What's next in \(.applicationName)", "What should I do now in \(.applicationName)", "\(.applicationName) what's next",
        ], shortTitle: "What's next", systemImageName: "list.bullet")
        AppShortcut(intent: NowIntent(), phrases: [
            "Start next in \(.applicationName)", "Start what's next in \(.applicationName)", "\(.applicationName) go",
        ], shortTitle: "Start or stop", systemImageName: "playpause.fill")
        AppShortcut(intent: StartTodoIntent(), phrases: [
            "Start \(\.$todo) in \(.applicationName)", "Begin \(\.$todo) in \(.applicationName)", "\(.applicationName) start \(\.$todo)",
        ], shortTitle: "Start a to-do", systemImageName: "play.fill")
        AppShortcut(intent: FinishIntent(), phrases: [
            "Done in \(.applicationName)", "I'm done in \(.applicationName)", "Stop the timer in \(.applicationName)",
        ], shortTitle: "Done", systemImageName: "checkmark.circle.fill")
        AppShortcut(intent: WaterIntent(), phrases: [
            "Log water in \(.applicationName)", "Drink water in \(.applicationName)", "Add a glass of water in \(.applicationName)",
        ], shortTitle: "Water", systemImageName: "drop.fill")
        AppShortcut(intent: GymSetIntent(), phrases: [
            "Log a set in \(.applicationName)", "Set done in \(.applicationName)",
        ], shortTitle: "Log a set", systemImageName: "dumbbell.fill")
        AppShortcut(intent: DayIntent(), phrases: [
            "How's my day in \(.applicationName)", "How am I doing in \(.applicationName)", "How much have I studied in \(.applicationName)", "\(.applicationName) status",
        ], shortTitle: "How's my day", systemImageName: "chart.bar.fill")
        AppShortcut(intent: SleepIntent(), phrases: [
            "How did I sleep in \(.applicationName)", "My sleep in \(.applicationName)",
        ], shortTitle: "Sleep", systemImageName: "bed.double.fill")
        AppShortcut(intent: WakeIntent(), phrases: [
            "I'm up in \(.applicationName)", "Good morning \(.applicationName)", "I woke up in \(.applicationName)",
        ], shortTitle: "I'm up", systemImageName: "sunrise.fill")
        AppShortcut(intent: AskCoachIntent(), phrases: [
            "Ask \(.applicationName)", "Review my day in \(.applicationName)", "Ask \(.applicationName) a question", "Coach me in \(.applicationName)",
        ], shortTitle: "Ask DoctorMe", systemImageName: "sparkles")
    }
}

// MARK: - Spotlight: your to-dos and timers, kept up to date as DayPulse changes

enum Spotlight {
    private static var last = "", lastTodos: Set<String> = [], lastTimers: Set<String> = []
    static func refresh() {
        let todos = TodoItem.all(), timers = TimerItem.all()
        let sig = (todos.map { "\($0.id)\($0.name)\($0.done)" } + timers.map { "\($0.id)\($0.name)" }).joined(separator: "|")
        guard sig != last else { return }
        last = sig
        DoctorMeShortcuts.updateAppShortcutParameters()
        // Removed since the last look (deleted, or yesterday's): take them out of Spotlight too.
        let nowT = Set(todos.map(\.id)), nowM = Set(timers.map(\.id))
        let goneT = Array(lastTodos.subtracting(nowT)), goneM = Array(lastTimers.subtracting(nowM))
        lastTodos = nowT; lastTimers = nowM
        Task {
            if !goneT.isEmpty { try? await CSSearchableIndex.default().deleteAppEntities(identifiedBy: goneT, ofType: TodoItem.self) }
            if !goneM.isEmpty { try? await CSSearchableIndex.default().deleteAppEntities(identifiedBy: goneM, ofType: TimerItem.self) }
            try? await CSSearchableIndex.default().indexAppEntities(todos)
            try? await CSSearchableIndex.default().indexAppEntities(timers)
        }
    }
}
