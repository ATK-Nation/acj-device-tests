// Measures Apple's own top bars on macOS 27: how tall the bar is, how tall the search
// or address box in it is, how tall a button inside that box is, and how tall the
// buttons beside it are (Andy, 2026-12-12: "a button inside of a pill inside of a
// header ... how they would like position it correctly"). Run by mac-measure.yml
// with -f part=toolbar -f image=xcode-27.
//
// Sizes come from macOS's Accessibility system (exact points). Apps are only opened
// and pictured; nothing is typed or signed in to. Safari opens a blank page.
// Exit 0 always: every app that could not be measured is named in summary.md.

import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve("mac-measure-output");
const AX = resolve("scripts/mac-measure/ax-dump.js");
const lines = [];
const note = (l) => {
  console.log(l);
  lines.push(l);
};
mkdirSync(OUT, { recursive: true });
const text = async (cmd, args, ms = 30_000) => {
  try {
    return (await run(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  } catch (e) {
    return `FAILED: ${String(e.stderr || e.message).trim().slice(0, 300)}`;
  }
};
const osa = (s) => text("osascript", ["-e", s]);

// Keeps the elements that matter for a top bar: the bar, text and search boxes,
// buttons, pop-ups and groups in the top 120 points of the front window.
const KEEP = new Set(["AXToolbar", "AXTextField", "AXSearchField", "AXComboBox", "AXButton", "AXMenuButton", "AXPopUpButton", "AXGroup", "AXRadioGroup", "AXSegmentedControl", "AXStaticText"]);
async function measure(proc, name) {
  await text("screencapture", ["-x", `${OUT}/${name}.png`]);
  const raw = await text("osascript", ["-l", "JavaScript", AX, proc, "windows", "1500"], 150_000);
  writeFileSync(`${OUT}/ax-${name}.json`, raw);
  let els = [];
  try {
    els = JSON.parse(raw);
  } catch {
    note(`${proc}: could not read its window (${raw.slice(0, 160)})`);
    return;
  }
  const win = els.find((e) => e.role === "AXWindow");
  if (!win?.pos) {
    note(`${proc}: no window`);
    return;
  }
  const top = win.pos[1];
  const rows = els
    .filter((e) => KEEP.has(e.role) && e.pos && e.size && e.pos[1] - top < 120 && e.size[1] > 0 && e.size[1] < 80)
    .map((e) => `| ${e.role}${e.sub ? `/${e.sub}` : ""} | ${(e.name || e.desc || e.value || "").toString().slice(0, 30)} | ${e.size[0]} x ${e.size[1]} | ${e.pos[1] - top} |`);
  note(`\n### ${proc} (window ${win.size?.join(" x ")})\n\n| kind | name | size (w x h) | top, from window top |\n|---|---|---|---|\n${rows.join("\n")}`);
}

note(`macOS: ${(await text("sw_vers", [])).replace(/\s+/g, " ")}`);

// Finder: a window with its toolbar and search.
await osa('tell application "Finder" to activate');
await osa('tell application "System Events" to keystroke "n" using {command down}');
await sleep(3000);
await measure("Finder", "toolbar-finder");
await osa('tell application "System Events" to keystroke "f" using {command down}');
await sleep(2000);
await measure("Finder", "toolbar-finder-search-open");

// Safari: the address box with buttons inside it, on a blank page.
await text("open", ["-a", "Safari", "about:blank"]);
await sleep(8000);
await measure("Safari", "toolbar-safari");

// Mail, Notes and App Store: a top bar with a search box (signed out is fine).
for (const app of ["Notes", "Mail", "App Store", "Music"]) {
  await text("open", ["-a", app]);
  await sleep(9000);
  await measure(app, `toolbar-${app.toLowerCase().replace(/\s+/g, "-")}`);
}

const report = ["# Mac top bars: bar, search box, buttons in and beside it", "", ...lines].join("\n");
writeFileSync(`${OUT}/summary.md`, `${report}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(0);
