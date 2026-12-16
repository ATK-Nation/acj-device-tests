// Records how real macOS apps move small controls, frame by frame (Andy, 2026-12-15:
// "look at like how they animate some things like the hovers or like how things bounce").
// Started by motion.mjs (mac-measure.yml, part=motion). Read docs/mac-motion.md.
//
// Each clip: record one part of the screen with ScreenCaptureKit, do 2 things with the
// mouse or keyboard at known times, and save every changed frame with the time macOS
// showed it. The numbers come out of the pictures afterwards (motion-from-pictures.py).
// The pointer is left out of the pictures. The first clips film this app's own square,
// moved for a KNOWN time, so the error of the whole method is measured too.
import AppKit
import ApplicationServices
import ImageIO
import ScreenCaptureKit
import SwiftUI
import UniformTypeIdentifiers

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let only = CommandLine.arguments.count > 2 ? Set(CommandLine.arguments[2].split(separator: ",").map(String.init)) : []
// The short runs film each thing 3 times: there are many of them.
let REPS = only.isEmpty ? 5 : 3
var notes: [String] = []
func note(_ s: String) { print(s); fflush(stdout); notes.append(s) }

// ---- time: one clock for events and frames (mach time, in seconds)
var tb = mach_timebase_info_data_t()
mach_timebase_info(&tb)
func secs(_ t: UInt64) -> Double { Double(t) * Double(tb.numer) / Double(tb.denom) / 1e9 }
func now() -> Double { secs(mach_absolute_time()) }
func wait(_ s: Double) { if s > 0 { Thread.sleep(forTimeInterval: s) } }
func wait(until t: Double) {
  wait(t - now() - 0.002)
  while now() < t {}
}

// ---- mouse and keys
func mouse(_ type: CGEventType, _ p: CGPoint, _ clicks: Int64 = 0) {
  let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: .left)
  if clicks > 0 { e?.setIntegerValueField(.mouseEventClickState, value: clicks) }
  e?.post(tap: .cghidEventTap)
}
func move(_ p: CGPoint) { mouse(.mouseMoved, p) }
func down(_ p: CGPoint) { mouse(.leftMouseDown, p, 1) }
func up(_ p: CGPoint) { mouse(.leftMouseUp, p, 1) }
func click(_ p: CGPoint) { move(p); wait(0.15); down(p); wait(0.05); up(p) }
func key(_ code: CGKeyCode, _ flags: CGEventFlags = []) {
  for d in [true, false] {
    let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: d)
    e?.flags = flags
    e?.post(tap: .cghidEventTap)
  }
}
let ESC: CGKeyCode = 53

// ---- Accessibility: where each control is
struct Found { let el: AXUIElement; let role: String; let sub: String; let label: String; let frame: CGRect
  var mid: CGPoint { CGPoint(x: frame.midX, y: frame.midY) } }
