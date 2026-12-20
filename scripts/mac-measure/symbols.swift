// Renders Apple's SF Symbols on a real Mac and measures where each one's ink sits in
// its own image: the outline (ink box) centre and the ink-weight centre, against the
// image centre (what a button centres) and the alignment rect. Numbers only: no
// symbol picture leaves the Mac (SF Symbols are Apple's; we only measure them).
// Andy, 2026-12-11: measure how Apple centres and weights its icons.
//   swiftc -module-name SFMeasure symbols.swift -o SFMeasure && ./SFMeasure <pointSize> <name> <name> ...
import AppKit
import Foundation

var args = Array(CommandLine.arguments.dropFirst())
// "spans <weight> <pt> <names...>": the ink of each pixel row as [start, end] runs, so a SHAPE
// (the lock's body, corners and arm, Andy 2026-12-20: "how Apple does their lock") can be
// redrawn from its proportions. Still numbers only.
let spans = args.first == "spans"
var weight = NSFont.Weight.regular
if spans {
  args.removeFirst()
  let w = args.removeFirst()
  weight = ["ultralight": .ultraLight, "light": .light, "regular": .regular, "medium": .medium, "semibold": .semibold, "bold": .bold][w] ?? .regular
}
let pointSize = CGFloat(Double(args.first ?? "100") ?? 100)
var rows: [[String: Any]] = []
let scale: CGFloat = spans ? 1 : 4

for name in args.dropFirst() {
  guard let base = NSImage(systemSymbolName: name, accessibilityDescription: nil),
        let img = base.withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize: pointSize, weight: weight)) else {
    rows.append(["name": name, "missing": true]); continue
  }
  let size = img.size
  let w = Int((size.width * scale).rounded()), h = Int((size.height * scale).rounded())
  guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
                                   hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: w * 4, bitsPerPixel: 32),
        let data = rep.bitmapData else { rows.append(["name": name, "missing": true]); continue }
  rep.size = size
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  img.draw(in: NSRect(origin: .zero, size: size))
  NSGraphicsContext.restoreGraphicsState()

  if spans {
    var lines: [[Int]] = []
    for y in 0..<h {
      var line: [Int] = [y]
      var inside = false
      for x in 0..<w {
        let on = data[(y * w + x) * 4 + 3] > 127
        if on != inside { line.append(x); inside = on }
      }
      if inside { line.append(w) }
      if line.count > 1 { lines.append(line) }
    }
    let ar = img.alignmentRect
    rows.append(["name": name, "image": [w, h], "align": [ar.minX, ar.minY, ar.width, ar.height].map { Double($0) }, "rows": lines])
    continue
  }
  var W = 0.0, X = 0.0, Y = 0.0, x0 = w, x1 = 0, y0 = h, y1 = 0
  var runs: [Int: Int] = [:]
  for y in 0..<h {
    var run = 0
    for x in 0..<w {
      let a = Double(data[(y * w + x) * 4 + 3])
      if a > 100 { run += 1 } else if run > 0 { runs[run, default: 0] += 1; run = 0 }
      if a > 0 { W += a; X += a * (Double(x) + 0.5); Y += a * (Double(y) + 0.5) }
      if a > 60 { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) }
    }
  }
  if W == 0 { rows.append(["name": name, "missing": true]); continue }
  // % of the image's larger side; +x right, +y down; image row 0 is the top.
  let side = Double(max(w, h)), cx = Double(w) / 2, cy = Double(h) / 2
  let pc = { (v: Double) in (v / side * 1000).rounded() / 10 }
  let ar = img.alignmentRect
  let arCx = Double(ar.midX * scale), arCy = Double(h) - Double(ar.midY * scale)
  let line = runs.max(by: { $0.value < $1.value })?.key ?? 0
  rows.append([
    "name": name,
    "image": [Double(size.width), Double(size.height)].map { ($0 * 10).rounded() / 10 },
    "box": [pc(Double(x0 + x1 + 1) / 2 - cx), pc(Double(y0 + y1 + 1) / 2 - cy)],
    "weight": [pc(X / W - cx), pc(Y / W - cy)],
    "alignCentre": [pc(arCx - cx), pc(arCy - cy)],
    "ink": [pc(Double(x1 - x0 + 1)), pc(Double(y1 - y0 + 1))],
    "linePerPoint": (Double(line) / Double(scale) / Double(pointSize) * 1000).rounded() / 1000,
  ])
}
let json = try JSONSerialization.data(withJSONObject: ["pointSize": Double(pointSize), "symbols": rows], options: [.prettyPrinted, .sortedKeys])
FileHandle.standardOutput.write(json)
