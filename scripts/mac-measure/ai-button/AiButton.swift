import SwiftUI

// Our AI Mode button drawn by iOS in Apple's own Liquid Glass, with a rainbow behind it, to see
// what real glass does to light (Andy, 2026-12-19: "study ... how Apple designs buttons like this
// ... have like a rainbow shining through it ... frame by frame kind of detailed").
// Each row is 1 kind of light, big (so the rim can be read) and at our real size.
// -kind clear|regular  -look dark|light  -scene rows|wake
let args = UserDefaults.standard
let kind = args.string(forKey: "kind") ?? "clear"
let scene = args.string(forKey: "scene") ?? "rows"
let dark = args.string(forKey: "look") != "light"
func hex(_ v: UInt32) -> Color {
  Color(.sRGB, red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}
let field = dark ? hex(0x2B2925) : hex(0xECECEE)
let RAINBOW: [Color] = [hex(0xFF3B30), hex(0xFF7A1A), hex(0xFFC52E), hex(0x7BE36B), hex(0x35C8F5), hex(0x4C6BFF), hex(0xB44CFF)]
let LIGHTS = ["none", "line", "beam", "bands", "spots", "flow"]

/// The light that lies behind the glass, inside its own outline.
struct Behind: View {
  let name: String
  var body: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      switch name {
      case "line":  // 7 thin lines a hair apart, as a prism splits 1 line
        ZStack { ForEach(0..<7, id: \.self) { i in
          Capsule().fill(RAINBOW[i]).frame(width: w * 0.92, height: h * 0.07).offset(y: (CGFloat(i) - 3) * h * 0.05).blendMode(.plusLighter)
        } }.frame(width: w, height: h)
      case "beam":  // a slanted band of rainbow light
        LinearGradient(colors: [.clear] + RAINBOW + [.clear], startPoint: .init(x: 0.28, y: 0), endPoint: .init(x: 0.72, y: 1)).frame(width: w, height: h)
      case "bands":
        LinearGradient(colors: RAINBOW, startPoint: .leading, endPoint: .trailing).frame(width: w, height: h)
      case "spots":
        ZStack { ForEach(0..<7, id: \.self) { i in
          Circle().fill(RAINBOW[i]).frame(width: h * 0.9).blur(radius: h * 0.22).offset(x: (CGFloat(i) - 3) * w * 0.15, y: (i % 2 == 0 ? 1 : -1) * h * 0.2)
        } }.frame(width: w, height: h)
      case "flow":  // the same bands, moving: what the rim does as a color goes by
        TimelineView(.animation) { t in
          let p = CGFloat(t.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 4) / 4)
          LinearGradient(colors: RAINBOW + RAINBOW + [RAINBOW[0]], startPoint: .leading, endPoint: .trailing).frame(width: w * 2, height: h).offset(x: -p * w)
        }
      default: Color.clear
      }
    }
  }
}
struct Piece: View {
  let light: String, w: CGFloat, h: CGFloat
  var body: some View {
    let base: Glass = kind == "regular" ? .regular : .clear
    HStack(spacing: h * 0.2) { Image(systemName: "sparkles"); Text("AI Mode") }
      .font(.system(size: h * 0.5, weight: .medium)).foregroundStyle(dark ? .white : .black)
      .frame(width: w, height: h).glassEffect(base.interactive(), in: .capsule)
      .background { Behind(name: light).clipShape(.capsule) }
  }
}
/// Glass that Apple's own animation brings in and takes out, every 2 seconds.
struct Wake: View {
  @State var on = false
  @Namespace var space
  let tick = Timer.publish(every: 2, on: .main, in: .common).autoconnect()
  var body: some View {
    VStack(spacing: 60) {
      ForEach(["none", "line", "bands"], id: \.self) { l in
        ZStack {
          Behind(name: l).frame(width: 270, height: 77).clipShape(.capsule)
          if on {
            GlassEffectContainer { Text("AI Mode").font(.system(size: 38, weight: .medium)).foregroundStyle(dark ? .white : .black).frame(width: 270, height: 77).glassEffect(kind == "regular" ? .regular : .clear, in: .capsule).glassEffectTransition(.materialize) }
          }
        }.frame(width: 270, height: 77)
      }
    }
    .onReceive(tick) { _ in withAnimation(.smooth(duration: 0.8)) { on.toggle() } }
  }
}
struct Rows: View {
  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      ForEach(LIGHTS.indices, id: \.self) { i in
        Piece(light: LIGHTS[i], w: 270, h: 77).position(x: 147, y: 120 + CGFloat(i) * 120)
        Piece(light: LIGHTS[i], w: 98, h: 28).position(x: 346, y: 120 + CGFloat(i) * 120)
      }
    }
  }
}
@main
struct AiButtonLab: App {
  var body: some Scene {
    WindowGroup {
      ZStack { field; if scene == "wake" { Wake() } else { Rows() } }
        .frame(width: 402, height: 874).ignoresSafeArea().statusBarHidden().preferredColorScheme(dark ? .dark : .light)
    }
  }
}
