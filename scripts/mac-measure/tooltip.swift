// Measures the Mac's own tooltip (Apple calls it a help tag) on a real Mac: its size,
// its show delay, its font, and pictures of it in light and dark. Andy, 2026-12-04:
// "redesign the hovertip to match" the Mac. Started by tooltip.mjs (mac-measure.yml,
// part=tooltip). Every number comes from macOS itself, in points.
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let app = NSApplication.shared
app.setActivationPolicy(.regular)

let win = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 520, height: 200), styleMask: [.titled], backing: .buffered, defer: false)
win.title = "Tooltip measure"
let short = NSButton(title: "Copy", target: nil, action: nil)
short.frame = NSRect(x: 40, y: 120, width: 120, height: 32)
short.toolTip = "Copy message"
let long = NSButton(title: "Wrap", target: nil, action: nil)
long.frame = NSRect(x: 300, y: 120, width: 120, height: 32)
long.toolTip = "Builders who finish their profile show up first in search, so add your skills and a picture"
win.contentView!.addSubview(short)
win.contentView!.addSubview(long)
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)

var results: [[String: Any]] = []
let me = ProcessInfo.processInfo.processIdentifier

func myWindows() -> [[String: Any]] {
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  return list.filter { ($0[kCGWindowOwnerPID as String] as? Int32) == me && ($0[kCGWindowNumber as String] as? Int) != win.windowNumber }
}

func move(to p: NSPoint) {
  // Screen points with the origin at the top left, as CGEvent wants.
  let h = NSScreen.screens[0].frame.height
  let cg = CGPoint(x: p.x, y: h - p.y)
  CGWarpMouseCursorPosition(cg)
  CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: cg, mouseButton: .left)?.post(tap: .cghidEventTap)
}

func center(_ v: NSView) -> NSPoint {
  let r = win.convertToScreen(v.convert(v.bounds, to: nil))
  return NSPoint(x: r.midX, y: r.midY)
}

func shoot(_ id: Int, _ name: String, shadow: Bool) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
  p.arguments = ["-x"] + (shadow ? [] : ["-o"]) + ["-l", String(id), "\(out)/tooltip-\(name).png"]
  try? p.run(); p.waitUntilExit()
}

func measure(_ v: NSView, _ name: String, _ look: NSAppearance.Name, then: @escaping () -> Void) {
  app.appearance = NSAppearance(named: look)
  move(to: NSPoint(x: 20, y: 20))
  DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
    let start = Date()
    let c = center(v)
    move(to: c)
    var tick = 0
    func poll() {
      tick += 1
      if let w = myWindows().first, let b = w[kCGWindowBounds as String] as? [String: Any] {
        let ms = Int(Date().timeIntervalSince(start) * 1000)
        let id = w[kCGWindowNumber as String] as? Int ?? 0
        let h = NSScreen.screens[0].frame.height
        results.append(["name": name, "look": look.rawValue, "showDelayMs": ms, "bounds": b, "windowLayer": w[kCGWindowLayer as String] ?? -1,
                        "pointerX": c.x, "pointerYFromTop": h - c.y])
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
          shoot(id, "\(name)-\(look == .darkAqua ? "dark" : "light")", shadow: true)
          shoot(id, "\(name)-\(look == .darkAqua ? "dark" : "light")-noshadow", shadow: false)
          // Whole screen too, so the tag can be seen beside its button and pointer.
          let p = Process()
          p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
          p.arguments = ["-x", "\(out)/screen-\(name)-\(look == .darkAqua ? "dark" : "light").png"]
          try? p.run(); p.waitUntilExit()
          then()
        }
      } else if tick < 120 {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05, execute: poll)
      } else {
        results.append(["name": name, "look": look.rawValue, "error": "no tooltip window within 6 s"])
        then()
      }
    }
    poll()
  }
}

DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
  measure(short, "short", .aqua) {
    measure(long, "long", .aqua) {
      measure(short, "short", .darkAqua) {
        measure(long, "long", .darkAqua) {
          let f = NSFont.toolTipsFont(ofSize: 0)
          let info: [String: Any] = [
            "os": ProcessInfo.processInfo.operatingSystemVersionString,
            "scale": NSScreen.screens[0].backingScaleFactor,
            "toolTipsFont": ["name": f.fontName, "pointSize": f.pointSize],
            "NSInitialToolTipDelay": UserDefaults.standard.object(forKey: "NSInitialToolTipDelay") ?? "unset",
            "results": results,
          ]
          if let d = try? JSONSerialization.data(withJSONObject: info, options: [.prettyPrinted, .sortedKeys]) {
            try? d.write(to: URL(fileURLWithPath: "\(out)/tooltip.json"))
          }
          app.terminate(nil)
        }
      }
    }
  }
}
app.run()
