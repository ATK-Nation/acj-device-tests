// How dark does an iPhone make the page behind a pop-up, and what does Apple's own "nothing here"
// screen look like? (Andy, 2026-12-21: "look at how Apple does it and like what type of shades they
// use".) The page is plain stripes, so the darkness can be read off the picture. Built and started by
// dim.mjs (mac-measure.yml, part=dim). Made-up words only. -scene page|alert|sheet|half|actions|empty|search
import UIKit

let scene = UserDefaults.standard.string(forKey: "scene") ?? "page"

final class Lab: UIViewController {
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    if scene == "empty" || scene == "search" { return }
    // White, mid grey, black and the theme's own page colour, top to bottom.
    let colors: [UIColor] = [.white, UIColor(white: 0.5, alpha: 1), .black, .systemBackground]
    let w = UIScreen.main.bounds.width / 4
    for (i, c) in colors.enumerated() {
      let v = UIView(frame: CGRect(x: CGFloat(i) * w, y: 0, width: w, height: 3000)); v.backgroundColor = c; view.addSubview(v)
    }
  }
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    switch scene {
    case "alert", "actions":
      let a = UIAlertController(title: "Remove This Chat?", message: "You cannot undo this.", preferredStyle: scene == "alert" ? .alert : .actionSheet)
      a.addAction(UIAlertAction(title: "Remove", style: .destructive)); a.addAction(UIAlertAction(title: "Cancel", style: .cancel))
      a.popoverPresentationController?.sourceView = view
      a.popoverPresentationController?.sourceRect = CGRect(x: 200, y: 500, width: 2, height: 2)
      present(a, animated: false)
    case "sheet", "half":
      let s = UIViewController(); s.view.backgroundColor = .systemBackground
      if scene == "half" { s.sheetPresentationController?.detents = [.medium()] }
      present(s, animated: false)
    case "empty":
      var c = UIContentUnavailableConfiguration.empty()
      c.image = UIImage(systemName: "bookmark"); c.text = "Nothing Saved Yet"; c.secondaryText = "Bookmark jobs and builders to find them again fast."
      c.button = .borderedProminent(); c.button.title = "Browse Jobs"
      contentUnavailableConfiguration = c
    case "search":
      var c = UIContentUnavailableConfiguration.search(); c.text = "No Results for “zzqq”"; contentUnavailableConfiguration = c
    default: break
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
      var out = ["\(scene) iOS \(UIDevice.current.systemVersion)"]
      func walk(_ v: UIView, _ d: Int) {
        let f = v.convert(v.bounds, to: nil)
        var line = "\(String(repeating: " ", count: d))\(type(of: v)) \(Int(f.minX)),\(Int(f.minY)) \(String(format: "%.1fx%.1f", f.width, f.height)) corner \(String(format: "%.1f", v.layer.cornerRadius))"
        if let c = v.backgroundColor { var w: CGFloat = 0, a: CGFloat = 0; if c.resolvedColor(with: v.traitCollection).getWhite(&w, alpha: &a) { line += String(format: " bg white %.3f alpha %.3f", w, a) } }
        if v.alpha < 1 { line += String(format: " alpha %.3f", v.alpha) }
        if let l = v as? UILabel { line += " font \(l.font.pointSize) \(l.font.fontName) \"\(l.text ?? "")\"" }
        out.append(line)
        for s in v.subviews { walk(s, d + 1) }
      }
      for w in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).flatMap(\.windows) { walk(w, 0) }
      let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      let theme = self.traitCollection.userInterfaceStyle == .dark ? "dark" : "light"
      try? out.joined(separator: "\n").write(to: dir.appendingPathComponent("\(scene)-\(theme).txt"), atomically: true, encoding: .utf8)
    }
  }
}

@main final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window?.rootViewController = Lab(); window?.makeKeyAndVisible(); return true
  }
}
