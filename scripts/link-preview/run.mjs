// APPLE LINK PREVIEWS ON A REAL MAC (Andy, 2026-11-29: "do it so that it can run on
// Mac by itself"). Shows what Apple shows when one of our links is pasted.
//
// It asks Apple's own preview system (LinkPresentation: what iMessage, Notes, Mail,
// Reminders and Freeform all use to build a link card) for each link: preview.swift
// draws the card exactly as Apple does and saves it, with the title and the picture
// Apple got from our page.
//
// THE APPS THEMSELVES WERE EACH TRIED ONCE (Andy: "skips it if it doesn't just work,
// you know, on the first try") on 2026-11-29 and are skipped, with the reason, in
// every report (APPS_TRIED below): no account, iCloud boxes only a person can close,
// and a link pasted into Notes stays plain text. FREEFORM made the card, only its
// picture had not loaded yet (Andy, 2026-11-29: "Freeform works for it, but then
// everything just hasn't loaded yet"), so Freeform runs: once, with a long wait.
//
// Runs on GitHub's free Mac in the public repo (docs/team-memory/link-preview-test.md):
//   node scripts/device-tests/publish.mjs --run previews [-f urls=<a>,<b>]
// Pictures land in link-preview-output/, the results on the run's summary page.
// Exit 2 = COULD NOT CHECK (Apple's preview system drew no card), with the cause.
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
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

// ── 2. The apps: each tried once on 2026-11-29, none can work here ─────────────
const APPS_TRIED = [
  ["Messages", "needs a signed-in Apple account, and GitHub's Mac has none"],
  ["Mail", "needs an email account first, and GitHub's Mac has none"],
  ["Reminders", "its first-launch iCloud box stays open until a person closes it"],
  ["Notes", "a pasted link stays plain text there, no card (run 46257346764)"],
];
say("\n## Apple apps (each tried once on 2026-11-29; they use the system above)\n");
for (const [app, why] of APPS_TRIED) say(`- SKIPPED ${app}: ${why}`);

// Freeform: one try. All the links on one new board, then a long wait so the cards can
// fetch their pictures (12 seconds was not enough, run 46257346764), then a screenshot.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const osa = (script) => run("osascript", ["-e", script], { timeout: 30_000 });
const keys = (k) => osa(`tell application "System Events" to keystroke "${k}" using {command down}`);
const shot = join(OUT, "app-freeform.png");
try {
  await run("bash", ["-c", `printf %s "$1" | pbcopy`, "_", LINKS.join("\n")]);
  await run("open", ["-a", "Freeform"], { timeout: 30_000 });
  await sleep(6000);
  await osa('tell application "Freeform" to activate');
  await sleep(1500);
  // A first-launch box: Escape is its "Not now".
  await osa('tell application "System Events" to key code 53').catch(() => {});
  await sleep(1500);
  await keys("n");
  await sleep(2500);
  await keys("v");
  await sleep(45000);
  await run("screencapture", ["-x", shot], { timeout: 20_000 });
  say(`- PASTED Freeform: ${LINKS.length} link(s) on one board, 45 seconds to load; the screenshot is the result: ${shot}`);
} catch (e) {
  say(`- SKIPPED Freeform: ${String(e.stderr || e.message).split("\n")[0].slice(0, 200)}`);
}

finish(0);

function finish(code) {
  const report = lines.join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exit(code);
}
