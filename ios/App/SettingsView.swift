// DoctorMe's own Settings: what the Shortcuts used to do, done by the app itself. Places (arrive /
// leave), reminders (each kind, quiet hours, snooze) that can ring as alarms, the wake alarm, haptics,
// Apple Health, the Quick log Control, the app's actions for the automations iOS still needs, and the
// Setup check. Open it from DayPulse → Settings → DoctorMe settings, a long press on the app icon, or
// doctorme://settings.
import SwiftUI
import UIKit
import CoreLocation
import MapKit
import UserNotifications
import ActivityKit
import Combine

@MainActor
final class SettingsModel: ObservableObject {
    @Published var remindDP = Prefs.remindDP { didSet { Prefs.remindDP = remindDP; Alarms.reset() } }
    @Published var remindPG = Prefs.remindPG { didSet { Prefs.remindPG = remindPG; Alarms.reset() } }
    @Published var ring = Prefs.ring {
        didSet {
            Prefs.ring = ring
            let on = ring
            Task { if on { await Ring.ask() }; self.refresh(); Alarms.reset() }
        }
    }
    @Published var placeBanner = Prefs.placeBanner { didSet { Prefs.placeBanner = placeBanner } }
    @Published var notif: UNAuthorizationStatus = .notDetermined
    @Published var ringState = ""
    /// The last error AlarmKit gave while setting an alarm.
    @Published var ringError: String?
    /// What's scheduled, checked against AlarmKit and iOS (the inspector's summary row).
    @Published var sched: [ScheduledItem] = []
    @Published var setup = SetupCheck.Report(ok: true, head: "", text: "", hasReport: false)
    /// Whether this install may use Apple Health (a free Apple ID through Sideloadly can't).
    @Published var health: Bool? = Health.allowed

    init() { refresh() }

    func refresh() {
        ringState = Ring.stateText
        ringError = Ring.lastError
        setup = SetupCheck.report()
        Task { self.sched = await Alarms.scheduledItems(); self.ringError = Ring.lastError }
        Health.check { ok in self.health = ok } // asked each time: it can change in iPhone Settings
        Task {
            let st = await UNUserNotificationCenter.current().notificationSettings()
            self.notif = st.authorizationStatus
        }
    }
    func askNotifications() {
        Task {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
            self.refresh()
            Alarms.sync()
        }
    }
}

@MainActor func openPhoneSettings() {
    if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
}

struct SettingsView: View {
    @ObservedObject var m: SettingsModel
    @ObservedObject var places: Places
    /// Opens a DayPulse screen (its Widgets & Shortcuts) after closing this.
    var openInDayPulse: (String) -> Void
    var done: () -> Void

    // Each reminder kind, sound, snooze, quiet hours and the wake alarm (Alarms reads the same keys).
    @AppStorage("notif.todo") private var nTodo = true
    @AppStorage("notif.order") private var nOrder = true
    @AppStorage("notif.allow") private var nAllow = true
    @AppStorage("notif.block") private var nBlock = true
    @AppStorage("notif.duty") private var nDuty = true
    @AppStorage("notif.sprint") private var nSprint = true
    @AppStorage("notif.sound") private var nSound = true
    @AppStorage("notif.snooze") private var snooze = 10
    @AppStorage("quiet.on") private var quietOn = false
    @AppStorage("quiet.from") private var quietFrom = 23 * 60
    @AppStorage("quiet.to") private var quietTo = 6 * 60
    @AppStorage("wake.on") private var wakeOn = false
    @AppStorage("wake.time") private var wakeTime = 6 * 60 + 30
    // Haptics (Haptics reads the same keys).
    @AppStorage("hap.on") private var hapOn = true
    @AppStorage("hap.strength") private var hapStrength = 1
    // Apple Health (Health reads the same keys).
    @AppStorage("health.food") private var hFood = false
    @AppStorage("health.water") private var hWater = false
    @AppStorage("health.read") private var hRead = false
    @State private var tick = 0

