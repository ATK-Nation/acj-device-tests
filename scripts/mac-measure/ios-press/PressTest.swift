import XCTest
import QuartzCore

// Presses every piece of Press.swift: held in the middle, then a quick tap. The long ones
// near one end too. Then the plain glass over 8 page colours, in light and dark.
final class PressTest: XCTestCase {
  func start(_ scene: String, _ look: String) -> (CGFloat, CGFloat) -> XCUICoordinate {
    let app = XCUIApplication()
    app.launchArguments = ["-scene", scene, "-look", look]
    app.launch()
    Thread.sleep(forTimeInterval: 3)
    let zero = app.coordinate(withNormalizedOffset: .zero)
    let at: (CGFloat, CGFloat) -> XCUICoordinate = { zero.withOffset(CGVector(dx: $0, dy: $1)) }
    // The film starts late: the first press of the first run was not in it.
    at(201, 858).tap()
    Thread.sleep(forTimeInterval: 3)
    return at
  }
  func testPresses() {
    for look in ["light", "dark"] {
      print("PRESS tone \(look)")
      let app = XCUIApplication()
      app.launchArguments = ["-scene", "tone", "-look", look]
      app.launch()
      Thread.sleep(forTimeInterval: 40)
    }
    print("PRESS all done")
  }
  /// Pulls from one point to another slowly, with the finger held at both ends.
  /// A tap on every other tab: 1, 2 and 3 apart, both ways.
  func testTabs() {
    let app = XCUIApplication()
    app.launchArguments = ["-scene", "tabs", "-look", "dark"]
    app.launch()
    Thread.sleep(forTimeInterval: 6)
    let spots = ["Jobs", "Builders", "Messages", "Profile"].map { app.tabBars.buttons[$0].firstMatch.frame }
    print("PRESS tab spots \(spots)")
    let zero = app.coordinate(withNormalizedOffset: .zero)
    for i in [0, 1, 2, 3, 0, 3, 2, 1, 0, 2, 0, 3, 1, 3, 0] {
      print("PRESS tab \(i) \(Date().timeIntervalSince1970)")
      zero.withOffset(CGVector(dx: spots[i].midX, dy: spots[i].midY)).tap()
      Thread.sleep(forTimeInterval: 9)
    }
    print("PRESS tabs done")
  }
  /// Full speed: the same taps, then drags let go at 4 speeds, to each end and to a middle tab.
  func testThrows() {
    let app = XCUIApplication()
    app.launchArguments = ["-scene", "tabs", "-look", "dark"]
    app.launch()
    Thread.sleep(forTimeInterval: 5)
    let spots = ["Jobs", "Builders", "Messages", "Profile"].map { app.tabBars.buttons[$0].firstMatch.frame }
    print("PRESS tab spots \(spots)")
    let zero = app.coordinate(withNormalizedOffset: .zero)
    let at = { (i: Int) in zero.withOffset(CGVector(dx: spots[i].midX, dy: spots[i].midY)) }
    for i in [0, 1, 2, 3, 2, 1, 0, 2, 0, 3, 0, 3, 1, 3, 0, 1, 0, 3, 0] {
      print("PRESS tap \(i) \(CACurrentMediaTime())")
      at(i).tap()
      Thread.sleep(forTimeInterval: 2)
    }
    for v in [300, 800, 1600, 3000] as [CGFloat] {
      for (a, b) in [(0, 3), (3, 0), (0, 1), (1, 0), (0, 2), (2, 3), (3, 1), (1, 0)] {
        print("PRESS throw \(a) \(b) \(v) \(CACurrentMediaTime())")
        at(a).press(forDuration: 0.25, thenDragTo: at(b), withVelocity: XCUIGestureVelocity(v), thenHoldForDuration: 0)
        Thread.sleep(forTimeInterval: 2)
      }
    }
    print("PRESS throws done")
  }
  // APPLE'S CROP BOX CANNOT BE FILMED HERE (iOS 26.5 simulator, tried 2026-12-18/19). Do not
  // try again without a new idea:
  // - Photos: its editor opens but draws no picture.
  // - Preview (com.apple.Preview): opened from Files, from its own Browse tab, from "New from
  //   Clipboard" and as "New Empty Image". It makes the document, but never shows the editor.
  // - Files: hands every picture to Preview.
  // A real iPhone is needed: Photos > Edit > Crop, pull a corner slowly, screen recording.
}
