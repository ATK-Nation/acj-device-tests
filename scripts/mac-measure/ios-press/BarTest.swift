import XCTest
import QuartzCore

// EVERY WAY TO MOVE APPLE'S TAB BAR (Andy, 2026-12-19: "speed matters, distance matters ...
// basically test every single like type of combination"). 4 tabs, as ours has. The app
// (Spy in Press.swift) writes down the finger and every part of the bar on every frame.
final class BarTest: XCTestCase {
  func testBar() {
    let app = XCUIApplication()
    app.launchArguments = ["-scene", "tabs", "-look", "dark"]
    app.launch()
    Thread.sleep(forTimeInterval: 5)
    let spots = ["Jobs", "Builders", "Messages", "Profile"].map { app.tabBars.buttons[$0].firstMatch.frame }
    print("PRESS tab spots \(spots)")
    let y = Double(spots[0].midY), step = Double(spots[3].midX - spots[0].midX) / 3
    let x = { (i: Double) in Double(spots[0].midX) + i * step }
    var count = 0
    /// Plays the paths, then waits until the bar rests.
    func play(_ name: String, _ paths: [[Double]], rest: Double = 1.5) {
      count += 1
      print("PRESS move \(count) \(name) \(CACurrentMediaTime())")
      if let wrong = playFingers(paths.map { $0.map { NSNumber(value: $0) } }) { print("PRESS broke \(count) \(name): \(wrong)") }
      Thread.sleep(forTimeInterval: rest)
    }
    func tap(_ i: Double, at t: Double = 0, hold: Double = 0.08) -> [Double] { [x(i), y, t, x(i), y, t + hold] }
    /// Xcode jumps straight to a new point whatever its time says (first run, 2026-12-19), and
    /// only a stop at a point takes time. So a slide is a jump and a 1/60 s stop, over and over.
    /// The stop ends a hair early: rounding once made the next jump start before it ended.
    func slide(_ px: Double, _ t: Double) -> [Double] { [px, y, t, px, y, t + 1.0 / 60 - 0.0005] }
    /// From tab a to tab b: held, then moved in `ms` at an even speed (or slow, fast, slow), then `stay`.
    func pull(_ a: Double, _ b: Double, _ ms: Double, hold: Double, stay: Double = 0, smooth: Bool = false, over: Double = 0) -> [Double] {
      var p = [x(a), y, 0]
      if hold > 0 { p += [x(a), y, hold] }
      let n = max(3, Int((ms * 60 / 1000).rounded()))
      for k in 1...n {
        let u = Double(k) / Double(n), v = smooth ? u * u * (3 - 2 * u) : u
        p += slide(x(a) + (x(b) - x(a) + over) * v, hold + Double(k - 1) / 60)
      }
      return stay > 0 ? p + [x(b) + over, y, hold + ms / 1000 + stay] : p
    }
    play("warm", [tap(1)]); play("warm", [tap(0)])
    // A walk that goes every way between 4 tabs once and ends where it began.
    let walk: [(Double, Double)] = [(0, 1), (1, 0), (0, 2), (2, 0), (0, 3), (3, 0), (0, 1), (1, 2), (2, 1), (1, 3), (3, 1), (1, 2), (2, 3), (3, 2), (2, 3), (3, 0)]
    for hold in [0.06, 0.16] { for (a, b) in walk { play("tap \(a) \(b) \(hold)", [tap(b, hold: hold)]) } }
    for ms in [90.0, 160, 300, 600, 1200] { for (a, b) in walk { play("pull \(a) \(b) \(ms)", [pull(a, b, ms, hold: 0.2)]) } }
    for ms in [90.0, 160, 300] { for (a, b) in walk { play("flick \(a) \(b) \(ms)", [pull(a, b, ms, hold: 0)]) } }
    for (a, b) in walk { play("stop \(a) \(b) 300", [pull(a, b, 300, hold: 0.2, stay: 0.4, smooth: true)]) }
    for ms in [120.0, 220] {
      for (a, b) in walk where b == 0 || b == 3 { play("over \(a) \(b) \(ms)", [pull(a, b, ms, hold: 0.1, over: b == 0 ? -40 : 40)]) ; if a != 0 && a != 3 { play("back", [tap(b)]) } }
    }
    // Fast clicking.
    for (name, seq) in [("far", [3.0, 0, 3, 0, 3, 0]), ("near", [1, 0, 1, 0, 1, 0]), ("walk", [1, 2, 3, 2, 1, 0]), ("mix", [2, 0, 3, 1, 3, 0])] {
      for gap in [0.12, 0.2, 0.3, 0.45] { 
        // The time between 2 taps is ignored too, so a finger rests on the empty page meanwhile.
        var paths: [[Double]] = []
        for (k, i) in seq.enumerated() {
          let t = Double(k) * gap
          paths += [tap(i, at: t, hold: 0.06), [200, 300, t + 0.0605, 200, 300, t + gap - 0.0005]]
        }
        play("quick \(name) \(gap)", paths, rest: 1.8)
      }
    }
    // Held, and pulled back and forth.
    for (a, b, period) in [(0.0, 3.0, 0.5), (0, 3, 1), (0, 3, 2), (1, 2, 0.4), (1, 2, 1)] {
      play("to", [tap(a)])
      var p = [x(a), y, 0, x(a), y, 0.3]
      for k in 1...Int(period * 3 * 60) { let t = Double(k) / 60; p += slide(x(a) + (x(b) - x(a)) * (1 - cos(2 * .pi * t / period)) / 2, 0.3 + t - 1.0 / 60) }
      play("sway \(a) \(b) \(period)", [p + [x(a), y, 0.3 + period * 3 + 0.3]], rest: 1.8)
    }
    print("PRESS bar done")
  }
}
