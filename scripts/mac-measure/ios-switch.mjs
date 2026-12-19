// Films Apple's own iPhone switch (a segmented control) with our words, then the same switch in
// Apple's real apps, to see if a picked word gets wider or bolder. Started with
//   pnpm device-tests:run measure -f part=ios-switch
// The switch is in ios-switch/Switch.swift, the taps in SwitchTest.swift. What it found is in
// docs/buttons-and-switches.md. Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple's iPhone switch\n\n${head}\n\n${notes.join("\n")}\n`);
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
const DIR = `${OUT}/ios-switch-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "Switch.swift", "SwitchTest.swift"]) copyFileSync(`scripts/mac-measure/ios-switch/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const apps = [...run("xcrun", ["simctl", "listapps", phone.udid], { must: "the app list" }).text.matchAll(/CFBundleIdentifier = "?([\w.-]+)"?;/g)].map((m) => m[1]);
const base = ["-project", "SwitchLab.xcodeproj", "-scheme", "SwitchTest", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/switch-lab"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the switch test", ms: 900_000, cwd: DIR });
for (const theme of ["light", "dark"]) {
  run("xcrun", ["simctl", "ui", phone.udid, "appearance", theme], { must: "the theme" });
  const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", `${OUT}/switch-${theme}.mp4`], { stdio: "ignore" });
  const done = new Promise((r) => camera.on("exit", r));
  await new Promise((r) => setTimeout(r, 3000));
  // The film holds only our test screen. The real apps are pictured, in light only.
  const env = { TEST_RUNNER_OUT: OUT, TEST_RUNNER_THEME: theme, TEST_RUNNER_APPS: apps.join(",") };
  const lab = run("xcodebuild", ["test-without-building", ...base, "-only-testing:SwitchTest/SwitchTest/testLab"], { ms: 600_000, cwd: DIR, env });
  camera.kill("SIGINT");
  await done;
  const real = theme === "light" ? run("xcodebuild", ["test-without-building", ...base, "-skip-testing:SwitchTest/SwitchTest/testLab"], { ms: 900_000, cwd: DIR, env }) : { all: "" };
  for (const m of (lab.all + "\n" + real.all).matchAll(/^.*(?:error: .*|skipped: .*|SWITCH .*)$/gm)) note(`${theme}: ${m[0].trim().slice(0, 220)}`);
}
if (!existsSync(`${OUT}/switch-light.mp4`)) fail("no film was made");
const shots = readdirSync(OUT).filter((f) => /^switch-.*\.png$/.test(f));
if (!shots.some((f) => f.includes("lab-0-1"))) fail("the taps did not run");
write(`${shots.length} pictures and 2 films.`);
