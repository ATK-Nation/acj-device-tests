import AVFoundation

// Reads the film of the presses and writes, for every frame that differs from the one
// before, the box of each blue piece and of the white square on it, in points.
let asset = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
let track = asset.tracks(withMediaType: .video)[0]
let reader = try AVAssetReader(asset: asset)
let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(output)
reader.startReading()
let k = Double(track.naturalSize.width) / 402
// name, x, y, and how far around it to look, sideways and down
let pieces: [(String, Double, Double, Double, Double)] = [
  ("round44", 100, 200, 70, 62), ("wide130", 280, 200, 105, 62), ("wide320", 201, 340, 198, 62),
  ("button-round", 100, 480, 70, 62), ("button-wide", 280, 480, 105, 62), ("round70", 100, 630, 78, 78),
]
func r(_ v: Double) -> Double { (v * 100).rounded() / 100 }
var last: [String: String] = [:]
var frames = 0
print("size \(track.naturalSize) scale \(r(k))")
while let s = output.copyNextSampleBuffer(), let px = CMSampleBufferGetImageBuffer(s) {
  frames += 1
  CVPixelBufferLockBaseAddress(px, .readOnly)
  let base = CVPixelBufferGetBaseAddress(px)!.assumingMemoryBound(to: UInt8.self)
  let row = CVPixelBufferGetBytesPerRow(px), w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px)
  func at(_ x: Int, _ y: Int) -> (Double, Double, Double) {
    let p = base + y * row + x * 4
    return (Double(p[2]), Double(p[1]), Double(p[0]))
  }
  var held = 0.0
  for x in stride(from: 0, to: w, by: 2) { let c = at(x, Int(90 * k)); if c.0 < 90 { held = Double(x) / k } }
  let ms = Int(CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(s)) * 1000)
  for (name, cx, cy, rx, ry) in pieces {
    let x0 = max(0, Int((cx - rx) * k)), x1 = min(w - 1, Int((cx + rx) * k)), y0 = max(0, Int((cy - ry) * k)), y1 = min(h - 1, Int((cy + ry) * k))
    // Blue part of each pixel against the grey page (red drops from 209 to about 0).
    var cols = [Double](repeating: 0, count: x1 - x0 + 1), rows = [Double](repeating: 0, count: y1 - y0 + 1)
    var mx = 0.0, my = 0.0, mm = 0.0, lit = 0.0, n = 0.0
    for y in y0...y1 { for x in x0...x1 {
      let c = at(x, y)
      let blue = min(1, max(0, (c.2 - c.0) / 160))
      cols[x - x0] = max(cols[x - x0], blue); rows[y - y0] = max(rows[y - y0], blue)
      if blue > 0.5 { lit += c.1; n += 1 }
    } }
    func span(_ a: [Double]) -> (Double, Double)? {
      guard let i = a.firstIndex(where: { $0 > 0.5 }), let j = a.lastIndex(where: { $0 > 0.5 }), i > 0, j < a.count - 1 else { return nil }
      let f = (a[i] - 0.5) / max(0.001, a[i] - a[i - 1]), g = (a[j] - 0.5) / max(0.001, a[j] - a[j + 1])
      return (Double(i) - f, Double(j) + g + 1)
    }
    guard let sx = span(cols), let sy = span(rows) else { continue }
    // The white square: near-white pixels well inside the blue.
    var mi = Int.max, ma = 0, ni = Int.max, na = 0
    for y in (y0 + Int(sy.0) + Int(8 * k))...(y0 + Int(sy.1) - Int(8 * k)) { for x in (x0 + Int(sx.0) + Int(8 * k))...(x0 + Int(sx.1) - Int(8 * k)) {
      let c = at(x, y)
      let v = max(0, (c.0 - 170) / 85)
      if v > 0.5 { mi = min(mi, x); ma = max(ma, x); ni = min(ni, y); na = max(na, y) }
      mx += v * Double(x); my += v * Double(y); mm += v
    } }
    let line = "\(name) L\(r((Double(x0) + sx.0) / k)) R\(r((Double(x0) + sx.1) / k)) T\(r((Double(y0) + sy.0) / k)) B\(r((Double(y0) + sy.1) / k)) icon \(mm > 0 ? "\(r(mx / mm / k)),\(r(my / mm / k)) \(r(Double(ma - mi + 1) / k))x\(r(Double(na - ni + 1) / k))" : "-") light \(r(lit / max(1, n)))"
    if last[name] != line { print("\(ms) held \(r(held)) \(line)"); last[name] = line }
  }
  CVPixelBufferUnlockBaseAddress(px, .readOnly)
}
print("frames \(frames)")
