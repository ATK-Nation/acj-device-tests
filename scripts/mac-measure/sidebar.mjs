// Pictures Apple's own Mac sidebars with one row picked, so we can see whether the
// picked row's words turn bold (Andy, 2026-12-12: "the one you're on, is it like
// bolded at all or no?", in Notes, Contacts, FaceTime, Messages). Run by
// mac-measure.yml with -f part=sidebar, on macOS 27 (-f image=xcode-27).
//
// GitHub's Mac has no Apple account and we never sign in. Notes and Contacts work
// signed out, so this makes made-up folders, notes and contacts on a Mac that is
// thrown away after the run. FaceTime only shows its sign-in screen signed out; it
// is pictured as it is. Each app is pictured in light and dark, and the Accessibility
// system lists which rows are picked.
//
// Exit 0 always: every step that could not be done is named in summary.md.

import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve("mac-measure-output");
const AX = resolve("scripts/mac-measure/ax-dump.js");
const notes = [];
const note = (line) => {
  console.log(line);
  notes.push(line);
};
mkdirSync(OUT, { recursive: true });

const text = async (cmd, args, ms = 30_000) => {
  try {
    return (await run(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  } catch (e) {
    return `FAILED: ${String(e.stderr || e.message).trim().slice(0, 400)}`;
  }
};
const osa = (script, ms = 30_000) => text("osascript", ["-e", script], ms);
const shot = (name) => text("screencapture", ["-x", `${OUT}/${name}.png`]);
const dark = (on) => osa(`tell application "System Events" to tell appearance preferences to set dark mode to ${on}`);
const axDump = async (proc, file) => {
  const r = await text("osascript", ["-l", "JavaScript", AX, proc, "windows", "2500"], 150_000);
  writeFileSync(`${OUT}/${file}`, r);
  return r;
};
// Picks the row named `row` in the app's sidebar (the first outline), by clicking it.
const pick = (proc, row) =>
    text("osascript", ["-l", "JavaScript", "-e", `
const se = Application("System Events"); const p = se.processes.byName(${JSON.stringify(proc)});
let done = "not found";
function walk(e, d) {
  if (done !== "not found" || d > 18) return;
  let role = ""; try { role = e.role(); } catch { return; }
  if (role === "AXRow") {
    let names = [];
    try { names = e.uiElements().flatMap((c) => { try { return [c.name(), c.value(), ...c.uiElements().map((g) => { try { return g.value() || g.name(); } catch { return ""; } })]; } catch { return []; } }); } catch {}
    if (names.some((n) => typeof n === "string" && n.trim() === ${JSON.stringify(row)})) {
      try { e.selected = true; done = "picked"; } catch (err) { try { se.click(e); done = "clicked"; } catch (e2) { done = "failed: " + e2; } }
      return;
    }
  }
  let kids = []; try { kids = e.uiElements(); } catch {}
  for (const k of kids) walk(k, d + 1);
}
p.frontmost = true;
for (const w of p.windows()) walk(w, 0);
done;`], 90_000);
const picture = async (proc, name) => {
  for (const mode of ["light", "dark"]) {
    await dark(mode === "dark");
    await sleep(2000);
    await shot(`${name}-${mode}`);
  }
  await dark(false);
  await axDump(proc, `ax-${name}.json`);
};

note(`macOS: ${(await text("sw_vers", [])).replace(/\s+/g, " ")}`);

// Notes and Contacts are driven only through System Events (keys and clicks), never
// "tell application Notes/Contacts": that asks macOS for leave to control the app, and
// the run of 2026-12-13 showed only that "allow control" prompt. We never answer it.
const keys = (proc, body) =>
  osa(`tell application "System Events" to tell process "${proc}"
  set frontmost to true
  ${body}
end tell`, 60_000);
const clickButton = (proc, name) =>
  text("osascript", ["-l", "JavaScript", "-e", `
const p = Application("System Events").processes.byName(${JSON.stringify(proc)});
let done = "no button";
function walk(e, d) { if (done !== "no button" || d > 14) return; let r = ""; try { r = e.role(); } catch { return; }
  if (r === "AXButton") { let n = ""; try { n = e.name() || e.description(); } catch {} if (n === ${JSON.stringify(name)}) { try { e.click(); done = "clicked"; } catch (x) { done = "failed"; } return; } }
  let k = []; try { k = e.uiElements(); } catch {} for (const c of k) walk(c, d + 1); }
for (const w of p.windows()) walk(w, 0); done;`], 60_000);

// 1. Notes: 2 folders and a few notes, typed as a person would.
await text("open", ["-a", "Notes"]);
await sleep(10_000);
note(`Notes welcome Continue: ${await clickButton("Notes", "Continue")}`);
await sleep(3000);
for (const folder of ["Ideas", "Recipes"]) {
  note(`Notes folder ${folder}: ${await keys("Notes", `keystroke "n" using {command down, shift down}
  delay 1.5
  keystroke "${folder}"
  delay 0.5
  key code 36`)}`);
  await sleep(2000);
}
for (const body of ["Weekend plans", "Gift list"]) {
  note(`Notes note ${body}: ${await keys("Notes", `keystroke "n" using {command down}
  delay 1.5
  keystroke "${body}"
  delay 0.5
  key code 36
  keystroke "A short note."`)}`);
  await sleep(2000);
}
note(`Notes pick "Ideas": ${await pick("Notes", "Ideas")}`);
await sleep(2000);
await picture("Notes", "notes-ideas-picked");
note(`Notes pick "Recipes": ${await pick("Notes", "Recipes")}`);
await sleep(2000);
await picture("Notes", "notes-recipes-picked");

// 2. Contacts: 3 made-up people, typed into new cards.
await text("open", ["-a", "Contacts"]);
await sleep(10_000);
await shot("contacts-0-opened");
for (const [first, last] of [["Sam", "Rivera"], ["Priya", "Shah"], ["Leo", "Park"]]) {
  note(`Contacts ${first} ${last}: ${await keys("Contacts", `keystroke "n" using {command down}
  delay 2
  keystroke "${first}"
  keystroke tab
  keystroke "${last}"
  delay 0.5`)} / Done: ${await clickButton("Contacts", "Done")}`);
  await sleep(2000);
}
note(`Contacts pick "Priya Shah": ${await pick("Contacts", "Priya Shah")}`);
await sleep(2000);
await picture("Contacts", "contacts-priya-picked");

const report = ["# Mac sidebars: is the picked row bold?", "", ...notes.map((n) => `- ${n}`)].join("\n");
writeFileSync(`${OUT}/summary.md`, `${report}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(0);
