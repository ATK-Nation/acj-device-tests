// Mouse for the Mac measure: real clicks, double-clicks, right-clicks, hovers and drags,
// posted as macOS mouse events (Andy, 2026-11-22: "how every mouse click works, drag,
// swipe, right click, left click"). osascript already has the Accessibility grant the
// keyboard steps use, so events posted from it reach apps the same way.
//
//   osascript -l JavaScript scripts/mac-measure/mouse.js click 300 200
//   ... dclick X Y | rclick X Y | mclick X Y | move X Y | scroll DX DY | drag X1 Y1 X2 Y2
//   Add alt, shift or cmd to hold that key during a click or drag.
//
// Coordinates are screen points, top-left origin.

ObjC.import("CoreGraphics");

const DOWN = 1, UP = 2, RDOWN = 3, RUP = 4, MOVED = 5, DRAGGED = 6;
const CLICK_STATE = 1; // kCGMouseEventClickState
const ALT = 0x80000; // kCGEventFlagMaskAlternate

function post(type, x, y, button, clicks, flags) {
  const e = $.CGEventCreateMouseEvent(null, type, $.CGPointMake(x, y), button);
  if (clicks) $.CGEventSetIntegerValueField(e, CLICK_STATE, clicks);
  if (flags) $.CGEventSetFlags(e, flags);
  $.CGEventPost(0, e); // kCGHIDEventTap
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- osascript calls run()
function run(argv) {
  const cmd = argv[0];
  const n = argv.slice(1, 5).map(Number);
  // Modifier keys held during a click or drag: alt (Option), shift, cmd.
  const flags = (argv.includes("alt") ? ALT : 0) | (argv.includes("shift") ? 0x20000 : 0) | (argv.includes("cmd") ? 0x100000 : 0);
  const [x, y] = n;
  if (cmd === "move") {
    post(MOVED, x, y, 0, 0, 0);
  } else if (cmd === "click") {
    post(MOVED, x, y, 0, 0, 0);
    delay(0.1);
    post(DOWN, x, y, 0, 1, flags);
    post(UP, x, y, 0, 1, flags);
  } else if (cmd === "dclick") {
    post(MOVED, x, y, 0, 0, 0);
    delay(0.1);
    post(DOWN, x, y, 0, 1, 0);
    post(UP, x, y, 0, 1, 0);
    delay(0.05);
    post(DOWN, x, y, 0, 2, 0);
    post(UP, x, y, 0, 2, 0);
  } else if (cmd === "mclick") {
    // Middle button (button 2): kCGEventOtherMouseDown 25 / Up 26.
    post(MOVED, x, y, 0, 0, 0);
    delay(0.1);
    post(25, x, y, 2, 1, 0);
    post(26, x, y, 2, 1, 0);
  } else if (cmd === "scroll") {
    // A two-finger trackpad swipe reaches apps as pixel scroll events: dy down, dx sideways.
    const [dx, dy] = n;
    for (let i = 0; i < 12; i++) {
      const e = $.CGEventCreateScrollWheelEvent(null, 0, 2, Math.round(dy / 12), Math.round(dx / 12));
      $.CGEventPost(0, e);
      delay(0.02);
    }
  } else if (cmd === "rclick") {
    post(MOVED, x, y, 0, 0, 0);
    delay(0.1);
    post(RDOWN, x, y, 1, 1, 0);
    post(RUP, x, y, 1, 1, 0);
  } else if (cmd === "drag") {
    const [x1, y1, x2, y2] = n;
    post(MOVED, x1, y1, 0, 0, 0);
    delay(0.15);
    post(DOWN, x1, y1, 0, 1, flags);
    delay(0.25);
    for (let i = 1; i <= 15; i++) {
      post(DRAGGED, x1 + ((x2 - x1) * i) / 15, y1 + ((y2 - y1) * i) / 15, 0, 1, flags);
      delay(0.04);
    }
    // macOS 27 needs the pointer to rest on the drop point before the button goes up,
    // or the item is left floating mid-drag (2026-12-07 run).
    post(DRAGGED, x2, y2, 0, 1, flags);
    delay(0.6);
    post(DRAGGED, x2, y2, 0, 1, flags);
    delay(0.3);
    post(UP, x2, y2, 0, 1, flags);
    delay(0.4);
    post(MOVED, x2, y2, 0, 0, 0);
  } else {
    return `unknown command ${cmd}`;
  }
  return "ok";
}
