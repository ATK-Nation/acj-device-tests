// Opens Apple's own iPhone apps and pictures each screen, to see where they really use
// coloured glass, on which buttons, and how big (Andy, 2026-12-15: "look at anything
// else ... maybe like the health app"). Nothing is signed in; made-up words only.
import XCTest

final class Tour: XCTestCase {
  let env = ProcessInfo.processInfo.environment
  var out: String { env["OUT"] ?? "/tmp" }
  var theme: String { env["THEME"] ?? "light" }
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0
  var name_ = ""

  override func setUp() { continueAfterFailure = true }

  func snap(_ what: String, _ app: XCUIApplication? = nil) {
    n += 1
    let base = "\(out)/ios-\(name_)-\(theme)-\(String(format: "%02d", n))-\(what)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: base + ".png"))
    if theme == "light", let app { try? app.debugDescription.write(toFile: base + ".txt", atomically: true, encoding: .utf8) }
  }

  /// Taps the first button with one of these names. False when none is there.
  @discardableResult
  func tap(_ app: XCUIApplication, _ names: [String], wait: Double = 1.5) -> Bool {
    for s in names {
      let b = app.buttons.matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", s, s)).firstMatch
      if b.exists && b.isHittable {
        b.tap()
        Thread.sleep(forTimeInterval: wait)
        return true
      }
    }
    return false
  }

  func type(_ el: XCUIElement, _ words: String) {
    guard el.waitForExistence(timeout: 3) else { return }
    el.tap()
    Thread.sleep(forTimeInterval: 1)
    el.typeText(words)
    Thread.sleep(forTimeInterval: 1)
  }

  /// Opens the app and goes past its welcome screens, with a picture of each.
  func open(_ id: String, _ name: String) throws -> XCUIApplication {
    name_ = name
    n = 0
    let here = (env["APPS"] ?? "").split(separator: ",").map(String.init)
    try XCTSkipUnless(here.contains(id), "\(id) is not on this iPhone")
    let app = XCUIApplication(bundleIdentifier: id)
    app.launch()
    Thread.sleep(forTimeInterval: 4)
    for i in 0..<8 {
      if board.alerts.firstMatch.exists {
        snap("ask\(i)")
        let a = board.alerts.firstMatch.buttons
        for s in ["Don’t Allow", "Don't Allow", "Not Now", "Cancel", "OK"] where a[s].exists { a[s].tap(); break }
        Thread.sleep(forTimeInterval: 1.5)
        continue
      }
      let welcome = ["Continue", "Get Started", "Not Now", "Set Up Later", "Skip", "Next", "Maybe Later", "Turn On Later", "Don’t Allow", "Done", "OK", "Close", "dismiss"]
      let shown = welcome.contains { s in let b = app.buttons[s].firstMatch; return b.exists && b.isHittable }
      if !shown { break }
      snap("welcome\(i)", app)
      if !tap(app, welcome, wait: 2.5) { break }
    }
    snap("home", app)
    return app
  }

  /// Every tab at the bottom.
  func tabs(_ app: XCUIApplication) {
    let bar = app.tabBars.firstMatch
    guard bar.exists else { return }
    for i in 0..<min(5, bar.buttons.count) {
      let b = bar.buttons.element(boundBy: i)
      if b.exists && b.isHittable { b.tap(); Thread.sleep(forTimeInterval: 2); snap("tab\(i)", app) }
    }
  }

  func testHealth() throws {
    let app = try open("com.apple.Health", "health")
    tabs(app)
    if tap(app, ["Add Data", "Add", "Edit"]) { snap("add", app) }
  }
  func testCalendar() throws {
    let app = try open("com.apple.mobilecal", "calendar")
    if tap(app, ["add-plus-button", "Add"]) {
      snap("new", app)
      type(app.textFields["Title"].firstMatch, "Dinner")
      snap("new-typed", app)
      tap(app, ["Add", "Done"])
      snap("added", app)
    }
  }
  func testReminders() throws {
    let app = try open("com.apple.reminders", "reminders")
    if tap(app, ["New Reminder", "Add Reminder", "Add"]) {
      snap("new", app)
      app.typeText("Buy milk")
      Thread.sleep(forTimeInterval: 1)
      snap("new-typed", app)
    }
  }
  func testContacts() throws {
    let app = try open("com.apple.MobileAddressBook", "contacts")
    app.cells.firstMatch.tap()
    Thread.sleep(forTimeInterval: 2)
    snap("person", app)
    app.terminate(); app.launch(); Thread.sleep(forTimeInterval: 2)
    if tap(app, ["Add"]) {
      type(app.textFields["First name"].firstMatch, "Zelda")
      snap("new-typed", app)
    }
  }
  func testMaps() throws {
    let app = try open("com.apple.Maps", "maps")
    let s = app.searchFields.firstMatch
    if s.exists {
      s.tap(); Thread.sleep(forTimeInterval: 1.5); snap("search", app)
      s.typeText("Apple Park Visitor Center\n"); Thread.sleep(forTimeInterval: 6); snap("place", app)
      if tap(app, ["Directions", "Drive"], wait: 5) { snap("directions", app) }
    }
  }
  func testPhotos() throws {
    let app = try open("com.apple.mobileslideshow", "photos")
    tabs(app)
    let p = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Photo'")).firstMatch
    if p.exists {
      p.tap(); Thread.sleep(forTimeInterval: 2); snap("photo", app)
      if tap(app, ["Edit"], wait: 3) { snap("edit", app) }
      if tap(app, ["Crop", "Filters"], wait: 2) { snap("edit-2", app) }
    }
  }
  func testMessages() throws {
    let app = try open("com.apple.MobileSMS", "messages")
    if app.cells.firstMatch.exists { app.cells.firstMatch.tap(); Thread.sleep(forTimeInterval: 2) }
    let box = app.textFields.matching(NSPredicate(format: "identifier == 'messageBodyField' OR label CONTAINS[c] 'Message'")).firstMatch
    if box.exists { type(box, "Hello") } else if app.textViews.firstMatch.exists { type(app.textViews.firstMatch, "Hello") }
    snap("typed", app)
  }
  func testSafari() throws {
    let app = try open("com.apple.mobilesafari", "safari")
    if tap(app, ["TabOverviewButton", "Tabs", "Show tab overview"]) { snap("tabs", app) }
  }
  func testShortcuts() throws {
    let app = try open("com.apple.shortcuts", "shortcuts")
    tabs(app)
    if tap(app, ["Create Shortcut", "Add", "New Shortcut"]) { snap("new", app) }
  }
  func testFitness() throws { tabs(try open("com.apple.Fitness", "fitness")) }
  func testWallet() throws { _ = try open("com.apple.Passbook", "wallet") }
  func testNews() throws { tabs(try open("com.apple.news", "news")) }
  func testFiles() throws { tabs(try open("com.apple.DocumentsApp", "files")) }
  func testPasswords() throws { _ = try open("com.apple.Passwords", "passwords") }
  func testJournal() throws { let app = try open("com.apple.journal", "journal"); if tap(app, ["New Entry", "Add", "Create"]) { snap("new", app) } }
  func testPreview() throws { _ = try open("com.apple.Preview", "preview") }
  func testGames() throws { tabs(try open("com.apple.games", "games")) }
  func testFreeform() throws { let app = try open("com.apple.freeform", "freeform"); if tap(app, ["New Board", "Create Board", "Add"]) { snap("new", app) } }
  func testWatch() throws { tabs(try open("com.apple.Bridge", "watch")) }
  func testSettings() throws { _ = try open("com.apple.Preferences", "settings") }
}
