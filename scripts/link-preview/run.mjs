// APPLE LINK PREVIEWS ON A REAL MAC (Andy, 2026-11-29: "do it so that it can run on
// Mac by itself"). Shows what Apple's apps show when one of our links is pasted:
//
//   1. Apple's own preview system (LinkPresentation, the one iMessage uses):
//      preview.swift draws each link's card and saves it, with the picture Apple got.
//   2. Then each Apple app ONCE, in order: Notes, Freeform, Reminders. All the
//      links are pasted into ONE new note / board / item, one
//      screenshot is taken, and the run moves on. An app that does not work on the
//      first try is SKIPPED with its reason, never tried again (Andy: "skips it if
//      it doesn't just work, you know, on the first try").
//      Mail and Messages were tried once on 2026-11-29 (run 46256098926) and cannot
//      work there: both stop at "add an account" first, and GitHub's Mac has none.
//      They are listed as skipped, not run.
//
// Runs on GitHub's free Mac in the public repo (docs/team-memory/link-preview-test.md):
//   node scripts/device-tests/publish.mjs --run previews [-f urls=<a>,<b>]
// Pictures land in link-preview-output/, the results on the run's summary page.
// Exit 2 = COULD NOT CHECK (Apple's preview system itself did not run), with the cause.
import { execFile } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = "link-preview-output";
mkdirSync(OUT, { recursive: true });
const HERE = "scripts/link-preview";

const DEFAULT_URLS = ["https://aicodejobs.com/", "https://aicodejobs.com/b/natasha-soleil"];
// The links come as the first argument (the workflow passes its `urls` input there).
const urls = (process.argv[2] || "").split(",").map((s) => s.trim()).filter(Boolean);
const LINKS = urls.length ? urls : DEFAULT_URLS;
for (const u of LINKS) {
  if (!/^https:\/\/(www\.)?aicodejobs\.com(\/|$)/.test(u)) {
    console.error(`COULD NOT CHECK: only aicodejobs.com links are allowed, not ${u}`);
    process.exit(2);
  }
}

const lines = [];
const say = (s) => { console.log(s); lines.push(s); };
const slug = (u) => (new URL(u).pathname.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home");

// ── 1. Apple's own preview system ─────────────────────────────────────────────
say("## Apple link previews (LinkPresentation, what iMessage uses)\n");
try {
  await run("swiftc", ["-O", "-o", join(OUT, "preview"), join(HERE, "preview.swift")], { timeout: 240_000 });
} catch (e) {
  say(`COULD NOT CHECK: the preview program did not build: ${String(e.stderr || e.message).slice(0, 400)}`);
  finish(2);
}
let cards = 0;
for (const u of LINKS) {
  const base = join(OUT, `apple-card-${slug(u)}`);
  let info;
  try {
    const { stdout } = await run(join(OUT, "preview"), [u, base], { timeout: 90_000 });
    info = JSON.parse(stdout.trim().split("\n").pop());
  } catch (e) {
    const text = String(e.stdout || "").trim().split("\n").pop();
    try { info = JSON.parse(text); } catch { info = { error: String(e.stderr || e.message).slice(0, 300) }; }
  }
  if (info.error) {
    say(`- SKIPPED ${u}: ${info.error}`);
    continue;
  }
  cards += info.card ? 1 : 0;
  say(`- ${info.card ? "DONE" : "NO CARD"} ${u}: title "${info.title}", picture ${info.hasImage ? `yes (${info.imageSize ?? "size unknown"})` : "NO"}, icon ${info.hasIcon ? "yes" : "no"}. Card: ${base}.png${info.imageSaved ? `, picture: ${base}-image.png` : ""}`);
}
if (cards === 0) {
  say("\nCOULD NOT CHECK: Apple's preview system drew no card for any link.");
  finish(2);
}

// ── 2. Each Apple app, once ───────────────────────────────────────────────────
say("\n## Pasted into Apple apps (one try each)\n");
const osa = (script) => run("osascript", ["-e", script], { timeout: 30_000 });
const clip = LINKS.join("\n");
await run("bash", ["-c", `printf %s "$1" | pbcopy`, "_", clip]);

const keys = (k, mods = "command down") => osa(`tell application "System Events" to keystroke "${k}" using {${mods}}`);
const APPS = [
  // [name, what to do once it is open]
  ["Notes", async () => { await keys("n"); await sleep(1500); await keys("v"); }],
  ["Freeform", async () => { await keys("n"); await sleep(2500); await keys("v"); }],
  ["Reminders", async () => { await keys("n"); await sleep(1500); await keys("v"); }],
];
const NEVER = [
  ["Mail", "needs an email account first, and GitHub's Mac has none (tried once, 2026-11-29)"],
  ["Messages", "needs a signed-in Apple account, and GitHub's Mac has none (tried once, 2026-11-29)"],
];
// Did the paste land? Ask the app itself where it can say (Notes and Reminders have
// a scripting dictionary); a box over the app means it did not. Freeform cannot be
// asked: its screenshot is the result. (Counting "sheets" guessed wrong both ways on
// 2026-11-29, run 46256454173: it passed a Welcome screen and failed a real card.)
const LANDED = {
  Notes: `tell application "Notes" to count (notes whose body contains "aicodejobs.com")`,
  Reminders: `tell application "Reminders" to count (reminders whose name contains "aicodejobs.com" or body contains "aicodejobs.com")`,
};
const landed = async (app) => {
  if (!LANDED[app]) return null;
  try {
    const { stdout } = await osa(LANDED[app]);
    return Number(stdout.trim()) > 0;
  } catch {
    return false;
  }
};
for (const [app, act] of APPS) {
  const shot = join(OUT, `app-${app.toLowerCase()}.png`);
  try {
    await run("open", ["-a", app], { timeout: 30_000 });
    await sleep(6000);
    await osa(`tell application "${app}" to activate`);
    await sleep(1500);
    // A brand-new Mac shows each app's first-launch screens once: "Welcome to ..." with
    // Continue (Return), then an iCloud box whose Escape is "Not now". One of each.
    await osa('tell application "System Events" to key code 36').catch(() => {});
    await sleep(2500);
    await osa('tell application "System Events" to key code 53').catch(() => {});
    await sleep(1500);
    await act();
    // Time for the app to fetch the links and draw its cards.
    await sleep(12000);
    await run("screencapture", ["-x", shot], { timeout: 20_000 });
    const ok = await landed(app);
    if (ok === false) say(`- SKIPPED ${app}: the link did not land in it on the first try (what the screen showed: ${shot})`);
    else say(`- DONE ${app}: pasted ${LINKS.length} link(s)${ok === null ? " (it cannot be asked, so the screenshot is the result)" : ""}; look at ${shot}`);
  } catch (e) {
    if (!existsSync(shot)) await run("screencapture", ["-x", shot], { timeout: 20_000 }).catch(() => {});
    say(`- SKIPPED ${app}: ${String(e.stderr || e.message).split("\n")[0].slice(0, 200)}${existsSync(shot) ? ` (what the screen showed: ${shot})` : ""}`);
  }
  await osa(`tell application "${app}" to quit saving no`).catch(() => {});
  await sleep(1000);
}

for (const [app, why] of NEVER) say(`- SKIPPED ${app}: ${why}`);

finish(0);

function finish(code) {
  const report = lines.join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exit(code);
}
