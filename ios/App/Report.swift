// The weekly report as an A4 PDF: DayPulse writes the page, the iPhone lays it out over pages, and the
// share sheet sends it on (Files, WhatsApp, Mail, print).
import UIKit

enum Report {
    static func pdf(html: String, name: String) -> URL? {
        let f = UIMarkupTextPrintFormatter(markupText: html)
        let r = UIPrintPageRenderer()
        r.addPrintFormatter(f, startingAtPageAt: 0)
        let page = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)
        r.setValue(NSValue(cgRect: page), forKey: "paperRect")
        r.setValue(NSValue(cgRect: page.insetBy(dx: 36, dy: 40)), forKey: "printableRect")
        let data = NSMutableData()
        UIGraphicsBeginPDFContextToData(data, page, nil)
        let n = max(1, r.numberOfPages)
        r.prepare(forDrawingPages: NSRange(location: 0, length: n))
        for i in 0..<n {
            UIGraphicsBeginPDFPage()
            r.drawPage(at: i, in: UIGraphicsGetPDFContextBounds())
        }
        UIGraphicsEndPDFContext()
        let safe = name.replacingOccurrences(of: "/", with: "-")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe.hasSuffix(".pdf") ? safe : "\(safe).pdf")
        do { try data.write(to: url, options: .atomic) } catch { return nil }
        return url
    }
}
