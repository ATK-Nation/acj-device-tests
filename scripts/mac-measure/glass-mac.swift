// Apple's own coloured glass buttons on a Mac, so our checkout copies what macOS draws (Andy, 2026-12-21:
// "translucent ... like how the Mac designed ones have it"). Built and started by glass-mac.mjs (part=glass-mac):
//   glass-mac <folder> <light|dark> <scene>
// swatch-<kind>: 9 plain bands, and on each a 44 tall pill in every colour of our checkout, nothing on it.
// sheet-<kind>: the same buttons with words, on a pane of Apple's glass over a busy page, as in our pop-up.
// Kinds: regular, clear (glassEffect), prominent (Apple's own main button style).
import AppKit
import SwiftUI

let out = CommandLine.arguments[1], look = CommandLine.arguments[2], scene = CommandLine.arguments[3]
let kind = scene.split(separator: "-").last.map(String.init) ?? "regular"
let W: CGFloat = 960, H: CGFloat = 640

func hex(_ v: UInt32) -> Color {
  Color(.sRGB, red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}
let bands: [UInt32] = [0xFFFFFF, 0xC8C8C8, 0x808080, 0x404040, 0x000000, 0xFF7A45, 0xFFCF30, 0x2BC48A, 0x2F6BFF]
// Our orange in this theme, Link green, Amazon yellow, white, black, and glass with no colour.
let tints: [UInt32?] = [look == "dark" ? 0xF36A3D : 0xFD6326, 0x00D66F, 0xFFD814, 0xFFFFFF, 0x000000, nil]

struct Pill: View {
  let tint: UInt32?
  let word: String
  var size: CGFloat = 17
  var body: some View {
    let words = Text(word).font(.system(size: size, weight: .semibold))
    if kind == "prominent", let tint {
      Button {} label: { words.frame(maxWidth: .infinity).frame(height: 32) }
        .buttonStyle(.glassProminent).buttonBorderShape(.capsule).tint(hex(tint)).frame(height: 44)
    } else {
      let base: Glass = kind == "clear" ? .clear : .regular
      words.frame(maxWidth: .infinity).frame(height: 44)
        .glassEffect((tint.map { base.tint(hex($0)) } ?? base).interactive(), in: .capsule)
    }
  }
}

struct Swatches: View {
  var body: some View {
    VStack(spacing: 0) {
      ForEach(bands.indices, id: \.self) { b in
        HStack(spacing: 20) {
          ForEach(tints.indices, id: \.self) { t in Pill(tint: tints[t], word: "").frame(width: 130) }
        }
        .frame(width: W, height: H / 9).background(hex(bands[b]))
      }
    }
  }
}

struct Buttons: View {
  var body: some View {
    VStack(spacing: 14) {
      Pill(tint: tints[0], word: "Checkout")
      HStack(spacing: 8) {
        Pill(tint: look == "dark" ? 0xFFFFFF : 0x000000, word: "Apple", size: 14)
        Pill(tint: look == "dark" ? 0xFFFFFF : 0x000000, word: "Google", size: 14)
        Pill(tint: 0x00D66F, word: "Link", size: 14)
        Pill(tint: 0xFFD814, word: "Amazon", size: 14)
      }
      Pill(tint: nil, word: "No Colour")
    }
    .frame(width: 400)
  }
}

struct Sheet: View {
  var body: some View {
    ZStack {
      LinearGradient(colors: [hex(0xFF7A45), hex(0xFFCF30), hex(0x34D399), hex(0x2F7BFF), hex(0x7C3AED)], startPoint: .topLeading, endPoint: .bottomTrailing)
      Canvas { ctx, s in
        var x: CGFloat = -s.height
        while x < s.width {
          var p = Path()
          p.move(to: CGPoint(x: x, y: s.height)); p.addLine(to: CGPoint(x: x + s.height * 0.5, y: 0))
          p.addLine(to: CGPoint(x: x + s.height * 0.5 + 14, y: 0)); p.addLine(to: CGPoint(x: x + 14, y: s.height))
          ctx.fill(p, with: .color(.white.opacity(0.25)))
          x += 36
        }
      }
      HStack(spacing: 40) {
        Buttons().padding(20)  // straight on the page
        ZStack {
          Color.clear.frame(width: 440, height: 300).glassEffect(.regular, in: .rect(cornerRadius: 28))  // the pop-up
          Buttons()
        }
      }
    }
    .frame(width: W, height: H)
  }
}

final class Win: NSWindow { override var canBecomeKey: Bool { true } }
let app = NSApplication.shared
app.setActivationPolicy(.regular)
app.appearance = NSAppearance(named: look == "dark" ? .darkAqua : .aqua)
let win = Win(contentRect: NSRect(x: 20, y: 40, width: W, height: H), styleMask: [.borderless], backing: .buffered, defer: false)
win.colorSpace = .sRGB
win.contentView = NSHostingView(rootView: Group { if scene.hasPrefix("sheet") { Sheet() } else { Swatches() } }.frame(width: W, height: H))
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
  print("scale \(win.backingScaleFactor) key \(win.isKeyWindow) active \(app.isActive)")
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-o", "-l\(win.windowNumber)", "\(out)/\(scene)-\(look).png"]
  try? p.run(); p.waitUntilExit()
  exit(p.terminationStatus)
}
app.run()
