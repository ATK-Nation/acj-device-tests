# AiCodeJobs device tests

Tests that need a real Mac. They run here on GitHub's Mac.

- **iPhone sizes** (`iphone-sim.yml`): opens aicodejobs.com in real iPhone and iPad Safari, in Apple's simulator. It checks each page fits the screen and saves screenshots. Signed-out public pages only.
- **iPhone keyboard** (`iphone-keyboard.yml`): opens the same public pages, taps a text box so the real on-screen keyboard opens, and checks that the box, its button and whatever sits at the bottom of the screen can still be seen. It signs in to nothing and sends nothing.
- **Mac keys** (`mac-keys.yml`): presses our keyboard shortcuts in real Safari on macOS.
- **Mac measure** (`mac-measure.yml`): measures Apple's own Mac buttons, menus and apps (letter sizes, heights, gaps) and saves pictures. It signs in to nothing.

This repo holds only these test files. It has no site code, no passwords and no keys.

Do not edit files here. They are copied from the main repo, and the next copy replaces them.
