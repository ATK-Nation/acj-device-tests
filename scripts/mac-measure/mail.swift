// The Mail tour. Not built on its own: mail.mjs joins it to the clicking and filming half
// of motion.swift. Every step saves a picture (still-<name>.png) and the exact place and
// size of every control macOS knows about (tree-<name>.txt).

func type(_ s: String) {
  for ch in s {
    for d in [true, false] {
      let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: d)
      // Without this the Command key of an earlier Select All still counts as held, and the
      // "." of an address becomes Command-period, which is Cancel (2026-12-16).
      e?.flags = []
      var u = Array(String(ch).utf16)
      e?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
      e?.post(tap: .cghidEventTap)
    }
    wait(0.02)
  }
}
let RETURN: CGKeyCode = 36, TAB: CGKeyCode = 48, DELETE: CGKeyCode = 51
func rightClick(_ p: CGPoint) {
  move(p); wait(0.15)
  for t in [CGEventType.rightMouseDown, .rightMouseUp] {
    CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .right)?.post(tap: .cghidEventTap)
    wait(0.05)
  }
}
func wheel(_ dx: Int32, _ dy: Int32, _ steps: Int = 10) {
  for _ in 0..<steps {
    CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2, wheel1: dy, wheel2: dx, wheel3: 0)?.post(tap: .cghidEventTap)
    wait(0.016)
  }
}
func theme(_ dark: Bool) {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
  p.arguments = ["-e", "tell application \"System Events\" to tell appearance preferences to set dark mode to \(dark)"]
  try? p.run(); p.waitUntilExit(); wait(3)
}
let MAIL = "com.apple.mail"
var app: AXUIElement!
@discardableResult func look(_ name: String) -> [Found] {
  photo(name)
  let t = tree(app, 2500)
  dump(name, t)
  return t
}
func cut(_ f: CGRect, _ pad: CGFloat = 10) -> CGRect { f.insetBy(dx: -pad, dy: -pad) }

func signIn() -> Bool {
  let me = "zelda" + "@" + "HOST_NAME"
  for round in 0..<16 {
    app = appElement(MAIL)
    if app == nil { open(["-a", "Mail"]); wait(6); continue }
    let t = look(String(format: "signin-%02d", round))
    let sheet = t.first { $0.role == "AXSheet" }?.frame
    if sheet == nil, t.contains(where: { $0.role == "AXToolbar" }), round > 0 { return true }
    let inSheet = t.filter { f in sheet.map { $0.insetBy(dx: -4, dy: -4).contains(f.mid) } ?? true }
    let boxes = inSheet.filter { ["AXTextField", "AXSecureTextField", "AXComboBox"].contains($0.role) && $0.frame.width > 60 }
    let words = inSheet.filter { $0.role == "AXStaticText" || $0.role == "AXHeading" }
    // The page after sign-in: "Mail Privacy Protection" wants a pick before Continue works.
    if let pick = t.first(where: { $0.label.contains("MAIL_PRIVACY_PROTECTION_ENABLE") }) {

      click(pick.mid); wait(1.5)
    }
    for (i, b) in boxes.enumerated() {
      // Its label is its own name, or the nearest words left of it or above it.
      let near = words.filter { w in
        (abs(w.frame.midY - b.frame.midY) < 14 && w.frame.maxX <= b.frame.minX + 6) || (w.frame.maxY <= b.frame.minY + 8 && b.frame.minY - w.frame.maxY < 40 && abs(w.frame.minX - b.frame.minX) < 60)
      }.min { abs($0.frame.midY - b.frame.midY) < abs($1.frame.midY - b.frame.midY) }
      let l = (b.label + " " + (near?.label ?? "")).lowercased()
      var v = ""
      if b.sub == "AXSecureTextField" || b.role == "AXSecureTextField" || l.contains("password") { v = "PASS_WORD" }
      else if l.contains("incoming") { v = "HOST_NAME" }
      else if l.contains("outgoing") { v = "HOST_NAME" }
      else if l.contains("user") || l.contains("email") || l.contains("@") { v = me }
      else if l.contains("name") { v = "Zelda Quill" }
      else if l.contains("description") { v = "Pretend" }
      else if boxes.count == 1 { v = me }
      note("sign-in \(round): box \(i) [\(l.prefix(60))] gets \(v == "PASS_WORD" ? "the password" : v.isEmpty ? "nothing" : v)")
      if v.isEmpty { continue }
      click(b.mid); wait(0.4)
      if let old = attr(b.el, kAXValueAttribute) as? String, !old.isEmpty { key(0, [.maskCommand]); wait(0.15); key(DELETE); wait(0.2) }
      type(v); wait(0.4)
      let got = attr(b.el, kAXValueAttribute) as? String ?? ""
      if got.count != v.count {
        note("sign-in \(round): box \(i) took \(got.count) of \(v.count) letters by typing, so its words were set directly")
        AXUIElementSetAttributeValue(b.el, kAXValueAttribute as CFString, v as CFString); wait(0.4)
      }
    }
    wait(1)
    if NSRunningApplication.runningApplications(withBundleIdentifier: MAIL).isEmpty { note("sign-in \(round): Mail closed while typing"); continue }
    let after = look(String(format: "signin-%02d-typed", round))
    let labels = ["Sign In", "Continue", "Next", "Connect", "Done", "Add", "Save", "OK"]
    var hit: Found?
    for want in labels where hit == nil {
      hit = after.first { f in f.role == "AXButton" && f.frame.width > 30 && (sheet.map { $0.contains(f.mid) } ?? true) && (attr(f.el, kAXEnabledAttribute) as? Bool ?? true) && f.label.components(separatedBy: " | ").contains(want) }
    }
    if let hit { note("sign-in \(round): pressed \(hit.label)"); click(hit.mid) } else {
      note("sign-in \(round): no button can be pressed. Sheet: \(after.filter { sheet?.contains($0.mid) ?? true }.map { "\($0.role) \($0.label)" }.joined(separator: " / ").prefix(700))")
      // The other way in: "choose from a list", then "Other Mail Account".
      let inside = after.filter { f in sheet.map { $0.contains(f.mid) } ?? true }
      if let other = inside.first(where: { $0.label.contains("Other Mail") }) { click(other.mid); wait(1); key(RETURN) }
      else if let link = inside.first(where: { $0.role == "AXLink" }) { click(CGPoint(x: link.frame.minX + 60, y: link.frame.maxY - 8)) }
      else { key(RETURN) }
    }
    wait(boxes.isEmpty ? 5 : 14)
  }
  return false
}