    var body: some View {
        NavigationStack {
            Form {
                placesSection
                remindersSection
                wakeSection
                hapticsSection
                healthSection
                controlsSection
                automationsSection
                retireSection
                setupSection
            }
            .navigationTitle("DoctorMe")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done", action: done) } }
        }
        .onAppear { m.refresh() }
        // Reminder, quiet-hour and wake changes apply as you make them (and once more on closing).
        .onChange(of: alarmKey) { _, _ in Alarms.reset() }
        .onDisappear { Alarms.reset() }
        // Back from iPhone Settings (Health, Live Activities, Location turned on there): show it now.
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in m.refresh(); tick += 1 }
    }

    /// Everything the reminders and the wake alarm are built from.
    private var alarmKey: String {
        "\(nTodo)\(nOrder)\(nAllow)\(nBlock)\(nDuty)\(nSprint)\(nSound)|\(snooze)|\(quietOn)\(quietFrom)-\(quietTo)|\(wakeOn)\(wakeTime)"
    }

    // MARK: Places

    private var locationLine: (String, Bool) {
        switch places.auth {
        case .authorizedAlways: return ("Location: Always. Places work with the app closed.", true)
        case .authorizedWhenInUse: return ("Location: only while using the app. Places need Always.", false)
        case .denied, .restricted: return ("Location is off for DoctorMe.", false)
        default: return ("Location not asked yet.", false)
        }
    }

    private var placesSection: some View {
        Section {
            ForEach($places.places) { $p in PlaceRow(p: $p) }
            if places.places.contains(where: { $0.on }) {
                let line = locationLine
                HStack {
                    Label(line.0, systemImage: line.1 ? "location.fill" : "location.slash").font(.footnote).foregroundStyle(line.1 ? Color.secondary : Color.orange)
                    Spacer()
                    if !line.1 {
                        Button("Allow") { if places.auth == .notDetermined { places.askAlways() } else { openPhoneSettings() } }.font(.footnote.weight(.semibold))
                    }
                }
            }
            Toggle("Tell me when a place logs", isOn: $m.placeBanner)
            if !places.note.isEmpty { Text(places.note).font(.footnote).foregroundStyle(.secondary) }
        } header: {
            Text("Places")
        } footer: {
            Text("Arriving starts the timer in DayPulse and leaving ends it, at the moment it happened, even with the app closed. Stand at the place and tap \"Use where I am now\". For Always location: iPhone Settings → DoctorMe → Location → Always.")
        }
    }

    // MARK: Reminders

    private var remindersSection: some View {
        Section {
            if m.notif == .denied {
                Button("Notifications are off: turn them on", action: openPhoneSettings).foregroundStyle(.orange)
            } else if m.notif == .notDetermined {
                Button("Allow notifications", action: m.askNotifications)
            }
            Toggle(isOn: $m.remindDP) { VStack(alignment: .leading) { Text("DayPulse reminders"); Text("Timed to-dos, the dinner order, allowances").font(.caption).foregroundStyle(.secondary) } }
            Toggle(isOn: $m.remindPG) { VStack(alignment: .leading) { Text("PG27 reminders"); Text("Study blocks, sprints and breaks, duty").font(.caption).foregroundStyle(.secondary) } }
            Toggle(isOn: $m.ring) {
                VStack(alignment: .leading) {
                    Text("Ring as alarms")
                    Text(Ring.available ? "Through silent mode and Focus, like the Clock app · \(m.ringState)" : "Needs iOS 26. Until then they come as notifications.").font(.caption).foregroundStyle(.secondary)
                }
            }
            .disabled(!Ring.available)
            if m.ring && Ring.available && m.ringState.hasPrefix("Turned off") {
                Button("Allow alarms in the iPhone's Settings", action: openPhoneSettings).foregroundStyle(.orange)
            }
            scheduledLink
            DisclosureGroup("Which ones, sound, snooze, quiet hours") {
                if m.remindDP {
                    Toggle("Timed to-dos", isOn: $nTodo)
                    Toggle("Order ahead (dinner)", isOn: $nOrder)
                    Toggle("Allowance used up", isOn: $nAllow)
                }
                if m.remindPG {
                    Toggle("Study blocks", isOn: $nBlock)
                    Toggle("Sprint and break ends", isOn: $nSprint)
                }
                Toggle("Duty", isOn: $nDuty)
                Toggle("Sound", isOn: $nSound)
                Stepper("Snooze: \(snooze) min", value: $snooze, in: 5...30, step: 5)
                Toggle("Quiet hours", isOn: $quietOn)
                if quietOn {
                    DatePicker("From", selection: minutes($quietFrom), displayedComponents: .hourAndMinute)
                    DatePicker("To", selection: minutes($quietTo), displayedComponents: .hourAndMinute)
                }
            }
        } header: {
            Text("Reminders")
        } footer: {
            Text("Each reminder keeps its button (Start, Stop, Ordered, Start break) and has Snooze. Quiet hours hold every reminder except the wake alarm. Replaces the DP Alarms Shortcut and PG27's alarm Shortcut.")
        }
    }

    /// Scheduled alarms & reminders: how many really ring, how many in all, and the next one.
    private var scheduledLink: some View {
        let ringing = m.sched.filter(\.confirmedInAlarmKit).count
        let next = m.sched.first { $0.date > Date() }
        let warn = m.ringError != nil || (m.ring && !Ring.isAuthorized)
        return NavigationLink {
            ScheduledAlarmsView(onChange: { m.refresh() })
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Scheduled alarms & reminders")
                    Text("\(ringing) ringing · \(m.sched.count) total" + (next.map { " · next " + ScheduledAlarmsView.when($0.date) } ?? ""))
                        .font(.caption).foregroundStyle(.secondary).monospacedDigit()
                }
                Spacer()
                if warn {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
                        .accessibilityLabel("Some alarms can't ring")
                }
            }
        }
    }

    // MARK: Wake alarm

    private var wakeSection: some View {
        Section {
            Toggle("Wake alarm", isOn: $wakeOn)
            if wakeOn { DatePicker("Time", selection: minutes($wakeTime), displayedComponents: .hourAndMinute) }
        } header: {
            Text("Wake alarm")
        } footer: {
            Text(Alarms.planWakes().isEmpty
                 ? "Every day at that time. \"I'm up\" on it ends Sleep in DayPulse, which logs your wake time, and starts your morning routine. With Ring as alarms on, it rings like the Clock app too."
                 : "It follows your ideal day in DayPulse: next at \(Alarms.planWakes().first.map { $0.formatted(date: .abbreviated, time: .shortened) } ?? ""). The time here is only used when that's off. \"I'm up\" ends Sleep, logs your wake and starts your morning. With Ring as alarms on, it rings like the Clock app too.")
        }
    }

    // MARK: Haptics & Sound

    private var hapticsSection: some View {
        Section {
            Toggle("Haptics", isOn: $hapOn)
            if hapOn {
                Picker("Strength", selection: $hapStrength) {
                    ForEach(Haptics.strengths.indices, id: \.self) { i in Text(Haptics.strengths[i].displayName).tag(i) }
                }
                ForEach(Haptics.events, id: \.0) { e in HapticRow(event: e.key, name: e.name, def: e.def) }
            }
            SoundPreviewStudio()
        } header: {
            Text("Haptics & Sound")
        } footer: {
            Text("Test every Core Haptics pattern and preview DayPulse sounds directly here. Gotham Night plays a 3-second preview.")
        }
    }

    // MARK: Apple Health

    private var healthSection: some View {
        Section {
            if m.health == false {
                Label("Not on this install", systemImage: "heart.slash").foregroundStyle(.secondary)
            } else {
            Toggle("Meals: calories, protein, carbs, fat", isOn: Binding(get: { hFood }, set: { v in hFood = v; if v { Health.ask { _ in tick += 1; m.health = Health.allowed ?? m.health; Health.sync() } } }))
            Toggle("Water", isOn: Binding(get: { hWater }, set: { v in hWater = v; if v { Health.ask { _ in tick += 1; m.health = Health.allowed ?? m.health; Health.sync() } } }))
            Toggle("Read from Health: food, water, steps, sleep, workouts", isOn: Binding(get: { hRead }, set: { v in hRead = v; if v { Health.askRead { _ in tick += 1; m.health = Health.allowed ?? m.health; hRead = Prefs.bool("health.read", false) } } }))
            if !Health.lastError.isEmpty { Text(Health.lastError).font(.footnote).foregroundStyle(.red).id(tick) }
            }
        } header: {
            Text("Apple Health")
        } footer: {
            if m.health == false {
                Text("Sideloadly signs DoctorMe with your free Apple ID, and Apple doesn't let free Apple IDs use Apple Health. So this install can't save to or read Health itself: keep the DP Food to Health Shortcut, and for reading use a Shortcut with DoctorMe's \"Health data\" action (Find Health Samples for Dietary Energy, Protein, Carbohydrates, Total Fat, Water and Steps → Health data). An automation \"When DoctorMe is opened\" keeps it up to date. A paid Apple developer account would allow both directly.")
            } else {
                Text("Each meal and glass logged in DayPulse goes to Health once (today's and yesterday's). Undo one in DayPulse and it leaves Health too. Read from Health brings in food and water other apps logged (Google Health…), steps, sleep and workouts, every 15 minutes while DayPulse is open; DayPulse's own logs are never counted twice.")
            }
        }
    }

    // MARK: Controls

    private var controlsSection: some View {
        Section {
            Step(n: "1", t: "Control Center: swipe down from the top right, long press, Add a Control, DoctorMe.")
            Step(n: "2", t: "Pick Quick log, then the button: water, a counter, a timer, a Floor item or Shutdown. Add as many as you like, each with its own button.")
            Step(n: "3", t: "The same Controls go on the Lock Screen's bottom buttons (Customize) and the Action button (Settings → Action Button → Controls).")
        } header: {
            Text("Buttons: the Quick log Control")
        } footer: {
            Text("Replaces the DP Log, DP Moments and DP Floor & Fuel buttons and DP Menu. Study timer and PG27 focus are Controls too.")
        }
    }

    // MARK: Automations iOS still runs

    private var automationsSection: some View {
        Section {
            Auto(when: "Charger · Is Connected", action: "Night charger", does: "10:30 pm to 4 am: logs your shutdown and starts Sleep. Add Set Focus → Sleep after it if you want Sleep Focus too.")
            Auto(when: "App · Is Opened (pick your apps)", action: "App opened", does: "Counts the switch for the screen map. Shows nothing.")
            Auto(when: "App · Is Closed (the same apps)", action: "App closed", does: "The other half of the screen map.")
            Auto(when: "Back Tap (Settings → Accessibility → Touch → Back Tap): make a Shortcut with only", action: "Quick log", does: "Logs any DayPulse button, like the Control.")
            Button("Open DayPulse's Widgets & Shortcuts") { openInDayPulse("s-studio") }
        } header: {
            Text("Automations iOS still has to start")
        } footer: {
            Text("Only iOS can notice the charger or another app, so these stay as automations in the Shortcuts app: Automation → New → the trigger → Run Immediately → add the DoctorMe action named. One step, no key, works offline. Then delete the old one. Sleep Focus on the charger and Apple Watch are set up in DayPulse's Widgets & Shortcuts.")
        }
    }

    // MARK: Which Shortcuts can go

    private var retireSection: some View {
        Section {
            Retire(old: "DP At Hospital, DP Left Hospital, DP At Gym, DP Left Gym", now: "Places, above")
            Retire(old: "DP Alarms (and PG27's alarm Shortcut)", now: "Reminders, above")
            Retire(old: "DP water, habit, moment, Floor and food buttons, DP Shutdown, DP Menu", now: "The Quick log Control, the widgets")
            Retire(old: "DP Night Charger, DP App Opened, DP App Closed", now: "The DoctorMe actions, above")
            if m.health != false { Retire(old: "DP Food to Health", now: "Apple Health, above (once its row in the Setup check is green)") }
            Retire(old: "DP Core", now: "Keep it while anything above still runs a DP Shortcut")
            Retire(old: m.health == false ? "DP Nudge, DP Wake Brief, DP Watch, DP Food to Health" : "DP Nudge, DP Wake Brief, DP Watch", now: "Keep these: the app can't do them yet")
        } header: {
            Text("Shortcuts you can delete")
        }
    }

    // MARK: Setup check

    private var setupSection: some View {
        let live = ActivityAuthorizationInfo().areActivitiesEnabled
        let health = Health.status()
        let loc: (String, Bool) = places.auth == .authorizedAlways ? ("Always", true) : places.auth == .authorizedWhenInUse ? ("only While Using", false) : places.auth == .notDetermined ? ("not asked yet", false) : ("off", false)
        let notif = m.notif == .authorized ? "on" : m.notif == .provisional ? "quiet" : m.notif == .denied ? "off" : "not asked yet"
        return Section {
            CheckRow(name: "Widgets", value: m.setup.ok ? (DM.groupWorks ? "connected (App Group)" : "connected (Keychain)") : "not connected", ok: m.setup.ok)
            CheckRow(name: "Notifications", value: notif, ok: m.notif == .authorized || m.notif == .provisional)
            CheckRow(name: "Live Activities", value: live ? "on" : "off (iPhone Settings → DoctorMe)", ok: live)
            if m.ring { CheckRow(name: "Ring as alarms", value: m.ringState, ok: m.ringState == "Allowed") }
            if m.health != false && (hFood || hWater) { CheckRow(name: "Apple Health", value: health, ok: health == "on") }
            if places.places.contains(where: { $0.on }) { CheckRow(name: "Location", value: loc.0, ok: loc.1) }
            Text("Build: \(Build.time)").font(.footnote)
            Text(m.setup.head).font(.footnote).foregroundStyle(.secondary)
            DisclosureGroup("Details") {
                Text(m.setup.text).font(.system(size: 11, design: .monospaced)).textSelection(.enabled)
            }
            Button("Copy details") { UIPasteboard.general.string = m.setup.text }
        } header: {
            Text("Setup check")
        }
        .id(tick)
    }

    /// Minutes after midnight as a time for a DatePicker.
    private func minutes(_ m: Binding<Int>) -> Binding<Date> {
        Binding(get: { Calendar.current.startOfDay(for: Date()).addingTimeInterval(Double(m.wrappedValue) * 60) },
                set: { d in let c = Calendar.current.dateComponents([.hour, .minute], from: d); m.wrappedValue = (c.hour ?? 0) * 60 + (c.minute ?? 0) })
    }
}

