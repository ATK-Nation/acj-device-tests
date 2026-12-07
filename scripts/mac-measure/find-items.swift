// Finds Calendar items in a screenshot by their blue colour bar, for calendar.mjs.
// macOS 27 keeps the calendar grid out of the Accessibility tree, and Week view's
// scroll position moves between steps (2026-12-07), so fixed points miss the items.
//   ./FindItems <png> <x0> <x1> <y0> <y1>
// Prints JSON: [{ "y0": .., "y1": .. }, ...], one per run of rows (in points) where
// the strip x0..x1 holds the item blue. Run only on GitHub's Mac. Read
// docs/calendar-macos27.md.

import CoreGraphics
import Foundation
import ImageIO

let a = CommandLine.arguments
guard a.count == 6, let x0 = Int(a[2]), let x1 = Int(a[3]), let y0 = Int(a[4]), let y1 = Int(a[5]),
  let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil),
  let img = CGImageSourceCreateImageAtIndex(src, 0, nil)
else {
  print("[]")
  exit(0)
}
let w = img.width, h = img.height
var data = [UInt8](repeating: 0, count: w * h * 4)
let ctx = CGContext(data: &data, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))

func isItemBlue(_ x: Int, _ y: Int) -> Bool {
  let i = (y * w + x) * 4
  let r = Int(data[i]), g = Int(data[i + 1]), b = Int(data[i + 2])
  return b > 200 && r < 90 && g > 90 && g < 190
}
var runs: [[Int]] = []
var start = -1
for y in max(0, y0)..<min(h, y1) {
  var hit = false
  for x in max(0, x0)..<min(w, x1) where isItemBlue(x, y) {
    hit = true
    break
  }
  if hit && start < 0 { start = y }
  if !hit && start >= 0 {
    if y - start >= 6 { runs.append([start, y - 1]) }
    start = -1
  }
}
if start >= 0 { runs.append([start, min(h, y1) - 1]) }
print("[" + runs.map { "{\"y0\":\($0[0]),\"y1\":\($0[1])}" }.joined(separator: ",") + "]")
