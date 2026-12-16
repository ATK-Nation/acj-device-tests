import XCTest

// Presses each piece 4 ways: the middle, its left edge, held and dragged away, and a tap.
final class PressTest: XCTestCase {
  func testPresses() {
    let app = XCUIApplication()
    app.launch()
    Thread.sleep(forTimeInterval: 3)
    let zero = app.coordinate(withNormalizedOffset: .zero)
    func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { zero.withOffset(CGVector(dx: x, dy: y)) }
    let pieces: [(String, CGFloat, CGFloat, CGFloat)] = [
      ("round44", 100, 200, 44), ("wide130", 280, 200, 130), ("wide320", 201, 340, 320),
      ("button-round", 100, 480, 44), ("button-wide", 280, 480, 130), ("round70", 100, 630, 70), ("plain44", 280, 640, 44),
    ]
    // The film starts late: the first press of the first run was not in it.
    at(201, 840).tap()
    Thread.sleep(forTimeInterval: 4)
    for (name, x, y, w) in pieces {
      for (how, go) in [
        ("middle", { at(x, y).press(forDuration: 1.2) }),
        ("edge", { at(x - w / 2 + 6, y).press(forDuration: 1.2) }),
        ("right", { at(x, y).press(forDuration: 0.5, thenDragTo: at(x + 60, y), withVelocity: 200, thenHoldForDuration: 0.8) }),
        ("down", { at(x, y).press(forDuration: 0.5, thenDragTo: at(x, y + 60), withVelocity: 200, thenHoldForDuration: 0.8) }),
        ("tap", { at(x, y).tap() }),
      ] as [(String, () -> Void)] {
        print("PRESS \(name) \(how)")
        go()
        Thread.sleep(forTimeInterval: 1.2)
      }
    }
  }
}
