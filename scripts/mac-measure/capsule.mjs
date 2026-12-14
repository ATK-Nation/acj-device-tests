// Measures the exact curve of Apple's pill shapes on GitHub's Mac (mac-measure.yml,
// part=capsule), so our pills copy it. Andy, 2026-12-14: "we'll go with whatever Apple
// goes with ... measure it and copy it". Numbers only, no pictures.
//   node scripts/device-tests/publish.mjs --run measure -f image=xcode-27 -f part=capsule
// For each shape: Apple's path points, and its top edge drawn 10 times bigger. The
// summary says where the curve leaves the straight top and how far it is from a circle.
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
  writeFileSync(`${OUT}/summary.md`, `# Apple's pill curve\n\nCOULD NOT CHECK: ${cause}\n`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);

try {
  await run("swiftc", ["-swift-version", "5", "-O", "-module-name", "CapsuleMeasure", "-o", `${OUT}/CapsuleMeasure`, "scripts/mac-measure/capsule.swift"], { timeout: 600_000 });
} catch (e) {
  fail(`the measuring tool did not build: ${String(e.stderr || e.message).slice(0, 600)}`);
}
let data;
try {
  const { stdout } = await run(`${OUT}/CapsuleMeasure`, [], { timeout: 300_000, maxBuffer: 64 << 20 });
  data = JSON.parse(stdout);
} catch (e) {
  fail(`the measuring tool did not run: ${String(e.stderr || e.message).slice(0, 600)}`);
}
const { stdout: os } = await run("sw_vers", ["-productVersion"]).catch(() => ({ stdout: "?" }));
writeFileSync(`${OUT}/capsule.json`, JSON.stringify({ macos: os.trim(), ...data }));

// Where the edge first touches the top (within 0.02pt), and the biggest gap from a
// circle of radius h/2 over the round end.
const describe = (edge, h) => {
  const s = data.scale;
  const r = h / 2;
  let start = edge.findIndex((y) => y < 0.02);
  start = start < 0 ? null : start / s;
  let worst = 0;
  for (let i = 0; i < Math.min(edge.length, r * s); i++) {
    const x = (i + 0.5) / s;
    const circle = r - Math.sqrt(Math.max(0, r * r - (r - x) ** 2));
    worst = Math.max(worst, Math.abs(edge[i] - circle));
  }
  return `straight from ${start ?? "?"}pt; off a circle by up to ${worst.toFixed(2)}pt`;
};
const lines = [];
for (const sh of data.shapes ?? []) if (sh.edge) lines.push(`| ${sh.shape} | ${sh.w}x${sh.h} | ${describe(sh.edge, sh.h)} |`);
for (const b of data.buttons ?? []) lines.push(`| NSButton ${b.button}, size ${b.controlSize} | bezel ${b.bezelHeight} tall | ${describe(b.edge, b.bezelHeight)} |`);
writeFileSync(
  `${OUT}/summary.md`,
  `# Apple's pill curve, macOS ${os.trim()}\n\nA circle end touches the straight top at h/2. A smooth (continuous) end touches it later and sits off a circle.\n\n| shape | size | top edge |\n|---|---|---|\n${lines.join("\n")}\n\n${(data.notes ?? []).map((n) => `- ${n}`).join("\n")}\n`,
);
console.log(lines.join("\n"));
