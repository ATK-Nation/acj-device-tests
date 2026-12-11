// Runs icon-text.swift on GitHub's Mac (mac-measure.yml, part=icon-text) and writes
// how tall Apple draws icons against the capital letters of the text beside them,
// for every text size and the 3 scales. Numbers only. Andy, 2026-12-11.
//   node scripts/device-tests/publish.mjs --run measure -f image=xcode-27 -f part=icon-text
// Exit 0: measured. Exit 2: COULD NOT CHECK, with the cause.
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# Icons next to text\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);

// Icons that sit beside words on our site and in Apple's apps.
const NAMES = ["bookmark", "square.and.arrow.up", "arrowshape.turn.up.right", "message", "bubble.left", "magnifyingglass", "plus",
  "calendar", "tray", "gearshape", "trash", "heart", "folder", "doc", "person", "bell", "envelope", "house", "star", "link", "pencil"];
try {
  await run("swiftc", ["-swift-version", "5", "-O", "-module-name", "IconText", "-o", `${OUT}/IconText`, "scripts/mac-measure/icon-text.swift"], { timeout: 600_000 });
} catch (e) {
  fail(`the measuring tool did not build: ${String(e.stderr || e.message).slice(0, 400)}`);
}
let rows;
try {
  rows = JSON.parse((await run(`${OUT}/IconText`, NAMES, { timeout: 600_000, maxBuffer: 64 << 20 })).stdout);
} catch (e) {
  fail(`the measuring tool did not run: ${String(e.stderr || e.message).slice(0, 400)}`);
}
const { stdout: os } = await run("sw_vers", ["-productVersion"]).catch(() => ({ stdout: "?" }));
writeFileSync(`${OUT}/icon-text.json`, JSON.stringify({ macos: os.trim(), rows }, null, 1));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const lines = rows.map((r) => {
  const cell = (sc) => { const l = r.symbols[sc] || []; return `${med(l.map((s) => Math.max(s.w, s.h) / r.capHeight)).toFixed(2)} / ${med(l.map((s) => s.h / r.capHeight)).toFixed(2)}`; };
  return `| ${r.font} ${r.weight} | ${r.capHeight.toFixed(2)} (${r.capInk.toFixed(2)}) | ${cell("small")} | ${cell("medium")} | ${cell("large")} |`;
});
const report = `# Icons next to text, macOS ${os.trim()}\n\nMedian over ${NAMES.length} symbols drawn at the text's point size. Each cell: longer side / height, as a multiple of the capital-letter height.\n\n| text | capitals pt (drawn) | small | medium | large |\n|---|---|---|---|---|\n${lines.join("\n")}\n`;
writeFileSync(`${OUT}/summary.md`, report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
console.log(report);
