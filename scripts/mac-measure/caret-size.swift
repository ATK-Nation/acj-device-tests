// Measures the Mac's caret (the blinking typing line): how tall and how thick,
// in a real Mac text box and in Safari's engine (WebKit), at our code box's
// text size. Andy, 2026-12-12: "go measure the height and thickness of the
// blinking line ... I want to see like what their standard is". Started by
// caret.mjs (mac-measure.yml, part=caret), after caret.swift.
//
// How: 12 pictures of the window 100 ms apart. The pixels that change between
// pictures are the caret (it blinks; nothing else moves). The picture where
// those pixels are darkest is "on", the lightest is "off". Width and height
// are counted where on and off differ strongly (any colour channel by > 100),
// so the soft edge of a line at a half pixel is counted apart ("edge").
import AppKit
import WebKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let app = NSApplication.shared
app.setActivationPolicy(.regular)
app.appearance = NSAppearance(named: .aqua)

let win = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 420, height: 140), styleMask: [.titled], backing: .buffered, defer: false)
win.title = "Caret size"
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)

var results: [[String: Any]] = []

func shoot(_ path: String) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
  p.arguments = ["-x", "-o", "-l", String(win.windowNumber), path]
  try? p.run(); p.waitUntilExit()
}

struct Pic { let w: Int; let h: Int; let bpr: Int; let spp: Int; let data: [UInt8] }

func load(_ path: String) -> Pic? {
  guard let d = try? Data(contentsOf: URL(fileURLWithPath: path)), let r = NSBitmapImageRep(data: d), let p = r.bitmapData, r.bitsPerSample == 8 else { return nil }
  let n = r.bytesPerRow * r.pixelsHigh
  return Pic(w: r.pixelsWide, h: r.pixelsHigh, bpr: r.bytesPerRow, spp: r.samplesPerPixel, data: Array(UnsafeBufferPointer(start: p, count: n)))
}

func rgb(_ p: Pic, _ x: Int, _ y: Int) -> (Int, Int, Int) {
  let i = y * p.bpr + x * p.spp
  return (Int(p.data[i]), Int(p.data[i + 1]), Int(p.data[i + 2]))
}

func diff(_ a: Pic, _ b: Pic, _ x: Int, _ y: Int) -> Int {
  let (r1, g1, b1) = rgb(a, x, y), (r2, g2, b2) = rgb(b, x, y)
  return max(abs(r1 - r2), abs(g1 - g2), abs(b1 - b2))
}

/// Finds the caret in 12 pictures and returns its size in pixels.
func analyse(_ name: String) -> [String: Any] {
  let pics = (0..<12).compactMap { load("\(out)/size-\(name)-\(String(format: "%02d", $0)).png") }
  guard pics.count >= 2, let first = pics.first else { return ["error": "no pictures"] }
  let w = first.w, h = first.h
  // Pixels that change at all between pictures.
  var x0 = w, x1 = -1, y0 = h, y1 = -1
  for y in 0..<h { for x in 0..<w { for p in pics.dropFirst() where diff(first, p, x, y) > 24 {
    x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); break
  } } }
  if x1 < 0 { return ["error": "nothing changed between pictures: no blink was caught"] }
  // On = the darkest picture inside that box, off = the lightest.
  func lum(_ p: Pic) -> Int { var s = 0; for y in y0...y1 { for x in x0...x1 { let (r, g, b) = rgb(p, x, y); s += r + g + b } }; return s }
  let sorted = pics.sorted { lum($0) < lum($1) }
  let on = sorted.first!, off = sorted.last!
  var strongCols = Set<Int>(), strongRows = Set<Int>(), edgeCols = Set<Int>(), edgeRows = Set<Int>()
  var color = (0, 0, 0), best = 0
  for y in y0...y1 { for x in x0...x1 {
    let d = diff(on, off, x, y)
    if d > 100 { strongCols.insert(x); strongRows.insert(y) }
    if d > 24 { edgeCols.insert(x); edgeRows.insert(y) }
    if d > best { best = d; color = rgb(on, x, y) }
  } }
  return [
    "widthPx": strongCols.count, "heightPx": strongRows.count,
    "widthWithEdgePx": edgeCols.count, "heightWithEdgePx": edgeRows.count,
    "color": String(format: "#%02x%02x%02x", color.0, color.1, color.2),
  ]
}

