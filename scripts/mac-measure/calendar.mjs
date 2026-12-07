// Uses Apple's Calendar app on GitHub's newest Mac, the way a person would, and pictures
// every step, for Andy's calendar redesign. Andy, 2026-12-06: "actually do what we did for
// the old macOS calendar audit ... actually breaking down everything they did", because
// the macOS 26 design is thrown away for the newer macOS 27 one. Read
// docs/calendar-macos27.md.
//
// Run by mac-measure.yml with -f part=calendar -f image=xcode-27 (the only label on macOS
// 27; it is the normal size, so a public repo pays nothing). Start it with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=calendar
//
// Dark mode: every input on every place (items, empty days, day numbers, week headers,
// the all-day row, the sidebar list, the small month, search, the inbox, the + button),
// with clicks, double clicks, right clicks, middle clicks, drags, Option-drags, scrolls,
// swipes and keys, plus every menu and every Settings tab. Light mode: the looks (views,
// cards, menus, search). Each picture is named after the step.
//
// The calendar grid is not in macOS's Accessibility tree on macOS 27 (only the toolbar
// is), so points come from the pictures of the 2026-12-07 run (screen 1024 x 768 points,
// 1 pixel per point, window at 0,31, 1024 x 673): Month columns 146.3 wide from x 0, rows
// 90 tall from y 168, a day's first item 40 below its top, then 17 apart; Week has a 60
// wide time column, then columns 138 wide, 7 AM at y 231 and 41.4 per hour.
//
// It never signs in. Its sample events are imported from an .ics file into the Mac's own
// local calendar, on a computer GitHub throws away after the run. It never sends an Apple
// Event to Calendar: that makes macOS ask whether the runner may control it, and the
// question covers the window (2026-11-23 and 2026-12-07).
// Exit 0 always: every step that could not be done is named in summary.md.

import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve("mac-measure-output");
const AX = resolve("scripts/mac-measure/ax-dump.js");
const MOUSE = resolve("scripts/mac-measure/mouse.js");
const notes = [];
const note = (line) => {
  console.log(line);
  notes.push(line);
};
const steps = [];
mkdirSync(OUT, { recursive: true });