// MARK: Scheduled alarms & reminders

/// Every alarm and reminder ahead, checked against what AlarmKit and iOS really hold: armed as a
/// full-screen alarm, a notification standing in for an alarm that couldn't be set, a plain
/// notification, or silent in quiet hours. Swipe one to cancel it.
struct ScheduledAlarmsView: View {
    var onChange: () -> Void = {}
    @State private var items: [ScheduledItem] = []
    @State private var loaded = false
    @State private var syncing = false
    @State private var ringState = Ring.stateText
    @State private var ringError: String? = Ring.lastError

    static let gold = Color(red: 0.96, green: 0.76, blue: 0.20)
    static let slate = Color(red: 0.47, green: 0.53, blue: 0.62)
    private static let hm: DateFormatter = { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f }()
    private static let day: DateFormatter = { let f = DateFormatter(); f.setLocalizedDateFormatFromTemplate("EEE d MMM"); return f }()

    /// "07:15", "Tomorrow 07:15" or "Mon 22 Dec 07:15".
    static func when(_ d: Date) -> String {
        let cal = Calendar.current
        if cal.isDateInToday(d) { return hm.string(from: d) }
        if cal.isDateInTomorrow(d) { return "tomorrow " + hm.string(from: d) }
        return day.string(from: d) + " " + hm.string(from: d)
    }

