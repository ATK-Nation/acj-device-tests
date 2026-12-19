// Films our AI Mode button drawn by iOS in Apple's own Liquid Glass, with a rainbow behind it:
// at rest, held, and dragged. Started with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=ai-button
// The button is in ai-button/AiButton.swift, the presses in AiButtonTest.swift. What it showed:
// docs/corners.md "The AI Mode button". Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = (s) => (console.log(s), notes.push(`- ${s}`));
const write = (head) => writeFileSync(`${OUT}/summary.md`, `# AI Mode in Apple's glass\n\n${head}\n\n${notes.join("\n")}\n`);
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
const DIR = `${OUT}/ai-button-build`;
mkdirSync(DIR, { recursive: true });
for (const f of ["project.yml", "AiButton.swift", "AiButtonTest.swift"]) copyFileSync(`scripts/mac-measure/ai-button/${f}`, `${DIR}/${f}`);
if (!run("xcodegen", ["--version"]).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "AiButtonLab.xcodeproj", "-scheme", "AiButtonTest", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/ai-button-lab"];
run("xcodebuild", ["build-for-testing", ...base], { must: "building the press test", ms: 900_000, cwd: DIR });
// Sharp pictures at rest first: the film is compressed.
run("xcrun", ["simctl", "install", phone.udid, "/tmp/ai-button-lab/Build/Products/Debug-iphonesimulator/AiButtonLab.app"], { must: "installing the app" });
for (const look of ["dark", "light"])
  for (const kind of ["clear", "regular"]) {
    run("xcrun", ["simctl", "launch", "--terminate-running-process", phone.udid, "com.example.aibuttonlab", "-kind", kind, "-look", look], { must: "opening the app" });
    await new Promise((r) => setTimeout(r, 5000));
    run("xcrun", ["simctl", "io", phone.udid, "screenshot", `${OUT}/rest-${look}-${kind}.png`]);
  }

const film = `${OUT}/ai-button.mp4`;
const camera = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec=h264", "--force", film], { stdio: "ignore" });
const done = new Promise((r) => camera.on("exit", r));
await new Promise((r) => setTimeout(r, 4000));
const r = run("xcodebuild", ["test-without-building", ...base], { ms: 900_000, cwd: DIR });
camera.kill("SIGINT");
await done;
for (const m of r.all.matchAll(/^.*(?:error: .*|Test Case .*(?:passed|failed).*|PRESS .*)$/gm)) note(m[0].trim().slice(0, 220));
if (!existsSync(film)) fail("no film was made");
if (!/PRESS all done/.test(r.all)) fail("the presses did not all run");
write("ai-button.mp4 is the film; rest-<look>-<kind>.png are sharp pictures. The PRESS lines say when each press began.");
