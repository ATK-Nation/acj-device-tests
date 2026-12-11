// How big Apple draws an icon next to text, at every text size (Andy, 2026-12-11:
// "see how it scales next to text with those icons rather than just like the icons
// and the circles alone"). For each system font size it reads the capital-letter
// height, then draws SF Symbols at that same point size in the small, medium and
// large scales and measures the drawing's height and width. Numbers only: no
// symbol picture leaves the Mac (SF Symbols are Apple's; we only measure them).
//   swiftc -module-name IconText icon-text.swift -o IconText && ./IconText <name> <name> ...
import AppKit
import Foundation

let names = Array(CommandLine.arguments.dropFirst())
let k: CGFloat = 8 // drawn 8x so a measure is good to 1/8 of a point
var out: [[String: Any]] = []

func inkBox(_ img: NSImage) -> (w: Double, h: Double)? {
  let size = img.size
  let w = Int((size.width * k).rounded()), h = Int((size.height * k).rounded())
  guard w > 0, h > 0, let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
        hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: w * 4, bitsPerPixel: 32), let d = rep.bitmapData else { return nil }
  rep.size = size
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  img.draw(in: NSRect(origin: .zero, size: size))
  NSGraphicsContext.restoreGraphicsState()
  var x0 = w, x1 = -1, y0 = h, y1 = -1
  for y in 0..<h { for x in 0..<w where d[(y * w + x) * 4 + 3] > 100 { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } }
  if x1 < 0 { return nil }
  return (Double(x1 - x0 + 1) / Double(k), Double(y1 - y0 + 1) / Double(k))
}

// The capital "H" drawn the same way, as a check on the font's own capHeight.
func capInk(_ font: NSFont) -> Double {
  let s = NSAttributedString(string: "H", attributes: [.font: font, .foregroundColor: NSColor.black])
  let b = s.size()
  let img = NSImage(size: NSSize(width: ceil(b.width) + 2, height: ceil(b.height) + 2), flipped: false) { _ in s.draw(at: NSPoint(x: 1, y: 1)); return true }
  return inkBox(img)?.h ?? 0
}

let scales: [(String, NSImage.SymbolScale)] = [("small", .small), ("medium", .medium), ("large", .large)]
for size in [10.0, 11, 12, 13, 15, 16, 17, 20, 22, 26] as [CGFloat] {
  for (wName, weight) in [("regular", NSFont.Weight.regular), ("semibold", NSFont.Weight.semibold)] {
    let font = NSFont.systemFont(ofSize: size, weight: weight)
    var row: [String: Any] = ["font": Double(size), "weight": wName, "capHeight": Double(font.capHeight), "capInk": capInk(font)]
    var bySym: [String: Any] = [:]
    for (sName, scale) in scales {
      var list: [[String: Any]] = []
      for n in names {
        guard let base = NSImage(systemSymbolName: n, accessibilityDescription: nil),
              let img = base.withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize: size, weight: weight, scale: scale)),
              let b = inkBox(img) else { continue }
        list.append(["name": n, "w": b.w, "h": b.h])
      }
      bySym[sName] = list
    }
    row["symbols"] = bySym
    out.append(row)
  }
}
let data = try! JSONSerialization.data(withJSONObject: out, options: [.prettyPrinted, .sortedKeys])
FileHandle.standardOutput.write(data)