    var body: some View {
        List {
            Section { status }
            if loaded && items.isEmpty {
                Section { Text("Nothing scheduled.").foregroundStyle(.secondary) }
            }
            ForEach(groups, id: \.0) { g in
                Section(g.0) {
                    ForEach(g.1) { item in
                        ScheduledRow(item: item, showDay: g.0 == "Later")
                            .swipeActions(edge: .trailing) {
                                Button(role: .destructive) {
                                    items.removeAll { $0.id == item.id }
                                    Task { await Alarms.cancelItem(item); await load(); onChange() }
                                } label: { Label("Cancel", systemImage: "trash") }
                            }
                    }
                }
            }
        }
        .navigationTitle("Scheduled")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .refreshable { await load() }
    }

    private var status: some View {
        VStack(alignment: .leading, spacing: 8) {
            let ok = Prefs.ring && Ring.isAuthorized
            if !Ring.available {
                Label("Needs iOS 26 to ring as alarms: everything comes as a notification.", systemImage: "bell")
                    .foregroundStyle(.secondary)
            } else if !Prefs.ring {
                Label("Ring as alarms is off: everything comes as a notification.", systemImage: "bell")
                    .foregroundStyle(.secondary)
            } else {
                Label("AlarmKit: \(ringState)", systemImage: ok ? "alarm.fill" : "exclamationmark.triangle.fill")
                    .foregroundStyle(ok ? Self.gold : Color.orange)
                if !ok { Text("Until it's allowed, every reminder keeps its notification sound.").font(.caption).foregroundStyle(.secondary) }
            }
            if let e = ringError {
                Label(e, systemImage: "exclamationmark.triangle.fill").font(.caption).foregroundStyle(.orange)
            }
            Button {
                syncing = true
                Task {
                    await Alarms.resetNow()
                    await load()
                    syncing = false
                    onChange()
                }
            } label: {
                HStack {
                    Label("Re-sync now", systemImage: "arrow.clockwise")
                    if syncing { Spacer(); ProgressView() }
                }
            }
            .disabled(syncing)
        }
        .font(.subheadline)
        .padding(.vertical, 2)
    }

