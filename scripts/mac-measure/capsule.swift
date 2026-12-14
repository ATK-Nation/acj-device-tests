// Measures the exact curve of Apple's pill shapes on a real Mac, so our pills can
// copy it. Andy, 2026-12-14: "we'll go with whatever Apple goes with ... measure it
// and copy it". Numbers only: the path points Apple's own code makes, and the top
// edge of each shape drawn 10 times bigger. No picture leaves the Mac.
//   swiftc -O -module-name CapsuleMeasure capsule.swift -o CapsuleMeasure && ./CapsuleMeasure
// Prints one JSON object.
import AppKit
import QuartzCore
import SwiftUI

let SCALE: CGFloat = 10
let SIZES: [(CGFloat, CGFloat)] = [(220, 40), (96, 32), (120, 28), (40, 40)]

func pathPoints(_ path: Path) -> [[Any]] {
  var out: [[Any]] = []
  path.forEach { el in
    switch el {
    case .move(let p): out.append(["M", p.x, p.y])
    case .line(let p): out.append(["L", p.x, p.y])
    case .quadCurve(let p, let c): out.append(["Q", c.x, c.y, p.x, p.y])
    case .curve(let p, let c1, let c2): out.append(["C", c1.x, c1.y, c2.x, c2.y, p.x, p.y])
    case .closeSubpath: out.append(["Z"])
    }
  }
  return out
}

// The top edge, column by column, from a bitmap's coverage: for each column of the
// left half, how far down from the shape's top the edge sits (in points). Coverage
// is summed over the top half, so it is exact to a fraction of a pixel.
func topEdge(_ cg: CGImage, height h: CGFloat, top: Int = 0) -> [Double] {
  let w = cg.width, H = cg.height
  var buf = [UInt8](repeating: 0, count: w * H * 4)
  let ctx = CGContext(data: &buf, width: w, height: H, bitsPerComponent: 8, bytesPerRow: w * 4,
                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: H))
  let half = Int((h * SCALE / 2).rounded())
  var out: [Double] = []
  for x in 0..<(w / 2) {
    var cover = 0.0
    for y in top..<(top + half) { cover += Double(buf[(y * w + x) * 4 + 3]) / 255 }
    out.append(((Double(half) - cover) / Double(SCALE) * 1000).rounded() / 1000)
  }
  return out
}

func bitmap(_ w: CGFloat, _ h: CGFloat, draw: (CGContext) -> Void) -> CGImage? {
  let pw = Int(w * SCALE), ph = Int(h * SCALE)
  guard let ctx = CGContext(data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: pw * 4,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
  ctx.scaleBy(x: SCALE, y: SCALE)
  draw(ctx)
  return ctx.makeImage()
}

var result: [String: Any] = ["scale": SCALE, "os": ProcessInfo.processInfo.operatingSystemVersionString]
var notes: [String] = []

MainActor.assumeIsolated {
  var shapes: [[String: Any]] = []
  for (w, h) in SIZES {
    let rect = CGRect(x: 0, y: 0, width: w, height: h)
    let kinds: [(String, Path)] = [
      ("Capsule() default", Capsule().path(in: rect)),
      ("Capsule(.continuous)", Capsule(style: .continuous).path(in: rect)),
      ("Capsule(.circular)", Capsule(style: .circular).path(in: rect)),
      ("RoundedRectangle(h/2, .continuous)", RoundedRectangle(cornerRadius: h / 2, style: .continuous).path(in: rect)),
    ]
    for (name, path) in kinds {
      var row: [String: Any] = ["shape": name, "w": w, "h": h, "path": pathPoints(path)]
      // The same shape drawn by SwiftUI itself, 10 times bigger.
      let r = ImageRenderer(content: AnyView(Group {
        if name.hasPrefix("Capsule(.cont") { Capsule(style: .continuous).fill(.black) }
        else if name.hasPrefix("Capsule(.circ") { Capsule(style: .circular).fill(.black) }
        else if name.hasPrefix("Rounded") { RoundedRectangle(cornerRadius: h / 2, style: .continuous).fill(.black) }
        else { Capsule().fill(.black) }
      }.frame(width: w, height: h)))
      r.scale = SCALE
      if let cg = r.cgImage { row["edge"] = topEdge(cg, height: h) } else { notes.append("\(name) \(w)x\(h): SwiftUI drew nothing") }
      shapes.append(row)
    }
    // Core Animation's own smooth corner (what UIKit and AppKit views use), radius h/2.
    for curve in [CALayerCornerCurve.continuous, .circular] {
      let layer = CALayer()
      layer.frame = rect
      layer.backgroundColor = NSColor.black.cgColor
      layer.cornerRadius = h / 2
      layer.cornerCurve = curve
      layer.masksToBounds = true
      if let cg = bitmap(w, h, draw: { layer.render(in: $0) }) {
        shapes.append(["shape": "CALayer cornerCurve \(curve.rawValue), radius h/2", "w": w, "h": h, "edge": topEdge(cg, height: h)])
      } else { notes.append("CALayer \(curve.rawValue) \(w)x\(h): no bitmap") }
    }
  }
  result["shapes"] = shapes

  // A real AppKit pill button, drawn 10 times bigger: the bezel Apple's apps show.
  var buttons: [[String: Any]] = []
  var styles: [(String, NSButton.BezelStyle)] = [("push", .push)]
  if #available(macOS 26.0, *) { styles.append(("glass", .glass)) }
  for (name, style) in styles {
    for size in [NSControl.ControlSize.large, .extraLarge] {
      let b = NSButton(title: "Post a Job", target: nil, action: nil)
      b.bezelStyle = style
      b.controlSize = size
      b.sizeToFit()
      let bw = b.frame.width, bh = b.frame.height
      guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(bw * SCALE), pixelsHigh: Int(bh * SCALE), bitsPerSample: 8,
                                       samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 32) else { continue }
      rep.size = b.frame.size
      b.cacheDisplay(in: b.bounds, to: rep)
      guard let cg = rep.cgImage else { notes.append("button \(name): no picture"); continue }
      // The visible bezel may sit inside the frame: find its top row first.
      var top = 0
      let ctxW = cg.width
      var buf = [UInt8](repeating: 0, count: ctxW * cg.height * 4)
      let c = CGContext(data: &buf, width: ctxW, height: cg.height, bitsPerComponent: 8, bytesPerRow: ctxW * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
      c.draw(cg, in: CGRect(x: 0, y: 0, width: ctxW, height: cg.height))
      let mid = ctxW / 2
      while top < cg.height / 2 && buf[(top * ctxW + mid) * 4 + 3] < 128 { top += 1 }
      var bottom = cg.height - 1
      while bottom > cg.height / 2 && buf[(bottom * ctxW + mid) * 4 + 3] < 128 { bottom -= 1 }
      let shapeH = CGFloat(bottom - top + 1) / SCALE
      buttons.append(["button": name, "controlSize": size.rawValue, "frame": [bw, bh], "bezelHeight": shapeH,
                      "edge": topEdge(cg, height: shapeH, top: top)])
    }
  }
  result["buttons"] = buttons
  result["notes"] = notes
}

let data = try! JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
print(String(data: data, encoding: .utf8)!)
