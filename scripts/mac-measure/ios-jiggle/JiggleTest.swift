import XCTest

// Puts the iPhone's home screen into its jiggle, leaves it alone, then picks one app up
// and moves it about. The Mac films; read.py works out the angles on the laptop.
final class JiggleTest: XCTestCase {
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  func say(_ s: String) { print("JIGGLE \(String(format: "%.3f", Date().timeIntervalSince1970)) \(s)") }

  func icons() -> [(String, CGRect)] {
    board.icons.allElementsBoundByIndex.filter { $0.exists && $0.isHittable }.map { ($0.label, $0.frame) }
  }

  func testJiggle() {
    XCUIDevice.shared.press(.home)
    Thread.sleep(forTimeInterval: 2)
    XCUIDevice.shared.press(.home)
    Thread.sleep(forTimeInterval: 3)
    let rest = icons()
    for (n, f) in rest { say("icon \(n) \(f.minX) \(f.minY) \(f.width) \(f.height)") }
    guard let one = rest.first(where: { $0.1.width < 100 && $0.1.minY > 60 && $0.1.minY < 500 }) else { XCTFail("no app icon"); return }
    let zero = board.coordinate(withNormalizedOffset: .zero)
    func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { zero.withOffset(CGVector(dx: x, dy: y)) }
    let here = at(one.1.midX, one.1.midY - 8)
    say("rest")
    Thread.sleep(forTimeInterval: 2)
    // Kept down: the menu opens, then the whole screen jiggles.
    say("hold \(one.0)")
    here.press(forDuration: 3.5)
    Thread.sleep(forTimeInterval: 1)
    let edit = board.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Edit Home Screen'")).firstMatch
    if edit.exists { say("menu edit"); edit.tap(); Thread.sleep(forTimeInterval: 1) }
    say("jiggling")
    Thread.sleep(forTimeInterval: 8)
    for (n, f) in icons() { say("now \(n) \(f.minX) \(f.minY) \(f.width) \(f.height)") }
    say("quiet")
    Thread.sleep(forTimeInterval: 6)
    let empty = at(one.1.midX + 20, 560)
    say("carry slow")
    here.press(forDuration: 1.5, thenDragTo: empty, withVelocity: 150, thenHoldForDuration: 3)
    Thread.sleep(forTimeInterval: 2.5)
    say("carry fast right")
    here.press(forDuration: 1.0, thenDragTo: at(330, 600), withVelocity: 1400, thenHoldForDuration: 2.5)
    Thread.sleep(forTimeInterval: 2.5)
    say("carry across")
    here.press(forDuration: 1.0, thenDragTo: at(340, one.1.midY), withVelocity: 700, thenHoldForDuration: 2)
    Thread.sleep(forTimeInterval: 3)
    say("end")
  }
}
