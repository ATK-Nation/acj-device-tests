// Uses Apple's own Messages on the iPhone simulator, to see what each menu holds and how
// Reply, Edit, Forward and the rest work (Andy, 2026-12-18: "what they have in the drop
// downs when you right click, like everything basically"). Made-up words only.
import XCTest

final class Chat: XCTestCase {
  var out: String { ProcessInfo.processInfo.environment["OUT"] ?? "/tmp" }
  let app = XCUIApplication(bundleIdentifier: "com.apple.MobileSMS")
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0
  let start = Date()

  func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }

  func snap(_ what: String) {
    n += 1
    let base = "\(out)/chat-\(String(format: "%02d", n))-\(what)"
    print("CHAT \(String(format: "%.1f", Date().timeIntervalSince(start)))s \(what)")
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: base + ".png"))
    try? app.debugDescription.write(toFile: base + ".txt", atomically: true, encoding: .utf8)
  }

  func named(_ names: [String]) -> XCUIElement? {
    for s in names {
      let e = app.descendants(matching: .any).matching(NSPredicate(format: "(label ==[c] %@ OR identifier ==[c] %@) AND elementType != 48", s, s))
      for i in 0..<min(4, e.count) { let x = e.element(boundBy: i); if x.exists && x.isHittable { return x } }
    }
    return nil
  }

  @discardableResult
  func tap(_ names: [String], _ s: Double = 1.6) -> Bool {
    guard let e = named(names) else { print("CHAT no button: \(names.joined(separator: " / "))"); return false }
    e.tap(); wait(s); return true
  }

  func clear() {
    for _ in 0..<4 {
      if board.alerts.firstMatch.exists {
        let a = board.alerts.firstMatch.buttons
        for s in ["Don\u{2019}t Allow", "Not Now", "Cancel", "OK"] where a[s].exists { a[s].tap(); break }
        wait(1.2)
      } else if let e = named(["Continue", "Not Now", "Skip"]) { e.tap(); wait(2) } else { return }
    }
  }

  func box() -> XCUIElement { app.textFields["messageBodyField"].exists ? app.textFields["messageBodyField"].firstMatch : app.textViews["messageBodyField"].firstMatch }

  func send(_ words: String) {
    let b = box()
    guard b.waitForExistence(timeout: 4) else { print("CHAT no typing box"); return }
    b.tap(); wait(0.8); b.typeText(words); wait(0.8)
    tap(["sendButton", "Send"], 2)
  }

  /// The bubble with these words.
  func bubble(_ words: String) -> XCUIElement? {
    let e = app.collectionViews["TranscriptCollectionView"].descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words))
    for i in stride(from: e.count - 1, through: 0, by: -1) { let x = e.element(boundBy: i); if x.exists && x.isHittable { return x } }
    return nil
  }

  @discardableResult
  func hold(_ words: String) -> Bool {
    guard let b = bubble(words) else { print("CHAT no bubble: \(words)"); return false }
    b.press(forDuration: 1.1); wait(1.6); return true
  }

  func away() { app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)).tap(); wait(1.2) }

  func openChat() {
    app.terminate(); app.launch(); wait(3); clear()
    if app.collectionViews["TranscriptCollectionView"].exists && box().exists { return }
    app.cells.firstMatch.tap(); wait(2); clear()
  }

  func test1Menu() {
    app.launch(); wait(4); clear(); snap("list")
    openChat(); snap("open")
    send("Can you start on Monday?"); clear()
    send("The booking page is done"); clear(); wait(3)
    snap("sent")
    if hold("booking page") { snap("menu"); if tap(["More", "More\u{2026}", "More..."]) { snap("menu-more") } }
    away(); away()
  }
  func test2Reply() {
    openChat()
    if hold("start on Monday"), tap(["Reply"]) { snap("reply"); let b = box(); if b.exists { b.typeText("Yes, I can") ; wait(1); snap("reply-typed"); tap(["sendButton", "Send"], 2.5); snap("reply-sent"); away(); snap("reply-in-chat") } }
  }
  func test3Edit() {
    openChat(); send("Sending the file now"); wait(2)
    if hold("Sending the file"), tap(["Edit"]) { snap("edit"); app.typeText(" ok"); wait(1); snap("edit-typed"); tap(["Confirm edit", "Done", "checkmark", "Confirm"], 2); snap("edit-done") }
    openChat()
    if hold("Sending the file"), tap(["Undo Send"], 0.6) { snap("unsend"); wait(2); snap("unsend-done") }
  }
  func test4More() {
    openChat()
    if hold("booking page") {
      if !tap(["Select", "More\u{2026}", "More..."]) { tap(["More"]) ; tap(["Select"]) }
      snap("select")
      if tap(["Forward", "forwardButton", "Share", "arrowshape.turn.up.right"]) { snap("forward"); app.typeText("Zelda"); wait(1); snap("forward-typed") }
    }
    openChat()
    if hold("booking page") { if !tap(["Select", "More\u{2026}", "More..."]) { tap(["More"]); tap(["Select"]) }
      if tap(["Delete", "Trash", "deleteButton"]) { snap("delete") } }
  }
  func test5React() {
    openChat()
    if hold("start on Monday") { if tap(["Thumbs up", "Like", "Thumbs Up", "Liked"], 1.8) { snap("reacted") } ; away() }
    let t = app.collectionViews["TranscriptCollectionView"].firstMatch
    if t.exists {
      let a = t.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.4)), b = t.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.4))
      a.press(forDuration: 0.05, thenDragTo: b, withVelocity: .slow, thenHoldForDuration: 1.5)
      snap("times-after")
    }
    if tap(["add", "Add"]) { snap("plus"); away() }
    openChat()
    if tap(["ConversationTitle", "Contact photo"], 2.5) { snap("info") }
  }
  func test6List() {
    app.terminate(); app.launch(); wait(3); clear()
    if box().exists { tap(["BackButton", "Messages", "Back"]) }
    let c = app.cells.firstMatch
    if c.exists {
      c.press(forDuration: 1.2); wait(1.6); snap("row-menu"); away(); wait(1)
      c.swipeLeft(); wait(1); snap("row-left"); away()
      c.swipeRight(); wait(1); snap("row-right"); away()
    }
    if tap(["Filters", "filterButton", "Filter", "Edit", "Select Messages"]) { snap("list-menu") }
  }
}
