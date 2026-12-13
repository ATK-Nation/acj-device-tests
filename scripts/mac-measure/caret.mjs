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
// Then the caret's size (caret-size.swift): how tall and how thick, in a Mac
// text box and in Safari's engine at our code box's text size (Andy, 2026-12-12).
let size = "";
try {
  execFileSync("swiftc", ["-swift-version", "5", "-O", "-o", `${OUT}/CaretSize`, "scripts/mac-measure/caret-size.swift"], { stdio: "inherit", timeout: 600_000 });
  execFileSync(`${OUT}/CaretSize`, [OUT], { stdio: "inherit", timeout: 180_000 });
  const s = JSON.parse(readFileSync(`${OUT}/caret-size.json`, "utf8"));
  const k = s.screenScale || 1;
  const pt = (n) => (typeof n === "number" ? `${n} px = ${Math.round((n / k) * 100) / 100} pt` : "?");
  size = [
    "", `## Caret size (screen scale ${k})`, "",
    "| Case | Thick | Tall | With soft edge (w x h px) | Colour | Text box detail |", "|---|---|---|---|---|---|",
    ...s.cases.map((c) => c.error
      ? `| ${c.case} | COULD NOT CHECK: ${c.error} | | | | |`
      : `| ${c.case} | ${pt(c.widthPx)} | ${pt(c.heightPx)} | ${c.widthWithEdgePx} x ${c.heightWithEdgePx} | ${c.color} | ${c.capHeightPt != null ? `cap height ${c.capHeightPt} pt, ascender ${c.ascenderPt}, descender ${c.descenderPt}` : c.input ?? ""}${c.systemCaretViewPt ? `; system caret view ${c.systemCaretViewPt.w} x ${c.systemCaretViewPt.h} pt` : ""} |`),
    "", "```json", JSON.stringify(s, null, 2), "```", "",
  ].join("\n");
} catch (e) {
  size = `\n## Caret size\n\nCOULD NOT CHECK: ${e.message}\n`;
}
const md = ["# Mac caret", "", "| State | Different pictures (of 12) | Result |", "|---|---|---|", ...rows, "", "```json", JSON.stringify(info, null, 2), "```", size].join("\n");
writeFileSync(`${OUT}/summary.md`, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
console.log(md);
