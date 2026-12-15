// Opens Apple's own iPhone apps in Apple's simulator and pictures their screens, light
// and dark, to see how they really colour their glass buttons. Started with
//   pnpm device-tests:run measure -f part=ios-apps
// The taps are in ios-apps/Tour.swift. Nothing is signed in.
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple's iPhone apps\n\n${head}\n\n${notes.join("\n")}\n`);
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
const DIR = `${OUT}/ios-apps-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "Host.swift", "Tour.swift"]) copyFileSync(`scripts/mac-measure/ios-apps/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "AppTour.xcodeproj", "-scheme", "Tour", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/app-tour"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the tour", ms: 900_000, cwd: DIR });
for (const theme of ["light", "dark"]) {
  run("xcrun", ["simctl", "ui", phone.udid, "appearance", theme], { must: "the theme" });
  const r = run("xcodebuild", ["test-without-building", ...base], { ms: 960_000, cwd: DIR, env: { TEST_RUNNER_OUT: OUT, TEST_RUNNER_THEME: theme, TEST_RUNNER_APPS: apps.join(",") } });
  for (const m of r.all.matchAll(/^.*(?:error: .*|skipped: .*|Test Case .*(?:passed|failed|skipped).*)$/gm)) note(`${theme}: ${m[0].trim().slice(0, 220)}`);
}
const shots = readdirSync(OUT).filter((f) => /^ios-.*\.png$/.test(f)).length;
if (!shots) fail("no picture was taken");
write(`${shots} pictures: ios-<app>-<theme>-<nn>-<screen>.png, with each light screen's buttons in the .txt beside it.`);
