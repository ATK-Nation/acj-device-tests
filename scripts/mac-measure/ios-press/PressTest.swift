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
    var at = start("small", "light")
    let small: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
      (28, 28, 80, 180), (32, 32, 200, 180), (36, 36, 320, 180), (40, 40, 80, 300), (44, 44, 200, 300),
      (64, 28, 320, 300), (90, 32, 100, 420), (108, 40, 290, 420), (130, 44, 120, 540), (220, 40, 201, 660),
    ]
    for (w, h, x, y) in small {
      print("PRESS small \(Int(w))x\(Int(h)) middle")
      at(x, y).press(forDuration: 1.1)
      Thread.sleep(forTimeInterval: 1.1)
      print("PRESS small \(Int(w))x\(Int(h)) tap")
      at(x, y).tap()
      Thread.sleep(forTimeInterval: 1.1)
    }
    for look in ["light", "dark"] {
      at = start("over", look)
      for i in 0..<8 {
        for x in [80, 260] as [CGFloat] {
          print("PRESS over \(look) \(i) \(Int(x))")
          at(x, 144 + CGFloat(i) * 88).press(forDuration: 1.0)
          Thread.sleep(forTimeInterval: 1.0)
        }
      }
    }
    print("PRESS all done")
  }
}
