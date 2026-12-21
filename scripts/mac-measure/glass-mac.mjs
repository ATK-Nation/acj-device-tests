// Pictures of Apple's own coloured glass buttons on a real Mac (glass-mac.swift), light and dark. Started with
//   pnpm device-tests:run measure -f image=xcode-27 -f part=glass-mac
// Exit 0: pictured. Exit 2: COULD NOT CHECK, with the cause.
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("mac-measure-output");
mkdirSync(OUT, { recursive: true });
const write = (s) => writeFileSync(`${OUT}/summary.md`, `# Apple's coloured glass buttons on a Mac\n\n${s}\n`);
const fail = (cause) => {
  console.error(`COULD NOT CHECK: ${cause}`);
  write(`COULD NOT CHECK: ${cause}`);
  process.exit(2);
};
if (process.platform !== "darwin") fail(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, args, ms = 60_000) => execFileSync(cmd, args, { encoding: "utf8", timeout: ms, stdio: ["ignore", "pipe", "pipe"] }).trim();
const step = (what, fn) => {
  try {
    return fn();
  } catch (e) {
    return fail(`${what}: ${String(e.stderr || e.message).trim().slice(0, 1500)}`);
  }
};
const notes = [`macOS ${run("sw_vers", ["-productVersion"])}`];
step("the build", () => run("swiftc", ["-swift-version", "5", "-O", "-target", "arm64-apple-macos26.0", "-o", "/tmp/glass-mac", "scripts/mac-measure/glass-mac.swift"], 600_000));
for (const look of ["light", "dark"])
  for (const kind of ["regular", "clear", "prominent"])
    for (const page of ["swatch", "sheet"]) {
      const scene = `${page}-${kind}`;
      const said = step(`${scene} ${look}`, () => run("/tmp/glass-mac", [OUT, look, scene]));
      const kb = step("the picture", () => Math.round(statSync(`${OUT}/${scene}-${look}.png`).size / 1024));
      notes.push(`${scene} ${look}: ${said}, ${kb} KB`);
    }
console.log(notes.join("\n"));
write(notes.map((n) => `- ${n}`).join("\n"));
