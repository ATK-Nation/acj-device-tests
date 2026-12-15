// Apple Vision Pro's sunken text box, drawn by visionOS itself in Apple's simulator, so
// we copy what it does (Andy, 2026-12-15: "that sinking search box ... like in the Apple
// Vision Pro"). Built and started by vision.mjs (mac-measure.yml, part=vision).
//
// -scene fields: on the system's glass: empty, typed, with icons, switched off, and a button.
// -scene big:    the same box 3 times bigger, to read its edge and shadow.
// -scene bands:  the box on plain colours, to read what it does to what is behind it.
// -scene focus:  the box while it is typed in.
// -scene search: the system's own search box in a list.
import SwiftUI

let scene = UserDefaults.standard.string(forKey: "scene") ?? "fields"

func hex(_ v: UInt32) -> Color {
  Color(.sRGB, red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}

struct Field: View {
  @State var text = ""
  var hint = "Search"
  var body: some View { TextField(hint, text: $text).textFieldStyle(.roundedBorder) }
}

struct Fields: View {
  var body: some View {
    VStack(spacing: 28) {
      Field().frame(width: 460)
      Field(text: "Zelda Quill").frame(width: 460)
      Field().frame(width: 460).disabled(true)
      HStack(spacing: 16) { Field().frame(width: 280); Button("Search") {}; Button {} label: { Image(systemName: "mic.fill") }.buttonBorderShape(.circle) }
      SecureField("Password", text: .constant("")).textFieldStyle(.roundedBorder).frame(width: 460)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

struct Big: View {
  var body: some View {
    VStack(spacing: 150) {
      Field().frame(width: 260).scaleEffect(3)
      Field(text: "Zelda").frame(width: 260).scaleEffect(3)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

struct Bands: View {
  let bands: [UInt32] = [0xFFFFFF, 0xC8C8C8, 0x808080, 0x404040, 0x000000, 0xFF7A45, 0x2BC48A, 0x2F6BFF]
  var body: some View {
    VStack(spacing: 0) {
      ForEach(bands.indices, id: \.self) { b in
        ZStack { hex(bands[b]); Field().frame(width: 460) }
      }
    }
  }
}

struct Focused: View {
  @FocusState var on: Bool
  @State var text = "Zelda"
  var body: some View {
    VStack(spacing: 40) {
      TextField("Search", text: $text).textFieldStyle(.roundedBorder).focused($on).frame(width: 460)
      Field().frame(width: 460)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .task { try? await Task.sleep(for: .seconds(1)); on = true }
  }
}

struct Searching: View {
  @State var text = ""
  var body: some View {
    NavigationStack {
      List(["Build a Booking App", "Claude Code Agent", "Fix a Flaky Checkout", "Orbit Fernway"], id: \.self) { Text($0) }
        .navigationTitle("Jobs")
        .searchable(text: $text, placement: .navigationBarDrawer(displayMode: .always))
    }
  }
}

@main
struct VisionLab: App {
  var body: some Scene {
    WindowGroup {
      switch scene {
      case "big": Big()
      case "bands": Bands()
      case "focus": Focused()
      case "search": Searching()
      default: Fields()
      }
    }
    .defaultSize(width: 900, height: 680)
  }
}
