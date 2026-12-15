// Apple's own coloured Liquid Glass, drawn by iOS itself in Apple's simulator, so we
// copy what it does and not what the guide says (Andy, 2026-12-14: "look at like how
// Apple does it"). Built and started by glass.mjs (mac-measure.yml, part=glass).
//
// -scene swatch-<regular|clear|prominent>: 9 plain bands; on each, 1 piece of glass
//   with no colour, then 8 system colours. Nothing on the glass, so its colour can be read.
// -scene page-<regular|clear|prominent>: the same glass as real buttons with icons and
//   words, over a busy page like our preview (colours, stripes, white cards).
import SwiftUI

let scene = UserDefaults.standard.string(forKey: "scene") ?? "swatch-regular"
let kind = scene.split(separator: "-").last.map(String.init) ?? "regular"

func hex(_ v: UInt32) -> Color {
  Color(.sRGB, red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}
let bands: [UInt32] = [0xFFFFFF, 0xC8C8C8, 0x808080, 0x404040, 0x000000, 0xFF7A45, 0xFFCF30, 0x2BC48A, 0x2F6BFF]
let tints: [UInt32?] = [nil, 0xFF5F57, 0xFF9500, 0xFEBC2E, 0x34C759, 0x007AFF, 0x5856D6, 0xFF2D55, 0xFF7A45]

struct Piece<Content: View>: View {
  let tint: UInt32?
  let circle: Bool
  @ViewBuilder let content: Content
  var body: some View {
    if kind == "prominent", let tint {
      Button {} label: { content }
        .buttonStyle(.glassProminent)
        .buttonBorderShape(circle ? .circle : .capsule)
        .tint(hex(tint))
    } else {
      let base: Glass = kind == "clear" ? .clear : .regular
      let glass = (tint.map { base.tint(hex($0)) } ?? base).interactive()
      content.glassEffect(glass, in: .capsule)
    }
  }
}

struct Swatches: View {
  var body: some View {
    VStack(spacing: 0) {
      ForEach(bands.indices, id: \.self) { b in
        ZStack {
          hex(bands[b])
          HStack(spacing: 4) {
            ForEach(tints.indices, id: \.self) { t in
              Piece(tint: tints[t], circle: true) {
                Color.clear.frame(width: kind == "prominent" && tints[t] != nil ? 18 : 38, height: kind == "prominent" && tints[t] != nil ? 18 : 38)
              }
              .frame(width: 40, height: 40)
            }
          }
        }
      }
    }
    .ignoresSafeArea()
  }
}

struct Page: View {
  func icon(_ name: String, _ c: UInt32?) -> some View {
    Piece(tint: c, circle: true) {
      Image(systemName: name).font(.system(size: 18, weight: .medium)).frame(width: kind == "prominent" && c != nil ? 22 : 44, height: kind == "prominent" && c != nil ? 22 : 44)
    }
  }
  func word(_ s: String, _ c: UInt32?) -> some View {
    Piece(tint: c, circle: false) {
      Text(s).font(.system(size: 15, weight: .semibold)).padding(.horizontal, kind == "prominent" && c != nil ? 4 : 16).frame(height: kind == "prominent" && c != nil ? 26 : 40)
    }
  }
  func row(_ dy: CGFloat) -> some View {
    VStack(spacing: 10) {
      HStack(spacing: 8) { word("Post a Job", 0xFF7A45); word("Hire", 0x34C759); word("Apply", 0x5856D6); word("Plain", nil) }
      HStack(spacing: 8) { icon("star", 0xFFCC00); icon("heart", 0xFF2D55); icon("square.and.arrow.up", 0x30B0C7); icon("bell", 0xFF9500); icon("message", 0x007AFF); icon("magnifyingglass", nil) }
    }
    .position(x: 201, y: dy)
  }
  var body: some View {
    ZStack(alignment: .topLeading) {
      LinearGradient(colors: [hex(0xFF7A45), hex(0xFFCF30), hex(0x34D399), hex(0x2F7BFF), hex(0x7C3AED)], startPoint: .topLeading, endPoint: .bottomTrailing)
      Canvas { ctx, size in
        var x: CGFloat = -size.height
        while x < size.width {
          var p = Path()
          p.move(to: CGPoint(x: x, y: size.height)); p.addLine(to: CGPoint(x: x + size.height * 0.5, y: 0))
          p.addLine(to: CGPoint(x: x + size.height * 0.5 + 14, y: 0)); p.addLine(to: CGPoint(x: x + 14, y: size.height))
          ctx.fill(p, with: .color(.white.opacity(0.22)))
          x += 36
        }
      }
      ForEach(0..<4) { i in
        HStack(spacing: 12) {
          RoundedRectangle(cornerRadius: 10).fill(hex([0xFF5C7A, 0xFFB020, 0x22C5A8, 0x4F7BFF][i])).frame(width: 48, height: 48)
          VStack(alignment: .leading) { Text("Build a Booking App").font(.headline); Text("Zelda Quill Studio").font(.subheadline).opacity(0.6) }
          Spacer()
        }
        .foregroundStyle(.black).padding(12).frame(width: 370, height: 72)
        .background(.white, in: RoundedRectangle(cornerRadius: 16))
        .position(x: 201, y: 380 + CGFloat(i) * 88)
      }
      Color.black.frame(width: 402, height: 110).position(x: 201, y: 790)
      row(160)  // over the colours
      row(424)  // over white cards and the gaps between them
      row(790)  // over black
    }
    .frame(width: 402, height: 874)
    .ignoresSafeArea()
  }
}

@main
struct GlassLab: App {
  var body: some Scene {
    WindowGroup { Group { if scene.hasPrefix("page") { Page() } else { Swatches() } }.statusBarHidden() }
  }
}
