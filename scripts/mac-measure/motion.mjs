// Films how Apple's own apps move small controls (hover, press, switch, menu, sheet) on
// GitHub's Mac, with the time of every frame. Started with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=motion
// Only some scenes: node motion.mjs ring,lab (part=ring): the ring round a search box, and
// presses on glass buttons from 24 to 44 tall.
// The numbers are read from the saved frames on our PC afterwards:
//   python scripts/mac-measure/motion-from-pictures.py <the saved mac-measure-output folder>
// Read docs/mac-motion.md. Exit 0: filmed. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Mac motion\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
try {
  execFileSync("swiftc", ["-swift-version", "5", "-O", "-o", `${OUT}/Motion`, "scripts/mac-measure/motion.swift"], { stdio: "inherit", timeout: 600_000 });
} catch (e) {
  fail(`the Swift app did not build: ${e.message}`);
}
try {
  execFileSync(`${OUT}/Motion`, [OUT, ...process.argv.slice(2)], { stdio: "inherit", timeout: 1_200_000 });
} catch (e) {
  fail(`the Swift app did not finish: ${e.message}`);
}
if (!existsSync(`${OUT}/motion.json`)) fail("the app wrote no motion.json");
const info = JSON.parse(readFileSync(`${OUT}/motion.json`, "utf8"));
const md = ["# Mac motion", "", ...info.notes.map((n) => `- ${n}`), ""].join("\n");
writeFileSync(`${OUT}/summary.md`, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
if (!info.clips.some((c) => c.frames.length > 1)) fail("no clip holds more than 1 frame (see motion.json)");
