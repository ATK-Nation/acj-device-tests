import XCTest

// Holds each big button of AiButton.swift near its left end, drags to the right end, lets go.
final class AiButtonTest: XCTestCase {
  func testHold() {
    for look in ["dark", "light"] {
      for kind in ["clear", "regular"] {
        let app = XCUIApplication()
        app.launchArguments = ["-kind", kind, "-look", look]
        app.launch()
        Thread.sleep(forTimeInterval: 3)
        let zero = app.coordinate(withNormalizedOffset: .zero)
        for i in 0..<5 {
          let y = 120 + CGFloat(i) * 120
          let from = zero.withOffset(CGVector(dx: 70, dy: y)), to = zero.withOffset(CGVector(dx: 230, dy: y))
          print("PRESS \(look) \(kind) \(i) \(Date().timeIntervalSince1970)")
          from.press(forDuration: 1, thenDragTo: to, withVelocity: 200, thenHoldForDuration: 0.6)
          Thread.sleep(forTimeInterval: 1.4)
        }
      }
      let app = XCUIApplication()
      app.launchArguments = ["-scene", "wake", "-look", look]
      app.launch()
      print("PRESS \(look) wake \(Date().timeIntervalSince1970)")
      Thread.sleep(forTimeInterval: 10)
    }
    print("PRESS all done")
  }
}
