// Pictures Apple Vision Pro's own sunken text box (vision.swift) and Apple's own apps
// in the Vision Pro simulator. Started with
//   pnpm device-tests:run measure -f part=vision
// Nothing is signed in. Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# Apple Vision Pro's text box\n\n${head}\n\n${notes.join("\n")}\n`);
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  write(`COULD NOT CHECK: ${cause}`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, args, ms = 240_000) => execFileSync(cmd, args, { encoding: "utf8", timeout: ms, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });
const why = (e) => String(e.stderr || e.message).trim().slice(0, 1500);
const step = (what, fn) => {
  try {
    return fn();
  } catch (e) {
    return fail(`${what}: ${why(e)}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = step("the simulator list", () => JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"])).devices);
const found = Object.entries(list)
  .map(([os, d]) => ({ v: (/(?:xrOS|visionOS)-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /Vision Pro/.test(x.name)) }))
  .filter((r) => r.v.length && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!found.length) fail(`no Apple Vision Pro here. Found: ${Object.keys(list).join(", ")}`);
const vision = found[0].d.at(-1);
note(`${vision.name}, visionOS ${found[0].v.join(".")}`);

const APP = `${OUT}/VisionLab.app`;
const ID = "com.example.visionlab";
mkdirSync(APP, { recursive: true });
writeFileSync(
  `${APP}/Info.plist`,
  `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${ID}</string><key>CFBundleExecutable</key><string>VisionLab</string><key>CFBundleName</key><string>VisionLab</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>CFBundleSupportedPlatforms</key><array><string>XRSimulator</string></array><key>DTPlatformName</key><string>xrsimulator</string><key>UIDeviceFamily</key><array><integer>7</integer></array><key>MinimumOSVersion</key><string>26.0</string><key>UIApplicationSceneManifest</key><dict><key>UIApplicationSupportsMultipleScenes</key><true/><key>UIApplicationPreferredDefaultSceneSessionRole</key><string>UIWindowSceneSessionRoleApplication</string><key>UISceneConfigurations</key><dict/></dict></dict></plist>`,
);
step("the build", () => run("xcrun", ["--sdk", "xrsimulator", "swiftc", "-parse-as-library", "-swift-version", "5", "-O", "-target", "arm64-apple-xros26.0-simulator", "-o", `${APP}/VisionLab`, "scripts/mac-measure/vision.swift"], 600_000));
step("signing", () => run("codesign", ["-f", "-s", "-", APP]));
step("starting the Vision Pro", () => {
  if (vision.state !== "Booted") run("xcrun", ["simctl", "boot", vision.udid]);
  run("xcrun", ["simctl", "bootstatus", vision.udid, "-b"], 900_000);
  run("xcrun", ["simctl", "install", vision.udid, APP]);
});
await sleep(20_000);

let shots = 0;
const shot = (name) => (run("xcrun", ["simctl", "io", vision.udid, "screenshot", `${OUT}/vision-${name}.png`]), shots++);
for (const scene of ["fields", "big", "bands", "focus", "search"]) {
  try {
    run("xcrun", ["simctl", "launch", "--terminate-running-process", vision.udid, ID, "-scene", scene]);
    await sleep(12_000);
    shot(scene);
  } catch (e) {
    note(`${scene}: COULD NOT CHECK: ${why(e).slice(0, 300)}`);
  }
}
run("xcrun", ["simctl", "terminate", vision.udid, ID]);
const apps = [...run("xcrun", ["simctl", "listapps", vision.udid]).matchAll(/CFBundleIdentifier = "?([\w.-]+)"?;/g)].map((m) => m[1]);
note(`apps on it: ${apps.join(", ")}`);
for (const [id, name] of Object.entries({ "com.apple.Preferences": "settings", "com.apple.mobilesafari": "safari", "com.apple.mobileslideshow": "photos", "com.apple.MobileSMS": "messages", "com.apple.Maps": "maps", "com.apple.DocumentsApp": "files", "com.apple.freeform": "freeform", "com.apple.MobileAddressBook": "contacts", "com.apple.mobilenotes": "notes" })) {
  if (!apps.includes(id)) continue;
  try {
    run("xcrun", ["simctl", "launch", "--terminate-running-process", vision.udid, id]);
    await sleep(14_000);
    shot(`app-${name}`);
    run("xcrun", ["simctl", "terminate", vision.udid, id]);
    await sleep(2000);
  } catch (e) {
    note(`${name}: COULD NOT CHECK: ${why(e).slice(0, 300)}`);
  }
}
if (!shots) fail("no picture was taken");
write(`${shots} pictures: vision-<scene>.png and vision-app-<name>.png.`);
