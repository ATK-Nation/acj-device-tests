// The same question on a Mac: how dark does macOS make a window behind its own pop-up (a sheet)?
// White, mid grey, black and the theme's window colour, first bare, then with Apple's alert over them.
// Built and started by dim.mjs (part=dim): dim-mac <folder> <light|dark>
import AppKit

let out = CommandLine.arguments[1], look = CommandLine.arguments[2]
let app = NSApplication.shared
app.setActivationPolicy(.regular)
app.appearance = NSAppearance(named: look == "dark" ? .darkAqua : .aqua)
let win = NSWindow(contentRect: NSRect(x: 120, y: 160, width: 800, height: 460), styleMask: [.titled, .closable], backing: .buffered, defer: false)
win.title = "Dim measure"
for (i, c) in [NSColor.white, NSColor(white: 0.5, alpha: 1), .black, .windowBackgroundColor].enumerated() {
  let v = NSBox(frame: NSRect(x: CGFloat(i) * 200, y: 0, width: 200, height: 460)); v.boxType = .custom; v.borderWidth = 0; v.fillColor = c
  win.contentView!.addSubview(v)
}
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
func shoot(_ name: String) {
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "\(out)/mac-\(name)-\(look).png"]
  try? p.run(); p.waitUntilExit()
}
DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
  shoot("page")
  let a = NSAlert(); a.messageText = "Remove This Chat?"; a.informativeText = "You cannot undo this."; a.addButton(withTitle: "Remove"); a.addButton(withTitle: "Cancel")
  a.beginSheetModal(for: win) { _ in }
  DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { shoot("sheet"); exit(0) }
}
app.run()
