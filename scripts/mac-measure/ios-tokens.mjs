// Pictures and measures Apple's own tags inside an iPhone typing box (ios-tokens.swift)
// in Apple's simulator, light and dark. Started with
//   pnpm device-tests:run measure -f part=ios-tokens
// Exit 0: measured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const write = (s) => writeFileSync(`${OUT}/summary.md`, `# Tags inside an iPhone typing box\n\n${s}\n`);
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

const list = step("the simulator list", () => JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"])).devices);
const found = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /^iPhone \d+ Pro$/.test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!found.length) fail(`no iPhone Pro with iOS 26 or later here. Found: ${Object.keys(list).join(", ")}`);
const phone = found[0].d.at(-1);

const APP = `${OUT}/TokenLab.app`;
const ID = "com.example.tokenlab";
mkdirSync(APP, { recursive: true });
const pair = (k, v) => `<key>${k}</key><string>${v}</string>`;
writeFileSync(
  `${APP}/Info.plist`,
  `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${pair("CFBundleIdentifier", ID)}${pair("CFBundleExecutable", "TokenLab")}${pair("CFBundleName", "TokenLab")}${pair("CFBundlePackageType", "APPL")}${pair("CFBundleShortVersionString", "1.0")}${pair("CFBundleVersion", "1")}${pair("MinimumOSVersion", "26.0")}<key>UILaunchScreen</key><dict/></dict></plist>`,
);
step("the build", () => run("xcrun", ["--sdk", "iphonesimulator", "swiftc", "-parse-as-library", "-swift-version", "5", "-O", "-target", "arm64-apple-ios26.0-simulator", "-o", `${APP}/TokenLab`, "scripts/mac-measure/ios-tokens.swift"], 600_000));
step("signing", () => run("codesign", ["-f", "-s", "-", APP]));
step("starting the iPhone", () => {
  if (phone.state !== "Booted") run("xcrun", ["simctl", "boot", phone.udid]);
  run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], 600_000);
  run("xcrun", ["simctl", "install", phone.udid, APP]);
});
for (const theme of ["light", "dark"]) {
  step("the theme", () => run("xcrun", ["simctl", "ui", phone.udid, "appearance", theme]));
  step("opening it", () => run("xcrun", ["simctl", "launch", "--terminate-running-process", phone.udid, ID]));
  await sleep(12_000);
  step("the picture", () => run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/ios-tokens-${theme}.png`]));
}
const home = step("its folder", () => run("xcrun", ["simctl", "get_app_container", phone.udid, ID, "data"]).trim());
step("the sizes", () => copyFileSync(`${home}/Documents/tree.txt`, `${OUT}/ios-tokens.txt`));
const tree = readFileSync(`${OUT}/ios-tokens.txt`, "utf8");
console.log(tree);
write(`${phone.name}, iOS ${found[0].v.join(".")}\n\n\`\`\`\n${tree}\n\`\`\``);
