// What does iPhone Safari's keyboard, or its own bar, cover on our pages?
// Read docs/team-memory/iphone-sim-test.md. Started with
//   pnpm device-tests:run keyboard   (optional) -f only=filters  -f image=xcode-27
//
// run.mjs drives Safari with Apple's driver, which never focuses a text box, so the
// keyboard never opens there. This one taps the glass (keyboard/Finger.swift), so the
// keyboard is the real one. The checks are in keyboard/checks.mjs.
//
// The pages come THROUGH this Mac: a small server here fetches each one from
// aicodejobs.com, adds a script that answers questions about the page, and passes it to
// the iPhone. Nothing is ever saved: every request that is not a plain read stops here.
// It never carries our own code: this runs in a PUBLIC repo (Andy, 2026-11-15). So a fix is
// proved on this PC first (pnpm check:keyboard) and here once it is live.
//
// Exit 0: nothing is covered. Exit 1: something is. Exit 2: COULD NOT CHECK, with the cause.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";

const OUT = resolve("iphone-keyboard-output");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const opt = (name, or = "") => (args.includes(name) && args[args.indexOf(name) + 1]) || or;
const SITE = opt("--base", "https://aicodejobs.com").replace(/\/$/, "");
const phoneKey = opt("--phone", "iphone");
const only = opt("--only").split(",").map((s) => s.trim()).filter(Boolean);

const lines = [];
const say = (s) => (console.log(s), lines.push(s));
const summary = () => {
  writeFileSync(`${OUT}/summary.md`, lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + lines.join("\n") + "\n```\n");
};
let fingerLog = "";
const stop = (cause) => {
  if (fingerLog) writeFileSync(`${OUT}/finger.log`, fingerLog.slice(-200_000));
  say(`COULD NOT CHECK: ${cause}`);
  summary();
  process.exit(2);
};
if (process.platform !== "darwin") stop(`this needs a Mac, and this is ${process.platform}`);
const run = (cmd, a, { must, ms = 300_000, cwd } = {}) => {
  const r = spawnSync(cmd, a, { encoding: "utf8", timeout: ms, maxBuffer: 256 << 20, cwd });
  if (r.status !== 0 && must) stop(`${must}: ${String(r.stderr || r.stdout || r.error?.message).trim().slice(-1500)}`);
  return { ok: r.status === 0, text: r.stdout ?? "", all: `${r.stdout ?? ""}\n${r.stderr ?? ""}` };
};

// ── the iPhone
// Small = the "e" model, never the SE: macos-15 has both, and an SE is another screen (2026-12-22).
const KINDS = { small: /^iPhone \d+e\b/, iphone: /^iPhone \d+$/, promax: /^iPhone \d+ Pro Max$/ };
if (!KINDS[phoneKey]) stop(`unknown phone ${phoneKey}. Use: ${Object.keys(KINDS).join(", ")}`);
const list = JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "-j"], { must: "the simulator list" }).text).devices;
const found = Object.entries(list)
  .map(([os, d]) => ({ v: (/iOS-(\d+)-(\d+)/.exec(os) ?? []).slice(1).map(Number), d: d.filter((x) => KINDS[phoneKey].test(x.name)) }))
  .filter((r) => r.v[0] >= 26 && r.d.length)
  .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1]);
if (!found.length) stop(`no ${phoneKey} iPhone with iOS 26 or later here. Found: ${Object.values(list).flat().map((d) => d.name).join(", ")}`);
const phone = found[0].d.sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }))[0];
const name = `${phone.name}, iOS ${found[0].v.join(".")}`;
say(`${name}, pages from ${SITE}`);

// The simulator types with the Mac's own keyboard unless told not to, and then the
// iPhone's keyboard never shows. Off, before it starts.
run("defaults", ["write", "com.apple.iphonesimulator", "ConnectHardwareKeyboard", "-bool", "false"]);
const simctl = (...a) => run("xcrun", ["simctl", ...a]);
const boot = () => {
  if (phone.state !== "Booted") simctl("boot", phone.udid);
  run("xcrun", ["simctl", "bootstatus", phone.udid, "-b"], { must: "starting the iPhone", ms: 600_000 });
};

