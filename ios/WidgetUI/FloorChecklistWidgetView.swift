// Medium Floor widget: checklist of up to 7 Floor items with tick boxes and a rolling progress count.
// Private items (`isPrivate == true`) are excluded automatically.
import SwiftUI
import WidgetKit

// MARK: - Input Model

public struct FloorChecklistItemInput: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let symbolName: String
    public let isDone: Bool
    public let isPrivate: Bool

    public init(
        id: String,
        title: String,
        symbolName: String,
        isDone: Bool,
        isPrivate: Bool = false
    ) {
        self.id = id
        self.title = title
        self.symbolName = symbolName
        self.isDone = isDone
        self.isPrivate = isPrivate
    }
}

// MARK: - Sample Data

public extension FloorChecklistItemInput {
    static var sampleDayPulseFloor: [FloorChecklistItemInput] {
        [
            FloorChecklistItemInput(id: "floor:up", title: "Out of bed", symbolName: WidgetUISymbols.symbol(forKey: "floor:up"), isDone: true),
            FloorChecklistItemInput(id: "floor:brush", title: "Brushed", symbolName: WidgetUISymbols.symbol(forKey: "floor:brush"), isDone: true),
            FloorChecklistItemInput(id: "floor:shower", title: "Showered", symbolName: WidgetUISymbols.symbol(forKey: "floor:shower"), isDone: true),
            FloorChecklistItemInput(id: "floor:room", title: "Room reset", symbolName: WidgetUISymbols.symbol(forKey: "floor:room"), isDone: false),
            FloorChecklistItemInput(id: "floor:am", title: "AM skincare", symbolName: WidgetUISymbols.symbol(forKey: "floor:am"), isDone: true),
            FloorChecklistItemInput(id: "floor:pm", title: "PM skincare", symbolName: WidgetUISymbols.symbol(forKey: "floor:pm"), isDone: false),
            FloorChecklistItemInput(id: "floor:fuel", title: "Water + meal", symbolName: WidgetUISymbols.symbol(forKey: "floor:fuel"), isDone: false)
        ]
    }

    static var sampleAllDone: [FloorChecklistItemInput] {
        sampleDayPulseFloor.map {
            FloorChecklistItemInput(id: $0.id, title: $0.title, symbolName: $0.symbolName, isDone: true)
        }
    }
}

// MARK: - Checklist Item Tile Label

public struct FloorChecklistRowLabel: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let item: FloorChecklistItemInput
    public let accent: Color

    public init(item: FloorChecklistItemInput, accent: Color = WidgetUIPalette.dayPulse) {
        self.item = item
        self.accent = accent
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: accent)
    }

    public var body: some View {
        HStack(spacing: 6) {
            Image(systemName: item.isDone ? "checkmark.circle.fill" : "circle")
                .font(.system(size: 14.5, weight: .semibold))
                .foregroundStyle(item.isDone ? style.accentInk : style.secondaryInk)
                .widgetAccentable(item.isDone)

            Text(item.title)
                .font(.system(size: 12, weight: item.isDone ? .medium : .semibold, design: .rounded))
                .strikethrough(item.isDone, color: style.secondaryInk)
                .foregroundStyle(item.isDone ? style.secondaryInk : style.primaryInk)
                .lineLimit(1)
                .minimumScaleFactor(0.76)

            Spacer(minLength: 2)

            Image(systemName: item.symbolName)
                .font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(style.tertiaryInk)
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(item.isDone ? style.tileFill(active: false) : style.tileFill(active: true).opacity(0.65))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(
                    item.isDone ? style.tileBorder(active: false) : style.tileBorder(active: true).opacity(0.55),
                    lineWidth: 0.75
                )
        )
        .accessibilityLabel("\(item.title), \(item.isDone ? "done" : "pending")")
    }
}

// MARK: - Medium Floor Checklist Widget View

private enum FloorGridCell {
    case summary
    case item(FloorChecklistItemInput)
    case empty
}

public struct FloorChecklistWidgetView<ItemButton: View>: View {
    @Environment(\.widgetRenderingMode) private var systemRenderingMode
    @Environment(\.widgetUIRenderingOverride) private var renderingOverride

    public let items: [FloorChecklistItemInput]
    public let title: String
    public let app: WidgetUIApp
    public let accentHex: String?
    private let itemButton: (FloorChecklistItemInput, FloorChecklistRowLabel) -> ItemButton

