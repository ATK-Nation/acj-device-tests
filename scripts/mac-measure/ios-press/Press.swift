import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

// Apple's own glass buttons on a plain page, to film what a press does to them: how much
// they grow, whether they lean to the finger, and how they come back (Andy, 2026-12-15:
// on the iPhone a pressed button "gets bigger", as if "sucked towards your finger").
// The bar at the top is black while a finger is down; its length says where the finger is.
// -scene small: buttons from 28 to 44 tall, as small as ours (Andy: "it has to be like
//   1-for-1 from small to big, like it scales correctly").
// -scene over: glass with no colour, over our own page colours, to read the colour a press
//   turns it ("the color in the frosted glass" looked wrong on our page). -look light|dark.
let args = UserDefaults.standard
let scene = args.string(forKey: "scene") ?? "small"
let look: ColorScheme = args.string(forKey: "look") == "dark" ? .dark : .light
func hex(_ v: UInt32) -> Color {
  Color(.sRGB, red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}
let SMALL: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
  (28, 28, 80, 180), (32, 32, 200, 180), (36, 36, 320, 180), (40, 40, 80, 300), (44, 44, 200, 300),
  (64, 28, 320, 300), (90, 32, 100, 420), (108, 40, 290, 420), (130, 44, 120, 540), (220, 40, 201, 660),
]
// Our dark page and card, our light page and card, then strong colours.
let OVER: [UInt32] = [0x17130F, 0x26211C, 0xFFFFFF, 0xF4F1EE, 0xFF7A45, 0x2BC48A, 0x2F6BFF, 0x000000]

// -scene menu: Apple's own menu growing out of a round "..." button, near the bottom (it opens
//   up) and near the top (it opens down). -scene kinds: the same page behind Apple's regular and
//   clear glass, big and small, with a slider and a switcher to hold.
struct Stripes: View {
  var body: some View {
    ZStack {
      LinearGradient(colors: [hex(0xFF7A45), hex(0xFFC62E), hex(0x2BD09A), hex(0x2F8BFF), hex(0x9B3DFF)], startPoint: .topLeading, endPoint: .bottomTrailing)
      Canvas { c, size in
        for i in 0..<40 {
          var line = Path()
          let x = CGFloat(i) * 44 - 600
          line.move(to: CGPoint(x: x, y: size.height)); line.addLine(to: CGPoint(x: x + 500, y: 0))
          c.stroke(line, with: .color(.white.opacity(0.3)), lineWidth: 14)
        }
      }
    }
  }
}
struct Dots: View {
  var body: some View {
    Menu {
      Button("Pin Chat", systemImage: "pin") {}
      Button("Share Profile", systemImage: "square.and.arrow.up") {}
      Button("Report", systemImage: "flag") {}
      Button("Delete", systemImage: "trash", role: .destructive) {}
    } label: { Image(systemName: "ellipsis").frame(width: 24, height: 30) }
    .buttonStyle(.glass).buttonBorderShape(.circle)
  }
}
struct MenuLab: View {
  var body: some View {
    ZStack(alignment: .topLeading) {
      Stripes()
      Dots().position(x: 350, y: 160)
      Dots().position(x: 350, y: 700)
    }
    .frame(width: 402, height: 874).ignoresSafeArea().statusBarHidden().preferredColorScheme(look)
  }
}
struct KindsLab: View {
  @State var rate = 0.5
  @State var tab = 0
  var body: some View {
    ZStack(alignment: .topLeading) {
      Stripes()
      Color.clear.frame(width: 180, height: 180).glassEffect(.regular, in: .rect(cornerRadius: 30)).position(x: 102, y: 200)
      Color.clear.frame(width: 180, height: 180).glassEffect(.clear, in: .rect(cornerRadius: 30)).position(x: 300, y: 200)
      Color.clear.frame(width: 180, height: 56).glassEffect(.regular, in: .capsule).position(x: 102, y: 340)
      Color.clear.frame(width: 180, height: 56).glassEffect(.clear, in: .capsule).position(x: 300, y: 340)
      Color.clear.frame(width: 44, height: 44).glassEffect(.regular, in: .circle).position(x: 102, y: 420)
      Color.clear.frame(width: 44, height: 44).glassEffect(.clear, in: .circle).position(x: 300, y: 420)
      Slider(value: $rate).frame(width: 320).position(x: 201, y: 540)
      Picker("", selection: $tab) { Text("Jobs").tag(0); Text("Builders").tag(1); Text("Messages").tag(2) }.pickerStyle(.segmented).frame(width: 320).position(x: 201, y: 640)
    }
    .frame(width: 402, height: 874).ignoresSafeArea().statusBarHidden().preferredColorScheme(look)
  }
}