    private var groups: [(String, [ScheduledItem])] {
        let cal = Calendar.current
        var today: [ScheduledItem] = [], tomorrow: [ScheduledItem] = [], later: [ScheduledItem] = []
        for i in items {
            if i.date < Date() || cal.isDateInToday(i.date) { today.append(i) }
            else if cal.isDateInTomorrow(i.date) { tomorrow.append(i) }
            else { later.append(i) }
        }
        return [("Today", today), ("Tomorrow", tomorrow), ("Later", later)].filter { !$0.1.isEmpty }
    }

    private func load() async {
        let got = await Alarms.scheduledItems()
        items = got
        ringState = Ring.stateText
        ringError = Ring.lastError
        loaded = true
    }

    fileprivate static func hhmm(_ d: Date) -> String { hm.string(from: d) }
    fileprivate static func dayText(_ d: Date) -> String { day.string(from: d) }
}

private struct ScheduledRow: View {
    let item: ScheduledItem
    let showDay: Bool

    private var state: (text: String, icon: String, color: Color) {
        if item.confirmedInAlarmKit { return ("Armed · Full-screen", "alarm.fill", ScheduledAlarmsView.gold) }
        if item.quiet { return ("Silent (Quiet hours)", "moon.zzz", ScheduledAlarmsView.slate) }
        if item.ringsAsAlarm { return ("Fallback notification", "exclamationmark.triangle.fill", .orange) }
        return ("Notification", "bell", .secondary)
    }

