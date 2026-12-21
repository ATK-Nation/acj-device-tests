// How dark Apple makes the page behind a pop-up, on an iPhone (dim.swift) and a Mac (dim-mac.swift),
// and pictures of Apple's own "nothing here" screens. Light and dark. Started with
//   pnpm device-tests:run measure -f part=dim
// The pictures are read on the laptop: python scripts/mac-measure/dim-read.py <folder>
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const write = (s) => writeFileSync(`${OUT}/summary.md`, `# Behind Apple's pop-ups\n\n${s}\n`);
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  write(`COULD NOT CHECK: ${cause}`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, args, ms = 240_000) => execFileSync(cmd, args, { encoding: "utf8", timeout: ms, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });
const step = (what, fn) => {
  try {
    return fn();
  } catch (e) {
    return fail(`${what}: ${String(e.stderr || e.message).trim().slice(0, 1500)}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

step("the Mac build", () => run("swiftc", ["-swift-version", "5", "-O", "-o", "/tmp/dim-mac", "scripts/mac-measure/dim-mac.swift"], 600_000));
for (const look of ["light", "dark"]) step("the Mac pictures", () => run("/tmp/dim-mac", [OUT, look], 60_000));

const list = step("the simulator list", () => JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"])).devices);
const found = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /^iPhone \d+ Pro$/.test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!found.length) fail(`no iPhone Pro with iOS 26 or later here. Found: ${Object.keys(list).join(", ")}`);
const phone = found[0].d.at(-1);
const APP = "/tmp/DimLab.app", ID = "com.example.dimlab";
mkdirSync(APP, { recursive: true });
const pair = (k, v) => `<key>${k}</key><string>${v}</string>`;
writeFileSync(`${APP}/Info.plist`, `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${pair("CFBundleIdentifier", ID)}${pair("CFBundleExecutable", "DimLab")}${pair("CFBundleName", "DimLab")}${pair("CFBundlePackageType", "APPL")}${pair("CFBundleShortVersionString", "1.0")}${pair("CFBundleVersion", "1")}${pair("MinimumOSVersion", "26.0")}<key>UILaunchScreen</key><dict/></dict></plist>`);
step("the iPhone build", () => run("xcrun", ["--sdk", "iphonesimulator", "swiftc", "-parse-as-library", "-swift-version", "5", "-O", "-target", "arm64-apple-ios26.0-simulator", "-o", `${APP}/DimLab`, "scripts/mac-measure/dim.swift"], 600_000));
step("signing", () => run("codesign", ["-f", "-s", "-", APP]));
step("starting the iPhone", () => {
  if (phone.state !== "Booted") run("xcrun", ["simctl", "boot", phone.udid]);
  run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], 600_000);
  run("xcrun", ["simctl", "install", phone.udid, APP]);
});
let first = true;
for (const theme of ["light", "dark"]) {
  step("the theme", () => run("xcrun", ["simctl", "ui", phone.udid, "appearance", theme]));
  for (const scene of ["page", "alert", "sheet", "half", "actions", "empty", "search"]) {
    step(`opening ${scene}`, () => run("xcrun", ["simctl", "launch", "--terminate-running-process", phone.udid, ID, "-scene", scene]));
    await sleep(first ? 15_000 : 6_000);
    first = false;
    step("the picture", () => run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/ios-${scene}-${theme}.png`]));
  }
}
const home = step("its folder", () => run("xcrun", ["simctl", "get_app_container", phone.udid, ID, "data"]).trim());
for (const theme of ["light", "dark"]) for (const scene of ["page", "alert", "sheet", "half", "actions", "empty", "search"]) if (existsSync(`${home}/Documents/${scene}-${theme}.txt`)) copyFileSync(`${home}/Documents/${scene}-${theme}.txt`, `${OUT}/ios-${scene}-${theme}.txt`);
write(`${phone.name}, iOS ${found[0].v.join(".")}; macOS ${run("sw_vers", ["-productVersion"]).trim()}`);
