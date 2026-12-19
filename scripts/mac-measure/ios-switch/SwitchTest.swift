import XCTest

// Taps each option of Apple's switch, then looks for the same switch in Apple's real apps.
final class SwitchTest: XCTestCase {
  let env = ProcessInfo.processInfo.environment
  var out: String { env["OUT"] ?? "/tmp" }
  var theme: String { env["THEME"] ?? "light" }
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  override func setUp() { continueAfterFailure = true }

  func snap(_ what: String) {
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/switch-\(theme)-\(what).png"))
  }

  /// Taps every option of every switch on the screen, with a picture after each.
  @discardableResult
  func work(_ app: XCUIApplication, _ name: String) -> Int {
    let all = app.segmentedControls
    for i in 0..<min(3, all.count) {
      let c = all.element(boundBy: i)
      guard c.exists && c.isHittable else { continue }
      for k in 0..<min(5, c.buttons.count) {
        let b = c.buttons.element(boundBy: k)
        guard b.exists && b.isHittable else { continue }
        print("SWITCH \(name) \(i) \(k) \(b.label) frame \(b.frame)")
        b.tap()
        Thread.sleep(forTimeInterval: 1.2)
        snap("\(name)-\(i)-\(k)")
      }
    }
    if all.count == 0 { print("SWITCH \(name) none here") }
    return all.count
  }

  func testLab() {
    let app = XCUIApplication()
    app.launch()
    Thread.sleep(forTimeInterval: 4)
    snap("lab-start")
    work(app, "lab")
  }

  func open(_ id: String) throws -> XCUIApplication {
    let here = (env["APPS"] ?? "").split(separator: ",").map(String.init)
    try XCTSkipUnless(here.contains(id), "\(id) is not on this iPhone")
    let app = XCUIApplication(bundleIdentifier: id)
    app.launch()
    Thread.sleep(forTimeInterval: 4)
    for _ in 0..<8 {
      let alert = board.alerts.firstMatch
      if alert.exists {
        for s in ["Don’t Allow", "Don't Allow", "Not Now", "Cancel", "OK"] where alert.buttons[s].exists { alert.buttons[s].tap(); break }
      } else {
        let go = ["Continue", "Get Started", "Not Now", "Set Up Later", "Skip", "Next", "Maybe Later", "Done", "OK", "Close"].first { let b = app.buttons[$0].firstMatch; return b.exists && b.isHittable }
        guard let go else { break }
        app.buttons[go].firstMatch.tap()
      }
      Thread.sleep(forTimeInterval: 2)
    }
    return app
  }
  func press(_ app: XCUIApplication, _ names: [String]) -> Bool {
    for s in names {
      let b = app.buttons.matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", s, s)).firstMatch
      if b.exists && b.isHittable { b.tap(); Thread.sleep(forTimeInterval: 2); return true }
    }
    return false
  }

  // A new event in Calendar has Event / Reminder on top.
  func testCalendar() throws {
    let app = try open("com.apple.mobilecal")
    _ = press(app, ["add-plus-button", "Add"])
    snap("calendar-open")
    work(app, "calendar")
  }
  func testReminders() throws {
    let app = try open("com.apple.reminders")
    if press(app, ["Add List"]) { snap("reminders-open"); work(app, "reminders") }
  }
  func testPhotos() throws {
    let app = try open("com.apple.mobileslideshow")
    snap("photos-open")
    work(app, "photos")
  }
  // Steps in Health has D, W, M, 6M, Y.
  func testHealth() throws {
    let app = try open("com.apple.Health")
    _ = press(app, ["Search", "Browse"])
    for s in ["Activity", "Steps"] {
      let c = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@ OR label BEGINSWITH[c] %@", s, s + ",")).firstMatch
      if c.exists && c.isHittable { c.tap(); Thread.sleep(forTimeInterval: 2.5) }
    }
    snap("health-open")
    work(app, "health")
  }
  func testFitness() throws { let app = try open("com.apple.Fitness"); snap("fitness-open"); work(app, "fitness") }
}
