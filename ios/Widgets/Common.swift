import SwiftUI
import WidgetKit
import AppIntents

struct SnapEntry: TimelineEntry {
    let date: Date
    let s: J
    let ok: Bool
    var why: String = ""
}

struct SnapProvider: TimelineProvider {
    let app: String
    func placeholder(in context: Context) -> SnapEntry { SnapEntry(date: Date(), s: J(nil), ok: true) }
    func getSnapshot(in context: Context, completion: @escaping (SnapEntry) -> Void) { completion(entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SnapEntry>) -> Void) {
        // The app reloads this whenever something changes; the clock ticks by itself in between.
        completion(Timeline(entries: [entry()], policy: .after(Date().addingTimeInterval(15 * 60))))
    }
    private func entry() -> SnapEntry {
        Box.hello()
        let ok = DM.shared
        return SnapEntry(date: Date(), s: Store.snap(app), ok: ok, why: ok ? "" : DM.diagnosis)
    }
}

extension Color {
    init(hex: String?) {
        var s = (hex ?? "").trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        let v = UInt64(s, radix: 16) ?? 0x4cc9c0
        self.init(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
}

func dur(_ m: Double?) -> String {
    let x = Int((m ?? 0).rounded())
    return x >= 60 ? "\(x / 60)h \(String(format: "%02d", x % 60))m" : "\(x)m"
}
/// Minutes after midnight as 6:30p.
func hm(_ m: Double?) -> String {
    guard let m = m else { return "" }
    let x = (Int(m.rounded()) % 1440 + 1440) % 1440, h = x / 60
    return "\(h % 12 == 0 ? 12 : h % 12):\(String(format: "%02d", x % 60))\(h < 12 ? "a" : "p")"
}
func clockText(_ sec: Double) -> String {
    let s = max(0, Int(sec)), h = s / 3600, m = (s / 60) % 60, ss = s % 60
    return h > 0 ? "\(h):\(String(format: "%02d", m)):\(String(format: "%02d", ss))" : "\(m):\(String(format: "%02d", ss))"
}
/// Counts up from `start`, drawn by the system (no reloads needed).
func upTimer(_ start: Date) -> Text { Text(timerInterval: start...start.addingTimeInterval(72 * 3600), countsDown: false) }

/// An item's icon: the emoji in full colour; in Tinted and Clear modes (where an emoji turns into a
/// flat blob) the matching SF Symbol, which takes the tint properly.
struct Glyph: View {
    @Environment(\.widgetRenderingMode) private var mode
    let emoji: String
    var key: String? = nil
    var size: CGFloat = 13
    var body: some View {
        if mode == .fullColor {
            Text(emoji).font(.system(size: size))
        } else {
            Image(systemName: glyphSymbol(emoji, key: key)).font(.system(size: size * 0.9, weight: .semibold)).widgetAccentable()
        }
    }
}
/// The symbol for an emoji (or a key), with the common to-do ones mapped too.
func glyphSymbol(_ emoji: String, key: String? = nil) -> String {
    let e = emoji.trimmingCharacters(in: .whitespacesAndNewlines)
    let more: [String: String] = ["🌅": "sunrise.fill", "🌄": "sunrise.fill", "🍳": "frying.pan.fill", "🍗": "fork.knife", "🍽️": "fork.knife", "🍽": "fork.knife", "🥗": "leaf.fill",
        "🏥": "cross.case.fill", "📝": "note.text", "🔁": "repeat", "💊": "pills.fill", "🧘": "figure.mind.and.body", "🏃": "figure.run", "🧺": "basket.fill",
        "💈": "scissors", "✂️": "scissors", "📞": "phone.fill", "🛒": "cart.fill", "📖": "book.fill", "🧼": "bubbles.and.sparkles.fill", "🌃": "moon.fill",
        "😴": "bed.double.fill", "🔋": "battery.75percent", "🧴": "drop.fill", "📅": "calendar", "🎯": "target", "💰": "indianrupeesign.circle.fill", "🧠": "brain.head.profile",
        "🛁": "bathtub.fill", "🪒": "scissors", "👕": "tshirt.fill", "🧽": "sparkles", "🗑️": "trash.fill", "🚗": "car.fill", "✈️": "airplane", "🎧": "headphones",
        "🍵": "cup.and.saucer.fill", "🥛": "cup.and.saucer.fill", "📱": "iphone", "💻": "laptopcomputer", "🧪": "testtube.2", "🩸": "drop.fill", "🫀": "heart.fill",
        "❤️": "heart.fill", "⭐": "star.fill", "🔥": "flame.fill", "•": "circle.fill", "▶": "play.fill", "▶︎": "play.fill", "▶️": "play.fill", "✨": "sparkles", "🏸": "figure.badminton",
        "⚽": "figure.soccer", "🏊": "figure.pool.swim", "🚴": "figure.outdoor.cycle", "🧗": "figure.climbing", "🎮": "gamecontroller.fill", "📺": "tv.fill", "🎬": "play.rectangle.fill",
        "🍱": "takeoutbag.and.cup.and.straw.fill", "🍲": "fork.knife", "🍛": "fork.knife", "🥘": "fork.knife", "🍕": "fork.knife", "🍔": "fork.knife", "🥪": "fork.knife", "🍎": "carrot.fill",
        "🏋️": "dumbbell.fill", "🏋": "dumbbell.fill", "💪": "dumbbell.fill", "🚶": "figure.walk", "👣": "shoeprints.fill", "🛏️": "bed.double.fill", "🛏": "bed.double.fill", "🪥": "mouth.fill", "🚿": "shower.fill",
        "🧹": "sparkles", "📚": "books.vertical.fill", "✏️": "pencil", "🩺": "stethoscope", "🧾": "doc.text.fill", "💧": "drop.fill", "☀️": "sun.max.fill", "🌙": "moon.fill", "🌇": "sunset.fill",
        "📋": "list.clipboard.fill", "🎓": "graduationcap.fill", "⏰": "alarm.fill", "🧑‍⚕️": "stethoscope", "👨‍⚕️": "stethoscope", "🚬": "smoke.fill", "🍺": "wineglass.fill", "☕": "cup.and.saucer.fill",
        "⏸": "pause.fill", "⏸️": "pause.fill", "🟩": "leaf.fill", "🧯": "shield.lefthalf.filled", "⚠️": "exclamationmark.triangle.fill", "⚠": "exclamationmark.triangle.fill",
        "📌": "pin.fill", "🪄": "wand.and.stars", "⏱": "timer", "⏱️": "timer", "🛡️": "checkmark.shield.fill", "🛡": "checkmark.shield.fill",
        "⬆️": "arrow.up", "⬆": "arrow.up", "🫧": "bubbles.and.sparkles.fill", "↩️": "arrow.uturn.backward", "🗒️": "note.text", "✍️": "pencil.line",
        "🗓": "calendar", "🗓️": "calendar", "⏳": "hourglass", "🏁": "flag.checkered", "✅": "checkmark.circle.fill", "✉️": "envelope.fill",
        "🔕": "bell.slash.fill", "📍": "mappin.circle.fill", "🏷️": "tag.fill", "⚡": "bolt.fill", "📏": "ruler", "🛵": "scooter"]
    if let s = more[e] { return s }
    return WidgetUISymbols.symbol(forKey: key, emoji: e, fallback: "smallcircle.filled.circle")
}

/// A tappable pill on a widget.
struct Pill: View {
    @Environment(\.widgetRenderingMode) private var mode
    let icon: String
    let label: String
    var color: Color = .white
    var on: Bool = false
    let intent: TapIntent
    var body: some View {
        let full = mode == .fullColor
        Button(intent: intent) {
            HStack(spacing: 4) {
                Glyph(emoji: icon, size: 12)
                if !label.isEmpty { Text(label).font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7) }
            }
            .frame(maxWidth: .infinity, minHeight: 30)
            .padding(.horizontal, 4)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(full ? color.opacity(on ? 0.55 : 0.2) : Color.primary.opacity(on ? 0.24 : 0.14)))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(full ? color.opacity(on ? 0.9 : 0) : Color.primary.opacity(on ? 0.65 : 0.25), lineWidth: 1))
            .foregroundStyle(.primary)
        }
        .buttonStyle(.plain)
    }
}

struct Need: View {
    let text: String
    var why: String = ""
    var body: some View {
        VStack(alignment: why.isEmpty ? .center : .leading, spacing: 4) {
            if why.isEmpty { Image(systemName: "iphone.and.arrow.forward").font(.title3) }
            Text(text).font(why.isEmpty ? .caption : .caption2.weight(.semibold)).multilineTextAlignment(why.isEmpty ? .center : .leading).foregroundStyle(.secondary)
            // Why it can't connect: what this widget was signed with and what it tried.
            if !why.isEmpty { Text(why).font(.system(size: 8)).minimumScaleFactor(0.5).foregroundStyle(.secondary).lineLimit(14) }
        }
    }
}

let widgetBG = Color(red: 0.07, green: 0.07, blue: 0.08)

/// One line from the on-device model (sparkles + a few words). Shown only while it's fresh.
struct AILine: View {
    let text: String
    var size: CGFloat = 11
    var color: Color = .secondary
    var lines: Int = 1
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Image(systemName: "sparkles").font(.system(size: size - 2, weight: .semibold))
            Text(text).font(.system(size: size)).lineLimit(lines).minimumScaleFactor(0.85)
        }
        .foregroundStyle(color)
    }
}