// ── the pages, through this Mac
const jobs = []; // questions waiting for the page
const waiting = new Map();
let page = null; // the page now on screen (its own random number)
let pageUrl = "";
let poll = null;
const cache = new Map();
const AGENT = `<script>(()=>{const me=Math.random().toString(36).slice(2);const go=async()=>{for(;;){try{const r=await fetch("/__ask?me="+me+"&at="+encodeURIComponent(location.pathname),{cache:"no-store"});const q=await r.json();if(q.n===undefined)continue;let v,e;try{v=await(0,eval)("("+q.js+")")}catch(x){e=String(x)}await fetch("/__answer",{method:"POST",body:JSON.stringify({n:q.n,v,e})})}catch(x){await new Promise(r=>setTimeout(r,300))}}};window.addEventListener("load",()=>setTimeout(go,50))})()</script>`;
const HEAD = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`;
const { TEST_PAGES, SEEN_TOP, runChecks } = await import("./keyboard/checks.mjs");
const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/__ask") {
      const me = url.searchParams.get("me");
      if (me !== page) { page = me; pageUrl = url.searchParams.get("at"); }
      if (poll) send(poll, 200, "{}");
      const job = jobs.shift();
      if (job) { poll = null; return send(res, 200, JSON.stringify(job)); }
      poll = res;
      res.on("close", () => { if (poll === res) poll = null; });
      return setTimeout(() => { if (poll === res) { poll = null; send(res, 200, "{}"); } }, 15_000);
    }
    if (url.pathname === "/__answer") {
      let body = "";
      for await (const c of req) body += c;
      const a = JSON.parse(body);
      waiting.get(a.n)?.(a);
      return send(res, 200, "{}");
    }
    if (TEST_PAGES[url.pathname]) return send(res, 200, HEAD + (url.pathname === "/__card" ? "" : AGENT) + TEST_PAGES[url.pathname], "text/html; charset=utf-8");
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 204, "");
    const key = req.url + "|" + (req.headers.rsc ?? "") + "|" + (req.headers["next-router-state-tree"] ?? "");
    let got = cache.get(key);
    if (!got) {
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) if (!/^(host|connection|accept-encoding|cookie|origin|referer|if-|sec-)/.test(k)) headers[k] = v;
      const r = await fetch(SITE + req.url, { headers, redirect: "manual", signal: AbortSignal.timeout(40_000) });
      const type = r.headers.get("content-type") ?? "application/octet-stream";
      let body = Buffer.from(await r.arrayBuffer());
      if (type.startsWith("text/html")) body = Buffer.from(body.toString("utf8").replace(/<head([^>]*)>/, (m) => m + AGENT));
      const out = { "content-type": type };
      for (const h of ["location", "vary", "x-nextjs-redirect"]) if (r.headers.get(h)) out[h] = r.headers.get(h).replace(SITE, "");
      if (url.pathname.startsWith("/_next/static")) out["cache-control"] = "public, max-age=3600";
      got = { code: r.status, out, body };
      if (r.ok && url.pathname.startsWith("/_next/")) cache.set(key, got);
    }
    res.writeHead(got.code, got.out);
    res.end(got.body);
  } catch (e) {
    if (!res.headersSent) send(res, 502, String(e));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const HERE = `http://127.0.0.1:${server.address().port}`;

