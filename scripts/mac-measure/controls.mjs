// Where do Apple's real Mac apps use a big button, a normal one or a small one, and how
// tall are their text boxes? Andy, 2026-12-14: "use the GitHub Apple Mac thing and then
// look at it and copy it and see how they decide on like what's a big pill, what's a
// small pill ... we do as they do, not as they say". So this opens real apps and their
// real dialogs (no design guide), pictures each one, and saves every control's size from
// macOS's Accessibility system. Read docs/team-memory/copied-ui-sizes-come-from-the-real-app.md
// and docs/corners.md "What a real Mac does".
//
// Run by mac-measure.yml with -f part=controls. Start it with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=controls
//
// `controls.mjs pills` (-f part=pills, 2026-12-15) opens the apps that show TAGS, small
// chips and things that appear on hover instead, and pictures each one with the pointer
// away and on it. Andy: "study why they do it first ... where a pill should be big, where
// a pill should be small, where the hover button should be big or small".
//
// It never signs in and never types into a real account. It never sends an Apple Event to
// the app itself (that makes macOS ask for permission, and the question covers the window,
// 2026-12-07): apps open with `open`, keys go through System Events.
// Exit 0 always: each step that could not be done is named in summary.md.

import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve("mac-measure-output");
const AX = resolve("scripts/mac-measure/ax-dump.js");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (line) => {
  console.log(line);
  notes.push(line);
};