    private var sourceColor: Color {
        switch item.source {
        case "Wake": return .orange
        case "PG27": return .indigo
        case "Snooze": return .purple
        default: return .teal
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                Text(ScheduledAlarmsView.hhmm(item.date))
                    .font(.system(.title3, design: .rounded).weight(.semibold))
                    .monospacedDigit()
                if showDay { Text(ScheduledAlarmsView.dayText(item.date)).font(.caption2).foregroundStyle(.secondary) }
            }
            .frame(minWidth: 62, alignment: .leading)
            VStack(alignment: .leading, spacing: 4) {
                Text(item.title).font(.subheadline.weight(.semibold)).lineLimit(2)
                if !item.body.isEmpty { Text(item.body).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
                HStack(spacing: 6) {
                    SchedPill(text: item.source, icon: nil, color: sourceColor)
                    let s = state
                    SchedPill(text: s.text, icon: s.icon, color: s.color)
                }
                if let n = item.note { Text(n).font(.caption2).foregroundStyle(.secondary) }
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }
}

private struct SchedPill: View {
    let text: String
    let icon: String?
    let color: Color
    var body: some View {
        HStack(spacing: 3) {
            if let icon { Image(systemName: icon) }
            Text(text)
        }
        .font(.caption2.weight(.semibold))
        .foregroundStyle(color)
        .padding(.horizontal, 7)
        .padding(.vertical, 3)
        .background(Capsule().fill(color.opacity(0.16)))
        .lineLimit(1)
    }
}

private struct CheckRow: View {
    let name: String, value: String, ok: Bool
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Image(systemName: ok ? "checkmark.circle.fill" : "xmark.circle.fill").foregroundStyle(ok ? Color.green : Color.red)
            Text(name)
            Spacer()
            Text(value).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.trailing)
        }
    }
}

private struct HapticRow: View {
    let event: String, name: String
    @AppStorage private var pattern: String
    init(event: String, name: String, def: HapticPattern) {
        self.event = event; self.name = name
        _pattern = AppStorage(wrappedValue: def.rawValue, "hap.\(event)")
    }
    var body: some View {
        HStack {
            Picker(name, selection: $pattern) { ForEach(HapticPattern.allCases) { Text($0.displayName).tag($0.rawValue) } }
            Button("Test") { HapticPatterns.play(Haptics.pattern(event), strength: Haptics.strength) }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .tint(Color(red: 0.30, green: 0.79, blue: 0.75))
        }
    }
}

