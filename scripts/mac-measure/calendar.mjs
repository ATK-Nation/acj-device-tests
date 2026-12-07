// Pictures and measures Apple's Calendar app on GitHub's newest Mac, for Andy's
// calendar redesign (Design rules audit chat, 2026-12-06: every Mac reference so far was
// macOS 26). Read docs/calendar-macos27.md.
//
// Run by mac-measure.yml with -f part=calendar -f image=xcode-27 (the only label on
// macOS 27; it is the normal size, so a public repo pays nothing). Start it with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=calendar
//
// What it captures, in dark and then light: day, week, month and year views, the
// calendar list, search (field, suggestions, results), the new-event and event
// pop-overs, and the right-click menus. Sizes come from macOS's Accessibility system
// (points), saved as ax-*.json beside each picture.
//
// It never signs in. Its sample events go in the Mac's own local calendar on a
// computer GitHub throws away after the run.
// Exit 0 always: every step that could not be done is named in summary.md.

import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve("mac-measure-output");
const AX = resolve("scripts/mac-measure/ax-dump.js");
const MOUSE = `${OUT}/Mouse`;
const notes = [];
const note = (line) => {
  console.log(line);
  notes.push(line);
};
const sizes = [];
mkdirSync(OUT, { recursive: true });

const text = async (cmd, args, ms = 30_000) => {
  try {
    return (await run(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  } catch (e) {
    return `FAILED: ${String(e.stderr || e.message).trim().slice(0, 400)}`;
  }
};
const osa = (script, ms = 30_000) => text("osascript", ["-e", script], ms);
const keystroke = (k, mods = []) =>
  osa(`tell application "System Events" to keystroke "${k}"${mods.length ? ` using {${mods.map((m) => `${m} down`).join(", ")}}` : ""}`);
const keyCode = (c, mods = []) =>
  osa(`tell application "System Events" to key code ${c}${mods.length ? ` using {${mods.map((m) => `${m} down`).join(", ")}}` : ""}`);
const ESC = 53;
const RETURN = 36;
const mouse = (kind, x, y) => text(MOUSE, [kind, String(Math.round(x)), String(Math.round(y))]);
const front = () => osa('tell application "Calendar" to activate');

let theme = "dark";
const shot = async (name) => {
  const file = `${theme}-${name}`;
  const r = await text("screencapture", ["-x", `${OUT}/${file}.png`]);
  if (r.startsWith("FAILED")) note(`picture ${file}: ${r}`);
};
const axDump = async (name, mode = "windows") => {
  const file = `ax-${theme}-${name}.json`;
  const r = await text("osascript", ["-l", "JavaScript", AX, "Calendar", mode, "3000"], 180_000);
  if (r.startsWith("FAILED")) {
    note(`sizes ${theme} ${name}: ${r}`);
    return [];
  }
  writeFileSync(`${OUT}/${file}`, r);
  try {
    const els = JSON.parse(r);
    sizes.push({ name: `${theme} ${name}`, els });
    return els;
  } catch {
    note(`sizes ${theme} ${name}: not JSON`);
    return [];
  }
};
const capture = async (name, mode) => {
  await sleep(1200);
  await shot(name);
  return axDump(name, mode);
};
const finish = () => {
  const lines = ["# macOS Calendar, measured", "", ...notes.map((n) => `- ${n}`), "", "## Sizes (points)", ""];
  const KEEP = new Set(["AXWindow", "AXToolbar", "AXSplitGroup", "AXSplitter", "AXOutline", "AXTable", "AXList", "AXRow", "AXTextField", "AXSearchField", "AXPopover", "AXSheet", "AXMenu", "AXMenuItem", "AXButton", "AXRadioButton", "AXPopUpButton", "AXCheckBox", "AXGroup", "AXScrollArea", "AXStaticText"]);
  for (const s of sizes) {
    lines.push(`### ${s.name}`, "", "| Depth | Role | Name | x, y | w x h |", "|---|---|---|---|---|");
    let n = 0;
    for (const e of s.els) {
      if (!KEEP.has(e.role) || !e.size || e.d > 9) continue;
      if (e.role === "AXStaticText" && !e.value && !e.name) continue;
      const label = String(e.name || e.desc || e.value || e.sub || "").replace(/\|/g, "/").slice(0, 50);
      lines.push(`| ${e.d} | ${e.role}${e.sub ? ` (${e.sub})` : ""} | ${label} | ${e.pos} | ${e.size[0]} x ${e.size[1]} |`);
      if (++n >= 160) break;
    }
    lines.push("");
  }
  const report = lines.join("\n");
  writeFileSync(`${OUT}/summary.md`, `${report}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${notes.map((n) => `- ${n}`).join("\n")}\n`);
  process.exit(0);
};

// 1. Which Mac this is.
note(`macOS: ${(await text("sw_vers", [])).replace(/\s+/g, " ")}`);
note(`Xcode: ${(await text("xcodebuild", ["-version"])).replace(/\s+/g, " ")}`);
note(`Screen: ${(await text("system_profiler", ["SPDisplaysDataType"])).split("\n").filter((l) => /Resolution|UI Looks like|Retina/i.test(l)).map((l) => l.trim()).join("; ")}`);
await osa('tell application "System Events" to tell appearance preferences to set dark mode to true');
const built = await text("swiftc", ["-O", "-o", MOUSE, "scripts/mac-measure/mouse.swift"], 600_000);
if (built.startsWith("FAILED")) note(`mouse helper did not build, so no clicks: ${built}`);

// 2. Sample events in the local calendar, so every view has something in it.
const events = `
tell application "Calendar"
  set c to first calendar whose writable is true
  set d0 to current date
  set hours of d0 to 0
  set minutes of d0 to 0
  set seconds of d0 to 0
  make new event at end of events of c with properties {summary:"Design Review", start date:(d0 + 10 * hours), end date:(d0 + 11 * hours)}
  make new event at end of events of c with properties {summary:"Call with Sam Lee", start date:(d0 + 14 * hours), end date:(d0 + 14 * hours + 30 * minutes), location:"Video call"}
  make new event at end of events of c with properties {summary:"Interview: Senior Next.js Developer for a long role title", start date:(d0 + 14 * hours), end date:(d0 + 15 * hours)}
  make new event at end of events of c with properties {summary:"Hackathon", start date:(d0 + 1 * days), end date:(d0 + 4 * days), allday event:true}
  make new event at end of events of c with properties {summary:"Weekly Check-in", start date:(d0 + 2 * days + 9 * hours), end date:(d0 + 2 * days + 9 * hours + 30 * minutes), recurrence:"FREQ=WEEKLY;COUNT=6"}
  make new event at end of events of c with properties {summary:"Send the Contract", start date:(d0 + 3 * days + 16 * hours), end date:(d0 + 3 * days + 17 * hours)}
  repeat with i from 4 to 9
    make new event at end of events of c with properties {summary:("Busy day item " & i), start date:(d0 + 5 * days + i * hours), end date:(d0 + 5 * days + i * hours + 45 * minutes)}
  end repeat
  return name of c
end tell`;
await text("open", ["-a", "Calendar"]);
await sleep(12_000);
await front();
await sleep(1000);
await shot("0-first-launch");
await keyCode(RETURN);
await sleep(1500);
const cal = await osa(events, 90_000);
note(cal.startsWith("FAILED") ? `sample events not made: ${cal}` : `sample events made in the local calendar "${cal}"`);

const placeWindow = () =>
  osa(`tell application "System Events" to tell process "Calendar"
  set position of window 1 to {20, 40}
  set size of window 1 to {1400, 860}
end tell`);

const menu = (menuName, item) =>
  osa(`tell application "System Events" to tell process "Calendar"
  set frontmost to true
  click menu item "${item}" of menu "${menuName}" of menu bar item "${menuName}" of menu bar 1
end tell`);

// Finds an element by part of its name in the last size dump, and returns its centre.
const centreOf = (els, part) => {
  const e = els.find((x) => x.size && x.size[0] > 4 && String(x.name ?? x.desc ?? x.value ?? "").includes(part));
  return e ? [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2] : null;
};

async function pass() {
  await front();
  await placeWindow();
  await sleep(800);
  // Views. Cmd+1 to 4 are Day, Week, Month, Year.
  await keystroke("t", ["command"]); // Today
  const views = {};
  for (const [i, v] of [[1, "day"], [2, "week"], [3, "month"], [4, "year"]]) {
    await keystroke(String(i), ["command"]);
    views[v] = await capture(`1-${v}`);
  }
  // The calendar list (sidebar), shown, in Week view.
  await keystroke("2", ["command"]);
  const shown = await menu("View", "Show Calendar List");
  if (shown.startsWith("FAILED")) note(`${theme}: "Show Calendar List" not in the View menu (${shown.slice(0, 120)}); it may already be open`);
  const week = await capture("2-week-with-calendar-list");

  // An event's pop-over: double click it.
  const ev = centreOf(week, "Design Review") ?? centreOf(views.week ?? [], "Design Review");
  if (ev) {
    await mouse("double", ...ev);
    await capture("3-event-popover");
    await keyCode(ESC);
    await sleep(800);
    // Right-click menu on the event.
    await mouse("right", ...ev);
    await capture("4-event-right-click", "menus");
    await keyCode(ESC);
    await sleep(800);
  } else note(`${theme}: could not find the "Design Review" event to click`);

  // New event: double click an empty slot (late evening, today's column).
  const win = week.find((e) => e.role === "AXWindow");
  if (win && ev) {
    const empty = [ev[0], Math.min(win.pos[1] + win.size[1] - 60, ev[1] + 300)];
    await mouse("right", ...empty);
    await capture("5-empty-slot-right-click", "menus");
    await keyCode(ESC);
    await sleep(800);
    await mouse("double", ...empty);
    await capture("6-new-event");
    await keyCode(RETURN);
    await sleep(600);
    await keystroke("z", ["command"]); // undo the new event
    await sleep(800);
  }
  // File > New Event, the menu way.
  const made = await menu("File", "New Event");
  if (!made.startsWith("FAILED")) {
    await capture("7-new-event-from-menu");
    await keyCode(ESC);
    await sleep(500);
    await keystroke("z", ["command"]);
    await sleep(800);
  } else note(`${theme}: File > New Event failed (${made.slice(0, 120)})`);

  // Right-click on a calendar in the list.
  const listItem = centreOf(week, cal.startsWith("FAILED") ? "Calendar" : cal);
  if (listItem && listItem[0] < 400) {
    await mouse("right", ...listItem);
    await capture("8-calendar-list-right-click", "menus");
    await keyCode(ESC);
    await sleep(800);
  }

  // Search: the field, then suggestions as you type, then the results list.
  await keystroke("f", ["command"]);
  await capture("9-search-field");
  await keystroke("Ca");
  await capture("10-search-suggestions");
  await keyCode(RETURN);
  await capture("11-search-results");
  await keyCode(ESC);
  await sleep(500);
  await keyCode(ESC);
  await sleep(800);
}

await pass();
theme = "light";
await osa('tell application "System Events" to tell appearance preferences to set dark mode to false');
await sleep(2000);
await pass();
finish();