const text = async (cmd, args, ms = 30_000) => {
  try {
    return (await run(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  } catch (e) {
    return `FAILED: ${String(e.stderr || e.message).trim().slice(0, 300)}`;
  }
};
const osa = (script, ms = 20_000) => text("osascript", ["-e", script], ms);
const keys = (proc, keystroke, using = "") =>
  osa(`tell application "System Events" to tell process "${proc}" to keystroke "${keystroke}"${using ? ` using {${using}}` : ""}`);
const keyCode = (proc, code) => osa(`tell application "System Events" to tell process "${proc}" to key code ${code}`);
const RETURN = 36;
const ESC = 53;

const shot = async (name) => {
  const r = await text("screencapture", ["-x", `${OUT}/${name}.png`]);
  if (r.startsWith("FAILED")) note(`picture ${name}: ${r}`);
};
const axDump = async (proc, file) => {
  const r = await text("osascript", ["-l", "JavaScript", AX, proc, "windows", "2500"], 150_000);
  if (r.startsWith("FAILED")) {
    note(`sizes from ${proc}: ${r}`);
    return [];
  }
  writeFileSync(`${OUT}/${file}`, r);
  try {
    return JSON.parse(r);
  } catch {
    note(`sizes from ${proc}: not JSON`);
    return [];
  }
};
const front = (proc) => osa(`tell application "System Events" to set frontmost of process "${proc}" to true`);
const place = (proc) =>
  osa(`tell application "System Events" to tell process "${proc}"
  set position of window 1 to {40, 60}
  set size of window 1 to {940, 640}
end tell`);

// Each step: open something real, maybe press keys, then picture it and read its sizes.
// `proc` is the process name System Events knows it by.
const STEPS = [
  { name: "facetime", proc: "FaceTime", open: ["-a", "FaceTime"] },
  { name: "calculator", proc: "Calculator", open: ["-a", "Calculator"], keepSize: true },
  { name: "app-store", proc: "App Store", open: ["-a", "App Store"], wait: 12000 },
  { name: "software-update", proc: "System Settings", open: ["x-apple.systempreferences:com.apple.Software-Update-Settings.extension"] },
  { name: "wifi", proc: "System Settings", open: ["x-apple.systempreferences:com.apple.wifi-settings-extension"] },
  { name: "users", proc: "System Settings", open: ["x-apple.systempreferences:com.apple.Users-Groups-Settings.extension"] },
  { name: "finder-get-info", proc: "Finder", open: [process.cwd()], after: async () => (await keys("Finder", "a", "command down"), await keys("Finder", "i", "command down")), keepSize: true },
  { name: "textedit-save", proc: "TextEdit", open: ["-a", "TextEdit"], after: async () => (await keyCode("TextEdit", RETURN), await sleep(1500), await keys("TextEdit", "n", "command down"), await sleep(1200), await keys("TextEdit", "s", "command down")) },
  { name: "textedit-print", proc: "TextEdit", open: ["-a", "TextEdit"], before: async () => keyCode("TextEdit", ESC), after: async () => keys("TextEdit", "p", "command down") },
  { name: "contacts-new", proc: "Contacts", open: ["-a", "Contacts"], after: async () => keys("Contacts", "n", "command down") },
  { name: "calendar-new-event", proc: "Calendar", open: ["-a", "Calendar"], after: async () => keys("Calendar", "n", "command down") },
  { name: "mail", proc: "Mail", open: ["-a", "Mail"], wait: 9000 },
  { name: "music", proc: "Music", open: ["-a", "Music"], wait: 9000 },
  { name: "photos", proc: "Photos", open: ["-a", "Photos"], wait: 9000 },
  { name: "maps", proc: "Maps", open: ["-a", "Maps"], wait: 9000 },
  { name: "passwords", proc: "Passwords", open: ["-a", "Passwords"] },
];

// --- The pills run ---
const PILLS = process.argv[2] === "pills";
const MOUSE = resolve("scripts/mac-measure/mouse.js");
const mouse = (...a) => text("osascript", ["-l", "JavaScript", MOUSE, ...a.map(String)]);
const TAGGED = `${homedir()}/Desktop/Tag Test`;
// Finder keeps a file's tags as a small property list on the file itself.
const tagFile = (name, tags) =>
  text("python3", ["-c", `
import plistlib, subprocess, sys, pathlib
p = pathlib.Path(sys.argv[1]); p.parent.mkdir(parents=True, exist_ok=True); p.write_text("A short file.")
subprocess.run(["xattr", "-wx", "com.apple.metadata:_kMDItemUserTags", plistlib.dumps(sys.argv[2:], fmt=plistlib.FMT_BINARY).hex(), str(p)], check=True)`, `${TAGGED}/${name}`, ...tags]);
const typeIn = async (proc, words) => {
  await keys(proc, words);
  await sleep(900);
};
const welcome = (proc) =>
  text("osascript", ["-l", "JavaScript", "-e", `
const p = Application("System Events").processes.byName(${JSON.stringify(proc)});
let done = "none";
function walk(e, d) { if (done !== "none" || d > 14) return; let r = ""; try { r = e.role(); } catch { return; }
  if (r === "AXButton") { let n = ""; try { n = e.name() || e.description(); } catch {} if (["Continue", "Get Started", "Not Now"].includes(n)) { try { e.click(); done = n; } catch { done = "failed"; } return; } }
  let k = []; try { k = e.uiElements(); } catch {} for (const c of k) walk(c, d + 1); }
for (const w of p.windows()) walk(w, 0); done;`], 60_000);
const TAB = 48;
// \`hover\`: names (or roles) to rest the pointer on, each pictured.
const PILL_STEPS = [
  { name: "finder-tags", proc: "Finder", open: [TAGGED], before: async () => (await tagFile("Report.txt", ["Red\n6", "Design\n4", "Urgent"]), await tagFile("Budget.txt", ["Design\n4"]), await tagFile("Notes.txt", ["Red\n6"])), after: async () => keys("Finder", "2", "command down"), hover: ["Share", "Report.txt", "Documents"] },
  { name: "finder-info-tags", proc: "Finder", open: ["-R", `${TAGGED}/Report.txt`], after: async () => keys("Finder", "i", "command down"), keepSize: true },
  { name: "finder-search", proc: "Finder", open: [TAGGED], after: async () => (await keys("Finder", "f", "command down"), await sleep(1500), await typeIn("Finder", "tag:Design"), await sleep(2500)), hover: ["This Mac", "Save", "Tag Test", "\u201cTag Test\u201d"] },
  { name: "save-tags", proc: "TextEdit", open: ["-a", "TextEdit"], after: async () => (await keyCode("TextEdit", RETURN), await sleep(1500), await keys("TextEdit", "n", "command down"), await sleep(1200), await keys("TextEdit", "s", "command down"), await sleep(2000), await keyCode("TextEdit", TAB), await typeIn("TextEdit", "Design,"), await typeIn("TextEdit", "Urgent,")), hover: ["Cancel", "Save"], keepSize: true },
  { name: "notes-tags", proc: "Notes", open: ["-a", "Notes"], wait: 10000, after: async () => (note(`Notes welcome: ${await welcome("Notes")}`), await sleep(3000), await keys("Notes", "n", "command down"), await sleep(2000), await typeIn("Notes", "Weekend plans"), await keyCode("Notes", RETURN), await typeIn("Notes", "Pack for the trip #travel #family #food "), await sleep(2000)), hover: ["#travel", "travel", "All Tags"] },
  { name: "reminders", proc: "Reminders", open: ["-a", "Reminders"], wait: 10000, after: async () => (note(`Reminders welcome: ${await welcome("Reminders")}`), await sleep(3000), await keys("Reminders", "n", "command down"), await sleep(1500), await typeIn("Reminders", "Buy milk"), await sleep(1500)), hover: ["Add Date", "Add Location", "Show Details"] },
  { name: "safari-tabs", proc: "Safari", open: ["-a", "Safari", "https://www.apple.com/mac/"], wait: 12000, after: async () => (await keys("Safari", "t", "command down"), await sleep(3000)), hover: ["AXTab:0", "Share", "New Tab"] },
  { name: "shortcuts-gallery", proc: "Shortcuts", open: ["shortcuts://gallery"], wait: 12000, after: async () => note(`Shortcuts welcome: ${await welcome("Shortcuts")}`), hover: ["Add", "See All"] },
  { name: "shortcuts-new", proc: "Shortcuts", open: ["shortcuts://create-shortcut"], wait: 8000, hover: ["Categories", "Apps", "Suggestions"] },
  { name: "maps-search", proc: "Maps", open: ["maps://?q=coffee&near=Cupertino"], wait: 14000, after: async () => note(`Maps welcome: ${await welcome("Maps")}`), hover: ["Directions"] },
  { name: "maps-place", proc: "Maps", open: ["maps://?q=Apple+Park+Visitor+Center"], wait: 12000, hover: ["Directions", "Share", "Close"] },
  { name: "stocks", proc: "Stocks", open: ["-a", "Stocks"], wait: 12000, after: async () => note(`Stocks welcome: ${await welcome("Stocks")}`) },
  { name: "news", proc: "News", open: ["-a", "News"], wait: 12000, after: async () => note(`News welcome: ${await welcome("News")}`) },
  { name: "podcasts", proc: "Podcasts", open: ["-a", "Podcasts"], wait: 12000, after: async () => note(`Podcasts welcome: ${await welcome("Podcasts")}`) },
  { name: "weather", proc: "Weather", open: ["-a", "Weather"], wait: 10000, after: async () => note(`Weather welcome: ${await welcome("Weather")}`) },
  { name: "journal", proc: "Journal", open: ["-a", "Journal"], wait: 10000, after: async () => note(`Journal welcome: ${await welcome("Journal")}`) },
  { name: "settings-hover", proc: "System Settings", open: ["x-apple.systempreferences:com.apple.wifi-settings-extension"], hover: ["Help", "Go Back", "Ask to join networks", "Wi\u2011Fi"] },
];

const KINDS = ["AXButton", "AXTextField", "AXSearchField", "AXPopUpButton", "AXMenuButton", "AXComboBox", "AXCheckBox", "AXRadioButton", "AXTextArea", "AXSecureTextField"];
const SKIP_SUB = /CloseButton|MinimizeButton|ZoomButton|FullScreenButton|Increment|Decrement/;
const summary = ["# Apple's real controls: where they are big or small", ""];

for (const s of PILLS ? PILL_STEPS : STEPS) {
  if (s.before) await s.before();
  const opened = await text("open", s.open);
  if (opened.startsWith("FAILED")) {
    note(`${s.name}: did not open (${opened})`);
    continue;
  }
  await sleep(s.wait ?? 6000);
  await front(s.proc);
  // A first-launch "What's New" card or a sign-in sheet may cover it; it is pictured as it is.
  await shot(`controls-${s.name}-opened`);
  if (!s.keepSize) await place(s.proc);
  if (s.after) {
    await s.after();
    await sleep(2500);
  } else await sleep(1200);
  await shot(`controls-${s.name}`);
  const els = await axDump(s.proc, `ax-controls-${s.name}.json`);
  const rows = els.filter((e) => KINDS.includes(e.role) && e.size && e.size[1] > 0 && !SKIP_SUB.test(String(e.sub ?? "")));
  summary.push(`## ${s.name} (${s.proc})`, "", "| Control | Name | Width | Height | x, y |", "|---|---|---|---|---|");
  for (const e of rows) summary.push(`| ${e.role}${e.sub ? ` (${e.sub})` : ""} | ${String(e.name ?? e.desc ?? e.value ?? "").slice(0, 40).replace(/\|/g, "/")} | ${Math.round(e.size[0])} | ${Math.round(e.size[1])} | ${e.pos ? `${Math.round(e.pos[0])}, ${Math.round(e.pos[1])}` : ""} |`);
  summary.push("");
  note(`${s.name}: ${rows.length} controls read`);
  // The pointer rests on each named thing; what changed between the 2 pictures is the hover.
  for (const want of s.hover ?? []) {
    const [role, at] = want.includes(":") ? want.split(":") : [];
    const named = (e) => [e.name, e.desc, e.value].some((v) => String(v ?? "").trim() === want);
    const hit = role ? els.filter((e) => e.role === role || e.sub === "AXTabButton" || e.role === "AXTabGroup")[Number(at)] : els.find((e) => named(e) && e.size?.[1] > 0 && e.size[1] < 90);
    if (!hit?.pos) {
      note(`${s.name}: nothing called "${want}" to point at`);
      continue;
    }
    const [x, y] = [hit.pos[0] + hit.size[0] / 2, hit.pos[1] + hit.size[1] / 2];
    await mouse("move", x, y);
    await sleep(300);
    await mouse("move", x + 1, y);
    await sleep(900);
    await shot(`hover-${s.name}-${want.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`);
    note(`${s.name}: pointer on "${want}" at ${Math.round(x)}, ${Math.round(y)} (${hit.role} ${hit.size.map(Math.round).join(" x ")})`);
  }
  if (s.hover) await mouse("move", 1010, 400);
  if (s.after) await keyCode(s.proc, ESC);
}

const macos = (await text("sw_vers", [])).replace(/\n/g, " · ");
writeFileSync(`${OUT}/summary.md`, [`${macos}`, "", ...summary, "## Notes", "", ...notes.map((n) => `- ${n}`), ""].join("\n"));
console.log("done");
