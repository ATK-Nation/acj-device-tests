// Apple's own typing dots, frame by frame: the bubble Messages shows while someone types.
// Sizes, colours and the exact motion, read in Apple's iPhone simulator, with a film.
//   pnpm device-tests:run measure -f part=typing-dots
// The app is typing-dots/Dots.swift. Exit 0: read. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Typing dots\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, args, must, ms = 300_000) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: ms, maxBuffer: 256 << 20 });
  if (r.status !== 0 && must) fail(`${must}: ${String(r.stderr || r.stdout || r.error?.message).trim().slice(-2500)}`);
  return `${r.stdout ?? ""}`;
};
const list = JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"], "the simulator list")).devices;
const phones = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => /^iPhone \d+ Pro$/.test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!phones.length) fail(`no iPhone Pro with iOS 26 or later here. Found: ${Object.keys(list).join(", ")}`);
const phone = phones[0].d.at(-1);
if (phone.state !== "Booted") run("xcrun", ["simctl", "boot", phone.udid], "starting the iPhone");
run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], "starting the iPhone", 600_000);

const APP = "/tmp/Dots.app";
mkdirSync(APP, { recursive: true });
const sdk = run("xcrun", ["--sdk", "iphonesimulator", "--show-sdk-path"], "the iPhone parts").trim();
run("xcrun", ["--sdk", "iphonesimulator", "swiftc", "-parse-as-library", "-sdk", sdk, "-target", "arm64-apple-ios26.0-simulator", "scripts/mac-measure/typing-dots/Dots.swift", "-o", `${APP}/Dots`], "building the app", 600_000);
writeFileSync(`${APP}/Info.plist`, `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.example.dots</string><key>CFBundleExecutable</key><string>Dots</string><key>CFBundleName</key><string>Dots</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>MinimumOSVersion</key><string>26.0</string><key>UILaunchScreen</key><dict/></dict></plist>`);
run("codesign", ["-s", "-", "--force", APP], "signing the app");
run("xcrun", ["simctl", "install", phone.udid, APP], "installing the app");
let log = "";
for (const look of ["light", "dark"]) {
  run("xcrun", ["simctl", "ui", phone.udid, "appearance", look], `turning on ${look} mode`);
  const name = look === "light" ? "typing-dots" : "typing-dots-dark";
  const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", `${OUT}/${name}.mp4`], { stdio: "ignore" });
  const filmed = new Promise((r) => camera.on("exit", r));
  await new Promise((r) => setTimeout(r, 4000));
  const app = spawn("xcrun", ["simctl", "launch", "--console-pty", "--terminate-running-process", phone.udid, "com.example.dots"]);
  let said = "";
  for (const s of [app.stdout, app.stderr]) s.on("data", (d) => (said += d));
  for (let i = 0; i < 60 && !/DOTS END/.test(said); i++) await new Promise((r) => setTimeout(r, 1000));
  run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/${name}.png`]);
  camera.kill("SIGINT");
  await filmed;
  app.kill();
  writeFileSync(`${OUT}/${name}.txt`, said);
  log = /DOTS END/.test(log) || !log ? `${log}DOTS look ${look}\n${said}` : log;
  if (!/DOTS END/.test(said)) { log = said; break; }
}
const lines = log.split(/\r?\n/).filter((l) => l.startsWith("DOTS ") && !l.startsWith("DOTS f "));
writeFileSync(`${OUT}/summary.md`, `# Typing dots\n\n${phone.name}, iOS ${phones[0].v.join(".")}\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);
console.log(lines.join("\n"));
if (!/DOTS END/.test(log)) {
  const why = run("sh", ["-c", "ls -t ~/Library/Logs/DiagnosticReports/Dots* 2>/dev/null | head -1 | xargs cat"]);
  if (why) writeFileSync(`${OUT}/typing-dots-crash.txt`, why);
}
if (!/DOTS END/.test(log)) fail(`the app did not finish: ${log.slice(-1500)}`);
