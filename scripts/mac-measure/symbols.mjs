// Measures Apple's SF Symbols on GitHub's Mac (mac-measure.yml, part=symbols): where
// each symbol's outline and ink weight sit in its own image, so we can copy how Apple
// centres lopsided icons. Numbers only; no symbol image is saved. Andy, 2026-12-11.
//   node scripts/device-tests/publish.mjs --run measure -f part=symbols
// Exit 0: measured. Exit 2: COULD NOT CHECK, with the cause.
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  writeFileSync(`${OUT}/summary.md`, `# SF Symbols\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);

// The roles we compare across design systems, plus pointing and common icons.
const NAMES = [
  "square.and.arrow.up", "arrow.counterclockwise", "arrow.clockwise", "clock.arrow.circlepath", "arrow.uturn.backward",
  "play", "play.fill", "magnifyingglass", "bell", "speaker.slash", "speaker.wave.2", "person.badge.plus", "person.crop.circle.badge.plus",
  "video", "phone", "phone.down", "message", "bubble.left", "star", "heart", "bookmark", "xmark", "ellipsis",
  "chevron.right", "chevron.left", "arrow.right", "paperplane", "square.and.arrow.down", "trash", "gearshape", "house", "plus",
  "mic", "mic.slash", "hand.raised", "eye", "person", "person.2", "calendar", "pencil", "link", "envelope",
];

try {
  await run("swiftc", ["-swift-version", "5", "-O", "-module-name", "SFMeasure", "-o", `${OUT}/SFMeasure`, "scripts/mac-measure/symbols.swift"], { timeout: 600_000 });
} catch (e) {
  fail(`the measuring tool did not build: ${String(e.stderr || e.message).slice(0, 400)}`);
}
// `symbols.mjs shape`: the outline of the lock symbols as row runs (Andy, 2026-12-20).
if (process.argv[2] === "shape") {
  const LOCKS = ["lock.fill", "lock.open.fill", "lock", "lock.open"];
  const out = {};
  for (const weight of ["regular", "semibold"]) {
    try {
      const { stdout } = await run(`${OUT}/SFMeasure`, ["spans", weight, "200", ...LOCKS], { timeout: 300_000, maxBuffer: 64 << 20 });
      out[weight] = JSON.parse(stdout);
    } catch (e) {
      fail(`the lock outline could not be measured at ${weight}: ${String(e.stderr || e.message).slice(0, 300)}`);
    }
  }
  writeFileSync(`${OUT}/lock-shape.json`, JSON.stringify(out));
  writeFileSync(`${OUT}/summary.md`, `# SF Symbols lock outline\n\nMeasured ${LOCKS.join(", ")} at 200 pt, regular and semibold.\n`);
  console.log("measured the lock outline");
  process.exit(0);
}
const sizes = {};
for (const pt of [100, 17]) {
  try {
    const { stdout } = await run(`${OUT}/SFMeasure`, [String(pt), ...NAMES], { timeout: 300_000, maxBuffer: 16 << 20 });
    sizes[pt] = JSON.parse(stdout);
  } catch (e) {
    fail(`the measuring tool did not run at ${pt}pt: ${String(e.stderr || e.message).slice(0, 400)}`);
  }
}
const { stdout: os } = await run("sw_vers", ["-productVersion"]).catch(() => ({ stdout: "?" }));
writeFileSync(`${OUT}/symbols.json`, JSON.stringify({ macos: os.trim(), ...sizes }, null, 1));
const rows = sizes[100].symbols.filter((s) => !s.missing);
const lines = rows.map((s) => `| ${s.name} | ${s.box.join(", ")} | ${s.weight.join(", ")} | ${s.alignCentre.join(", ")} | ${s.linePerPoint} |`);
writeFileSync(
  `${OUT}/summary.md`,
  `# SF Symbols, macOS ${os.trim()}\n\n${rows.length} of ${NAMES.length} measured at 100pt (% of the image's larger side, +right/+down).\n\n| symbol | outline | weight | alignment rect | line per pt |\n|---|---|---|---|---|\n${lines.join("\n")}\n`,
);
console.log(`measured ${rows.length} of ${NAMES.length}`);
