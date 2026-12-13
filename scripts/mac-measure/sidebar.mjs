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

// 1. Notes: 2 folders and 3 notes in the account on this Mac.
note(`Notes made: ${await osa(`tell application "Notes"
  activate
  delay 3
  set acc to account 1
  set f1 to make new folder at acc with properties {name:"Ideas"}
  set f2 to make new folder at acc with properties {name:"Recipes"}
  make new note at f1 with properties {name:"Weekend plans", body:"Weekend plans<br>Hike and lunch"}
  make new note at f1 with properties {name:"Gift list", body:"Gift list<br>Books"}
  make new note at f2 with properties {name:"Pancakes", body:"Pancakes<br>Flour, milk, eggs"}
  return name of acc
end tell`, 60_000)}`);
await sleep(3000);
note(`Notes pick "Ideas": ${await pick("Notes", "Ideas")}`);
await sleep(2000);
await picture("Notes", "notes-ideas-picked");
note(`Notes pick "Recipes": ${await pick("Notes", "Recipes")}`);
await sleep(2000);
await picture("Notes", "notes-recipes-picked");

// 2. Contacts: 3 made-up people.
note(`Contacts made: ${await osa(`tell application "Contacts"
  activate
  delay 3
  make new person with properties {first name:"Sam", last name:"Rivera"}
  make new person with properties {first name:"Priya", last name:"Shah"}
  make new person with properties {first name:"Leo", last name:"Park"}
  save
  return count of people
end tell`, 60_000)}`);
await sleep(3000);
note(`Contacts pick "Priya Shah": ${await osa('tell application "Contacts" to set selection to {person "Priya Shah"}')}`);
await sleep(2000);
await picture("Contacts", "contacts-priya-picked");

// 3. Finder: a window with its sidebar, Documents picked.
await osa('tell application "Finder" to activate');
await osa('tell application "Finder" to make new Finder window to (path to documents folder)');
await sleep(3000);
await picture("Finder", "finder-documents-picked");

// 4. FaceTime: signed out it shows its sign-in screen; pictured as it is.
await text("open", ["-a", "FaceTime"]);
await sleep(8000);
await osa('tell application "FaceTime" to activate');
await sleep(2000);
await picture("FaceTime", "facetime-signed-out");

const report = ["# Mac sidebars: is the picked row bold?", "", ...notes.map((n) => `- ${n}`)].join("\n");
writeFileSync(`${OUT}/summary.md`, `${report}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(0);
