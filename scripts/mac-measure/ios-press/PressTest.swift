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
  func pull(_ app: XCUIApplication, _ a: (CGFloat, CGFloat), _ b: (CGFloat, CGFloat)) {
    let zero = app.coordinate(withNormalizedOffset: .zero)
    zero.withOffset(CGVector(dx: a.0, dy: a.1)).press(forDuration: 0.8, thenDragTo: zero.withOffset(CGVector(dx: b.0, dy: b.1)), withVelocity: 90, thenHoldForDuration: 1.2)
    Thread.sleep(forTimeInterval: 2.5)
  }
  func tap(_ app: XCUIApplication, _ names: [String]) -> Bool {
    for s in names {
      let b = app.buttons.matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", s, s)).firstMatch
      if b.waitForExistence(timeout: 3), b.isHittable { b.tap(); Thread.sleep(forTimeInterval: 2); print("PRESS tapped \(s)"); return true }
    }
    print("PRESS none of \(names): \(app.buttons.allElementsBoundByIndex.prefix(30).map { $0.label })")
    return false
  }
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
  /// Apple's own crop box in Photos: its corners and sides pulled, then the photo moved.
  func testCrop() {
    let app = XCUIApplication(bundleIdentifier: "com.apple.mobileslideshow")
    app.launch()
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    _ = board.buttons["Don’t Allow"].firstMatch.waitForExistence(timeout: 25)
    for s in ["Don’t Allow", "Continue", "Not Now"] {
      for a in [app, board] { let b = a.buttons[s].firstMatch; if b.exists { b.tap(); Thread.sleep(forTimeInterval: 2) } }
    }
    print("PRESS crop start")
    let first = app.coordinate(withNormalizedOffset: .zero)
    first.withOffset(CGVector(dx: 335, dy: 340)).tap()
    Thread.sleep(forTimeInterval: 3)
    _ = tap(app, ["Edit", "Adjust"])
    _ = tap(app, ["Crop and Rotate", "Crop"])
    let zero = app.coordinate(withNormalizedOffset: .zero)
    _ = zero
    for e in app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'crop' OR identifier CONTAINS[c] 'crop'")).allElementsBoundByIndex.prefix(12) { print("PRESS crop part \(e.label) \(e.identifier) \(e.frame)") }
    let box = app.descendants(matching: .any).matching(NSPredicate(format: "identifier CONTAINS[c] 'crop'")).firstMatch
    print("PRESS crop box \(box.exists ? "\(box.frame)" : "unknown")")
    for (a, b) in [((385, 300), (300, 360)), ((20, 560), (90, 500)), ((200, 430), (150, 400))] as [((CGFloat, CGFloat), (CGFloat, CGFloat))] { pull(app, a, b) }
    print("PRESS crop done")
  }
  /// Apple's crop box outside Photos, whose editor draws no picture here: the Preview app,
  /// then Files. A picture and a list of what is on the screen at every step.
  func testPreview() {
    let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp"
    var n = 0
    let snap = { (what: String, app: XCUIApplication) in
      n += 1
      let base = "\(out)/crop-\(String(format: "%02d", n))-\(what)"
      try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: base + ".png"))
      try? app.debugDescription.write(toFile: base + ".txt", atomically: true, encoding: .utf8)
      print("PRESS snap \(what)")
    }
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let past = { (app: XCUIApplication) in
      for s in ["Continue", "Don’t Allow", "Not Now", "OK", "Done"] {
        for a in [app, board] { let b = a.buttons[s].firstMatch; if b.exists, b.isHittable { b.tap(); Thread.sleep(forTimeInterval: 2) } }
      }
    }
    for (id, name) in [("com.apple.PreviewShell", "preview"), ("com.apple.DocumentsApp", "files")] {
      let app = XCUIApplication(bundleIdentifier: id)
      app.launch()
      Thread.sleep(forTimeInterval: 5)
      past(app)
      snap("\(name)-start", app)
      if name == "preview" { _ = tap(app, ["Open", "Browse", "Open File", "Browse Files"]) } else { _ = tap(app, ["Browse"]) }
      past(app)
      let place = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] 'On My iPhone'")).firstMatch
      if place.waitForExistence(timeout: 3), place.isHittable { place.tap(); Thread.sleep(forTimeInterval: 2) }
      snap("\(name)-folder", app)
      let file = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH[c] 'croptest'")).firstMatch
      guard file.waitForExistence(timeout: 6) else { print("PRESS \(name): the picture is not there"); continue }
      file.tap()
      Thread.sleep(forTimeInterval: 5)
      past(app)
      snap("\(name)-open", app)
      if !tap(app, ["Crop", "Crop Image"]) { _ = tap(app, ["Markup", "Edit", "More"]); snap("\(name)-more", app); _ = tap(app, ["Crop", "Crop Image"]) }
      Thread.sleep(forTimeInterval: 2)
      snap("\(name)-crop", app)
      let box = app.windows.firstMatch.frame
      // Wherever the picture is: the 4 corners of the biggest image on the screen.
      let art = app.images.allElementsBoundByIndex.map { $0.frame }.filter { $0.width > 150 && $0.height > 150 }.max { $0.width * $0.height < $1.width * $1.height } ?? box.insetBy(dx: 20, dy: 200)
      print("PRESS \(name) art \(art)")
      for (a, b) in [((art.minX, art.minY), (art.minX + 70, art.minY + 60)), ((art.maxX, art.maxY), (art.maxX - 70, art.maxY - 60)), ((art.midX, art.midY), (art.midX - 40, art.midY - 30))] { pull(app, a, b); snap("\(name)-pulled", app) }
    }
    print("PRESS preview done")
  }
  /// The screenshot editor: the Mac takes the screenshot when it reads "shoot now".
  func testShot() {
    let app = XCUIApplication()
    app.launchArguments = ["-scene", "menu", "-look", "light"]
    app.launch()
    Thread.sleep(forTimeInterval: 2)
    print("PRESS shoot now")
    Thread.sleep(forTimeInterval: 6)
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    print("PRESS front \(board.debugDescription.split(separator: "\n").filter { $0.contains("label:") }.prefix(40).joined(separator: " / ").prefix(800))")
    print("PRESS editor buttons \(board.buttons.allElementsBoundByIndex.prefix(30).map { "\($0.label) \($0.frame)" })")
    pull(board, (60, 130), (130, 220))
    pull(board, (201, 130), (201, 260))
    pull(board, (340, 700), (270, 600))
    print("PRESS shot done")
  }
}
