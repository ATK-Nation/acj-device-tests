// Pictures Apple's own coloured Liquid Glass (glass.swift) in Apple's iPhone simulator,
// light and dark, and a real Mac window's 3 dots. Started with
//   pnpm device-tests:run measure -f part=glass
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple's coloured glass\n\n${head}\n\n${notes.join("\n")}\n`);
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

// 1. The iPhone with the newest iOS here that has Liquid Glass (26 or later).
const list = step("the simulator list", () => JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"])).devices);
const phones = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /^iPhone \d+ Pro$/.test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!phones.length) fail(`no iPhone Pro with iOS 26 or later here. Found: ${Object.keys(list).join(", ")}`);
const phone = phones[0].d.at(-1);
note(`${phone.name}, iOS ${phones[0].v.join(".")}`);

// 2. Build the app.
const APP = `${OUT}/GlassLab.app`;
const ID = "com.example.glasslab";
mkdirSync(APP, { recursive: true });
writeFileSync(
  `${APP}/Info.plist`,
  `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${ID}</string><key>CFBundleExecutable</key><string>GlassLab</string><key>CFBundleName</key><string>GlassLab</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>LSRequiresIPhoneOS</key><true/><key>MinimumOSVersion</key><string>26.0</string><key>UILaunchScreen</key><dict/></dict></plist>`,
);
step("the build", () => run("xcrun", ["--sdk", "iphonesimulator", "swiftc", "-parse-as-library", "-swift-version", "5", "-O", "-target", "arm64-apple-ios26.0-simulator", "-o", `${APP}/GlassLab`, "scripts/mac-measure/glass.swift"], 600_000));
step("signing", () => run("codesign", ["-f", "-s", "-", APP]));

// 3. Picture each scene, light and dark.
step("starting the iPhone", () => {
  if (phone.state !== "Booted") run("xcrun", ["simctl", "boot", phone.udid]);
  run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], 600_000);
  run("xcrun", ["simctl", "install", phone.udid, APP]);
});
let shots = 0;
for (const theme of ["light", "dark"]) {
  step("the theme", () => run("xcrun", ["simctl", "ui", phone.udid, "appearance", theme]));
  for (const scene of ["swatch-regular", "swatch-clear", "swatch-prominent", "page-regular", "page-clear", "page-prominent"]) {
    try {
      run("xcrun", ["simctl", "launch", "--terminate-running-process", phone.udid, ID, "-scene", scene]);
      await sleep(5000);
      run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/glass-${scene}-${theme}.png`]);
      shots++;
    } catch (e) {
      note(`${scene} ${theme}: COULD NOT CHECK: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
    }
  }
}
if (!shots) fail("no picture was taken");
note(`${shots} of 12 pictures taken`);

// 4. A real Mac window's 3 dots (Finder), in both themes.
for (const theme of ["light", "dark"]) {
  try {
    run("osascript", ["-e", `tell application "System Events" to tell appearance preferences to set dark mode to ${theme === "dark"}`]);
    run("osascript", ["-e", 'tell application "Finder"', "-e", "activate", "-e", "close every window", "-e", 'open folder "Applications" of startup disk', "-e", "set bounds of front window to {100, 100, 900, 600}", "-e", "end tell"]);
    await sleep(3000);
    run("screencapture", ["-x", "-R", "90,90,400,120", `${OUT}/mac-dots-${theme}.png`]);
  } catch (e) {
    note(`Mac dots ${theme}: COULD NOT CHECK: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  }
}
write("Pictures: glass-<swatch|page>-<kind>-<theme>.png and mac-dots-<theme>.png.");
