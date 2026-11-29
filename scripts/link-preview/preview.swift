// APPLE'S OWN LINK PREVIEW, drawn by Apple (Andy, 2026-11-29: "the little preview
// that Apple has made"). iMessage, Notes, Mail, Reminders and Freeform all build
// their link cards with Apple's LinkPresentation framework: LPMetadataProvider
// reads the page the way they do, and LPLinkView draws the card they show. This
// asks it for one link and saves:
//   <out>.png        the card exactly as Apple draws it (LPLinkView, in a window)
//   <out>-image.png  the picture Apple took from the page (its og:image)
// and prints one line of JSON: title, whether a picture and an icon came, or why not.
//
// Run on a Mac only (GitHub's free Mac, scripts/link-preview/run.mjs):
//   swiftc -O -o preview preview.swift && ./preview <url> <out>
import AppKit
import LinkPresentation

let args = CommandLine.arguments
guard args.count == 3, let url = URL(string: args[1]) else {
  print("{\"error\":\"usage: preview <url> <out>\"}")
  exit(2)
}
let out = args[2]
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
NSApp.appearance = NSAppearance(named: .aqua)

var result: [String: Any] = ["url": args[1]]
var done = false

func finish() {
  if let data = try? JSONSerialization.data(withJSONObject: result), let line = String(data: data, encoding: .utf8) {
    print(line)
  }
  // exit() does not empty the output buffer: without this the line never reaches run.mjs.
  fflush(stdout)
  done = true
}

func savePNG(_ image: NSImage, to path: String) -> Bool {
  guard let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
        let png = rep.representation(using: .png, properties: [:]) else { return false }
  return (try? png.write(to: URL(fileURLWithPath: path))) != nil
}

let provider = LPMetadataProvider()
provider.timeout = 30
provider.startFetchingMetadata(for: url) { metadata, error in
  DispatchQueue.main.async {
    if let error = error {
      result["error"] = "Apple could not read the link: \(error.localizedDescription)"
      finish()
      return
    }
    guard let metadata = metadata else {
      result["error"] = "Apple returned nothing for the link"
      finish()
      return
    }
    result["title"] = metadata.title ?? ""
    result["hasImage"] = metadata.imageProvider != nil
    result["hasIcon"] = metadata.iconProvider != nil

    // The picture Apple received, as a file of its own.
    if let provider = metadata.imageProvider {
      provider.loadObject(ofClass: NSImage.self) { object, _ in
        if let image = object as? NSImage {
          DispatchQueue.main.async {
            result["imageSize"] = "\(Int(image.size.width))x\(Int(image.size.height))"
            result["imageSaved"] = savePNG(image, to: "\(out)-image.png")
          }
        }
      }
    }

    // The card as Apple draws it: an LPLinkView in a real window, captured by the
    // window's own number (a layer-backed view does not draw into an offscreen copy).
    // On a Mac the card sizes itself through Auto Layout (fittingSize), not UIKit's
    // sizeThatFits: give it a width and let it pick its height.
    let view = LPLinkView(metadata: metadata)
    let width: CGFloat = 360
    view.frame = NSRect(x: 0, y: 0, width: width, height: 300)
    view.layoutSubtreeIfNeeded()
    var height = view.fittingSize.height
    if height < 40 || height > 2000 { height = 300 }
    let frame = NSRect(x: 0, y: 0, width: width, height: height)
    view.frame = frame
    let window = NSWindow(contentRect: frame.offsetBy(dx: 120, dy: 120), styleMask: [.borderless], backing: .buffered, defer: false)
    window.backgroundColor = .white
    window.isOpaque = true
    window.level = .floating
    window.contentView = view
    window.orderFrontRegardless()

    // Give the card time to load its picture, then capture the window.
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
      view.layoutSubtreeIfNeeded()
      let shot = Process()
      shot.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
      shot.arguments = ["-x", "-o", "-l", String(window.windowNumber), "\(out).png"]
      do {
        try shot.run()
        shot.waitUntilExit()
        result["card"] = FileManager.default.fileExists(atPath: "\(out).png")
      } catch {
        result["card"] = false
        result["cardError"] = "\(error.localizedDescription)"
      }
      window.close()
      finish()
    }
  }
}

let deadline = Date().addingTimeInterval(60)
while !done && Date() < deadline {
  RunLoop.main.run(until: Date().addingTimeInterval(0.1))
}
if !done {
  result["error"] = "timed out after 60 seconds"
  finish()
}
exit(result["error"] == nil ? 0 : 1)