// ── the finger
const DIR = `${OUT}/build`;
const ORDERS = "/tmp/keyboard-orders";
rmSync(ORDERS, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
mkdirSync(ORDERS, { recursive: true });
for (const f of ["project.yml", "Host.swift", "Finger.swift"]) copyFileSync(`scripts/iphone-sim/keyboard/${f}`, `${DIR}/${f}`);
for (const f of ["Fingers.h", "Fingers.m"]) copyFileSync(`scripts/mac-measure/ios-press/${f}`, `${DIR}/${f}`);
const booting = spawn("xcrun", ["simctl", "boot", phone.udid], { stdio: "ignore" });
await new Promise((r) => booting.on("exit", r));
phone.state = "Booted";
// Homebrew fails now and then on a fresh Mac (2026-12-22): once more before giving up.
if (!run("xcodegen", ["--version"]).ok && !run("brew", ["install", "xcodegen"], { ms: 600_000 }).ok) run("brew", ["install", "xcodegen"], { must: "installing xcodegen", ms: 600_000 });
run("xcodegen", ["generate"], { must: "making the Xcode project", cwd: DIR });
const base = ["-project", "KeyboardLab.xcodeproj", "-scheme", "Finger", "-destination", `id=${phone.udid}`, "-derivedDataPath", "/tmp/keyboard-lab"];
const built = run("xcodebuild", ["build-for-testing", ...base], { ms: 900_000, cwd: DIR });
if (!built.ok) stop(`building the finger: ${[...new Set(built.all.match(/^.*error:.*$/gm) ?? [built.all.slice(-1500)])].join("\n")}`);
boot();
simctl("ui", phone.udid, "appearance", "dark");
for (const [domain, key] of [["-g", "com.apple.TipKit.HideAllTips"], ["com.apple.mobilesafari", "com.apple.TipKit.HideAllTips"], ["com.apple.keyboard.preferences", "DidShowContinuousPathIntroduction"], ["com.apple.keyboard.preferences", "KeyboardContinuousPathEnabled"], ["com.apple.Preferences", "DidShowContinuousPathIntroduction"]])
  simctl("spawn", phone.udid, "defaults", "write", domain, key, "-bool", key.endsWith("Enabled") ? "NO" : "YES");

let fingerGone = null, finger;
const startFinger = () => {
  fingerGone = null;
  for (const f of ["order.json", "answer.json"]) rmSync(`${ORDERS}/${f}`, { force: true });
  const it = (finger = spawn("xcodebuild", ["test-without-building", ...base], { cwd: DIR, env: { ...process.env, TEST_RUNNER_ORDERS: ORDERS } }));
  it.stdout.on("data", (d) => (fingerLog += d));
  it.stderr.on("data", (d) => (fingerLog += d));
  it.on("exit", (c) => { if (it === finger) fingerGone = c ?? "stopped"; });
};
startFinger();
let orderNo = 0;
const answered = async (n, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const a = JSON.parse(readFileSync(`${ORDERS}/answer.json`, "utf8"));
      if (a.n === n) return a;
    } catch { /* not written yet */ }
    if (fingerGone !== null) throw new Error(`the finger stopped (${fingerGone}): ${fingerLog.slice(-1200)}`);
    await sleep(40);
  }
  throw new Error(`the finger did not answer in ${ms / 1000} s: ${fingerLog.slice(-600)}`);
};
/** A new finger, and a new Safari when it got stuck; the phone stays the way it was held. */
const again = async (newSafari) => {
  if (newSafari) { finger.kill(); simctl("terminate", phone.udid, "com.apple.mobilesafari"); page = null; await sleep(5000); }
  startFinger();
  await answered(0, 300_000);
  if (way === "sideways") await order({ do: "turn", way });
};
const order = async (o, ms = 90_000) => {
  // A slow Mac can make Xcode give up on one question and end the test: start it again.
  if (fingerGone !== null) { say(`  the finger had stopped (${fingerGone}), starting it again`); await again(false); }
  const n = ++orderNo;
  writeFileSync(`${ORDERS}/next.json`, JSON.stringify({ ...o, n }));
  renameSync(`${ORDERS}/next.json`, `${ORDERS}/order.json`);
  const a = await answered(n, ms);
  if (a.error) throw new Error(a.error);
  return a;
};
// On a slow Mac Safari can take over 40 s to open, and Xcode ends the test (2026-12-22): try 3 times.
for (let go = 1; ; go++) {
  try { await answered(0, 300_000); break; } catch (e) {
    if (go === 3) stop(e.message);
    say(`  Safari did not open (try ${go}), starting it again: ${e.message.match(/Failed to [^\n]*/)?.[0] ?? e.message.slice(0, 120)}`);
    finger.kill();
    await sleep(15_000);
    startFinger();
  }
}

