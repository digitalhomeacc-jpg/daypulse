// DoctorMe's own Settings: what the Shortcuts used to do, done by the app itself. Places (arrive /
// leave), reminders that ring as alarms, the Quick log Control, the app's actions for the automations
// iOS still needs, and the Setup check. Open it from DayPulse → Settings → iPhone app, a long press
// on the app icon, or doctorme://settings.
import SwiftUI
import UIKit
import CoreLocation
import UserNotifications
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
    @Published var setup = SetupCheck.Report(ok: true, head: "", text: "", hasReport: false)

    init() { refresh() }

    func refresh() {
        ringState = Ring.stateText
        setup = SetupCheck.report()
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
    var done: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                placesSection
                remindersSection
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
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in m.refresh() }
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
        } header: {
            Text("Reminders")
        } footer: {
            Text("Each reminder keeps its button (Start, Stop, Ordered, Start break). Replaces the DP Alarms Shortcut and PG27's alarm Shortcut.")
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
        } header: {
            Text("Automations iOS still has to start")
        } footer: {
            Text("Only iOS can notice the charger or another app, so these stay as automations in the Shortcuts app: Automation → New → the trigger → Run Immediately → add the DoctorMe action named. One step, no key, works offline. Then delete the old one.")
        }
    }

    // MARK: Which Shortcuts can go

    private var retireSection: some View {
        Section {
            Retire(old: "DP At Hospital, DP Left Hospital, DP At Gym, DP Left Gym", now: "Places, above")
            Retire(old: "DP Alarms (and PG27's alarm Shortcut)", now: "Reminders, above")
            Retire(old: "DP water, habit, moment, Floor and food buttons, DP Shutdown, DP Menu", now: "The Quick log Control, the widgets")
            Retire(old: "DP Night Charger, DP App Opened, DP App Closed", now: "The DoctorMe actions, above")
            Retire(old: "DP Core", now: "Keep it while anything above still runs a DP Shortcut")
            Retire(old: "DP Nudge, DP Wake Brief, DP Watch, DP Food to Health", now: "Keep these: the app can't do them yet")
        } header: {
            Text("Shortcuts you can delete")
        }
    }

    // MARK: Setup check

    private var setupSection: some View {
        Section {
            Label(m.setup.ok ? "Widgets connected" : "Widgets not connected", systemImage: m.setup.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                .foregroundStyle(m.setup.ok ? Color.green : Color.orange)
            Text("Build: \(Build.time)").font(.footnote)
            Text(m.setup.head).font(.footnote).foregroundStyle(.secondary)
            DisclosureGroup("Details") {
                Text(m.setup.text).font(.system(size: 11, design: .monospaced)).textSelection(.enabled)
            }
            Button("Copy details") { UIPasteboard.general.string = m.setup.text }
        } header: {
            Text("Setup check")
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
                    ForEach([100.0, 150, 250, 400], id: \.self) { Text("\(Int($0)) m").tag($0) }
                }
                .pickerStyle(.menu).font(.footnote)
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
