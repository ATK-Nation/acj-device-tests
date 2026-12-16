import SwiftUI

// Apple's own glass buttons on a plain page, to film what a press does to them: how much
// they grow, whether they lean to the finger, and how they come back (Andy, 2026-12-15:
// on the iPhone a pressed button "gets bigger", as if "sucked towards your finger").
// The bar at the top is black while a finger is down; its length says where the finger is.
struct Lab: View {
  @State private var finger: CGPoint?
  let blue = Color(.sRGB, red: 0, green: 0.35, blue: 1)
  let mark = Color.white

  func piece(_ w: CGFloat, _ h: CGFloat, _ glass: Glass) -> some View {
    Rectangle().fill(mark).frame(width: 12, height: 12).frame(width: w, height: h).glassEffect(glass, in: .capsule)
  }
  var body: some View {
    ZStack(alignment: .topLeading) {
      Color(.sRGB, white: 0.82)
      // Clear glass needs something behind it, or its edge cannot be seen.
      piece(44, 44, .regular.tint(blue).interactive()).position(x: 100, y: 200)
      piece(130, 44, .regular.tint(blue).interactive()).position(x: 280, y: 200)
      piece(320, 50, .regular.tint(blue).interactive()).position(x: 201, y: 340)
      Button {} label: { Rectangle().fill(mark).frame(width: 12, height: 12).frame(width: 22, height: 26) }
        .buttonStyle(.glassProminent).buttonBorderShape(.circle).tint(blue).position(x: 100, y: 480)
      Button {} label: { Rectangle().fill(mark).frame(width: 12, height: 12).frame(width: 100, height: 26) }
        .buttonStyle(.glassProminent).tint(blue).position(x: 280, y: 480)
      piece(70, 70, .regular.tint(blue).interactive()).position(x: 100, y: 630)
      Rectangle().fill(.black).frame(width: 300, height: 160).position(x: 280, y: 640)
      piece(44, 44, .regular.interactive()).position(x: 280, y: 640)
      Rectangle().fill(finger == nil ? Color.white : .black).frame(width: finger.map { max(4, $0.x) } ?? 402, height: 10).position(x: (finger.map { max(4, $0.x) } ?? 402) / 2, y: 90)
    }
    .frame(width: 402, height: 874)
    .ignoresSafeArea()
    .contentShape(Rectangle())
    .simultaneousGesture(DragGesture(minimumDistance: 0, coordinateSpace: .global).onChanged { finger = $0.location }.onEnded { _ in finger = nil })
    .statusBarHidden()
  }
}

@main
struct PressLab: App {
  var body: some Scene { WindowGroup { Lab() } }
}
