import ObjectiveC
import UIKit

// Shows Apple's own typing dots (the bubble Messages draws while someone types) in the
// simulator, and writes where every part is on every frame. Made and run by ../typing-dots.mjs.
// Apple's names can change with a new iOS: whatever is missing is written down, never guessed.

func out(_ s: String) { print("DOTS \(s)"); fflush(stdout) }
func num(_ v: CGFloat) -> String { String(format: "%.3f", Double(v)) }

final class Lab: UIViewController {
  var layers: [(String, CALayer)] = []
  var start: CFTimeInterval = 0
  var label = ""
  var link: CADisplayLink?

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    view.backgroundColor = .systemBackground
    out("handle \(dlopen("/System/Library/PrivateFrameworks/ChatKit.framework/ChatKit", RTLD_NOW) != nil)")
    // Only ChatKit's own names: turning every class in the phone into text crashed the app (2026-12-16).
    var names = ["CKTypingIndicatorLayer", "CKTypingView", "CKTypingIndicatorView"]
    if let first = names.lazy.compactMap({ NSClassFromString($0) }).first, let image = class_getImageName(first) {
      out("image \(String(cString: image))")
      var n: UInt32 = 0
      if let all = objc_copyClassNamesForImage(image, &n) {
        for i in 0..<Int(n) { let s = String(cString: all[i]); if s.contains("Typing"), !names.contains(s) { names.append(s) } }
      }
    }
    for s in names { if let c = NSClassFromString(s) { describe(s, c) } else { out("MISSING \(s)") } }
    guard let c = NSClassFromString("CKTypingIndicatorLayer") as? CALayer.Type else { out("MISSING CKTypingIndicatorLayer"); return finish() }
    let layer = c.init()
    var size = CGSize(width: 80, height: 60)
    let sel = NSSelectorFromString("defaultSize")
    if let m = class_getClassMethod(c, sel) {
      typealias F = @convention(c) (AnyClass, Selector) -> CGSize
      size = unsafeBitCast(method_getImplementation(m), to: F.self)(c, sel)
      out("defaultSize \(num(size.width)) \(num(size.height))")
    }
    if layer.responds(to: NSSelectorFromString("setTraitCollection:")) { layer.perform(NSSelectorFromString("setTraitCollection:"), with: traitCollection) }
    layer.frame = CGRect(x: 60, y: 200, width: size.width, height: size.height)
    view.layer.addSublayer(layer)
    layer.setNeedsLayout(); layer.layoutIfNeeded()
    tree(layer, "0"); dump(layer, "0")
    link = CADisplayLink(target: self, selector: #selector(tick)); link?.add(to: .main, forMode: .common)
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.go(layer, "startGrowAnimation") }
    DispatchQueue.main.asyncAfter(deadline: .now() + 4) { self.go(layer, "startPulseAnimation") }
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { self.dump(layer, "0") }
    DispatchQueue.main.asyncAfter(deadline: .now() + 14) { self.finish() }
  }
  func go(_ l: CALayer, _ s: String) {
    let sel = NSSelectorFromString(s)
    guard l.responds(to: sel) else { return out("MISSING \(s)") }
    label = s; start = CACurrentMediaTime(); _ = l.perform(sel); out("did \(s)"); dump(l, "0")
  }
  func finish() { out("END"); link?.invalidate() }
  func tree(_ l: CALayer, _ path: String) {
    layers.append((path, l))
    if let m = l.mask { tree(m, path + ".mask") }
    for (i, s) in (l.sublayers ?? []).enumerated() { tree(s, "\(path).\(i)") }
  }
  func dump(_ l: CALayer, _ path: String) {
    let f = l.frame
    var line = "layer \(path) \(type(of: l)) x=\(num(f.minX)) y=\(num(f.minY)) w=\(num(f.width)) h=\(num(f.height)) r=\(num(l.cornerRadius)) curve=\(l.cornerCurve.rawValue) op=\(l.opacity) hidden=\(l.isHidden)"
    if let b = l.backgroundColor { line += " bg=\(b.components ?? [])" }
    if let r = l as? CAReplicatorLayer { line += " count=\(r.instanceCount) delay=\(r.instanceDelay) move=\(num(r.instanceTransform.m41)) alpha=\(r.instanceAlphaOffset)" }
    if let s = l as? CAShapeLayer, let p = s.path { line += " path=\(p.boundingBoxOfPath)" }
    out(line)
    for k in l.animationKeys() ?? [] { if let a = l.animation(forKey: k) { show(a, "\(path) \(k)") } }
    if let m = l.mask { dump(m, path + ".mask") }
    for (i, s) in (l.sublayers ?? []).enumerated() { dump(s, "\(path).\(i)") }
  }
  func show(_ a: CAAnimation, _ at: String) {
    var c: [Float] = [0, 0, 0, 0]
    if let t = a.timingFunction { t.getControlPoint(at: 1, values: &c); var d: [Float] = [0, 0]; t.getControlPoint(at: 2, values: &d); c = [c[0], c[1], d[0], d[1]] }
    var s = "anim \(at) \(type(of: a)) dur=\(a.duration) begin=\(a.beginTime) off=\(a.timeOffset) rep=\(a.repeatCount) back=\(a.autoreverses) ease=\(a.timingFunction == nil ? "none" : "\(c)")"
    if let k = a as? CAKeyframeAnimation {
      s += " key=\(k.keyPath ?? "") values=\(k.values ?? []) times=\(k.keyTimes ?? []) mode=\(k.calculationMode.rawValue)"
      for t in k.timingFunctions ?? [] { var x: [Float] = [0, 0], y: [Float] = [0, 0]; t.getControlPoint(at: 1, values: &x); t.getControlPoint(at: 2, values: &y); s += " fn=\(x + y)" }
    } else if let b = a as? CABasicAnimation { s += " key=\(b.keyPath ?? "") from=\(b.fromValue ?? "-") to=\(b.toValue ?? "-")" }
    if let p = a as? CASpringAnimation { s += " mass=\(p.mass) stiff=\(p.stiffness) damp=\(p.damping) v=\(p.initialVelocity)" }
    out(s.replacingOccurrences(of: "\n", with: " "))
    if let g = a as? CAAnimationGroup { for x in g.animations ?? [] { show(x, at + " >") } }
  }
  @objc func tick() {
    guard !label.isEmpty else { return }
    let t = CACurrentMediaTime() - start
    if t > 4 { return }
    let parts = layers.compactMap { (p, l) -> String? in
      guard let q = l.presentation() else { return nil }
      return "\(p):\(num(q.position.x)),\(num(q.position.y)),\(num(q.transform.m11)),\(num(CGFloat(q.opacity)))"
    }
    out("f \(label) \(String(format: "%.4f", t)) \(parts.joined(separator: " "))")
  }
  func describe(_ s: String, _ c: AnyClass) {
    var n: UInt32 = 0
    var m: [String] = []
    if let l = class_copyMethodList(c, &n) { for i in 0..<Int(n) { m.append(NSStringFromSelector(method_getName(l[i]))) } }
    var k: [String] = []
    if let l = class_copyMethodList(object_getClass(c), &n) { for i in 0..<Int(n) { k.append("+" + NSStringFromSelector(method_getName(l[i]))) } }
    out("about \(s) < \(class_getSuperclass(c).map(NSStringFromClass) ?? "-"): \((k + m).prefix(60).joined(separator: " "))")
  }
}

@main
final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = Lab()
    window?.makeKeyAndVisible()
    return true
  }
}
