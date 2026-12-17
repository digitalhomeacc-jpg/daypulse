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

// MARK: - Bat emblem (the same angular silhouette as DayPulse's Today hero, 68×42)

/// DayPulse's angular bat silhouette, drawn from its 68×42 outline and scaled to fit.
struct BatEmblemShape: Shape {
    private static let raw: [(CGFloat, CGFloat)] = [
        (2, 11), (12, 6), (22, 5), (29, 10), (31, 3), (33, 8), (35, 8), (37, 3), (39, 10), (46, 5), (56, 6), (66, 11),
        (61, 21), (56, 19), (52, 29), (46, 25), (40, 37), (34, 41), (28, 37), (22, 25), (16, 29), (12, 19), (7, 21),
    ]
    static let pts: [CGPoint] = raw.map { CGPoint(x: $0.0, y: $0.1) }
    func path(in r: CGRect) -> Path {
        let s = min(r.width / 68, r.height / 42), ox = r.minX + (r.width - 68 * s) / 2, oy = r.minY + (r.height - 42 * s) / 2
        var p = Path()
        for (i, q) in Self.pts.enumerated() {
            let c = CGPoint(x: ox + q.x * s, y: oy + q.y * s)
            if i == 0 { p.move(to: c) } else { p.addLine(to: c) }
        }
        p.closeSubpath()
        return p
    }
}

/// The emblem filled from the bottom by `pct` (0...1): molten gold in full colour, the system tint
/// in Tinted and Clear (Liquid Glass) modes. A soft glow when the day is complete.
struct BatEmblemFillView: View {
    @Environment(\.widgetRenderingMode) private var mode
    let pct: Double
    var body: some View {
        let p = max(0, min(1, pct)), full = mode == .fullColor
        GeometryReader { g in
            ZStack {
                BatEmblemShape().fill(full ? Color(hex: "141922") : Color.primary.opacity(0.18))
                Rectangle()
                    .fill(full ? AnyShapeStyle(LinearGradient(colors: [Color(hex: "E5B84B"), Color(hex: "F6D365")], startPoint: .bottom, endPoint: .top)) : AnyShapeStyle(Color.primary))
                    .frame(height: g.size.height * p)
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .widgetAccentable()
                    .clipShape(BatEmblemShape())
                BatEmblemShape().stroke(full ? Color.white.opacity(0.14) : Color.primary.opacity(0.35), lineWidth: 0.8).widgetAccentable()
            }
            .shadow(color: p >= 1 && full ? Color(hex: "E5B84B").opacity(0.65) : .clear, radius: 6)
        }
        .aspectRatio(68 / 42, contentMode: .fit)
        .accessibilityLabel("Day \(Int((p * 100).rounded()))% complete")
    }
}