func attr(_ e: AXUIElement, _ n: String) -> CFTypeRef? {
  var v: CFTypeRef?
  return AXUIElementCopyAttributeValue(e, n as CFString, &v) == .success ? v : nil
}
func frame(_ e: AXUIElement) -> CGRect {
  var p = CGPoint.zero, s = CGSize.zero
  if let v = attr(e, kAXPositionAttribute) { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
  if let v = attr(e, kAXSizeAttribute) { AXValueGetValue(v as! AXValue, .cgSize, &s) }
  return CGRect(origin: p, size: s)
}
func describe(_ e: AXUIElement) -> Found {
  var words: [String] = []
  for n in [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute, kAXIdentifierAttribute] {
    if let s = attr(e, n) as? String, !s.isEmpty, s.count < 120 { words.append(s) }
  }
  if let t = attr(e, kAXTitleUIElementAttribute), CFGetTypeID(t) == AXUIElementGetTypeID(),
    let s = attr(t as! AXUIElement, kAXValueAttribute) as? String { words.append(s) }
  return Found(el: e, role: attr(e, kAXRoleAttribute) as? String ?? "", sub: attr(e, kAXSubroleAttribute) as? String ?? "",
    label: words.joined(separator: " | "), frame: frame(e))
}
func tree(_ root: AXUIElement, _ limit: Int = 900) -> [Found] {
  var all: [Found] = []
  func walk(_ e: AXUIElement, _ d: Int) {
    if all.count >= limit || d > 30 { return }
    all.append(describe(e))
    for k in attr(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] { walk(k, d + 1) }
  }
  walk(root, 0)
  return all
}
func dump(_ name: String, _ t: [Found]) {
  let s = t.map { "\($0.role)/\($0.sub) [\($0.label)] \(Int($0.frame.minX)),\(Int($0.frame.minY)) \(Int($0.frame.width))x\(Int($0.frame.height))" }.joined(separator: "\n")
  try? s.write(toFile: "\(out)/tree-\(name).txt", atomically: true, encoding: .utf8)
}
func find(_ t: [Found], _ roles: [String], _ label: String = "") -> Found? {
  t.first { roles.contains($0.role) && $0.frame.width > 0 && (label.isEmpty || $0.label.localizedCaseInsensitiveContains(label)) }
}
func open(_ args: [String]) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
  p.arguments = args
  try? p.run()
  p.waitUntilExit()
}
func photo(_ name: String) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
  p.arguments = ["-x", "\(out)/still-\(name).png"]
  try? p.run()
  p.waitUntilExit()
}
func appElement(_ bundle: String) -> AXUIElement? {
  guard let a = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first else { return nil }
  a.activate(options: [])
  return AXUIElementCreateApplication(a.processIdentifier)
}
func window(_ app: AXUIElement) -> AXUIElement? { (attr(app, kAXWindowsAttribute) as? [AXUIElement])?.first }
func place(_ w: AXUIElement, _ r: CGRect) {
  var p = r.origin, s = r.size
  AXUIElementSetAttributeValue(w, kAXPositionAttribute as CFString, AXValueCreate(.cgPoint, &p)!)
  AXUIElementSetAttributeValue(w, kAXSizeAttribute as CFString, AXValueCreate(.cgSize, &s)!)
  wait(0.8)
}

