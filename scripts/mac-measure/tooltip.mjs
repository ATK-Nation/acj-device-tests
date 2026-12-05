// Measures the Mac's own tooltip (help tag) on GitHub's Mac: size, show delay, font,
// and pictures in light and dark. Started with
//   pnpm device-tests:run measure -f part=tooltip
// Exit 0: measured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Mac tooltip\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
try {
  execFileSync("swiftc", ["-swift-version", "5", "-O", "-o", `${OUT}/Tooltip`, "scripts/mac-measure/tooltip.swift"], { stdio: "inherit", timeout: 600_000 });
} catch (e) {
  fail(`the Swift app did not build: ${e.message}`);
}
try {
  execFileSync(`${OUT}/Tooltip`, [OUT], { stdio: "inherit", timeout: 120_000 });
} catch (e) {
  fail(`the Swift app did not finish: ${e.message}`);
}
if (!existsSync(`${OUT}/tooltip.json`)) fail("the app wrote no tooltip.json");
const info = JSON.parse(readFileSync(`${OUT}/tooltip.json`, "utf8"));
const md = ["# Mac tooltip", "", "```json", JSON.stringify(info, null, 2), "```", ""].join("\n");
writeFileSync(`${OUT}/summary.md`, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
console.log(md);
if (!info.results?.some((r) => r.bounds)) fail("no tooltip appeared (see tooltip.json)");
