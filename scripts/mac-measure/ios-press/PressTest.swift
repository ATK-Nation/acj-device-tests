import XCTest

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
      var at = start("menu", look)
      for y in [700, 160, 700, 160] as [CGFloat] {
        print("PRESS menu \(look) \(Int(y)) open")
        at(350, y).tap()
        Thread.sleep(forTimeInterval: 2.0)
        print("PRESS menu \(look) \(Int(y)) close")
        at(50, 430).tap()
        Thread.sleep(forTimeInterval: 2.0)
      }
      at = start("kinds", look)
      print("PRESS kinds \(look) slider")
      at(201, 540).press(forDuration: 1.5)
      Thread.sleep(forTimeInterval: 1.2)
      print("PRESS kinds \(look) switcher")
      at(95, 640).press(forDuration: 1.5)
      Thread.sleep(forTimeInterval: 1.2)
    }
    print("PRESS all done")
  }
}