func tipOf(_ name: String, _ f: Found) {
  move(CGPoint(x: f.mid.x, y: f.mid.y + 160)); wait(0.6)
  move(f.mid); wait(2.4)
  photo("tip-\(name)")
}

func everything() {
  note("macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")
  realMotion()
  note("Reduce Motion: \(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)")
  if let display, let m = CGDisplayCopyDisplayMode(display.displayID) { note("screen \(m.width) x \(m.height) points, \(m.pixelWidth) x \(m.pixelHeight) pixels, \(m.refreshRate) Hz") }
  theme(false)
  open(["-a", "Mail"])
  wait(10)
  guard signIn() else { note("NOT signed in"); return }
  note("signed in")
  wait(12)
  let W = CGFloat(min(1440, (display?.width ?? 1024) - 20)), H = CGFloat(min(900, (display?.height ?? 768) - 130))
  let big = CGRect(x: 10, y: 34, width: W, height: H)
  guard let w = window(app) else { note("no window"); return }
  place(w, big)
  var t = look("01-first")
  if let b = find(t, ["AXButton"], "Try Categories") { click(b.mid); wait(4); t = look("02-categories-on") }
  var list = t.first { $0.role == "AXTable" }?.frame ?? CGRect(x: 260, y: 160, width: 350, height: 500)
  let away = CGPoint(x: big.maxX - 200, y: big.maxY - 120)
  func row(_ i: Int, _ t: [Found]) -> Found? { let r = t.filter { $0.role == "AXRow" && $0.frame.minX > big.minX + 150 && $0.frame.minY > big.minY + 100 && $0.frame.maxY < big.maxY && $0.frame.height > 60 }; return i < r.count ? r[i] : nil }
  func cat(_ s: String, _ t: [Found]) -> Found? { t.first { $0.role == "AXButton" && $0.label.contains(s) && $0.frame.minY < big.minY + 110 && $0.frame.height > 20 } }
  func bar(_ s: String, _ t: [Found]) -> Found? { t.first { ["AXButton", "AXCheckBox", "AXMenuButton"].contains($0.role) && $0.frame.minY < big.minY + 54 && $0.label.components(separatedBy: " | ").contains(s) } }

  // Open a message: how the list row and the reading side look.
  // The last pill slides off the edge of the column, so press the part of it that shows.
  func shown(_ b: Found) -> CGPoint { CGPoint(x: min(b.mid.x, list.maxX - 8), y: b.mid.y) }
  if let all = cat("All Mail", t) {
    let strip = CGRect(x: list.minX - 4, y: all.frame.minY - 12, width: list.width + 8, height: all.frame.height + 24)
    move(shown(all)); wait(1)
    clip("pill-hidden-one", 1, strip, [(0.3, "down", { down(shown(all)) }), (0.9, "up", { up(shown(all)) })])
    wait(3); t = look("03-all-mail")
  }
  // A new account's Inbox stays empty on screen until a search is opened and closed (2026-12-16).
  if let f = t.first(where: { $0.sub == "AXSearchField" }) {
    click(f.mid); wait(1); type("trip"); wait(4); key(RETURN); wait(2)
    key(0, [.maskCommand]); key(DELETE); wait(1); key(ESC); wait(1); key(ESC); wait(3)
  }
  // Mail fetches slowly on a new account: ask it to, and wait for the first message.
  key(45, [.maskCommand, .maskShift])
  for i in 0..<12 {
    if let tb = tree(app, 3000).first(where: { $0.role == "AXTable" && $0.label.contains("messageList") }) { list = tb.frame }
    t = tree(app, 3000)
    if t.contains(where: { $0.label.contains("addressLabel") }) { note("messages showed after \(i * 5) s"); break }
    if i % 8 == 7 { key(45, [.maskCommand, .maskShift]) }
    wait(5)
  }
  list.size.height = min(list.height, big.maxY - list.minY)
  wait(2); t = look("03-messages")
  if let r = row(0, t) {
    move(r.mid); wait(1.2); photo("row-hover")
    clip("row-click", 1, cut(list, 4), [(0.3, "down", { down(r.mid) }), (0.5, "up", { up(r.mid) })])
    wait(2); t = look("04-message-open")
    move(away); wait(1); photo("05-message-open-no-pointer")
    // Pointing at the message itself: Mail shows small buttons on it only then.
    move(CGPoint(x: list.maxX + 400, y: big.minY + 100)); wait(1.2); look("06-message-hover")
    if let r3 = row(3, t) { click(r3.mid); wait(2); look("07-another-message") }
  } else { note("no message rows: \(t.filter { $0.role == "AXRow" }.count) rows") }

  // Every button in the top bar: hover film, tip, and the press.
  for s in ["Sidebar", "Filter", "View Options", "New Message", "Reply", "Reply All", "Forward", "Archive", "Delete", "Junk", "Move", "Search"] {
    guard let b = bar(s, t) ?? t.first(where: { $0.label.contains(s) && $0.frame.minY < big.minY + 54 && $0.frame.width > 20 && $0.frame.height > 20 }) else { note("top bar: \(s) not found"); continue }
    tipOf(s.replacingOccurrences(of: " ", with: "-"), b)
    if ["Filter", "Reply All", "New Message", "Delete"].contains(s) { hover("bar-hover-\(s.replacingOccurrences(of: " ", with: "-"))", b.frame, away: away, pad: 40) }
    if ["Reply All", "New Message"].contains(s) {
      // Hold it down, then slide off before letting go, so nothing opens.
      for i in 1...REPS {
        move(b.mid); wait(0.9)
        clip("bar-hold-\(s.replacingOccurrences(of: " ", with: "-"))", i, cut(b.frame, 60), [(0.3, "down", { down(b.mid) }), (1.4, "slide-off", { mouse(.leftMouseDragged, away) })])
        up(away); wait(0.5)
      }
      move(b.mid); wait(0.5); down(b.mid); wait(0.7); photo("held-\(s.replacingOccurrences(of: " ", with: "-"))"); mouse(.leftMouseDragged, away); wait(0.3); up(away); wait(0.5)
    }
  }
  move(away); wait(0.5)
  for s in ["View Options", "Move"] {
    if let b = bar(s, t) {
      clip("menu-\(s.replacingOccurrences(of: " ", with: "-"))", 1, CGRect(x: b.frame.minX - 120, y: b.frame.minY - 10, width: 380, height: 420), [(0.3, "down", { down(b.mid) }), (0.4, "up", { up(b.mid) })])
      look("menu-\(s.replacingOccurrences(of: " ", with: "-"))"); key(ESC); wait(0.8)
    }
  }
  if let b = bar("Filter", t) { click(b.mid); wait(2); look("filter-on"); click(b.mid); wait(1.5) }

  // The category pills: click each, filmed. The chosen one grows and gets its word.
  for s in ["Primary", "Transactions", "Updates", "Promotions", "All Mail"] {
    t = tree(app, 2500)
    guard let b = cat(s, t) else { note("pill \(s) not found"); continue }
    let strip = CGRect(x: list.minX - 4, y: b.frame.minY - 12, width: list.width + 8, height: b.frame.height + 24)
    let at = shown(b)
    move(at); wait(1.2); photo("pill-hover-\(s)")
    for i in 1...1 { clip("pill-\(s.replacingOccurrences(of: " ", with: "-"))", i, strip, [(0.3, "down", { down(at) }), (0.9, "up", { up(at) })]) }
    move(away); wait(1.2)
    look("pill-\(s)")
  }

  // Right click, hover tools on a row, a swipe.
  t = tree(app, 2500)
  if let r = row(1, t) {
    rightClick(r.mid); wait(1.5); look("row-right-click"); key(ESC); wait(0.8)
    move(r.mid); clip("row-swipe", 1, cut(list, 4), [(0.3, "swipe", { wheel(-30, 0, 12) })]); photo("row-swiped"); key(ESC); wait(1)
    move(CGPoint(x: list.midX, y: list.midY)); wheel(0, -20, 10); wait(1); look("list-scrolled"); wheel(0, 20, 20); wait(1)
  }

  // Search: click, type, the menu under it, pick one, clear.
  t = tree(app, 2500)
  if let s = t.first(where: { $0.sub == "AXSearchField" || ($0.label.contains("Search") && $0.frame.minY < big.minY + 54 && $0.frame.width > 20) }) {
    let area = CGRect(x: big.maxX - 620, y: big.minY, width: 620, height: 300)
    clip("search-open", 1, area, [(0.3, "down", { down(s.mid) }), (0.4, "up", { up(s.mid) })])
    look("search-empty")
    type("New York trip"); wait(3); t = look("search-typed")
    key(125); wait(1); photo("search-first-choice")
    key(125); wait(1); photo("search-second-choice")
    key(RETURN); wait(3); look("search-picked")
    type(" and a very long search that does not fit in the box at all"); wait(2); look("search-long")
    key(0, [.maskCommand]); key(DELETE); wait(1); key(ESC); wait(1); key(ESC); wait(2); look("search-closed")
  } else { note("no search box found") }

  // Write a message: every line of it, with a lot in each.
  NSRunningApplication.runningApplications(withBundleIdentifier: MAIL).first?.activate(options: [])
  key(45, [.maskCommand]); wait(3)
  t = look("compose-empty")
  for p in ["fern", "bram", "odette", "ivo", "news", "orders", "rail"] { type(p + "@" + "HOST_NAME" + ","); wait(0.5) }
  wait(1); look("compose-many-people")
  key(TAB); wait(0.4); key(TAB); wait(0.4)
  type("A subject that is much too long for one line, so we can see if it goes to the right or down to a second line in the box, with some more words on the end of it"); wait(1)
  look("compose-long-subject")
  key(TAB); wait(0.5); type("Words in the message itself go down to the next line when they reach the edge, and the window does not grow."); wait(1)
  look("compose-words")
  if let f = tree(app, 2500).first(where: { ["AXButton", "AXCheckBox", "AXMenuButton"].contains($0.role) && $0.label.localizedCaseInsensitiveContains("format") }) { click(f.mid); wait(1.5); look("compose-format-bar") }
  key(13, [.maskCommand]); wait(2)
  t = look("compose-close-question")
  if let b = t.first(where: { $0.role == "AXButton" && ($0.label.contains("Delete") || $0.label.contains("Don")) && t.contains { $0.role == "AXSheet" } }) { click(b.mid); wait(1.5) } else { key(ESC); wait(1) }

  // Settings: another page with many sizes together.
  key(43, [.maskCommand]); wait(3); t = look("settings-1")
  let tabs = t.filter { $0.role == "AXButton" && $0.frame.minY < 160 && $0.frame.width > 40 && $0.frame.height > 30 }
  for (i, b) in tabs.prefix(9).enumerated() { click(b.mid); wait(1.5); look("settings-tab-\(i)") }
  key(13, [.maskCommand]); wait(1.5)

  // The window made smaller: what goes first, and what never shrinks.
  for wide in [1200, 1000, 860, 720, 600] where CGFloat(wide) <= W {
    place(w, CGRect(x: 10, y: 34, width: CGFloat(wide), height: H)); wait(1.5); look("width-\(wide)")
  }
  place(w, big); wait(1.5)
  if let b = bar("Sidebar", tree(app, 2500)) {
    clip("sidebar-close", 1, CGRect(x: big.minX, y: big.minY, width: 700, height: 300), [(0.3, "down", { down(b.mid) }), (0.4, "up", { up(b.mid) })])
    look("sidebar-closed"); key(1, [.maskCommand, .maskControl]); wait(2)
  }

  // The same screens in dark.
  theme(true)
  if let r = row(0, tree(app, 2500)) { click(r.mid); wait(2) }
  move(away); wait(1); look("dark-main")
  if let s = tree(app, 2500).first(where: { $0.sub == "AXSearchField" }) { click(s.mid); wait(1); type("New York trip"); wait(3); look("dark-search"); key(ESC); wait(1); key(ESC) }
  key(45, [.maskCommand]); wait(3); look("dark-compose")
}