const text = async (cmd, args, ms = 30_000) => {
  try {
    return (await run(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  } catch (e) {
    return `FAILED: ${String(e.stderr || e.message).trim().slice(0, 400)}`;
  }
};
const osa = (script, ms = 30_000) => text("osascript", ["-e", script], ms);
const inCal = (body) => osa(`tell application "System Events" to tell process "Calendar"\n${body}\nend tell`);
const keys = async (k, using = "") => {
  await inCal(`keystroke "${k}"${using ? ` using {${using}}` : ""}`);
  await sleep(1000);
};
const code = async (c, using = "") => {
  await inCal(`key code ${c}${using ? ` using {${using}}` : ""}`);
  await sleep(900);
};
const K = { esc: 53, ret: 36, tab: 48, del: 51, left: 123, right: 124, down: 125, up: 126 };
const mouse = async (...a) => {
  const r = await text("osascript", ["-l", "JavaScript", MOUSE, ...a.map(String)]);
  if (r !== "ok") note(`mouse ${a.join(" ")}: ${r}`);
  await sleep(1100);
};
const front = async () => {
  await text("open", ["-a", "Calendar"]);
  await sleep(700);
};

let theme = "dark";
const shot = async (name) => {
  const file = `${theme}-${name}`;
  const r = await text("screencapture", ["-x", `${OUT}/${file}.png`]);
  if (r.startsWith("FAILED")) note(`picture ${file}: ${r}`);
};
const axDump = async (name, mode = "windows") => {
  const r = await text("osascript", ["-l", "JavaScript", AX, "Calendar", mode, "3000"], 180_000);
  if (r.startsWith("FAILED")) return note(`sizes ${theme} ${name}: ${r.slice(0, 160)}`);
  writeFileSync(`${OUT}/ax-${theme}-${name}.json`, r);
};
// One step: do it, picture it, and keep a line for the summary.
const step = async (name, what, doIt, dump) => {
  try {
    await doIt();
  } catch (e) {
    note(`${name}: ${e.message}`);
  }
  await sleep(500);
  await shot(name);
  if (dump) await axDump(name, dump);
  steps.push(`| ${theme} | ${name} | ${what} |`);
};
const closeAll = async () => {
  await code(K.esc);
  await code(K.esc);
};

// 1. Which Mac this is, in dark mode first (Andy looks at dark pictures).
note(`macOS: ${(await text("sw_vers", [])).replace(/\s+/g, " ")}`);
note(`Xcode: ${(await text("xcodebuild", ["-version"])).replace(/\s+/g, " ")}`);
await osa('tell application "System Events" to tell appearance preferences to set dark mode to true');

// 2. Sample events, relative to the run day (so "today" always has items).
const pad = (n) => String(n).padStart(2, "0");
const day0 = new Date();
day0.setHours(0, 0, 0, 0);
const dayAt = (days) => new Date(day0.getTime() + days * 86_400_000);
const at = (days, h = 0, m = 0) => {
  const d = dayAt(days);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;
};
const date = (days) => at(days).slice(0, 8);
const CRLF = "\r\n";
const vevent = (uid, title, start, end, extra = []) =>
  ["BEGIN:VEVENT", `UID:${uid}@acj-test`, "DTSTAMP:20261201T000000Z", `SUMMARY:${title}`, start, end, ...extra, "END:VEVENT"].join(CRLF);
const ics = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//acj//calendar-measure//EN",
  vevent(1, "Design Review", `DTSTART:${at(0, 10)}`, `DTEND:${at(0, 11)}`),
  vevent(2, "Call with Sam Lee", `DTSTART:${at(0, 14)}`, `DTEND:${at(0, 14, 30)}`, ["LOCATION:Video call"]),
  vevent(3, "Interview: Senior Next.js Developer for a long role title", `DTSTART:${at(0, 14)}`, `DTEND:${at(0, 15)}`),
  vevent(4, "Hackathon", `DTSTART;VALUE=DATE:${date(1)}`, `DTEND;VALUE=DATE:${date(4)}`),
  vevent(5, "Weekly Check-in", `DTSTART:${at(2, 9)}`, `DTEND:${at(2, 9, 30)}`, ["RRULE:FREQ=WEEKLY;COUNT=6"]),
  vevent(6, "Send the Contract", `DTSTART:${at(3, 16)}`, `DTEND:${at(3, 17)}`),
  ...[4, 5, 6, 7, 8, 9].map((h) => vevent(10 + h, `Busy day item ${h}`, `DTSTART:${at(5, h + 6)}`, `DTEND:${at(5, h + 6, 45)}`)),
  "END:VCALENDAR",
].join(CRLF) + CRLF;
writeFileSync(`${OUT}/sample-events.ics`, ics);

await front();
await sleep(11_000);
await shot("0-first-launch");
await code(K.ret);
const imported = await text("open", ["-a", "Calendar", `${OUT}/sample-events.ics`]);
await sleep(4000);
await shot("0-import-question");
await code(K.ret); // "Adding a new event ... select a destination calendar": OK
await sleep(3000);
await shot("0-after-import");
await closeAll(); // the import opens the first event's card
note(imported.startsWith("FAILED") ? `sample events not imported: ${imported}` : "sample events imported from an .ics file");

await inCal(`set position of window 1 to {0, 31}
  set size of window 1 to {1024, 673}`);
note(`window: ${await inCal("get {position, size} of window 1")}`);
// The calendar list off, so the grid starts at x 0 like the measured pictures.
const listShown = async () => (await inCal('get value of radio button "Calendars" of radio group 1 of group 1 of toolbar 1 of window 1')).trim();
const setList = async (on) => {
  const v = await listShown();
  if ((v === "1") !== on) await mouse("click", 115, 57);
};
await setList(false);

// Month grid points for a day `days` from today.
const first = new Date(day0.getFullYear(), day0.getMonth(), 1);
const cellOf = (days) => {
  const idx = first.getDay() + Math.round((dayAt(days) - first) / 86_400_000);
  return { col: idx % 7, row: Math.floor(idx / 7) };
};
const mx = (days) => Math.round(146.3 * cellOf(days).col + 73);
const myItem = (days, k = 0) => 168 + 90 * cellOf(days).row + 40 + 17 * k;
const myNumber = (days) => 168 + 90 * cellOf(days).row + 14;
const mxNumber = (days) => Math.round(146.3 * (cellOf(days).col + 1) - 22);
const myEmpty = (days) => 168 + 90 * cellOf(days).row + 78;
// Week points: a day's column and an hour.
const wx = (days) => Math.round(60 + 138 * dayAt(days).getDay() + 69);
const wy = (h) => Math.round(231 + (h - 7) * 41.4);

// Items found by colour in a fresh picture (see find-items.swift): their vertical runs
// inside a strip of the screen.
const FIND = `${OUT}/FindItems`;
const findItems = async (x0, x1, y0 = 200, y1 = 700) => {
  await text("screencapture", ["-x", `${OUT}/probe.png`]);
  const r = await text(FIND, [`${OUT}/probe.png`, String(x0), String(x1), String(y0), String(y1)]);
  try {
    return JSON.parse(r);
  } catch {
    note(`find items ${x0}-${x1}: ${r.slice(0, 120)}`);
    return [];
  }
};
const weekColX = (days) => Math.round(60 + 138 * dayAt(days).getDay());
const hideList = () => inCal('try\nclick menu item "Hide Calendar List" of menu "View" of menu bar item "View" of menu bar 1\nend try');
const showList = () => inCal('try\nclick menu item "Show Calendar List" of menu "View" of menu bar item "View" of menu bar 1\nend try');

// The steps the 2026-12-07 run could not test: drags (the item was left floating) and
// Week clicks (the view had scrolled, so fixed points hit empty time), plus the small
// month's arrow and a click on a search result.
async function fixSteps() {
  await hideList();
  // Month drags, each from a clean state.
  const clean = async () => {
    await closeAll();
    await keys("3", "command down");
    await keys("t", "command down");
  };
  await clean();
  await step("x-01-month-before", "Month view before the drags", async () => {});
  await step("x-02-drag-move", "Drag an item to another day", () => mouse("drag", mx(0), myItem(0), mx(6), myItem(6)));
  await step("x-03-undo-move", "Cmd+Z after the move", () => keys("z", "command down"));
  await clean();
  await step("x-04-drag-copy", "Option-drag an item", () => mouse("drag", mx(0), myItem(0), mx(6), myItem(6), "alt"));
  await step("x-05-undo-copy", "Cmd+Z after the copy", () => keys("z", "command down"));
  await clean();
  await step("x-06-drag-multiday", "Drag the multi-day bar to the next week", () => mouse("drag", mx(2), myItem(2), mx(9), myItem(9)));
  await keys("z", "command down");
  await clean();
  await step("x-07-drag-across-empty", "Drag across empty days", () => mouse("drag", mx(7), myEmpty(7), mx(9), myEmpty(9)), "windows");
  await closeAll();
  await keys("z", "command down");
  await clean();
  await step("x-08-drag-bar-end", "Drag the end of the multi-day bar one day further", () => mouse("drag", mx(3) + 60, myItem(3), mx(4) + 40, myItem(4)));
  await keys("z", "command down");

  // Week: find the items by colour first.
  await keys("2", "command down");
  await keys("t", "command down");
  await step("x-10-week", "Week view", async () => {});
  const today = await findItems(weekColX(0) + 2, weekColX(0) + 10);
  const later = await findItems(weekColX(3) + 2, weekColX(3) + 10);
  note(`Week items found: today ${JSON.stringify(today)}, day+3 ${JSON.stringify(later)}`);
  const it = today[0];
  const cx0 = weekColX(0) + 60;
  if (it) {
    const iy = Math.round((it.y0 + it.y1) / 2);
    await step("x-11-item-hover", "Hover an item for 2 seconds", async () => {
      await mouse("move", cx0, iy);
      await sleep(2000);
    });
    await step("x-12-item-click", "Click an item", () => mouse("click", cx0, iy));
    await step("x-13-item-dclick", "Double-click an item", () => mouse("dclick", cx0, iy), "windows");
    await closeAll();
    await step("x-14-item-rclick", "Right-click an item", () => mouse("rclick", cx0, iy), "menus");
    await closeAll();
    await step("x-15-move-time", "Drag an item 2 hours later", () => mouse("drag", cx0, iy, cx0, iy + 83));
    await step("x-16-undo", "Cmd+Z", () => keys("z", "command down"));
    await step("x-17-move-day", "Drag an item to the next day", () => mouse("drag", cx0, iy, cx0 + 138, iy));
    await keys("z", "command down");
    await step("x-18-edge-bottom", "Drag an item's bottom edge 1 hour down", () => mouse("drag", cx0, it.y1 - 1, cx0, it.y1 + 41));
    await keys("z", "command down");
    await step("x-19-edge-top", "Drag an item's top edge 1 hour up", () => mouse("drag", cx0, it.y0 + 1, cx0, it.y0 - 41));
    await keys("z", "command down");
    await step("x-20-option-drag", "Option-drag an item to the next day", () => mouse("drag", cx0, iy, cx0 + 138, iy, "alt"));
    await keys("z", "command down");
  } else note("Week: no item found in today's column, so the item steps were skipped");
  await closeAll();

  // Sidebar: the small month's arrows.
  await keys("3", "command down");
  await showList();
  await sleep(800);
  await step("x-30-minimonth-next", "Small month's next arrow", () => mouse("click", 196, 512));
  await step("x-31-minimonth-prev", "Small month's previous arrow", () => mouse("click", 27, 512));
  await step("x-32-minimonth-today-dclick", "Double-click today in the small month", () => mouse("dclick", 56, 593));
  await hideList();

  // Search with the list hidden, then click a result.
  await keys("3", "command down");
  await keys("t", "command down");
  await step("x-40-search-typed", 'Cmd+F and type "Call"', async () => {
    await keys("f", "command down");
    await keys("Call");
  }, "windows");
  await step("x-41-result-click", "Click the first result", () => mouse("click", 940, 205), "windows");
  await step("x-42-result-dclick", "Double-click the first result", () => mouse("dclick", 940, 205), "windows");
  await closeAll();
}

async function everyInput() {
  // MONTH VIEW
  await keys("3", "command down");
  await keys("t", "command down");
  await step("m-01-month", "Month view with the sample items", async () => {}, "windows");
  await step("m-02-plus-button", "Press the + button", () => mouse("click", 198, 57), "windows");
  await step("m-03-quick-typed", "Type in Create Quick Event", () => keys("Lunch with Ana tomorrow at 12pm"));
  await step("m-04-quick-return", "Press Return in Quick Event", () => code(K.ret), "windows");
  await closeAll();
  await keys("z", "command down");
  await step("m-05-item-click", "Click an item", () => mouse("click", mx(0), myItem(0)));
  await step("m-06-item-hover", "Hover another item for 2 seconds", async () => {
    await mouse("move", mx(0), myItem(0, 2));
    await sleep(2000);
  });
  await step("m-07-item-dclick", "Double-click an item", () => mouse("dclick", mx(0), myItem(0)), "windows");
  await closeAll();
  await step("m-08-item-rclick", "Right-click an item", () => mouse("rclick", mx(0), myItem(0)), "menus");
  await closeAll();
  await step("m-09-item-mclick", "Middle-click an item", () => mouse("mclick", mx(0), myItem(0)));
  await closeAll();
  await step("m-10-empty-rclick", "Right-click an empty day", () => mouse("rclick", mx(6), myEmpty(6)), "menus");
  await closeAll();
  await step("m-11-empty-dclick", "Double-click an empty day", () => mouse("dclick", mx(6), myEmpty(6)), "windows");
  await step("m-12-new-esc", "Press Esc on the new item", () => code(K.esc));
  await closeAll();
  await keys("z", "command down");
  await step("m-13-daynumber-hover", "Hover a day number", () => mouse("move", mxNumber(6), myNumber(6)));
  await step("m-14-daynumber-click", "Click a day number", () => mouse("click", mxNumber(6), myNumber(6)));
  await step("m-15-daynumber-dclick", "Double-click a day number", () => mouse("dclick", mxNumber(6), myNumber(6)), "windows");
  await keys("3", "command down");
  await keys("t", "command down");
  await step("m-16-more-click", 'Click "+N more" on the full day', () => mouse("click", mx(5), myItem(5, 2) + 1), "windows");
  await closeAll();
  await step("m-17-drag-move", "Drag an item to another day", () => mouse("drag", mx(0), myItem(0), mx(6), myItem(6)));
  await keys("z", "command down");
  await step("m-18-drag-copy", "Option-drag an item", () => mouse("drag", mx(0), myItem(0), mx(6), myItem(6), "alt"));
  await keys("z", "command down");
  await step("m-19-drag-multiday", "Drag the multi-day bar to another week", () => mouse("drag", mx(2), myItem(2), mx(9), myItem(9)));
  await keys("z", "command down");
  await step("m-20-drag-across-empty", "Drag across empty days", () => mouse("drag", mx(7), myEmpty(7), mx(9), myEmpty(9)), "windows");
  await closeAll();
  await keys("z", "command down");
  await mouse("click", mx(0), myItem(0));
  await step("m-21-shift-click", "Shift-click a second item", () => mouse("click", mx(3), myItem(3, 1), "shift"));
  await step("m-22-cmd-click", "Cmd-click a third item", () => mouse("click", mx(0), myItem(0, 1), "cmd"));
  await mouse("click", mx(0), myItem(0));
  await step("m-23-key-tab", "Tab with an item selected", () => code(K.tab));
  await step("m-24-key-arrow", "Right arrow with an item selected", () => code(K.right));
  await step("m-25-key-return", "Return on a selected item", () => code(K.ret), "windows");
  await closeAll();
  await mouse("click", mx(0), myItem(0));
  await step("m-26-key-cmd-i", "Cmd+I on a selected item", () => keys("i", "command down"), "windows");
  await closeAll();
  await mouse("click", mx(0), myItem(0));
  await step("m-27-key-delete", "Delete key on a selected item", () => code(K.del), "windows");
  await closeAll();
  await keys("z", "command down");
  await step("m-28-key-next", "Cmd+Right arrow", () => code(K.right, "command down"));
  await step("m-29-key-today", "Cmd+T", () => keys("t", "command down"));
  await step("m-30-scroll-down", "Scroll down", () => mouse("scroll", 0, -600));
  await step("m-31-scroll-up", "Scroll up", () => mouse("scroll", 0, 600));
  await step("m-32-swipe-left", "Two-finger swipe sideways", () => mouse("scroll", -600, 0));
  await keys("t", "command down");
  await step("m-33-today-hover", "Hover the Today button", () => mouse("move", 949, 112));
  await step("m-34-arrow-click", "Click the next arrow", () => mouse("click", 998, 112));
  await keys("t", "command down");

  // WEEK VIEW
  await keys("2", "command down");
  await keys("t", "command down");
  await step("w-01-week", "Week view", async () => {}, "windows");
  await step("w-02-drag-create", "Drag down on empty time", () => mouse("drag", wx(6), wy(13), wx(6), wy(15)), "windows");
  await closeAll();
  await keys("z", "command down");
  await step("w-03-dclick-empty", "Double-click empty time", () => mouse("dclick", wx(6), wy(16)), "windows");
  await closeAll();
  await keys("z", "command down");
  await step("w-04-rclick-empty", "Right-click empty time", () => mouse("rclick", wx(6), wy(16)), "menus");
  await closeAll();
  await step("w-05-item-hover", "Hover an item", () => mouse("move", wx(0), wy(10) + 15));
  await step("w-06-item-click", "Click an item", () => mouse("click", wx(0), wy(10) + 15));
  await step("w-07-item-dclick", "Double-click an item", () => mouse("dclick", wx(0), wy(10) + 15), "windows");
  await closeAll();
  await step("w-08-edge-stretch", "Drag an item's bottom edge down", () => mouse("drag", wx(3), wy(17) - 2, wx(3), wy(18)));
  await keys("z", "command down");
  await step("w-09-move-time", "Drag an item to a new time", () => mouse("drag", wx(3), wy(16) + 15, wx(3), wy(13) + 15));
  await keys("z", "command down");
  await step("w-10-move-day", "Drag an item to another day", () => mouse("drag", wx(3), wy(16) + 15, wx(4), wy(16) + 15));
  await keys("z", "command down");
  await step("w-11-header-click", "Click a day header", () => mouse("click", wx(4), 158));
  await step("w-12-header-dclick", "Double-click a day header", () => mouse("dclick", wx(4), 158), "windows");
  await keys("2", "command down");
  await keys("t", "command down");
  await step("w-13-allday-dclick", "Double-click the all-day row", () => mouse("dclick", wx(6), 184), "windows");
  await closeAll();
  await keys("z", "command down");
  await step("w-14-allday-stretch", "Drag the end of the all-day bar", () => mouse("drag", wx(3) + 64, 184, wx(5), 184));
  await keys("z", "command down");
  await step("w-15-scroll-down", "Scroll down in Week", () => mouse("scroll", 0, -400));
  await step("w-16-swipe", "Two-finger swipe sideways in Week", () => mouse("scroll", -600, 0));
  await keys("t", "command down");

  // DAY AND YEAR
  await keys("1", "command down");
  await step("d-01-day", "Day view", async () => {}, "windows");
  await step("d-02-item-click", "Click an item in Day view", () => mouse("click", 300, wy(10) + 15), "windows");
  await closeAll();
  await keys("4", "command down");
  await step("y-01-year", "Year view", async () => {}, "windows");
  await step("y-02-day-click", "Click a day in Year view", () => mouse("click", 560, 300));
  await step("y-03-day-dclick", "Double-click a day in Year view", () => mouse("dclick", 560, 300));
  await keys("3", "command down");
  await keys("t", "command down");

  // SIDEBAR
  await setList(true);
  await step("s-01-list", "Calendar list shown", async () => {}, "windows");
  await step("s-02-row-hover", "Hover a calendar", () => mouse("move", 70, 131));
  await step("s-03-row-rclick", "Right-click a calendar", () => mouse("rclick", 70, 131), "menus");
  await closeAll();
  await step("s-04-row-dclick", "Double-click a calendar", () => mouse("dclick", 70, 131));
  await closeAll();
  await step("s-05-checkbox", "Untick a calendar", () => mouse("click", 25, 240));
  await mouse("click", 25, 240);
  await step("s-06-minimonth-click", "Click a day in the small month", () => mouse("click", 111, 617));
  await step("s-07-minimonth-dclick", "Double-click a day in the small month", () => mouse("dclick", 111, 617));
  await step("s-08-minimonth-next", "Small month's next arrow", () => mouse("click", 195, 503));
  await step("s-09-minimonth-scroll", "Scroll on the small month", () => mouse("scroll", 0, -300));
  await keys("t", "command down");
  await step("s-10-inbox", "Press the Inbox button", () => mouse("click", 153, 57), "windows");
  await mouse("click", 115, 57);
  await setList(false);

  // SEARCH
  await keys("3", "command down");
  await step("f-01-field", "Cmd+F", () => keys("f", "command down"), "windows");
  await step("f-02-typing", 'Type "Ca"', () => keys("Ca"), "windows");
  await step("f-03-results", "Press Return", () => code(K.ret), "windows");
  await step("f-04-result-click", "Click the first result", () => mouse("click", 900, 160));
  await step("f-05-esc", "Press Esc", () => code(K.esc));
  await closeAll();
}

async function looks() {
  await keys("t", "command down");
  for (const [n, v] of [["1", "day"], ["2", "week"], ["3", "month"], ["4", "year"]]) await step(`v-${v}`, `${v} view`, () => keys(n, "command down"));
  await keys("3", "command down");
  await step("v-item-card", "An item's card", () => mouse("dclick", mx(0), myItem(0)));
  await closeAll();
  await step("v-item-menu", "An item's right-click menu", () => mouse("rclick", mx(0), myItem(0)));
  await closeAll();
  await step("v-plus", "The + button", () => mouse("click", 198, 57));
  await closeAll();
  await setList(true);
  await step("v-list", "Calendar list", async () => {});
  await setList(false);
  await step("v-search", "Search results", async () => {
    await keys("f", "command down");
    await keys("Ca");
    await code(K.ret);
  });
  await closeAll();
}

await front();
const built = await text("swiftc", ["-O", "-o", FIND, "scripts/mac-measure/find-items.swift"], 600_000);
if (built.startsWith("FAILED")) note(`the item finder did not build: ${built.slice(0, 200)}`);
if (process.argv[2] === "fix") {
  await fixSteps();
  writeFileSync(`${OUT}/summary.md`, `# macOS Calendar, the steps again\n\n${notes.map((n) => `- ${n}`).join("\n")}\n\n| Theme | Step | What was done |\n|---|---|---|\n${steps.join("\n")}\n`);
  process.exit(0);
}
await everyInput();

// MENUS: every item of every menu, and a picture of each open.
const menus = {};
for (const m of ["Calendar", "File", "Edit", "View", "Window", "Help"]) {
  menus[m] = await inCal(`get name of every menu item of menu "${m}" of menu bar item "${m}" of menu bar 1`);
  await inCal(`ignoring application responses\nclick menu bar item "${m}" of menu bar 1\nend ignoring`);
  await sleep(900);
  await shot(`menu-${m.toLowerCase()}`);
  await axDump(`menu-${m.toLowerCase()}`, `menubar:${m}`);
  await code(K.esc);
}
writeFileSync(`${OUT}/menus.json`, JSON.stringify(menus, null, 2));

// SETTINGS: every tab, by its own name.
await keys(",", "command down");
await sleep(1500);
const tabs = (await inCal("get name of every button of toolbar 1 of window 1")).split(/,\s*/).filter((t) => t && !t.startsWith("FAILED"));
note(`Settings tabs: ${tabs.join(", ") || "none read"}`);
for (const t of tabs) {
  await inCal(`click button "${t}" of toolbar 1 of window 1`);
  await sleep(1200);
  const slug = t.toLowerCase().replace(/[^a-z]+/g, "-");
  await shot(`settings-${slug}`);
  await axDump(`settings-${slug}`);
}
await keys("w", "command down");

theme = "light";
await osa('tell application "System Events" to tell appearance preferences to set dark mode to false');
await sleep(2000);
await front();
await looks();

const report = [
  "# macOS Calendar, used and measured",
  "",
  ...notes.map((n) => `- ${n}`),
  "",
  "## Steps (each has a picture named <theme>-<step>.png)",
  "",
  "| Theme | Step | What was done |",
  "|---|---|---|",
  ...steps,
  "",
  "## Menus",
  "",
  ...Object.entries(menus).map(([m, items]) => `- **${m}**: ${items}`),
].join("\n");
writeFileSync(`${OUT}/summary.md`, `${report}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${notes.map((n) => `- ${n}`).join("\n")}\n`);
process.exit(0);
