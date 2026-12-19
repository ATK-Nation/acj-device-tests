import XCTest
import QuartzCore
import UIKit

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
    cropIn("com.apple.Preview", "preview")
    print("PRESS preview done")
  }
  func keep(_ app: XCUIApplication, _ what: String) {
    let out: String = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp"
    let base: String = out + "/crop-" + what
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: base + ".png"))
    try? app.debugDescription.write(toFile: base + ".txt", atomically: true, encoding: .utf8)
    print("PRESS snap \(what)")
  }
  func pastSheets(_ app: XCUIApplication) {
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    for word in ["Continue", "Don’t Allow", "Not Now", "OK", "Done"] {
      for owner in [app, board] {
        let b: XCUIElement = owner.buttons[word].firstMatch
        if b.exists && b.isHittable { b.tap(); Thread.sleep(forTimeInterval: 2) }
      }
    }
  }
  func named(_ app: XCUIApplication, _ test: String) -> XCUIElement {
    return app.descendants(matching: .any).matching(NSPredicate(format: test)).firstMatch
  }
  /// Everything of one kind, read from one still copy of the screen: a list read while the
  /// screen changes fails the whole test.
  func still(_ app: XCUIApplication, _ kind: XCUIElement.ElementType) -> [XCUIElementSnapshot] {
    guard let top = try? app.snapshot() else { return [] }
    var found: [XCUIElementSnapshot] = []
    var left: [XCUIElementSnapshot] = [top]
    while !left.isEmpty {
      let one = left.removeFirst()
      if one.elementType == kind { found.append(one) }
      left.append(contentsOf: one.children)
    }
    return found
  }
  func say(_ app: XCUIApplication, _ what: String) {
    print("PRESS \(what) has \(still(app, .button).prefix(40).map { $0.label + " / " + $0.identifier })")
  }
  /// Taps Crop if it can be seen.
  func crop(_ app: XCUIApplication) -> Bool {
    let c = named(app, "label BEGINSWITH[c] 'Crop' AND NOT label BEGINSWITH[c] 'croptest'")
    if c.waitForExistence(timeout: 2) && c.isHittable { print("PRESS found \(c.label)"); c.tap(); return true }
    return false
  }
  /// Crop, wherever it is: on the screen, or inside any menu of the top and bottom bars.
  func findCrop(_ app: XCUIApplication, _ name: String) -> Bool {
    if crop(app) { return true }
    var words: [String] = []
    for b in still(app, .button).prefix(40) { if !b.label.isEmpty && !words.contains(b.label) { words.append(b.label) } }
    for w in words {
      if ["Share", "Back", "Done", "Close", "Search", "Recents", "Shared", "Browse", "Delete"].contains(w) { continue }
      let b: XCUIElement = app.buttons[w].firstMatch
      if !b.exists || !b.isHittable { continue }
      b.tap()
      Thread.sleep(forTimeInterval: 3)
      keep(app, name + "-4-after-" + w.filter { $0.isLetter })
      say(app, "after " + w)
      if crop(app) { return true }
      // Shut what opened: a tap on the empty middle.
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
      Thread.sleep(forTimeInterval: 2)
    }
    return false
  }
  /// A colour map: red says how far across, green how far down, so every pixel of the
  /// crop box's edge says where Apple took it from.
  func colourMap() -> UIImage {
    let size = CGSize(width: 1020, height: 1020)
    let f = UIGraphicsImageRendererFormat()
    f.scale = 1
    return UIGraphicsImageRenderer(size: size, format: f).image { c in
      for y in stride(from: 0, to: 1020, by: 4) {
        for x in stride(from: 0, to: 1020, by: 4) {
          UIColor(red: CGFloat(x / 4) / 255, green: CGFloat(y / 4) / 255, blue: 0.5, alpha: 1).setFill()
          c.fill(CGRect(x: x, y: y, width: 4, height: 4))
        }
      }
    }
  }
  func cropIn(_ id: String, _ name: String) {
    UIPasteboard.general.image = colourMap()
    let app = XCUIApplication(bundleIdentifier: id)
    app.launch()
    // The first start draws nothing for about a minute.
    let new: XCUIElement = app.buttons["New Document"].firstMatch
    _ = new.waitForExistence(timeout: 150)
    Thread.sleep(forTimeInterval: 5)
    pastSheets(app)
    for way in ["New from Clipboard", "New Empty Image"] {
      if !new.exists { break }
      new.tap()
      Thread.sleep(forTimeInterval: 3)
      keep(app, name + "-1-menu")
      let pick: XCUIElement = app.buttons[way].firstMatch
      if !pick.exists || !pick.isEnabled { print("PRESS cannot press \(way)"); pastSheets(app); app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.1)).tap(); Thread.sleep(forTimeInterval: 2); continue }
      pick.tap()
      Thread.sleep(forTimeInterval: 4)
      let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
      for owner in [app, board] { let ok: XCUIElement = owner.buttons["Allow Paste"].firstMatch; if ok.exists { ok.tap() } }
      for w in ["Create", "Done", "OK"] { let b: XCUIElement = app.buttons[w].firstMatch; if b.exists && b.isHittable { keep(app, name + "-2-size"); b.tap() } }
      for _ in 0..<20 { if !new.exists { break }; Thread.sleep(forTimeInterval: 3) }
      keep(app, name + "-2-" + way.filter { $0.isLetter })
      say(app, way)
    }
    if new.exists { print("PRESS nothing opened"); return }
    Thread.sleep(forTimeInterval: 8)
    pastSheets(app)
    keep(app, name + "-3-open")
    say(app, "open picture")
    if !findCrop(app, name) { print("PRESS no Crop anywhere"); return }
    Thread.sleep(forTimeInterval: 4)
    keep(app, name + "-5-crop")
    say(app, "crop")
    // The biggest picture on the screen: its corners are the crop box's.
    var art: CGRect = app.windows.firstMatch.frame.insetBy(dx: 20, dy: 200)
    var most: CGFloat = 0
    for image in still(app, .image) + still(app, .scrollView) {
      let f: CGRect = image.frame
      if f.width > 150 && f.height > 150 && f.width * f.height > most { art = f; most = f.width * f.height }
    }
    print("PRESS \(name) art \(art)")
    let topLeft: (CGFloat, CGFloat) = (art.minX, art.minY)
    let topLeftIn: (CGFloat, CGFloat) = (art.minX + 70, art.minY + 60)
    pull(app, topLeft, topLeftIn)
    keep(app, name + "-6-top-left")
    let bottomRight: (CGFloat, CGFloat) = (art.maxX, art.maxY)
    let bottomRightIn: (CGFloat, CGFloat) = (art.maxX - 70, art.maxY - 60)
    pull(app, bottomRight, bottomRightIn)
    keep(app, name + "-7-bottom-right")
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
