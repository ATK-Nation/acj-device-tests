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
// It never signs in and never types into a real account. It never sends an Apple Event to
// the app itself (that makes macOS ask for permission, and the question covers the window,
// 2026-12-07): apps open with `open`, keys go through System Events.
// Exit 0 always: each step that could not be done is named in summary.md.

import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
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

const KINDS = ["AXButton", "AXTextField", "AXSearchField", "AXPopUpButton", "AXMenuButton", "AXComboBox", "AXCheckBox", "AXRadioButton", "AXTextArea", "AXSecureTextField"];
const SKIP_SUB = /CloseButton|MinimizeButton|ZoomButton|FullScreenButton|Increment|Decrement/;
const summary = ["# Apple's real controls: where they are big or small", ""];

for (const s of STEPS) {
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
  if (s.after) await keyCode(s.proc, ESC);
}

const macos = (await text("sw_vers", [])).replace(/\n/g, " · ");
writeFileSync(`${OUT}/summary.md`, [`${macos}`, "", ...summary, "## Notes", "", ...notes.map((n) => `- ${n}`), ""].join("\n"));
console.log("done");