private struct SoundPreviewStudio: View {
    @State private var gothamPlaying = false
    @State private var gothamTask: Task<Void, Never>?

    private let teal = Color(red: 0.30, green: 0.79, blue: 0.75)
    private let gold = Color(red: 0.90, green: 0.72, blue: 0.29)

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Sound Preview")
                    .font(.subheadline.weight(.semibold))
                Spacer()
                if gothamPlaying {
                    Text("Playing…")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(gold)
                }
            }
            HStack(spacing: 8) {
                previewBtn("Tick", key: "tick")
                previewBtn("Done", key: "done")
                previewBtn("Bat 100%", key: "bat100")
                previewBtn("Gong", key: "gong")
            }
            Button {
                toggleGotham()
            } label: {
                Label(gothamPlaying ? "Stop Gotham Night" : "Gotham Night 3s", systemImage: gothamPlaying ? "stop.fill" : "moon.stars.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
            .tint(gothamPlaying ? .orange : gold)
        }
        .padding(.vertical, 4)
        .onDisappear { stopGothamPreview() }
    }

    private func previewBtn(_ label: String, key: String) -> some View {
        Button {
            Sound.sfx(key)
        } label: {
            Text(label).lineLimit(1).minimumScaleFactor(0.85)
        }
        .buttonStyle(.bordered)
        .controlSize(.small)
        .tint(teal)
    }

    private func toggleGotham() {
        if gothamPlaying {
            stopGothamPreview()
            return
        }
        gothamTask?.cancel()
        gothamPlaying = true
        Sound.noise("gotham", vol: 0.6, mins: 0)
        gothamTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            guard !Task.isCancelled else { return }
            Sound.stop()
            gothamPlaying = false
            gothamTask = nil
        }
    }

    private func stopGothamPreview() {
        gothamTask?.cancel()
        gothamTask = nil
        if gothamPlaying {
            Sound.stop()
            gothamPlaying = false
        }
    }
}

private struct PlaceRow: View {
    @Binding var p: Place
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Toggle(isOn: $p.on) {
                VStack(alignment: .leading) {
                    Text(p.name)
                    Text(p.isSet ? "Starts and ends \(p.does) · within \(Int(p.radius)) m" : "Starts and ends \(p.does) · not set yet").font(.caption).foregroundStyle(.secondary)
                }
            }
            .disabled(!p.isSet)
            HStack {
                Button(p.isSet ? "Move it to where I am now" : "Use where I am now") { Places.shared.setHere(p.id) }
                    .buttonStyle(.bordered).font(.footnote)
                Spacer()
                Picker("Size", selection: $p.radius) {
                    ForEach([100.0, 150, 200, 250, 400, 500], id: \.self) { Text("\(Int($0)) m").tag($0) }
                }
                .pickerStyle(.menu).font(.footnote)
            }
            if let la = p.lat, let lo = p.lon {
                // Where it is and how big, to check it covers the building.
                let c = CLLocationCoordinate2D(latitude: la, longitude: lo)
                Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: p.radius * 5, longitudinalMeters: p.radius * 5))) {
                    MapCircle(center: c, radius: p.radius).foregroundStyle(.teal.opacity(0.3)).stroke(.teal, lineWidth: 2)
                    Marker(p.name, coordinate: c)
                }
                .frame(height: 140).clipShape(RoundedRectangle(cornerRadius: 10))
                .id("\(la),\(lo),\(p.radius)")
            }
        }
        .padding(.vertical, 2)
    }
}

private struct Step: View {
    let n: String, t: String
    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Text(n).font(.footnote.weight(.bold)).frame(width: 20, height: 20).background(Circle().fill(Color.accentColor.opacity(0.25)))
            Text(t).font(.footnote)
        }
    }
}

private struct Auto: View {
    let when: String, action: String, does: String
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(when).font(.footnote).foregroundStyle(.secondary)
            Text("→ DoctorMe · \(action)").font(.subheadline.weight(.semibold))
            Text(does).font(.caption).foregroundStyle(.secondary)
        }
    }
}

private struct Retire: View {
    let old: String, now: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(old).font(.footnote)
            Text(now).font(.caption).foregroundStyle(.secondary)
        }
    }
}
