// Moves and clicks the real mouse on GitHub's Mac, for calendar.mjs: a left click, a
// double click or a right click at a point in screen points (top-left origin).
//   ./Mouse <left|double|right|move> <x> <y>
// Run only on the throwaway GitHub Mac. Read docs/calendar-macos27.md.

import CoreGraphics
import Foundation

let args = CommandLine.arguments
guard args.count == 4, let x = Double(args[2]), let y = Double(args[3]) else {
  FileHandle.standardError.write("usage: Mouse <left|double|right|move> <x> <y>\n".data(using: .utf8)!)
  exit(2)
}
let p = CGPoint(x: x, y: y)

func post(_ type: CGEventType, _ button: CGMouseButton, clicks: Int64 = 1) {
  let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: button)
  e?.setIntegerValueField(.mouseEventClickState, value: clicks)
  e?.post(tap: .cghidEventTap)
}

CGWarpMouseCursorPosition(p)
post(.mouseMoved, .left)
usleep(150_000)
switch args[1] {
case "left":
  post(.leftMouseDown, .left)
  post(.leftMouseUp, .left)
case "double":
  post(.leftMouseDown, .left, clicks: 1)
  post(.leftMouseUp, .left, clicks: 1)
  usleep(80_000)
  post(.leftMouseDown, .left, clicks: 2)
  post(.leftMouseUp, .left, clicks: 2)
case "right":
  post(.rightMouseDown, .right)
  post(.rightMouseUp, .right)
default:
  break
}
usleep(150_000)