// ---- recording
final class Recorder: NSObject, SCStreamOutput, SCStreamDelegate {
  var frames: [(t: Double, w: Int, h: Int, data: Data)] = []
  var delivered = 0
  let lock = NSLock()
  func stream(_ s: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of type: SCStreamOutputType) {
    guard type == .screen,
      let a = (CMSampleBufferGetSampleAttachmentsArray(b, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
      let px = CMSampleBufferGetImageBuffer(b) else { return }
    let t = (a[.displayTime] as? UInt64).map(secs) ?? now()
    CVPixelBufferLockBaseAddress(px, .readOnly)
    let w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px), bpr = CVPixelBufferGetBytesPerRow(px)
    var d = Data(capacity: w * h * 4)
    let base = CVPixelBufferGetBaseAddress(px)!
    for y in 0..<h { d.append(Data(bytes: base + y * bpr, count: w * 4)) }
    CVPixelBufferUnlockBaseAddress(px, .readOnly)
    lock.lock(); frames.append((t, w, h, d)); delivered += 1; lock.unlock()
  }
  func stream(_ s: SCStream, didStopWithError e: Error) { note("the recording stopped: \(e)") }
}
let display: SCDisplay? = {
  let sem = DispatchSemaphore(value: 0)
  var d: SCDisplay?
  SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { c, e in
    d = c?.displays.first
    if let e { note("ScreenCaptureKit said no: \(e)") }
    sem.signal()
  }
  if sem.wait(timeout: .now() + 20) == .timedOut { note("ScreenCaptureKit gave no answer in 20 s") }
  return d
}()
func save(_ f: (t: Double, w: Int, h: Int, data: Data), _ path: String) {
  let info = CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
  guard let p = CGDataProvider(data: f.data as CFData),
    let img = CGImage(width: f.w, height: f.h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: f.w * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info, provider: p, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
    let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil) else { return }
  CGImageDestinationAddImage(dst, img, nil)
  CGImageDestinationFinalize(dst)
}
var index: [[String: Any]] = []
typealias Step = (at: Double, name: String, act: () -> Void)

func clip(_ name: String, _ rep: Int, _ area: CGRect, length: Double = 2.6, _ steps: [Step]) {
  guard let display else { return }
  let screen = CGRect(x: 0, y: 0, width: display.width, height: display.height)
  let r = area.integral.intersection(screen)
  if r.isEmpty { note("\(name): its place is off the screen"); return }
  let scale = CGDisplayPixelsWide(display.displayID) / display.width
  let c = SCStreamConfiguration()
  c.sourceRect = r
  c.width = Int(r.width) * max(1, scale)
  c.height = Int(r.height) * max(1, scale)
  c.minimumFrameInterval = CMTime(value: 1, timescale: 120)
  c.pixelFormat = kCVPixelFormatType_32BGRA
  c.showsCursor = false
  c.queueDepth = 8
  let rec = Recorder()
  let s = SCStream(filter: SCContentFilter(display: display, excludingWindows: []), configuration: c, delegate: rec)
  let sem = DispatchSemaphore(value: 0)
  do { try s.addStreamOutput(rec, type: .screen, sampleHandlerQueue: DispatchQueue(label: "frames", qos: .userInteractive)) } catch { note("\(name): \(error)"); return }
  var bad: Error?
  s.startCapture { e in bad = e; sem.signal() }
  _ = sem.wait(timeout: .now() + 10)
  if let bad { note("\(name): the recording did not start: \(bad)"); return }
  // A still screen sends only its first picture, so wait for that one: it is "before".
  for _ in 0..<40 {
    rec.lock.lock(); let n = rec.frames.count; rec.lock.unlock()
    if n > 0 { break }
    wait(0.05)
  }
  wait(0.4)
  let t0 = now()
  var log: [[String: Any]] = []
  for st in steps {
    wait(until: t0 + st.at)
    log.append(["name": st.name, "t": now() - t0])
    st.act()
  }
  wait(until: t0 + length)
  s.stopCapture { _ in sem.signal() }
  _ = sem.wait(timeout: .now() + 10)
  let dir = "\(out)/clips/\(name)-\(rep)"
  try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
  rec.lock.lock()
  let frames = rec.frames
  rec.lock.unlock()
  var list: [[String: Any]] = []
  var last = Data(), lastFile = ""
  for (i, f) in frames.enumerated() {
    if f.data != last {
      lastFile = String(format: "%03d.png", i)
      save(f, "\(dir)/\(lastFile)")
      last = f.data
    }
    list.append(["t": f.t - t0, "file": lastFile])
  }
  index.append(["name": name, "rep": rep, "area": [r.minX, r.minY, r.width, r.height], "scale": scale, "events": log, "frames": list])
  note("\(name) \(rep): \(frames.count) frames")
}
func around(_ r: CGRect, _ dx: CGFloat, _ dy: CGFloat) -> CGRect { r.insetBy(dx: -dx, dy: -dy) }
func wanted(_ s: String) -> Bool { only.isEmpty || only.contains(s) }
func scene(_ name: String, _ body: () -> Void) { if wanted(name) { body() } }

/// Pointer comes on, stays 0.9 s, goes to `away`.
func hover(_ name: String, _ f: CGRect, away: CGPoint, pad: CGFloat = 8) {
  for i in 1...REPS {
    move(away); wait(0.8)
    let p = CGPoint(x: f.midX, y: f.midY)
    clip(name, i, around(f, pad, pad), [(0.3, "in", { move(p) }), (1.2, "out", { move(away) })])
  }
}
/// Button held down 0.9 s, then let go.
func press(_ name: String, _ f: CGRect, away: CGPoint, pad: CGFloat = 14, after: () -> Void = {}) {
  for i in 1...REPS {
    let p = CGPoint(x: f.midX, y: f.midY)
    move(p); wait(1.0)
    clip(name, i, around(f, pad, pad), [(0.3, "down", { down(p) }), (1.2, "up", { up(p) })])
    after()
    move(away); wait(0.6)
  }
}
/// A quick click on `a`, then on `b` 1.3 s later.
func pair(_ name: String, _ area: CGRect, _ a: CGPoint, _ b: CGPoint, names: (String, String)) {
  for i in 1...REPS {
    move(a); wait(0.9)
    clip(name, i, area, length: 3.0, [
      (0.3, names.0, { down(a) }), (0.36, "\(names.0)-let-go", { up(a) }),
      (1.5, "move", { move(b) }), (1.7, names.1, { down(b) }), (1.76, "\(names.1)-let-go", { up(b) }),
    ])
    wait(0.5)
  }
}
/// Click to open, then `close` 1.3 s later.
func openClose(_ name: String, _ area: CGRect, _ at: CGPoint, close: @escaping () -> Void) {
  for i in 1...REPS {
    move(at); wait(0.9)
    clip(name, i, area, length: 3.0, [(0.3, "open", { down(at) }), (0.36, "open-let-go", { up(at) }), (1.7, "close", close)])
    wait(0.8)
  }
}

// ---- the known square, to measure the method's own error
var square: CALayer!
var squareWin: NSWindow!
func makeSquare() {
  DispatchQueue.main.sync {
    squareWin = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 400, height: 80), styleMask: [.borderless], backing: .buffered, defer: false)
    squareWin.level = .floating
    squareWin.backgroundColor = .white
    squareWin.contentView!.wantsLayer = true
    square = CALayer()
    square.backgroundColor = NSColor.black.cgColor
    square.frame = CGRect(x: 20, y: 20, width: 40, height: 40)
    squareWin.contentView!.layer!.addSublayer(square)
    squareWin.orderFrontRegardless()
  }
  wait(1)
}
func slide(to x: CGFloat, _ dur: Double, _ curve: CAMediaTimingFunctionName) {
  DispatchQueue.main.async {
    let a = CABasicAnimation(keyPath: "position.x")
    a.fromValue = square.position.x
    a.toValue = x
    a.duration = dur
    a.timingFunction = CAMediaTimingFunction(name: curve)
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    square.position.x = x
    square.add(a, forKey: "x")
    CATransaction.commit()
  }
}


