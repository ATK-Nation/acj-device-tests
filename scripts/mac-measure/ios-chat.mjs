// Opens Apple's own Messages in Apple's iPhone simulator, sends made-up words, and films
// what its menus do: hold a message, Reply, Edit, Undo Send, More (forward), a reaction,
// the times, a chat in the list. Then lists the words Apple gives those menus, for the
// iPhone and the Mac. Started with
//   pnpm device-tests:run measure -f part=ios-chat
// The taps are in ios-chat/Chat.swift. Nothing is signed in, and nothing reaches anyone.
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple's Messages\n\n${head}\n\n${notes.join("\n")}\n`);
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  write(`COULD NOT CHECK: ${cause}`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
/** Runs a command. `must` names it: a failure then stops here with the cause. */
const run = (cmd, args, { must, ms = 300_000, env = {}, cwd } = {}) => {
  const r = spawnSync("/usr/bin/env", [...Object.entries(env).map(([k, v]) => `${k}=${v}`), cmd, ...args], { encoding: "utf8", timeout: ms, maxBuffer: 256 << 20, cwd });
  const ok = r.status === 0;
  if (!ok && must) fail(`${must}: ${String(r.stderr || r.stdout || r.error?.message).trim().slice(-1500)}`);
  return { ok, text: `${r.stdout ?? ""}`, all: `${r.stdout ?? ""}\n${r.stderr ?? ""}` };
};

const list = JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"], { must: "the simulator list" }).text).devices;
const phones = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /^iPhone \d+ Pro$/.test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!phones.length) fail(`no iPhone Pro with iOS 26 or later here. Found: ${Object.keys(list).join(", ")}`);
const phone = phones[0].d.at(-1);
note(`${phone.name}, iOS ${phones[0].v.join(".")}`);

if (phone.state !== "Booted") run("xcrun", ["simctl", "boot", phone.udid], { must: "starting the iPhone" });
run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], { must: "starting the iPhone", ms: 600_000 });
const apps = [...run("xcrun", ["simctl", "listapps", phone.udid], { must: "the app list" }).text.matchAll(/CFBundleIdentifier = "?([\w.-]+)"?;/g)].map((m) => m[1]);
note(`apps on it: ${apps.join(", ")}`);

// The Xcode project is made here, in a scratch folder, so no project file is kept.
const DIR = `${OUT}/ios-chat-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "Host.swift", "Chat.swift"]) copyFileSync(`scripts/mac-measure/ios-chat/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "ChatTour.xcodeproj", "-scheme", "Tour", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/chat-tour"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the tour", ms: 900_000, cwd: DIR });
run("xcrun", ["simctl", "ui", phone.udid, "appearance", "dark"], { must: "the theme" });
const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", `${OUT}/ios-chat.mp4`], { stdio: "ignore" });
const filmed = new Promise((r) => camera.on("exit", r));
const r = run("xcodebuild", ["test-without-building", ...base], { ms: 1_500_000, cwd: DIR, env: { TEST_RUNNER_OUT: OUT } });
for (const m of r.all.matchAll(/^.*(?:error: .*|skipped: .*|CHAT .*|Test Case .*(?:passed|failed|skipped).*)$/gm)) note(m[0].trim().slice(0, 400));
camera.kill("SIGINT");
await filmed;

// Apple's own words for the menus. Only the short ones, so the list stays readable.
const root = run("xcrun", ["simctl", "getenv", phone.udid, "SIMULATOR_ROOT"]).text.trim();
for (const [name, dir] of [["iphone", `${root}/System/Library/PrivateFrameworks/ChatKit.framework`], ["mac", "/System/iOSSupport/System/Library/PrivateFrameworks/ChatKit.framework"], ["mac-app", "/System/Applications/Messages.app"]]) {
  const files = run("find", [`${dir}/`, "(", "-name", "*.loctable", "-o", "-path", "*en.lproj/*.strings", "-o", "-path", "*en.lproj/*.stringsdict", ")"]).text.trim().split("\n").filter(Boolean);
  const words = [];
  for (const f of files) {
    const j = run("plutil", ["-convert", "json", "-o", "-", f]).text;
    try {
      const t = JSON.parse(j);
      for (const [k, v] of Object.entries(t.en ?? t)) if (typeof v === "string" && v.length < 120) words.push(`${f.split("/").pop()}\t${k}\t${v.replace(/\n/g, " ")}`);
    } catch { note(`${name}: could not read ${f.split("/").pop()}`); }
  }
  writeFileSync(`${OUT}/words-${name}.txt`, words.join("\n"));
  note(`${name}: ${files.length} word files, ${words.length} short lines`);
}
const shots = readdirSync(OUT).filter((f) => /^chat-.*\.png$/.test(f)).length;
if (!shots) fail("no picture was taken");
write(`${shots} pictures: chat-<nn>-<screen>.png, with what was on screen in the .txt beside it, and ios-chat.mp4.`);
