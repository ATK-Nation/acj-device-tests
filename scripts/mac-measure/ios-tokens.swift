// Apple's own tags inside an iPhone typing box (a search box holding picked tokens), to
// see if they are square like the Mac's or round (Andy, 2026-12-15: "why do they use
// square and some, and then do they ever have like pills as circles too"). Built and
// started by ios-tokens.mjs (mac-measure.yml, part=ios-tokens). Numbers are points,
// read from the parts UIKit itself makes. Made-up words only.
import UIKit

final class Lab: UIViewController {
  let box = UISearchTextField()
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    for (i, w) in ["English", "Mandarin"].enumerated() {
      box.insertToken(UISearchToken(icon: i == 1 ? UIImage(systemName: "globe") : nil, text: w), at: i)
    }
    box.text = "typed"
    box.tokenBackgroundColor = .systemOrange
    box.frame = CGRect(x: 20, y: 120, width: 350, height: 44)
    view.addSubview(box)
    let plain = UISearchTextField()
    plain.insertToken(UISearchToken(icon: nil, text: "Spanish"), at: 0)
    plain.frame = CGRect(x: 20, y: 190, width: 350, height: 36)
    view.addSubview(plain)
    // What an iPhone uses for a value you press, for beside it.
    let date = UIDatePicker()
    date.datePickerMode = .dateAndTime
    date.preferredDatePickerStyle = .compact
    date.frame = CGRect(x: 20, y: 250, width: 320, height: 40)
    view.addSubview(date)
  }
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
      var out: [String] = ["iOS \(UIDevice.current.systemVersion)"]
      func walk(_ v: UIView, _ d: Int) {
        let f = v.convert(v.bounds, to: nil)
        let l = v.layer
        let mask = (l.mask as? CAShapeLayer)?.path?.boundingBox
        out.append("\(String(repeating: "  ", count: d))\(type(of: v)) \(Int(f.minX)),\(Int(f.minY)) \(String(format: "%.1f x %.1f", f.width, f.height)) corner \(String(format: "%.2f", l.cornerRadius)) \(l.cornerCurve.rawValue)\(mask.map { " mask \($0)" } ?? "")")
        for s in v.subviews { walk(s, d + 1) }
      }
      walk(self.view, 0)
      let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      try? out.joined(separator: "\n").write(to: dir.appendingPathComponent("tree.txt"), atomically: true, encoding: .utf8)
    }
  }
}

@main final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = Lab()
    window?.makeKeyAndVisible()
    return true
  }
}
