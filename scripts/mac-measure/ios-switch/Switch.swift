import SwiftUI

// Apple's own iPhone switch (a segmented control) with our words, to film what happens to a
// word when it is picked: does it get wider or bolder, and how does it change on the way
// (Andy, 2026-12-19: "see if they also make it bigger or if they keep it the same").
// 2 of them on purpose: one sized to its words, and one as wide as the page, like most apps.
struct Segments: UIViewRepresentable {
  let words: [String]
  func makeUIView(context: Context) -> UISegmentedControl {
    let c = UISegmentedControl(items: words)
    c.selectedSegmentIndex = 0
    c.apportionsSegmentWidthsByContent = true
    return c
  }
  func updateUIView(_ v: UISegmentedControl, context: Context) {}
}
struct Lab: View {
  @State private var pick = "Day"
  var body: some View {
    VStack(spacing: 60) {
      Segments(words: ["One Time", "Let Them Pick"]).fixedSize()
      Picker("View", selection: $pick) { ForEach(["Day", "Week", "Month", "Year"], id: \.self) { Text($0) } }.pickerStyle(.segmented).padding(.horizontal, 20)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

@main
struct SwitchLab: App {
  var body: some Scene { WindowGroup { Lab() } }
}
