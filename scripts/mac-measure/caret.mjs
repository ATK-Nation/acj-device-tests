// Pictures the Mac's own text box over time on GitHub's Mac: does the caret blink,
// and does selected text blink? Started with
//   pnpm device-tests:run measure -f part=caret
// It counts how many different pictures each state gave: more than 1 = it
// changes over time (a blink), 1 = it stays still.
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Mac caret\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
try {
  execFileSync("swiftc", ["-swift-version", "5", "-O", "-o", `${OUT}/Caret`, "scripts/mac-measure/caret.swift"], { stdio: "inherit", timeout: 600_000 });
} catch (e) {
  fail(`the Swift app did not build: ${e.message}`);
}
try {
  execFileSync(`${OUT}/Caret`, [OUT], { stdio: "inherit", timeout: 120_000 });
} catch (e) {
  fail(`the Swift app did not finish: ${e.message}`);
}
if (!existsSync(`${OUT}/caret.json`)) fail("the app wrote no caret.json");
const info = JSON.parse(readFileSync(`${OUT}/caret.json`, "utf8"));
const states = {};
for (const f of readdirSync(OUT).filter((n) => /^caret-.+-\d\d\.png$/.test(n))) {
  const key = f.replace(/-\d\d\.png$/, "");
  (states[key] ??= new Set()).add(createHash("sha1").update(readFileSync(`${OUT}/${f}`)).digest("hex"));
}
if (!Object.keys(states).length) fail("no pictures were taken");
const rows = Object.entries(states).map(([k, s]) => `| ${k} | ${s.size} | ${s.size > 1 ? "changes (blinks)" : "stays still"} |`);
const md = ["# Mac caret", "", "| State | Different pictures (of 12) | Result |", "|---|---|---|", ...rows, "", "```json", JSON.stringify(info, null, 2), "```", ""].join("\n");
writeFileSync(`${OUT}/summary.md`, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
console.log(md);