// ---- glass buttons and a search box in our own window, from small to big (part=ring)
struct LabRow: View {
  let blue = Color(.sRGB, red: 0, green: 0.35, blue: 1)
  let sizes: [(CGFloat, CGFloat)] = [(24, 24), (28, 28), (36, 36), (44, 44), (90, 28), (110, 36), (130, 44)]
  var body: some View {
    ZStack(alignment: .topLeading) {
      Color(.sRGB, white: 0.82)
      ForEach(0..<2) { r in
        ForEach(sizes.indices, id: \.self) { i in
          let (w, h) = sizes[i]
          Rectangle().fill(.white).frame(width: 8, height: 8).frame(width: w, height: h)
            .glassEffect(r == 0 ? .regular.tint(blue).interactive() : .regular.interactive(), in: .capsule)
            .position(x: LAB_X[i], y: r == 0 ? 60 : 150)
        }
      }
      Button {} label: { Text("Post a Job") }.buttonStyle(.glassProminent).controlSize(.extraLarge).position(x: 120, y: 240)
      Button {} label: { Text("Post a Job") }.buttonStyle(.glass).controlSize(.extraLarge).position(x: 300, y: 240)
    }.frame(width: 860, height: 300)
  }
}
let LAB_X: [CGFloat] = [50, 120, 200, 290, 400, 540, 720]
var labWin: NSWindow!
func lab(_ look: NSAppearance.Name) {
  DispatchQueue.main.sync {
    labWin = NSWindow(contentRect: NSRect(x: 60, y: 300, width: 860, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
    labWin.appearance = NSAppearance(named: look)
    labWin.level = .floating
    labWin.contentView = NSHostingView(rootView: LabRow())
    labWin.orderFrontRegardless()
  }
  wait(2)
}

/// GitHub's Mac ships with Reduce Motion and Reduce Transparency ON, which swaps Apple's
/// real movements for plain jumps (2026-12-15 run). Switch both off, as on a new Mac.
func realMotion() {
  let ws = NSWorkspace.shared
  func isOn(_ what: String) -> Bool { what == "Motion" ? ws.accessibilityDisplayShouldReduceMotion : ws.accessibilityDisplayShouldReduceTransparency }
  for (key, what) in [("reduceMotion", "Motion"), ("reduceTransparency", "Transparency")] where isOn(what) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/defaults")
    p.arguments = ["write", "com.apple.universalaccess", key, "-bool", "false"]
    try? p.run()
    p.waitUntilExit()
    wait(2)
    note("Reduce \(what) off by command: exit \(p.terminationStatus), still on: \(isOn(what))")
    if !isOn(what) { continue }
    // The way a person does it: System Settings > Accessibility > Motion or Display.
    open(["x-apple.systempreferences:com.apple.Accessibility-Settings.extension"])
    wait(6)
    guard let app = appElement("com.apple.systempreferences"), let w = window(app) else { note("settings: no window"); continue }
    place(w, CGRect(x: 40, y: 40, width: 760, height: 660))
    var t = tree(app)
    // It reopens on the page it showed last, so go back to the list first.
    let page = what == "Motion" ? "Motion" : "Display"
    if t.contains(where: { $0.role == "AXCheckBox" && $0.label.hasPrefix("AX_") }) { click(CGPoint(x: 298, y: 66)); wait(2); t = tree(app) }
    dump("accessibility-list-\(what)", t)
    if let b = t.first(where: { $0.frame.minX > 250 && $0.frame.height > 10 && $0.label.contains(page) && ["AXButton", "AXStaticText", "AXLink"].contains($0.role) }) {
      click(b.mid)
      wait(3)
      let t2 = tree(app)
      dump("accessibility-\(what)", t2)
      if let s = t2.first(where: { $0.role == "AXCheckBox" && $0.label.localizedCaseInsensitiveContains("reduce \(what)") }) {
        // Until macOS itself says it is off: after the command above the switch can
        // already look off while every app still has it on, so one click is not enough.
        AXUIElementPerformAction(s.el, "AXScrollToVisible" as CFString)
        wait(1)
        for _ in 0..<4 where isOn(what) { click(describe(s.el).mid); wait(2.5); note("clicked Reduce \(what): value \(attr(s.el, kAXValueAttribute).map { "\($0)" } ?? "?"), still on: \(isOn(what))") }
      } else { note("Reduce \(what): its switch was not found") }
      photo("accessibility-\(what)")
    }
    note("Reduce \(what) after System Settings: still on: \(isOn(what))")
  }
  NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.systempreferences").forEach { $0.terminate() }
  wait(2)
}

func everything() {
  let ws = NSWorkspace.shared
  note("macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")
  note("Reduce Motion: \(ws.accessibilityDisplayShouldReduceMotion), Reduce Transparency: \(ws.accessibilityDisplayShouldReduceTransparency)")
  realMotion()
  note("Now Reduce Motion: \(ws.accessibilityDisplayShouldReduceMotion), Reduce Transparency: \(ws.accessibilityDisplayShouldReduceTransparency)")
  if ws.accessibilityDisplayShouldReduceMotion { note("stopped: Reduce Motion could not be switched off, so nothing here would be Apple's real movement"); return }
  note("Accessibility allowed: \(AXIsProcessTrusted())")
  let mtl = MTLCreateSystemDefaultDevice()
  note("GPU: \(mtl?.name ?? "none"), processors: \(ProcessInfo.processInfo.activeProcessorCount)")
  guard let display else { note("no recording is possible"); return }
  if let m = CGDisplayCopyDisplayMode(display.displayID) { note("screen \(m.width) x \(m.height) points, \(m.pixelWidth) x \(m.pixelHeight) pixels, \(m.refreshRate) Hz") }

  scene("known") {
    makeSquare()
    let area = CGRect(x: 200, y: CGFloat(display.height) - 380, width: 400, height: 80)
    for (name, dur, curve) in [("known-linear-500", 0.5, CAMediaTimingFunctionName.linear), ("known-ease-200", 0.2, .easeInEaseOut)] {
      for i in 1...REPS {
        clip(name, i, area, [(0.3, "go", { slide(to: 340, dur, curve) }), (1.4, "back", { slide(to: 40, dur, curve) })])
        wait(0.3)
      }
    }
    DispatchQueue.main.sync { squareWin.orderOut(nil) }
  }


  // The ring round a search box: how it grows in, where it sits, how it leaves.
  scene("ring") {
    for look in ["light", "dark"] {
      let p = Process()
      p.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
      p.arguments = ["-e", "tell application \"System Events\" to tell appearance preferences to set dark mode to \(look == "dark")"]
      try? p.run(); p.waitUntilExit(); wait(3)
      func film(_ name: String, _ field: CGRect, _ close: @escaping () -> Void, wide: CGFloat = 24) {
        let at = CGPoint(x: field.midX, y: field.midY)
        for i in 1...REPS {
          move(at); wait(0.9)
          clip("\(name)-\(look)", i, around(field, wide, 22), length: 3.2, [(0.3, "open", { down(at) }), (0.36, "open-let-go", { up(at) }), (1.9, "close", close)])
          wait(1)
        }
        click(at); wait(1.2); photo("ring-\(name)-\(look)"); close(); wait(0.8)
      }
      open(["x-apple.systempreferences:com.apple.Desktop-Settings.extension"]); wait(8)
      if let app = appElement("com.apple.systempreferences"), let w = window(app) {
        place(w, CGRect(x: 40, y: 40, width: 760, height: 660))
        let t = tree(app); dump("ring-settings-\(look)", t)
        if let f = t.first(where: { $0.sub == "AXSearchField" && $0.frame.width > 100 }) {
          film("settings-search", f.frame, { click(CGPoint(x: 560, y: 64)) })
        } else { note("ring: System Settings has no search box") }
      }
      NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.systempreferences").forEach { $0.terminate() }
      open(["-a", "Finder", NSHomeDirectory()]); wait(4)
      if let app = appElement("com.apple.finder"), let w = window(app) {
        place(w, CGRect(x: 20, y: 60, width: 980, height: 560))
        let t = tree(app); dump("ring-finder-\(look)", t)
        if let f = t.first(where: { $0.sub == "AXSearchField" }) {
          film("finder-search", CGRect(x: f.frame.maxX - 250, y: f.frame.minY, width: 250, height: f.frame.height), { key(ESC); wait(0.1); key(ESC) })
        } else { note("ring: Finder has no search box") }
      }
      open(["-a", "Safari", "about:blank"]); wait(8)
      if let app = appElement("com.apple.Safari"), let w = window(app) {
        place(w, CGRect(x: 20, y: 60, width: 980, height: 560))
        let t = tree(app); dump("ring-safari-\(look)", t)
        if let f = t.first(where: { $0.role == "AXTextField" && $0.frame.width > 150 }) {
          film("safari-address", f.frame, { click(CGPoint(x: 500, y: 420)) }, wide: 90)
        } else { note("ring: Safari has no address box") }
      }
      NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.Safari").forEach { $0.terminate() }
    }
  }

  scene("lab") {
    for look in [NSAppearance.Name.aqua, .darkAqua] {
      let tag = look == .aqua ? "light" : "dark"
      lab(look)
      photo("lab-\(tag)")
      let top = CGFloat(display.height) - 600
      let away = CGPoint(x: 60 + 430, y: top + 285)
      for (r, kind) in ["tint", "clear"].enumerated() {
        for (i, name) in ["24", "28", "36", "44", "90x28", "110x36", "130x44"].enumerated() {
          let c = CGPoint(x: 60 + LAB_X[i], y: top + (r == 0 ? 60 : 150))
          let w = [24, 28, 36, 44, 90, 110, 130][i] as CGFloat, h = [24, 28, 36, 44, 28, 36, 44][i] as CGFloat
          press("lab-\(kind)-\(name)-\(tag)", CGRect(x: c.x - w / 2, y: c.y - h / 2, width: w, height: h), away: away, pad: 18)
        }
      }
      for (i, name) in ["prominent", "glass"].enumerated() {
        press("lab-button-\(name)-\(tag)", CGRect(x: 60 + (i == 0 ? 120 : 300) - 60, y: top + 240 - 20, width: 120, height: 40), away: away, pad: 16)
      }
      DispatchQueue.main.sync { labWin.orderOut(nil) }
    }
  }

  scene("finder") {
    open(["-a", "Finder", NSHomeDirectory()])
    wait(4)
    guard let app = appElement("com.apple.finder"), let w = window(app) else { note("finder: no window"); return }
    place(w, CGRect(x: 40, y: 60, width: 940, height: 620))
    let t = tree(app)
    dump("finder", t)
    photo("finder")
    let away = CGPoint(x: 620, y: 600)
    if let b = find(t, ["AXMenuButton"], "Action") ?? find(t, ["AXMenuButton"]) { hover("finder-toolbar-hover", b.frame, away: away) } else { note("finder: no toolbar button found") }
    if let row = find(t, ["AXCell"], "Documents") ?? find(t, ["AXCell"], "Desktop") { hover("finder-sidebar-hover", row.frame, away: away) } else { note("finder: no sidebar row found") }
    let views = t.filter { $0.role == "AXRadioButton" && $0.frame.minY < 130 }
    if views.count >= 2 {
      let all = views.reduce(views[0].frame) { $0.union($1.frame) }
      hover("finder-segment-hover", views[1].frame, away: away)
      click(views[0].mid); wait(0.8)
      pair("finder-view-picker", around(all, 10, 10), views[1].mid, views[0].mid, names: ("right", "left"))
    } else { note("finder: no view picker found (\(views.count) parts)") }
    // Sidebar section: the arrow shows only while the pointer is over the title.
    if let head = find(t, ["AXStaticText"], "Favorites") {
      let side = CGRect(x: head.frame.minX - 12, y: head.frame.minY - 12, width: 180, height: 330)
      hover("finder-section-title-hover", CGRect(x: head.frame.minX, y: head.frame.minY, width: 140, height: head.frame.height), away: away)
      move(head.mid); wait(1)
      let t2 = tree(app)
      dump("finder-section", t2)
      photo("finder-section-hover")
      let tri = t2.first { $0.role == "AXDisclosureTriangle" || ($0.role == "AXButton" && abs($0.frame.midY - head.mid.y) < 10 && $0.frame.minX > 50 && $0.frame.minX < 240) }
      let p = tri?.mid ?? CGPoint(x: head.frame.minX + 124, y: head.mid.y)
      note("finder: section arrow \(tri.map { "\($0.frame)" } ?? "not listed, so clicking at \(p)")")
      pair("finder-section-fold", side, p, p, names: ("fold", "unfold"))
    } else { note("finder: no Favorites title found") }
    // Menu bar menu.
    if let file = find(t, ["AXMenuBarItem"], "File") {
      let area = CGRect(x: file.frame.minX - 30, y: 0, width: 330, height: 560)
      openClose("menu-bar-menu", area, file.mid, close: { key(ESC) })
      click(file.mid); wait(1)
      photo("menu")
      let items = tree(app, 1500).filter { $0.role == "AXMenuItem" && $0.frame.height > 10 && $0.frame.minX > file.frame.minX - 40 && $0.frame.minY > 25 && $0.frame.minY < 120 }
      if items.count >= 2 {
        let a = items[0], b = items[1]
        for i in 1...REPS {
          move(a.mid); wait(0.6)
          clip("menu-item-hover", i, around(a.frame.union(b.frame), 4, 4), [(0.3, "in", { move(b.mid) }), (1.2, "out", { move(a.mid) })])
        }
      } else { note("menu: its items were not listed (\(items.count))") }
      key(ESC); wait(0.5); key(ESC)
    } else { note("finder: no File menu found") }
  }

  scene("calendar") {
    open(["-a", "Calendar"])
    wait(9)
    guard let app = appElement("com.apple.iCal"), let w = window(app) else { note("calendar: no window"); return }
    place(w, CGRect(x: 40, y: 60, width: 940, height: 640))
    let t = tree(app)
    dump("calendar", t)
    photo("calendar")
    let away = CGPoint(x: 560, y: 400)
    if let b = find(t, ["AXButton"], "Add Event") ?? find(t, ["AXButton"], "New Event") {
      hover("calendar-add-hover", b.frame, away: away)
      openClose("popover", CGRect(x: b.mid.x - 180, y: b.frame.minY, width: 400, height: 280), b.mid, close: { key(ESC) })
      photo("calendar-after-popover")
    } else { note("calendar: no Add Event button found") }
    let today = find(t, ["AXButton"], "Today")?.frame ?? CGRect(x: 872, y: 128, width: 66, height: 26)
    if find(t, ["AXButton"], "Today") == nil { note("calendar: Today is not listed, so its place in the picture is used") }
    hover("calendar-today-hover", today, away: away)
    press("calendar-today-press", today, away: away)
    let tabs = t.filter { $0.role == "AXRadioButton" && $0.frame.minX > 300 && $0.frame.minY < 130 }
    if tabs.count >= 3 {
      let all = tabs.reduce(tabs[0].frame) { $0.union($1.frame) }
      click(tabs[1].mid); wait(1.5)
      pair("calendar-day-week", around(all, 12, 12), tabs[0].mid, tabs[1].mid, names: ("left", "right"))
      click(tabs[2].mid); wait(1)
    } else { note("calendar: no Day/Week/Month control found") }
  }

  scene("safari") {
    open(["-a", "Safari", "about:blank"])
    wait(8)
    guard let app = appElement("com.apple.Safari"), let w = window(app) else { note("safari: no window"); return }
    place(w, CGRect(x: 40, y: 60, width: 940, height: 620))
    let t = tree(app)
    dump("safari", t)
    photo("safari")
    let away = CGPoint(x: 560, y: 450)
    if let b = find(t, ["AXButton"], "sidebar") {
      hover("safari-toolbar-hover", b.frame, away: away)
      press("safari-toolbar-press", b.frame, away: away, after: { wait(0.8); key(37, [.maskCommand, .maskShift]); wait(1.2) })
    } else { note("safari: no sidebar button found") }
  }

  scene("settings") {
    open(["x-apple.systempreferences:com.apple.Desktop-Settings.extension"])
    wait(8)
    guard let app = appElement("com.apple.systempreferences"), let w = window(app) else { note("settings: no window"); return }
    place(w, CGRect(x: 40, y: 40, width: 760, height: 660))
    var t = tree(app)
    dump("settings", t)
    photo("settings")
    let away = CGPoint(x: 900, y: 400)
    func bring(_ f: Found) -> Found {
      AXUIElementPerformAction(f.el, "AXScrollToVisible" as CFString)
      wait(1)
      // Some rows ignore that, so turn the wheel until the row is inside the window.
      for _ in 0..<60 {
        let y = frame(f.el).midY
        if y > 160 && y < 560 { break }
        move(CGPoint(x: 520, y: 400))
        CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: y > 360 ? -60 : 60, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
        wait(0.08)
      }
      wait(1)
      return describe(f.el)
    }
    let isSwitch: (Found) -> Bool = { ($0.role == "AXCheckBox" && $0.sub == "AXSwitch") || $0.role == "AXSwitch" }
    let switches = t.filter(isSwitch)
    note("settings: \(switches.count) switches: \(switches.map { $0.label }.joined(separator: " / "))")
    if let s0 = switches.first(where: { $0.label.contains("Minimize windows into") || $0.label.localizedCaseInsensitiveContains("indicators") }) ?? switches.last {
      let s = bring(s0)
      photo("settings-switch")
      note("settings: switch at \(s.frame)")
      pair("switch", around(s.frame, 12, 12), s.mid, s.mid, names: ("first", "second"))
      press("switch-press", s.frame, away: away)
    }
    if let p0 = t.first(where: { $0.role == "AXPopUpButton" }) {
      let p = bring(p0)
      openClose("pop-up-menu", CGRect(x: p.frame.minX - 60, y: p.frame.minY - 160, width: p.frame.width + 100, height: 340), p.mid, close: { key(ESC) })
      hover("pop-up-button-hover", p.frame, away: away)
    } else { note("settings: no pop-up button found") }
    t = tree(app)
    if let h0 = find(t, ["AXButton"], "Hot Corners") {
      let h = bring(h0)
      photo("settings-hot-corners")
      note("settings: Hot Corners button at \(h.frame)")
      hover("push-button-hover", h.frame, away: away)
      click(h.mid); wait(2)
      let t3 = tree(app)
      dump("sheet", t3)
      photo("sheet")
      if let done = t3.first(where: { $0.role == "AXButton" && ($0.label.contains("Done") || $0.label.contains("OK")) }) {
        let dp = done.mid
        let sheet = t3.first { $0.role == "AXSheet" }?.frame ?? CGRect(x: 100, y: 60, width: 640, height: 600)
        note("settings: sheet at \(sheet)")
        // Press Done, and slide off before letting go, so the sheet stays.
        for i in 1...REPS {
          move(dp); wait(1)
          clip("push-button-press", i, around(done.frame, 14, 14), [(0.3, "down", { down(dp) }), (1.2, "slide-off", { mouse(.leftMouseDragged, away) })])
          up(away); wait(0.5)
        }
        click(dp); wait(1.5)
        for i in 1...REPS {
          move(h.mid); wait(0.9)
          clip("sheet", i, around(sheet, 50, 50), length: 4.2, [
            (0.3, "open", { down(h.mid) }), (0.36, "open-let-go", { up(h.mid) }),
            (2.2, "move", { move(dp) }), (2.6, "close", { down(dp) }), (2.66, "close-let-go", { up(dp) }),
          ])
          wait(1.5)
        }
      } else { note("settings: the sheet's Done button was not found") }
    } else { note("settings: no Hot Corners button found") }
  }
}

func finish() {
  let d = try? JSONSerialization.data(withJSONObject: ["notes": notes, "clips": index], options: [.sortedKeys])
  try? d?.write(to: URL(fileURLWithPath: "\(out)/motion.json"))
  exit(0)
}
let nsapp = NSApplication.shared
nsapp.setActivationPolicy(.accessory)
Thread.detachNewThread {
  everything()
  finish()
}
nsapp.run()