// -scene tone: do Apple's bars turn light or dark with the page under them? The page moves
//   by itself, one full-screen colour every 4 seconds. Apple's own top buttons and tab bar, then
//   glass in our sizes: a full-width bar, a floating bar, a button, and a menu-size panel.
let PAGES = ["white", "black", "ourDark", "ourLight", "colour", "cards", "black", "half", "white"]
struct ToneLab: View {
  @State var at: Int? = 0
  let tick = Timer.publish(every: 4, on: .main, in: .common).autoconnect()
  @ViewBuilder func page(_ name: String) -> some View {
    switch name {
    case "white": Color.white
    case "black": Color.black
    case "ourDark": hex(0x17130F)
    case "ourLight": hex(0xF4F1EE)
    case "colour": Stripes()
    case "half": HStack(spacing: 0) { Color.white; Color.black }
    default: ZStack { Stripes(); VStack(spacing: 14) { ForEach(0..<9, id: \.self) { _ in RoundedRectangle(cornerRadius: 14).fill(.white).frame(height: 84).padding(.horizontal, 14) } } }
    }
  }
  var body: some View {
    TabView {
      Tab("Jobs", systemImage: "briefcase") {
        NavigationStack {
          ScrollView {
            VStack(spacing: 0) { ForEach(PAGES.indices, id: \.self) { i in page(PAGES[i]).frame(width: 402, height: 874).clipped().id(i) } }.scrollTargetLayout()
          }
          .scrollPosition(id: $at, anchor: .top).scrollIndicators(.hidden).ignoresSafeArea()
          .overlay(alignment: .topLeading) {
            ZStack(alignment: .topLeading) {
              Color.clear
              Text("Full Width   Jobs   Builders").frame(width: 402, height: 64).glassEffect(.regular, in: .rect).position(x: 201, y: 170)
              Text("Floating   Jobs   Builders").frame(width: 374, height: 52).glassEffect(.regular, in: .capsule).position(x: 201, y: 250)
              Image(systemName: "bell").frame(width: 44, height: 44).glassEffect(.regular, in: .circle).position(x: 60, y: 320)
              Text("Post").frame(width: 120, height: 44).glassEffect(.regular, in: .capsule).position(x: 190, y: 320)
              Text("Blur Bar").frame(width: 402, height: 50).background(.regularMaterial).position(x: 201, y: 390)
              VStack(alignment: .leading, spacing: 20) { Text("Dashboard"); Text("My Jobs"); Text("Log Out") }.frame(width: 250, height: 220).glassEffect(.regular, in: .rect(cornerRadius: 30)).position(x: 201, y: 550)
            }.frame(width: 402, height: 874).ignoresSafeArea().allowsHitTesting(false)
          }
          .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Back", systemImage: "chevron.left") {} }; ToolbarItem(placement: .topBarTrailing) { Button("More", systemImage: "ellipsis") {} } }
        }
      }
      Tab("Builders", systemImage: "person") { Color.white }
      Tab("Inbox", systemImage: "tray") { Color.white }
    }
    .preferredColorScheme(look)
    .onReceive(tick) { _ in withAnimation(.linear(duration: 1)) { at = min((at ?? 0) + 1, PAGES.count - 1) } }
  }
}

