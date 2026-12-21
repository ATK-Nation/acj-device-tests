import XCTest

// THE FINGER. keyboard.mjs writes one order at a time in a file; this does it on the
// iPhone's screen and writes the answer. A real touch, because Apple's Safari driver
// never focuses a text box, so the keyboard would never open.
final class Finger: XCTestCase {
  func testFinger() throws {
    continueAfterFailure = true
    let dir = ProcessInfo.processInfo.environment["ORDERS"]!
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    let order = "\(dir)/order.json", answer = "\(dir)/answer.json"
    var last = -1
    func say(_ n: Int, _ o: [String: Any]) {
      var o = o; o["n"] = n
      try? JSONSerialization.data(withJSONObject: o).write(to: URL(fileURLWithPath: answer), options: .atomic)
    }
    func box(_ f: CGRect) -> [Double] { f.isNull || f.isInfinite ? [] : [f.minX, f.minY, f.width, f.height].map(Double.init) }
    say(0, ["ready": true])
    let end = Date().addingTimeInterval(1500)
    while Date() < end {
      Thread.sleep(forTimeInterval: 0.05)
      guard let data = FileManager.default.contents(atPath: order), let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let n = o["n"] as? Int, n != last, let what = o["do"] as? String else { continue }
      last = n
      switch what {
      case "quit": say(n, [:]); return
      case "open":
        if safari.state != .runningForeground { safari.launch() }
        XCUIDevice.shared.system.open(URL(string: o["url"] as! String)!)
        say(n, ["up": safari.wait(for: .runningForeground, timeout: 20)])
      case "path":
        let wrong = playFingers([(o["path"] as! [Double]).map { NSNumber(value: $0) }])
        say(n, wrong == nil ? [:] : ["error": wrong!])
      case "touch":
        // Xcode's own touch, for a phone where the path player's never lands.
        let xy = o["at"] as! [Double]
        safari.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: xy[0], dy: xy[1])).press(forDuration: o["hold"] as? Double ?? 0.05)
        say(n, [:])
      case "drag":
        let a = o["from"] as! [Double], b = o["to"] as! [Double]
        let at = { (p: [Double]) in safari.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: p[0], dy: p[1])) }
        at(a).press(forDuration: 0.05, thenDragTo: at(b))
        say(n, [:])
      case "turn":
        XCUIDevice.shared.orientation = o["way"] as? String == "sideways" ? .landscapeLeft : .portrait
        Thread.sleep(forTimeInterval: 1.5)
        say(n, [:])
      case "keyboard":
        // Where the keys really are, from the iPhone itself and not from the page.
        let k = safari.keyboards.firstMatch
        say(n, ["shown": k.exists, "keys": k.exists ? box(k.frame) : [], "screen": box(safari.frame), "keysCount": k.exists ? k.keys.count : 0])
      case "bars":
        var found: [[String: Any]] = []
        for (kind, q) in [("bar", safari.toolbars), ("tab bar", safari.tabBars), ("nav", safari.navigationBars)] {
          for e in q.allElementsBoundByIndex.prefix(6) where e.exists { found.append(["kind": kind, "name": e.identifier, "box": box(e.frame)]) }
        }
        for e in safari.textFields.allElementsBoundByIndex.prefix(8) where e.exists { found.append(["kind": "field", "name": e.identifier + " " + e.label, "box": box(e.frame)]) }
        for id in ["TabBarItemTitle", "CapsuleNavigationBar?isSelected=true", "BackButton", "MoreMenuButton", "Address"] {
          let e = safari.descendants(matching: .any).matching(identifier: id).firstMatch
          if e.exists { found.append(["kind": "part", "name": id, "box": box(e.frame)]) }
        }
        say(n, ["bars": found])
      case "tree": say(n, ["tree": safari.debugDescription])
      case "press":
        let b = safari.buttons[o["name"] as! String].firstMatch
        let there = b.exists
        if there { b.tap() }
        say(n, ["pressed": there])
      default: say(n, ["error": "no such order: \(what)"])
      }
    }
  }
}
