// Pictures the Mac's own text box over time: an empty spot with the caret (the
// typing line), then a picked letter (selected text), in light and dark. Andy,
// 2026-12-11: "Show me how Windows does it and Mac does it", about whether a
// picked digit in our code boxes should flash. Started by caret.mjs
// (mac-measure.yml, part=caret). 12 pictures per state, 100 ms apart, so a
// blink shows up as pictures that differ.
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let app = NSApplication.shared
app.setActivationPolicy(.regular)

let win = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 360, height: 120), styleMask: [.titled], backing: .buffered, defer: false)
win.title = "Caret"
let field = NSTextField(string: "121232")
field.font = NSFont.systemFont(ofSize: 28)
field.frame = NSRect(x: 40, y: 36, width: 280, height: 44)
win.contentView!.addSubview(field)
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)

func shoot(_ name: String) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
  p.arguments = ["-x", "-o", "-l", String(win.windowNumber), "\(out)/caret-\(name).png"]
  try? p.run(); p.waitUntilExit()
}

func frames(_ name: String, _ i: Int = 0, then: @escaping () -> Void) {
  if i == 12 { then(); return }
  shoot("\(name)-\(String(format: "%02d", i))")
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { frames(name, i + 1, then: then) }
}

func state(_ look: NSAppearance.Name, _ range: NSRange, _ name: String, then: @escaping () -> Void) {
  app.appearance = NSAppearance(named: look)
  win.makeFirstResponder(field)
  field.currentEditor()?.selectedRange = range
  // Let the change settle, as a person would see it a moment after clicking.
  DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
    frames("\(name)-\(look == .darkAqua ? "dark" : "light")", then: then)
  }
}

DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
  state(.aqua, NSRange(location: 6, length: 0), "typing") {
    state(.aqua, NSRange(location: 2, length: 1), "picked") {
      state(.darkAqua, NSRange(location: 6, length: 0), "typing") {
        state(.darkAqua, NSRange(location: 2, length: 1), "picked") {
          let d = UserDefaults.standard
          let info: [String: Any] = [
            "os": ProcessInfo.processInfo.operatingSystemVersionString,
            "NSTextInsertionPointBlinkPeriodOn": d.object(forKey: "NSTextInsertionPointBlinkPeriodOn") ?? "unset",
            "NSTextInsertionPointBlinkPeriodOff": d.object(forKey: "NSTextInsertionPointBlinkPeriodOff") ?? "unset",
          ]
          if let data = try? JSONSerialization.data(withJSONObject: info, options: [.prettyPrinted, .sortedKeys]) {
            try? data.write(to: URL(fileURLWithPath: "\(out)/caret.json"))
          }
          app.terminate(nil)
        }
      }
    }
  }
}
app.run()