func frames(_ name: String, _ i: Int = 0, then: @escaping () -> Void) {
  if i == 12 { then(); return }
  shoot("\(out)/size-\(name)-\(String(format: "%02d", i)).png")
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { frames(name, i + 1, then: then) }
}

func clear() { win.contentView!.subviews.forEach { $0.removeFromSuperview() } }

/// The system's own caret view, where macOS draws it as one (macOS 14 and later).
func indicator(in v: NSView) -> NSRect? {
  for s in v.subviews {
    if String(describing: type(of: s)).contains("InsertionIndicator") { return s.frame }
    if let r = indicator(in: s) { return r }
  }
  return nil
}

func native(_ size: CGFloat, then: @escaping () -> Void) {
  clear()
  let font = NSFont.systemFont(ofSize: size)
  let field = NSTextField(string: "121232")
  field.font = font
  field.frame = NSRect(x: 40, y: 30, width: 320, height: max(44, size * 1.8))
  win.contentView!.addSubview(field)
  win.makeFirstResponder(field)
  field.currentEditor()?.selectedRange = NSRange(location: 6, length: 0)
  DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
    let name = "native-\(Int(size))"
    let ind = field.currentEditor().flatMap { indicator(in: $0) }
    frames(name) {
      var r = analyse(name)
      r["case"] = "Mac text box, system font \(Int(size)) pt"
      r["fontSizePt"] = size
      r["capHeightPt"] = (font.capHeight * 100).rounded() / 100
      r["ascenderPt"] = (font.ascender * 100).rounded() / 100
      r["descenderPt"] = (font.descender * 100).rounded() / 100
      if let ind { r["systemCaretViewPt"] = ["w": ind.width, "h": ind.height] }
      results.append(r)
      then()
    }
  }
}

var web: WKWebView?
final class Loaded: NSObject, WKNavigationDelegate {
  var done: (() -> Void)?
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { done?(); done = nil }
}
let loaded = Loaded()

func safari(_ css: String, _ label: String, then: @escaping () -> Void) {
  clear()
  let v = WKWebView(frame: win.contentView!.bounds)
  v.navigationDelegate = loaded
  win.contentView!.addSubview(v)
  web = v
  let html = """
  <html><body style="margin:0;background:#fff;font-family:-apple-system,system-ui,sans-serif">
  <input id="a" value="121232" style="\(css);margin:30px 40px;border:1px solid #ccc;background:#fff;color:#000;outline:none;width:300px">
  </body></html>
  """
  loaded.done = {
    win.makeFirstResponder(v)
    v.evaluateJavaScript("const a=document.getElementById('a');a.focus();a.setSelectionRange(6,6);JSON.stringify({font:getComputedStyle(a).font,h:a.getBoundingClientRect().height})") { res, _ in
      DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
        let name = "safari-\(results.count)"
        frames(name) {
          var r = analyse(name)
          r["case"] = "Safari engine (WebKit) input, \(label)"
          r["input"] = res as? String ?? "?"
          results.append(r)
          then()
        }
      }
    }
  }
  v.loadHTMLString(html, baseURL: nil)
}

DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
  native(13) { native(20) { native(28) {
    safari("font-size:20px;line-height:normal;height:48px;padding:0 8px", "20px text, 48px tall box (our code box size)") {
      safari("font-size:20px;line-height:28px;height:48px;padding:0 8px", "20px text, line height 28px, 48px tall box") {
        safari("font-size:13px;line-height:normal;height:28px;padding:0 8px", "13px text") {
          let info: [String: Any] = [
            "os": ProcessInfo.processInfo.operatingSystemVersionString,
            "screenScale": win.backingScaleFactor,
            "note": "Pixels are screen pixels; divide by screenScale for points (CSS px).",
            "cases": results,
          ]
          if let data = try? JSONSerialization.data(withJSONObject: info, options: [.prettyPrinted, .sortedKeys]) {
            try? data.write(to: URL(fileURLWithPath: "\(out)/caret-size.json"))
          }
          app.terminate(nil)
        }
      }
    }
  } } }
}
app.run()