// ── what a check can do
let askNo = 0;
const ask = (fn, ...a) => {
  const n = ++askNo;
  const js = typeof fn === "string" ? fn : `(${fn})(${a.map((x) => JSON.stringify(x)).join(",")})`;
  const job = { n, js };
  if (poll) { const p = poll; poll = null; send(p, 200, JSON.stringify(job)); } else jobs.push(job);
  return new Promise((ok, no) => {
    const t = setTimeout(() => { waiting.delete(n); const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); no(new Error("the page did not answer in 25 s")); }, 25_000);
    waiting.set(n, (r) => { clearTimeout(t); waiting.delete(n); if (r.e) no(new Error(r.e)); else ok(r.v); });
  });
};
let way = "upright";
let player = true;
const touch = (at, hold) => (player ? order({ do: "path", path: [...at, 0, ...at, hold] }) : order({ do: "touch", at, hold }));
const place = {}; // where the page's own 0,0 sits on the glass, each way
const tallAt = {}; // how tall the page was then
// Sideways Safari's bar is at the top: once it is small the page starts that much higher (64px on an iPhone 17),
// and a tap on Filters landed on the card below it (2026-12-22). Upright the bar is at the bottom.
const rose = async () => (way === "sideways" ? Math.max(0, (await ask("innerHeight")) - tallAt[way]) : 0);
let shots = 0;
const phoneTool = {
  name, ask, order, sleep, say,
  get way() { return way; },
  /** Why nothing here can be called clear, or "" (checks.mjs, row). */
  doubt: "",
  /** GitHub ends the job at 40 minutes, summary and all (workflows/iphone-keyboard.yml): stop asking before that. */
  late: () => process.uptime() > 32 * 60,
  /** Xcode waits for Safari to be "idle" before every order. Once it never is, each step after it waits 90 s too (2026-12-22). */
  async fresh() { say("  Safari is stuck, starting it again"); await again(true); },
  async open(path) {
    const before = page;
    let outside = false;
    jobs.length = 0;
    // The first page comes from outside; after that the page itself goes on, as a link does.
    if (before === null) await order({ do: "open", url: HERE + path });
    else await ask(`(document.activeElement?.blur(), setTimeout(() => location.assign(${JSON.stringify(path)}), 250), 1)`);
    for (let i = 0; page === before; i++) {
      // Now and then the page does not move on by itself: then from outside, as at the start.
      if (i === 80) { say(`  ${path} did not open from the page (${await this.shot("stuck")}), trying from outside`);
        outside = true;
        await order({ do: "open", url: HERE + path }).catch(async () => { await this.fresh(); await order({ do: "open", url: HERE + path }); }); }
      if (i > 400) throw new Error(`${path} did not open`);
      await sleep(100);
    }
    for (let i = 0; i < 30; i++) { if (i > 1 && !(await ask("!!document.querySelector('.animate-pulse')"))) break; await sleep(300); }
    await sleep(700);
    // Opened from outside while held sideways: that can add a 2nd tab, and Safari's row of tabs takes 46px of our page.
    if (outside && way === "sideways" && !only.includes("tabs") && tallAt[way] - (await ask("innerHeight")) > 20) this.stray();
    return pageUrl;
  },
  /** 3 tabs open, as people have: held sideways a big iPhone then draws a second row, and our page loses that much (Andy's own Pro Max, 2026-12-22). */
  async tabs() {
    const tall = await ask("innerHeight");
    for (let i = 1; i <= 2; i++) {
      // The tab left behind goes to a page that never asks, or it would answer for the one in front.
      await ask(`(setTimeout(() => location.assign("/__card"), 100), 1)`);
      await sleep(2000);
      // Safari's own + : a link from outside took over the tab that was there, and no row ever came.
      let how = "";
      for (const name of ["New Tab", "NewTabButton", "New tab", "plus", "Add"]) if (!how && (await order({ do: "press", name })).pressed) how = name;
      await sleep(1500);
      const pic = await this.shot(`tab-${i}`);
      say(`  tab ${i}: ${how ? `pressed "${how}"` : `no New Tab button: ${[...new Set((await order({ do: "tree" })).tree.match(/Button, .*/g) ?? [])].slice(0, 30).join(" | ").slice(0, 2500)}`} ${pic}`);
      const before = page;
      await order({ do: "open", url: `${HERE}/__blank` });
      for (let k = 0; page === before; k++) { if (k > 300) throw new Error("the new tab did not open"); await sleep(100); }
      await sleep(1500);
    }
    const now = await ask("innerHeight");
    // Never call it tested when the row did not come: that is an answer about one tab.
    this.doubt = tall - now > 20 ? "" : "the row of tabs never came, so this says nothing about several tabs";
    say(`  ${tall - now > 20 ? `the tabs row is there: it takes ${tall - now}px` : "NO tabs row on this phone"} (the page was ${tall}px tall, now ${now}) ${await this.shot("tabs")}`);
  },
  async turn(to) {
    if (to === way) return;
    // An iPhone 16e stayed upright once, and 5 "sideways" checks passed that proved nothing (2026-12-22): ask the page.
    for (let go = 1; ; go++) {
      await order({ do: "turn", way: to });
      await sleep(800 * go);
      if ((await ask("innerWidth > innerHeight")) === (to === "sideways")) break;
      say(`  the phone did not turn ${to} (try ${go})`);
      if (go === 4) throw new Error(`the phone did not turn ${to}`);
      await order({ do: "turn", way: to === "sideways" ? "upright" : "sideways" });
      await sleep(800);
    }
    way = to;
  },
  /** Finds the offset between the page and the glass, with a tap on a blank page. */
  async aim() {
    await this.open("/__blank");
    const at = way === "upright" ? [150, 400] : [400, 180];
    let t = null;
    for (let i = 0; i < 6 && !t; i++) {
      if (i === 2) player = !player; // the other way to touch
      await touch(at, 0.08);
      await sleep(700);
      t = await ask("window.touched || null");
      if (!t) say(`  tap ${i + 1} (${player ? "path player" : "Xcode's touch"}) did not reach the page: ${await this.shot(`aim-${i + 1}`)}`);
    }
    if (!t) say((await order({ do: "tree" })).tree.slice(0, 6000));
    if (!t) throw new Error("the finger's tap never reached the page");
    place[way] = [at[0] - t[0], at[1] - t[1]];
    tallAt[way] = await ask("innerHeight");
    say(`  ${way}: the page starts at ${place[way].map(Math.round)} on the glass`);
    // A stuck page opened from outside lands in a 2nd tab, and Safari adds its row of tabs: 110 from the top, not 64.
    // The 17e run said "clear" with 48px left, where 1 tab leaves 78 (2026-12-22).
    if (way === "sideways" && place[way][1] > 90 && !only.includes("tabs")) this.stray();
  },
  stray() {
    this.doubt = "NOT 1 TAB: Safari shows its row of tabs, so this says nothing about 1 tab. Run it again";
    say(`  ${this.doubt}`);
  },
  async tapAt(x, y, hold = 0.08) {
    // Boxes are counted from the top of what is seen (checks.mjs), so that is the glass too.
    const v = await ask(SEEN_TOP);
    const gx = x + place[way][0], gy = y - v + place[way][1] - (await rose());
    await touch([gx, gy], hold);
  },
  async swipe(x, from, to) {
    const up = await rose(); // the bar may have shrunk since the last one
    from -= up; to -= up;
    if (!player) { // where the path player's touch never lands (sideways, iOS 26.5), Xcode's own drag does
      await order({ do: "drag", from: [x + place[way][0], from + place[way][1]], to: [x + place[way][0], to + place[way][1]] });
      return sleep(900);
    }
    const p = [];
    for (let i = 0; i <= 12; i++) p.push(x + place[way][0], from + ((to - from) * i) / 12 + place[way][1], i * 0.02);
    await order({ do: "path", path: p });
    await sleep(900);
  },
  async shot(label) {
    const file = `${phoneKey}-${String(++shots).padStart(2, "0")}-${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}${way === "sideways" ? "-sideways" : ""}.png`;
    simctl("io", phone.udid, "screenshot", `${OUT}/${file}`);
    // iOS 26 hands a sideways screen over standing up, iOS 27 lying down already.
    if (way === "sideways" && (([w, h]) => h > w)([...run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", `${OUT}/${file}`]).text.matchAll(/pixel\w+: (\d+)/g)].map((m) => +m[1]))) run("sips", ["-r", "270", `${OUT}/${file}`]);
    return file;
  },
  async keyboard() { return order({ do: "keyboard" }); },
};

let result;
try { result = await runChecks(phoneTool, only); } catch (e) { stop(`${e.message}\n${e.stack}`); }
try { await order({ do: "quit" }, 5000); } catch { /* it is done anyway */ }
finger.kill();
writeFileSync(`${OUT}/finger.log`, fingerLog.slice(-200_000));
rmSync(DIR, { recursive: true, force: true });
writeFileSync(`${OUT}/report.json`, JSON.stringify(result, null, 2));
say(`\n${name}: ${result.length} checks, ${result.filter((r) => r.status === "covered").length} covered, ${result.filter((r) => r.status === "no room").length} with no room (Safari's doing), ${result.filter((r) => r.status === "could not check").length} could not be checked.`);
summary();
server.close();
process.exit(result.some((r) => r.status === "covered") ? 1 : result.some((r) => r.status === "could not check") ? 2 : 0);