// -scene tabs: Apple's own bar with our 4 tabs, to time a tap on a near and on a far one.
/// Writes down where every part of Apple's tab bar is on every frame, at full speed: its place,
/// size and how solid it is. The film drops frames and slow motion hides what speed does.
/// The finger's lines are "f|down, move or up|x|y|when", on the same clock as the frames.
final class Finger: UIGestureRecognizer, UIGestureRecognizerDelegate {
  func say(_ what: String, _ touches: Set<UITouch>) {
    for t in touches { let p = t.location(in: nil); Spy.one.out.write(Data(String(format: "f|%@|%.2f|%.2f|%.5f\n", what, p.x, p.y, t.timestamp).utf8)) }
  }
  override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent) { say("down", t) }
  override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent) { say("move", t) }
  override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent) { say("up", t); state = .failed }
  override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent) { say("lost", t); state = .failed }
  func gestureRecognizer(_ a: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith b: UIGestureRecognizer) -> Bool { true }
}
final class Spy: NSObject {
  static let one = Spy()
  var finger: Finger?
  var link: CADisplayLink?
  var last: [ObjectIdentifier: String] = [:]
  var out = FileHandle.nullDevice
  func start() {
    guard link == nil else { return }
    let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("spy.txt")
    FileManager.default.createFile(atPath: url.path, contents: nil)
    out = (try? FileHandle(forWritingTo: url)) ?? .nullDevice
    let l = CADisplayLink(target: self, selector: #selector(tick)); l.add(to: .main, forMode: .common); link = l
  }
  func bar(_ v: UIView) -> UITabBar? {
    if let b = v as? UITabBar { return b }
    for s in v.subviews { if let b = bar(s) { return b } }
    return nil
  }
  func walk(_ layer: CALayer, _ up: CGAffineTransform, _ solid: Float, _ deep: Int, _ rows: inout [String]) {
    let p = layer.presentation() ?? layer
    let b = p.bounds
    let m = CATransform3DGetAffineTransform(p.transform)
    let here = CGAffineTransform(translationX: -(b.origin.x + p.anchorPoint.x * b.width), y: -(b.origin.y + p.anchorPoint.y * b.height)).concatenating(m).concatenating(CGAffineTransform(translationX: p.position.x, y: p.position.y)).concatenating(up)
    let o = p.isHidden ? 0 : solid * p.opacity
    let r = b.applying(here)
    let name = layer.delegate.map { String(describing: type(of: $0)) } ?? String(describing: type(of: layer))
    if b.width > 0 || b.height > 0 {
      let row = String(format: "%d|%@|%.2f|%.2f|%.2f|%.2f|%.3f|%.1f|%.1f|%.1f", deep, name, r.midX, r.midY, r.width, r.height, o, b.width, b.height, p.cornerRadius)
      let id = ObjectIdentifier(layer)
      if last[id] != row { last[id] = row; rows.append("\(UInt(bitPattern: id.hashValue) % 1_000_000)|\(row)") }
    }
    if deep < 14 { for s in layer.sublayers ?? [] { walk(s, here, o, deep + 1, &rows) } }
  }
  @objc func tick(_ l: CADisplayLink) {
    guard let w = (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.windows.first, let b = bar(w) else { return }
    if finger == nil {
      let g = Finger(target: nil, action: nil)
      g.cancelsTouchesInView = false; g.delaysTouchesEnded = false; g.delegate = g
      w.addGestureRecognizer(g); finger = g
    }
    var rows: [String] = []
    let o = b.superview!.convert(b.frame.origin, to: nil)
    walk(b.layer, CGAffineTransform(translationX: o.x - b.layer.position.x + b.layer.anchorPoint.x * b.bounds.width, y: o.y - b.layer.position.y + b.layer.anchorPoint.y * b.bounds.height), 1, 0, &rows)
    if !rows.isEmpty { out.write(Data(("@\(l.timestamp)\n" + rows.joined(separator: "\n") + "\n").utf8)) }
  }
}

struct TabsLab: View {
  var body: some View {
    TabView {
      ForEach(["Jobs", "Builders", "Messages", "Profile"], id: \.self) { name in
        Color(white: 0.12).ignoresSafeArea().tabItem { Label(name, systemImage: "circle") }
      }
    }
    .preferredColorScheme(.dark)
    .onAppear { Spy.one.start() }
  }
}

struct Lab: View {
  @State private var finger: CGPoint?
  let blue = Color(.sRGB, red: 0, green: 0.35, blue: 1)

  func piece(_ w: CGFloat, _ h: CGFloat, _ glass: Glass, _ mark: Color = .white) -> some View {
    Rectangle().fill(mark).frame(width: h * 0.3, height: h * 0.3).frame(width: w, height: h).glassEffect(glass, in: .capsule)
  }
  var body: some View {
    ZStack(alignment: .topLeading) {
      if scene == "small" {
        Color(.sRGB, white: 0.82)
        ForEach(SMALL.indices, id: \.self) { i in
          piece(SMALL[i].0, SMALL[i].1, .regular.tint(blue).interactive()).position(x: SMALL[i].2, y: SMALL[i].3)
        }
      } else {
        Color(.sRGB, white: 0.5)
        ForEach(OVER.indices, id: \.self) { i in
          hex(OVER[i]).frame(width: 402, height: 88).position(x: 201, y: 144 + CGFloat(i) * 88)
          piece(40, 40, .regular.interactive(), .clear).position(x: 80, y: 144 + CGFloat(i) * 88)
          piece(140, 40, .regular.interactive(), .clear).position(x: 260, y: 144 + CGFloat(i) * 88)
        }
      }
      Rectangle().fill(finger == nil ? Color.white : .black).frame(width: finger.map { max(4, $0.x) } ?? 402, height: 10).position(x: (finger.map { max(4, $0.x) } ?? 402) / 2, y: 90)
    }
    .frame(width: 402, height: 874)
    .ignoresSafeArea()
    .contentShape(Rectangle())
    .simultaneousGesture(DragGesture(minimumDistance: 0, coordinateSpace: .global).onChanged { finger = $0.location }.onEnded { _ in finger = nil })
    .statusBarHidden()
    .preferredColorScheme(look)
  }
}

@main
struct PressLab: App {
  var body: some Scene { WindowGroup { if scene == "tabs" { TabsLab() } else if scene == "tone" { ToneLab() } else if scene == "menu" { MenuLab() } else if scene == "kinds" { KindsLab() } else { Lab() } } }
}