    public init(
        items: [FloorChecklistItemInput],
        title: String = "Floor",
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil,
        @ViewBuilder itemButton: @escaping (FloorChecklistItemInput, FloorChecklistRowLabel) -> ItemButton
    ) {
        self.items = items
        self.title = title
        self.app = app
        self.accentHex = accentHex
        self.itemButton = itemButton
    }

    private var visibleItems: [FloorChecklistItemInput] {
        Array(items.filter { !$0.isPrivate }.prefix(7))
    }

    private var doneCount: Int {
        visibleItems.filter(\.isDone).count
    }

    private var allDone: Bool {
        !visibleItems.isEmpty && doneCount == visibleItems.count
    }

    private var effectiveAccent: Color {
        if allDone { return WidgetUIPalette.positive }
        return WidgetUIPalette.accent(for: app, hexOverride: accentHex)
    }

    private var style: WidgetUIStyle {
        WidgetUIStyle(renderingMode: renderingOverride ?? systemRenderingMode, accent: effectiveAccent)
    }

    private var gridCells: [FloorGridCell] {
        var cells: [FloorGridCell] = [.summary]
        cells.append(contentsOf: visibleItems.map(FloorGridCell.item))
        if cells.count % 2 != 0 {
            cells.append(.empty)
        }
        return cells
    }

    public var body: some View {
        let cells = gridCells
        let rowCount = max(1, cells.count / 2)

        VStack(spacing: 5) {
            ForEach(0..<rowCount, id: \.self) { row in
                HStack(spacing: 6) {
                    cellView(cells[row * 2])
                    cellView(cells[row * 2 + 1])
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder
    private func cellView(_ cell: FloorGridCell) -> some View {
        switch cell {
        case .summary:
            summaryTile
        case .item(let item):
            itemButton(item, FloorChecklistRowLabel(item: item, accent: effectiveAccent))
        case .empty:
            Color.clear
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private var summaryTile: some View {
        let total = max(1, visibleItems.count)
        let fraction = Double(doneCount) / Double(total)

        return VStack(spacing: 4) {
            HStack(spacing: 5) {
                Image(systemName: allDone ? "checkmark.seal.fill" : "checklist")
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(style.accentInk)
                    .widgetAccentable()

                Text(title.uppercased())
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    .tracking(0.5)
                    .foregroundStyle(style.secondaryInk)
                    .lineLimit(1)

                Spacer(minLength: 2)

                HStack(alignment: .firstTextBaseline, spacing: 1) {
                    Text("\(doneCount)")
                        .font(.system(size: 19, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                        .foregroundStyle(style.accentInk)
                        .widgetAccentable()
                    Text("/\(visibleItems.count)")
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                        .foregroundStyle(style.secondaryInk)
                }
            }

            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(style.trackColor)
                    Capsule()
                        .fill(style.accentInk)
                        .frame(width: max(fraction > 0 ? 5 : 0, proxy.size.width * fraction))
                        .widgetAccentable()
                }
            }
            .frame(height: 3.5)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(style.tileFill(active: allDone))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(style.tileBorder(active: allDone), lineWidth: allDone ? 1.0 : 0.75)
                .widgetAccentable(allDone)
        )
    }
}

public extension FloorChecklistWidgetView where ItemButton == FloorChecklistRowLabel {
    /// Presentation-only initializer taking plain values (for previews or static rendering).
    init(
        items: [FloorChecklistItemInput],
        title: String = "Floor",
        app: WidgetUIApp = .dayPulse,
        accentHex: String? = nil
    ) {
        self.init(items: items, title: title, app: app, accentHex: accentHex) { _, label in label }
    }
}

// MARK: - Previews

#Preview("Medium Floor · Full Color") {
    VStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .fullColor) {
            FloorChecklistWidgetView(items: FloorChecklistItemInput.sampleDayPulseFloor)
        }
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .fullColor) {
            FloorChecklistWidgetView(items: FloorChecklistItemInput.sampleAllDone)
        }
    }
    .padding()
    .background(Color.black)
}

#Preview("Medium Floor · Tinted & Clear") {
    VStack(spacing: 12) {
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .tinted(WidgetUIPalette.dayPulse)) {
            FloorChecklistWidgetView(items: FloorChecklistItemInput.sampleDayPulseFloor)
        }
        WidgetUIPreviewCard(app: .dayPulse, size: .medium, mode: .clear) {
            FloorChecklistWidgetView(items: FloorChecklistItemInput.sampleDayPulseFloor)
        }
    }
    .padding()
    .background(Color.black)
}
