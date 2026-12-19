// Films the iPhone's own home screen while its apps jiggle, and while one is picked up and
// moved, to see how far, how fast and how unevenly they turn. Started with
//   pnpm device-tests:run measure -f part=ios-jiggle -f image=xcode-27
// The holds and drags are in ios-jiggle/JiggleTest.swift. The Mac only films;
// ios-jiggle/read.py works out the angles on the laptop.
// Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# The iPhone's jiggle\n\n${head}\n\n${notes.join("\n")}\n`);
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
const DIR = `${OUT}/ios-jiggle-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "Host.swift", "JiggleTest.swift"]) copyFileSync(`scripts/mac-measure/ios-jiggle/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "JiggleLab.xcodeproj", "-scheme", "JiggleTest", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/jiggle-lab"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the jiggle test", ms: 900_000, cwd: DIR });
run("xcrun", ["simctl", "ui", phone.udid, "appearance", "light"], { must: "the theme" });

// The apps stood still in the first film (iOS 27.2, 2026-12-19): say motion is wanted.
const on = (...a) => run("xcrun", ["simctl", "spawn", phone.udid, "defaults", ...a]);
for (const k of ["ReduceMotionEnabled", "ReduceMotionReduceSlideTransitionsPreference"]) {
  note(`JIGGLE 0 was ${k}: ${on("read", "com.apple.Accessibility", k).all.trim().slice(0, 120)}`);
  on("write", "com.apple.Accessibility", k, "-bool", "false");
}
note(`JIGGLE 0 low quality graphics: ${run("xcrun", ["simctl", "spawn", phone.udid, "defaults", "read", "com.apple.springboard"]).all.trim().slice(0, 200)}`);
run("xcrun", ["simctl", "spawn", phone.udid, "launchctl", "stop", "com.apple.SpringBoard"]);
await new Promise((r) => setTimeout(r, 25_000));

const film = `${OUT}/ios-jiggle.mp4`;
note(`JIGGLE ${(Date.now() / 1000).toFixed(3)} camera`);
const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", film], { stdio: "ignore" });
const done = new Promise((r) => camera.on("exit", r));
await new Promise((r) => setTimeout(r, 4000));
const r = run("xcodebuild", ["test-without-building", ...base], { ms: 900_000, cwd: DIR });
run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/ios-jiggle-rest.png`]);
camera.kill("SIGINT");
await done;
for (const m of r.all.matchAll(/^.*(?:error: .*|Test Case .*(?:passed|failed).*|JIGGLE .*)$/gm)) note(m[0].trim().slice(0, 220));
if (!existsSync(film)) fail("no film was made");
if (!/JIGGLE [\d.]+ end/.test(r.all)) fail("the holds and drags did not all run");
write("ios-jiggle.mp4 is the film. Read it on the laptop: python scripts/mac-measure/ios-jiggle/read.py <film>");
