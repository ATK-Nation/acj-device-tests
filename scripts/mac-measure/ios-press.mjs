// Films Apple's own glass buttons in Apple's simulator while they are pressed, dragged
// and tapped, to see how much they grow, lean and bounce. Started with
//   pnpm device-tests:run measure -f part=ios-press
// The buttons are in ios-press/Press.swift, the presses in PressTest.swift. The Mac only
// films; ios-press/read.py reads the film on the laptop (a reader in Swift crashed there).
// Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple's glass buttons, pressed\n\n${head}\n\n${notes.join("\n")}\n`);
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

// The Xcode project is made here, in a scratch folder, so no project file is kept.
const DIR = `${OUT}/ios-press-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "Press.swift", "PressTest.swift"]) copyFileSync(`scripts/mac-measure/ios-press/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "PressLab.xcodeproj", "-scheme", "PressTest", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/press-lab"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the press test", ms: 900_000, cwd: DIR });
run("xcrun", ["simctl", "ui", phone.udid, "appearance", "light"], { must: "the theme" });

const film = `${OUT}/ios-press.mp4`;
// Every animation runs 10 times slower, like Debug > Slow Animations in the Simulator: the
// free Mac drops frames at full speed. Divide the film's times by 10.
const slow = "com.apple.UIKit.SimulatorSlowMotionAnimationState";
run("xcrun", ["simctl", "spawn", phone.udid, "notifyutil", "-s", slow, "0", "-p", slow], { must: "slow motion" });
const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", film], { stdio: "ignore" });
const done = new Promise((r) => camera.on("exit", r));
await new Promise((r) => setTimeout(r, 4000));
const r = run("xcodebuild", ["test-without-building", ...base, "-only-testing:PressTest/PressTest/testCrop"], { ms: 900_000, cwd: DIR });
run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/ios-press-rest.png`]);
// Filmed apart: the crop box a new screenshot opens with.
const camera2 = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", `${OUT}/ios-shot.mp4`], { stdio: "ignore" });
const done2 = new Promise((r3) => camera2.on("exit", r3));
// The screenshot editor opens from the Simulator's own menu, while the test waits.
run("open", ["-a", "Simulator"]);
await new Promise((r2) => setTimeout(r2, 8000));
await new Promise((over) => {
  const t = spawn("xcodebuild", ["test-without-building", ...base, "-only-testing:PressTest/PressTest/testShot"], { cwd: DIR });
  let said = "";
  let shot = false;
  t.stdout.on("data", (d) => {
    said += d;
    if (shot || !said.includes("PRESS shoot now")) return;
    shot = true;
    const menu = run("osascript", ["-e", 'tell application "System Events" to tell process "Simulator" to click menu item "Trigger Screenshot" of menu 1 of menu bar item "Device" of menu bar 1'], { ms: 20_000 });
    note(`screenshot menu: ${menu.ok ? "clicked" : menu.all.trim().slice(0, 300)}`);
  });
  const stop = setTimeout(() => t.kill(), 240_000);
  t.on("exit", () => {
    clearTimeout(stop);
    for (const m of said.matchAll(/^.*(?:error: .*|PRESS .*)$/gm)) note(m[0].trim().slice(0, 900));
    over();
  });
});
camera.kill("SIGINT");
await done;
for (const m of r.all.matchAll(/^.*(?:error: .*|Test Case .*(?:passed|failed).*|PRESS .*)$/gm)) note(m[0].trim().slice(0, 900));
camera2.kill("SIGINT");
await done2;
if (!existsSync(film)) fail("no film was made");
if (!/PRESS crop done/.test(r.all)) fail("the presses did not all run");
write("ios-press.mp4 is the film. Read it on the laptop: python scripts/mac-measure/ios-press/read.py <film>");
