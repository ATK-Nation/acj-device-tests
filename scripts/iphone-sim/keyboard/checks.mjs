// What keyboard.mjs checks, page by page. `p` is the iPhone (phoneTool in keyboard.mjs).
// Signed-out public pages only.
import { BOTTOMS } from "./bottoms.mjs";

/** One of each kind of public page. */
const PAGES = ["/", "/builders", "/jobs", "/jobs/in/remote", "/discover", "/discover-hire", "/explore", "/leaderboard", "/pricing", "/faq", "/about", "/badges", "/how-it-works", "/contact", "/login", "/signup", "/forgot-password", "/terms", "/copyright", "/hire/claude-code"];

const BOXES = (box, send, around = "") => `<body style="margin:0;font:16px system-ui"><button id="go" style="position:fixed;top:120px;left:20px;width:200px;height:60px" onclick="document.querySelector('input').focus()">Open</button><div id="box" style="${around}"><input aria-label="a box" style="font-size:16px;${box}"><button id="send" style="${send}">Send</button></div>`;
/** Pages served from the Mac itself: a blank one to aim with, and the self-test. */
export const TEST_PAGES = {
  // Stripe's card boxes are a page of theirs inside ours. What does OUR page hear when one is tapped?
  "/__frame": `<body style="margin:0;font:16px system-ui"><div style="position:fixed;left:0;right:0;bottom:0;height:300px;background:#cde"><input id="own" aria-label="our own box" style="position:absolute;top:16px;left:16px;font-size:16px;height:40px"><iframe id="card" style="position:absolute;top:120px;left:0;width:300px;height:80px;border:0"></iframe></div><script>window.heard=[];for(const n of ["focusin","focusout"])document.addEventListener(n,e=>heard.push(n+" "+e.target.tagName));for(const n of ["blur","focus"])window.addEventListener(n,()=>heard.push("window "+n));for(const n of ["resize","scroll"])visualViewport.addEventListener(n,()=>heard.push("view "+n+" "+Math.round(visualViewport.height)));card.src=location.href.replace("127.0.0.1","localhost").replace("__frame","__card")</script>`,
  "/__card": `<body style="margin:0"><input aria-label="card" style="font-size:16px;height:50px;width:280px">`,
  // Holding a message, the way the Messages page does it (-f only=hold): an iPhone sends no "contextmenu", so the page times the finger.
  "/__hold": `<body style="margin:0;height:3000px;font:17px system-ui"><style>.b{position:absolute;left:20px;width:250px;padding:12px;border-radius:16px;background:#cde;color:#000}#ours{-webkit-user-select:none;-webkit-touch-callout:none}</style><div class="b" id="plain" style="top:120px">A plain message, held with nothing done about it.</div><div class="b" id="ours" style="top:320px"><p id="words" style="margin:0 0 24px">A message that can be held.</p><a id="link" href="/__blank">A link inside it</a></div><script>window.ev=[];window.felt=[];for(const k of ["touchstart","touchmove","touchend","touchcancel"])addEventListener(k,()=>felt.at(-1)===k||felt.push(k),{passive:true,capture:true});const b=document.getElementById("ours");addEventListener("contextmenu",()=>ev.push("contextmenu"));addEventListener("click",e=>ev.push("click "+(e.target.id||e.target.tagName)));b.addEventListener("touchstart",e=>{const p=e.touches[0],x=p.clientX,y=p.clientY;let held=false;const t=setTimeout(()=>{held=true;ev.push("menu");const o=document.createElement("div");o.id="menu";o.style.cssText="position:fixed;inset:0;background:rgb(0 0 0/.5);color:#fff;padding:60px 20px";o.textContent="Reactions and menu";o.onclick=()=>{ev.push("closed");o.remove()};document.body.append(o)},450);const mv=e=>{if(held){e.cancelable&&e.preventDefault();return}const q=e.touches[0];if(Math.hypot(q.clientX-x,q.clientY-y)>10)stop()};const end=e=>{if(held&&e.cancelable)e.preventDefault();stop()};const stop=()=>{clearTimeout(t);removeEventListener("touchmove",mv);removeEventListener("touchend",end);removeEventListener("touchcancel",stop)};addEventListener("touchmove",mv,{passive:!!window.soft});addEventListener("touchend",end,{passive:!!window.soft});addEventListener("touchcancel",stop)});</script>`,
  "/__blank": `<body style="margin:0;height:100vh"><script>addEventListener("touchstart",e=>{window.touched=[e.touches[0].clientX,e.touches[0].clientY]})</script>`,
  // The check must call the first one covered and the other two clear. The third lifts its
  // own box the way a page can, to prove those numbers mean the same in real Safari.
  "/__covered": BOXES("position:fixed;left:0;top:200px", "position:fixed;left:0;bottom:0"),
  "/__clear": BOXES("position:fixed;left:0;top:200px", "position:fixed;left:0;top:240px"),
  "/__lifted": BOXES("position:absolute;left:0;top:8px", "position:absolute;left:0;bottom:8px", "position:fixed;left:0;right:0;bottom:0;height:500px;background:#cde") + `<div id="top" style="position:fixed;top:0;bottom:0;width:0"></div><script>const v=visualViewport,lift=()=>{const a=document.querySelector("#top").getBoundingClientRect(),end=a.top+v.offsetTop+v.height;box.style.bottom=Math.max(0,a.bottom-end)+"px";box.style.height=Math.min(500,v.height-16)+"px"};v.addEventListener("resize",lift);v.addEventListener("scroll",lift)</script>`,
};

// ── run inside the page ─────────────────────────────────────────────────────
/** Finds one thing: {css} or {text, in}. The last one drawn wins (a pop-up is last). */
const FIND = `(q) => {
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const root = q.in ? [...document.querySelectorAll(q.in)].filter(shown).at(-1) : document;
  if (!root) return null;
  const words = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.textContent || "").trim().replace(/\\s+/g, " ");
  let all = [...root.querySelectorAll(q.css || "button, a, [role=button], summary, [role=tab]")].filter(shown);
  if (q.text) all = all.filter((e) => q.exact === false ? words(e).startsWith(q.text) : words(e) === q.text);
  return all.at(q.at ?? (q.first ? 0 : -1)) ?? null;
}`;
/**
 * Where the screen starts, in the numbers getBoundingClientRect gives. Once Safari slides the
 * view, every box is counted from the top of what you see, and offsetTop is counted from the
 * page. A fixed box at the very top says how far that is.
 */
export const SEEN_TOP = `(() => { let p = window.__top; if (!p || !p.isConnected) { p = window.__top = document.createElement("i"); p.style.cssText = "position:fixed;top:0;left:0;width:0;height:0"; document.body.append(p); } return p.getBoundingClientRect().top + visualViewport.offsetTop; })()`;
const LOOK = `((q) => {
  const find = ${FIND};
  const e = q === "typing" ? (document.activeElement === document.body ? null : document.activeElement) : find(q);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  const v = visualViewport;
  const seenTop = ${SEEN_TOP};
  // What a card that scrolls inside lets you see of it: Feedback's own edge cut its Send while the numbers said "in view" (2026-12-22).
  const cut = [-1e6, 1e6];
  for (let c = e.parentElement; c && c !== document.body; c = c.parentElement) { const s = getComputedStyle(c); if (s.overflowY !== "visible") { const q = c.getBoundingClientRect(); cut[0] = Math.max(cut[0], q.top); cut[1] = Math.min(cut[1], q.bottom); } if (s.position === "fixed") break; }
  const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = r.top + Math.min(r.height / 2, 20);
  const top = document.elementFromPoint(cx, cy);
  return {
    what: (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.name || e.tagName).trim().slice(0, 40), tag: e.tagName,
    x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right,
    cut, view: [seenTop, seenTop + v.height], slid: v.offsetTop, scale: v.scale, inner: [innerWidth, innerHeight], root: document.documentElement.clientHeight, scrollY, pageTop: v.pageTop,
    over: top && top !== e && !e.contains(top) && !top.contains(e) ? (top.tagName + "." + String(top.className).slice(0, 60)) : "",
  };
})`;
export const look = (p, q) => p.ask(`${LOOK}(${JSON.stringify(q)})`);

/** How much of it the reader cannot see: under the keyboard, above the screen, or under something else. */
export function hidden(l, keysTop = Infinity) {
  if (!l) return "not on the page";
  const [from, to] = l.cut ?? [-1e6, 1e6], bottom = Math.min(l.view[1], keysTop, to), top = Math.max(l.view[0], from);
  const seen = Math.min(l.bottom, bottom) - Math.max(l.top, top);
  const tall = l.bottom - l.top;
  // A tall writing box may run on below; what is typed is at its top.
  // No room at all (iPhone 17e sideways with the tabs row, -8px): the best place is right at the top, behind Safari's glass
  // arrows bar. Less room than a box: it must fill all there is.
  if (/^(TEXTAREA|INPUT)$/.test(l.tag) && bottom - top < 24) return l.top >= top - 1 && l.top <= top + 8 ? "" : `no room above the keys, and it is not at the top (it is at ${Math.round(l.top)}, the screen starts at ${Math.round(top)})`;
  const need = Math.min(tall, l.tag === "TEXTAREA" ? 40 : tall, /^(TEXTAREA|INPUT)$/.test(l.tag) ? Math.max(20, bottom - top) : 1e6) - 1;
  if (seen < need) return `${Math.round(Math.max(0, seen))} of ${Math.round(tall)}px can be seen (it is at ${Math.round(l.top)} to ${Math.round(l.bottom)}, the screen shows ${Math.round(top)} to ${Math.round(bottom)})`;
  if (!l.slid && l.top >= top && l.over) return `under ${l.over}`;
  return "";
}

export async function runChecks(p, only) {
  const out = [];
  const row = (check, status, notes, pictures = []) => {
    // Safari's tabs are not what this run is about (keyboard.mjs says why): only a covered box is still an answer.
    // It printed a warning and ended as "clear", so nobody saw it (2026-12-23).
    if (p.doubt && status !== "covered") { notes = [p.doubt, ...notes]; status = "could not check"; }
    out.push({ check, way: p.way, status, notes, pictures });
    p.say(`${status.padEnd(16)} ${check} (${p.way})${notes.length ? `: ${notes.join("; ")}` : ""}`);
  };
  /** Taps one thing with the finger. Brings it on screen first, as a person would. */
  const tap = async (q) => {
    let l = await look(p, q);
    if (!l) throw new Error(`cannot find ${JSON.stringify(q)}`);
    // Behind open keys (a box that types as soon as it opens, sideways): close them first, as a person would, or the tap lands on the keys (2026-12-22).
    if (l.bottom > l.view[1] && (await p.keyboard()).shown) {
      await p.ask("document.activeElement?.blur()");
      await p.sleep(1500);
      l = await look(p, q);
    }
    if (l.top < l.view[0] + 60 || l.bottom > l.view[1] - 60) {
      await p.ask(`((q) => { const e = (${FIND})(q); if (getComputedStyle(e).position !== "fixed") e.scrollIntoView({ block: "center", behavior: "instant" }); })(${JSON.stringify(q)})`);
      await p.sleep(400);
      l = await look(p, q);
    }
    await p.tapAt(l.x, l.y);
    await p.sleep(q.wait ?? 700);
    return l;
  };
  /** The keyboard is open for real: the iPhone says so, and says where. */
  const keys = async () => {
    for (let i = 0; i < 8; i++) {
      const k = await p.keyboard();
      if (k.shown && k.keys[3] > 100) return k;
      await p.sleep(400);
    }
    return null;
  };
  /** On a slow Mac the page moves up seconds after the keys (iPhone 17e, 2026-12-22): covered only counts if it still is 5 s later. */
  const settled = async (seen) => {
    let now = await seen(), s = 0;
    for (; now.covered && s < 5; s++) { await p.sleep(1000); now = await seen(); }
    if (s && !now.covered) p.say(`    in view only after ${s} s more`);
    return now;
  };
  /** Before the checks themselves: a slow Mac's first page may never answer (Pro Max, 2026-12-22),
   *  or Safari stays upright however often the phone is turned (iPhone 16e, 2026-12-22 and 23). A new Safari, once. */
  const ready = async (fn) => {
    try { return await fn(); } catch (e) {
      if (!/did not (answer|open|turn)|stopped|never/.test(e.message)) throw e;
      p.say(`  no answer (${e.message.slice(0, 120)}), trying again`);
      await p.fresh?.();
      return fn();
    }
  };
  const one = async (check, path, fn) => {
    if (only.length && !only.some((o) => check.startsWith(o))) return;
    // Once more when it gave no answer: a free Mac taps before the page is ready, or Safari stands still for 25 s (2026-12-22). "Covered" is an answer.
    if (p.late?.()) return row(check, "could not check", ["no time left on this Mac"]);
    for (let go = 1; go <= 2; go++) try {
      const at = path ? await p.open(path) : "";
      if (path && at !== path.split("?")[0]) p.say(`  ${path} opened ${at}`);
      return await fn();
    } catch (e) {
      const pic = await p.shot(`${check}-failed`).catch(() => "");
      if (go === 1) {
        p.say(`    ${check}: no answer (${e.message.slice(0, 120)}) ${pic}, trying again`);
        if (/the finger (did not answer|stopped)/.test(e.message)) await p.fresh?.().catch((x) => p.say(`    ${x.message.slice(0, 120)}`));
      }
      else row(check, "could not check", [e.message.slice(0, 300)], [pic]);
    }
  };
  /** Open a box with the finger, then: can the box and its button be seen? */
  const typing = (check, path, steps, box, button) => one(check, path, async () => {
    const pics = [];
    for (const s of steps) await tap(s);
    const bodyBefore = await p.ask("[scrollY, visualViewport.offsetTop, visualViewport.height, document.documentElement.clientHeight]");
    if (box !== "typing") await tap(box);
    let k = await keys();
    if (!k && box !== "typing") { p.say(`    ${check}: no keyboard yet, tapping again`); await p.ask("document.activeElement?.blur()"); await p.sleep(1500); await tap(box); k = await keys(); }
    if (!k) { row(check, "could not check", ["the keyboard did not open"], [await p.shot(`${check}-no-keyboard`)]); return; }
    await p.sleep(700);
    const { l, h } = await settled(async () => { const l = await look(p, "typing"), h = hidden(l); return { l, h, covered: h }; });
    pics.push(await p.shot(`${check}-keyboard`));
    const notes = [], info = [];
    if (h) notes.push(`the box you type in: ${h}`);
    info.push(`box ${JSON.stringify(l && [l.what, Math.round(l.top), Math.round(l.bottom), l.view.map(Math.round), l.root, Math.round(l.scrollY), Math.round(l.slid)])}, keys ${k.keys.map(Math.round)}`);
    if (button) {
      const b = await look(p, button);
      const hb = hidden(b);
      // Sideways only 62px is left on an iPhone 17: the box has to be seen, the button cannot be too.
      const fits = l && b && Math.max(l.bottom, b.bottom) - Math.min(l.top, b.top) <= l.view[1] - l.view[0];
      if (hb && fits) notes.push(`${b.what}: ${hb}`);
      else if (hb) info.push(`"${b?.what}" and the box do not both fit in ${Math.round(l.view[1] - l.view[0])}px, so only the box counts (${hb})`);
    }
    // Then away with the keyboard: nothing may stay out of place.
    await p.ask("document.activeElement.blur()");
    await p.sleep(1200);
    const { after } = await settled(async () => { const after = await p.ask("[scrollY, visualViewport.offsetTop, visualViewport.height, document.documentElement.clientHeight]"); return { after, covered: Math.abs(after[1]) > 1 }; });
    if (Math.abs(after[1]) > 1) notes.push(`after the keyboard closes, the page stays ${Math.round(after[1])}px out of place`);
    if (Math.abs(after[2] - bodyBefore[2]) > 2) info.push(`the screen shows ${Math.round(after[2])}px after, ${Math.round(bodyBefore[2])}px before`);
    pics.push(await p.shot(`${check}-closed`));
    p.say(`    ${info.join("; ")}`);
    // "No room" is not our fault and not "clear" either: it said clear with 4px left and the words behind Safari's bar (iPhone 17e, 3 tabs, 2026-12-22).
    const left = l ? Math.round(l.view[1] - l.view[0]) : 99;
    row(check, notes.length ? "covered" : left < 24 ? "no room" : "clear", notes.length || left >= 24 ? notes : [`Safari leaves ${left}px, so the box is as high as it can go and its words are behind Safari's bar`], pics);
  });

  // ── the self-test: the check must catch a covered box, and pass a clear one
  await ready(() => p.aim());
  if (!only.length || only.includes("self-test")) {
    for (const [page, want] of [["/__covered", true], ["/__clear", false], ["/__lifted", false]]) await ready(async () => {
      // A slow Mac can miss one tap (2026-12-22): only a page that fails 3 times stops the run.
      let k = null;
      for (let go = 1; go <= 3 && !k; go++) {
        if (go > 1) { p.say(`  self-test ${page}: no keyboard (${await p.shot(`self-test-no-keyboard-${go - 1}`)}), trying again`); await p.sleep(5000); }
        await p.open(page);
        await tap({ css: "#go" });
        k = await keys();
      }
      if (!k) throw new Error("the on-screen keyboard never opened, so no picture here would mean anything");
      await p.sleep(600);
      const { l, b, covered: h } = await settled(async () => { const l = await look(p, "typing"), b = await look(p, { css: "#send" }); return { l, b, covered: hidden(l) || hidden(b) }; });
      const pic = await p.shot(`self-test-${page.slice(3)}`);
      p.say(`  self-test ${page}: ${h || "clear"}; keys ${k.keys.map(Math.round)}, box ${Math.round(l.top)}-${Math.round(l.bottom)}, send ${Math.round(b.top)}-${Math.round(b.bottom)}, seen ${l.view.map(Math.round)}, slid ${Math.round(l.slid)}, root ${l.root}, inner ${l.inner} ${pic}`);
      if (page === "/__covered") {
        // What a page can do about it: scroll, though the page itself is no longer than the screen.
        const where = `[scrollY, visualViewport.offsetTop, visualViewport.pageTop, document.querySelector("#send").getBoundingClientRect().bottom].map(Math.round)`;
        const was = await p.ask(where);
        await p.ask("scrollBy({ top: 250, behavior: 'instant' })");
        await p.sleep(400);
        p.say(`  scrollBy(250) on a page with nothing to scroll: ${was} became ${await p.ask(where)} (scrollY, offsetTop, pageTop, the button's foot) ${await p.shot("self-test-scrolled")}`);
      }
      if (!!h !== want) throw new Error(`the self-test is wrong: ${page} must be ${want ? "covered" : "clear"}, and the check says "${h || "clear"}". Nothing below would mean anything`);
    });
  }

  if (!only.length || only.includes("frame")) await one("frame", "/__frame", async () => {
    // Not a check of our site: what Safari tells a page whose card box sits in a frame. keyboard-room.ts leans on the answer.
    const heard = () => p.ask(`(() => { const h = window.heard.splice(0), r = card.getBoundingClientRect(); return { heard: h, on: document.activeElement.tagName, frame: [r.top, r.bottom].map(Math.round), seen: Math.round(visualViewport.height), slid: Math.round(visualViewport.offsetTop) }; })()`);
    const pics = [];
    await heard();
    for (const [what, q] of [["from nothing, into the frame", "#card"], ["then our own box", "#own"], ["then the frame again, keys still up", "#card"]]) {
      await tap({ css: q });
      const k = await keys();
      await p.sleep(900);
      let h = await heard();
      const told = () => q !== "#card" || (h.on === "IFRAME" && h.heard.includes("window blur"));
      await settled(async () => { if (!told()) { const more = await heard(); h = { ...more, heard: [...h.heard, ...more.heard] }; } return { covered: !told() }; });
      p.say(`  frame, ${what}: keys ${k ? k.keys.map(Math.round) : "none"}, ${JSON.stringify(h)}`);
      pics.push(await p.shot(`frame-${q.slice(1)}`));
      if (!k) throw new Error("the keyboard did not open");
      if (!told()) throw new Error("Safari does not tell the page about a tap in a frame: keyboard-room.ts cannot see the card box");
    }
    row("frame", "clear", [], pics);
  });

  // Not a check of our site either: does a held message open our menu, and only our menu? Only when asked for.
  if (only.includes("hold")) await one("hold", "/__hold", async () => {
    const pics = [], wrong = [];
    const now = () => p.ask(`({ felt: window.felt.splice(0).map((k) => k.slice(5)).join(" "), ev: window.ev.splice(0), menu: !!document.getElementById("menu"), picked: String(getSelection()), at: location.pathname, y: Math.round(scrollY) })`);
    // Safari can stand still for seconds on a free Mac (iPhone 17e, 2026-12-25: words let go were still drawn 8 s later), and the
    // finger never reaches the page. Only then is it tried again: a touch the page felt is an answer.
    const felt = async (what, touch) => {
      for (let i = 1; ; i++) {
        await touch();
        await p.sleep(900);
        const n = await now();
        if (n.felt) return n;
        p.say(`    ${what}: the finger did not reach the page (try ${i})`);
        if (i === 3) throw new Error(`${what}: the finger never reached the page`);
        await p.sleep(4000);
      }
    };
    const go = async (what, css, hold, ok) => {
      const l = await look(p, { css });
      const n = await felt(what, () => p.tapAt(l.x, l.y, hold));
      pics.push(await p.shot(`hold-${what}`));
      p.say(`  hold, ${what}: ${JSON.stringify(n)} ${pics.at(-1)}`);
      if (ok && !ok(n)) wrong.push(`${what}: ${JSON.stringify(n)}`);
    };
    await now();
    await go("plain message", "#plain", 1.2);
    // The iPhone picked a word there: gone before ours, or it is read as ours.
    await p.ask("getSelection().removeAllRanges()");
    const open = (n) => n.menu && !n.picked && n.at === "/__hold" && n.ev.join() === "menu";
    await go("words", "#words", 1.2, open);
    await go("tap closes it", "#menu", 0.08, (n) => !n.menu);
    await go("link", "#link", 1.2, open);
    await go("tap closes it again", "#menu", 0.08, (n) => !n.menu);
    await go("short tap", "#words", 0.1, (n) => !n.menu);
    const l = await look(p, { css: "#words" });
    // The same scroll from an empty spot and from a plain message, with ours before and after: one that fails everywhere is Safari's.
    const plain = await look(p, { css: "#plain" });
    for (const [from, x, y, soft] of [["ours", l.x, l.y], ["empty page", l.x, l.y + 200], ["plain message", plain.x, plain.y], ["ours, never blocking", l.x, l.y, 1], ["ours again", l.x, l.y], ["empty page again", l.x, l.y + 200]]) {
      await p.ask(`(window.soft=${!!soft},scrollTo(0,0),getSelection().removeAllRanges())`);
      await p.sleep(700);
      const n = await felt(`scroll from ${from}`, () => p.swipe(x, y, Math.max(20, y - 200)));
      await p.sleep(2500);
      n.later = await p.ask("Math.round(scrollY)");
      p.say(`  hold, a scroll from ${from}: ${JSON.stringify(n)}`);
      if (n.later < 50) pics.push(await p.shot(`scroll ${from}`));
      if (n.menu || n.later < 50) wrong.push(`scroll from ${from}: ${JSON.stringify(n)}`);
    }
    row("hold", wrong.length ? "covered" : "clear", wrong, pics);
  });

  for (const way of ["upright", "sideways"]) {
    if (way === "sideways" && !only.includes("sideways") && !only.includes("tabs") && only.length) break;
    if (way === "upright" && only.includes("tabs")) continue; // -f only=tabs,...: held sideways with the tabs row
    if (way === "sideways") {
      await ready(() => p.turn("sideways"));
      if (only.includes("tabs")) await p.tabs();
      await ready(() => p.aim()); await p.shot("turned"); }
    // Everything at the bottom edge: with Safari's bar big, then small, then at the page's end.
    await one("bottom", "", async () => {
      const notes = [], pics = [];
      for (const path of PAGES) {
        await p.open(path);
        const [wide, tall] = await p.ask("[innerWidth, innerHeight]"), found = [];
        const see = async (when) => { const { now } = await settled(async () => { const now = await p.ask(BOTTOMS); return { now, covered: now.length }; }); for (const f of now) found.push(`${when}: ${f}`); };
        await see("bar big");
        for (let i = 0; i < 2; i++) await p.swipe(wide / 2, tall * 0.75, tall * 0.25);
        await see(`bar ${(await p.ask("innerHeight")) > tall ? "small" : "still big"}`);
        await p.ask("scrollTo({ top: 1e6, behavior: 'instant' })");
        await p.sleep(500);
        await see("page end");
        p.say(`    ${path}: ${found.join("; ") || "clear"}`);
        if (found.length || PAGES.indexOf(path) % 5 === 1) pics.push(await p.shot(`bottom${path}`));
        notes.push(...found.map((f) => `${path} ${f}`));
      }
      row("bottom", notes.length ? "covered" : "clear", notes, pics);
    });
    // Safari's bar is big on a new page and shrinks as you scroll down. Dark, then light.
    for (const [check, scrolled, theme] of [["filters", false, "dark"], ["filters, bar shrunk", true, "dark"], ["filters, light", false, "light"]]) await one(check, "/builders", async () => {
      if (theme === "light") await p.ask("document.documentElement.classList.add('light')");
      const [wide, tall] = await p.ask("[innerWidth, innerHeight]");
      if (scrolled) for (let i = 0; i < 3; i++) await p.swipe(wide / 2, tall * 0.75, tall * 0.25);
      // Where Safari's own bar is takes the iPhone long to say, and is measured already: -f only=bars,filters asks again.
      const bars = async (when) => p.say(`    ${when}: the page shows ${await p.ask("[innerWidth, innerHeight, visualViewport.height, document.documentElement.clientHeight, scrollY].map(Math.round)")}${only.includes("bars") ? `, bars ${JSON.stringify((await p.order({ do: "bars" })).bars)}` : ""}`);
      await bars("before");
      const button = { text: "Filters", exact: false, css: "button[aria-haspopup=dialog]" };
      const at = await look(p, button);
      if (!at || at.bottom < at.view[0] || at.top > at.view[1]) { p.say("    the Filters button is not on the screen here"); await p.shot(`${check}-no-button`); }
      await tap(button);
      const { b, bad } = await settled(async () => { const b = await look(p, { css: "[role=dialog] button", at: -1 }), bad = [hidden(b), ...await p.ask(BOTTOMS)].filter(Boolean); return { b, bad, covered: bad.length }; });
      if (!b) throw new Error("the Filters sheet did not open");
      const pics = [await p.shot(`${check}-open`)];
      await bars(`open, "${b.what}" at ${Math.round(b.top)}-${Math.round(b.bottom)}, ${Math.round(b.view[1] - b.bottom)}px above the end of what is seen`);
      const notes = bad;
      for (let i = 0; i < 4; i++) await p.swipe(b.x, b.top - 60, Math.max(b.view[0] + 90, b.top - 360));
      pics.push(await p.shot(`${check}-scrolled`));
      const end = await p.ask(`(() => { const d = [...document.querySelectorAll("[role=dialog]")].at(-1); if (!d) return null; const s = [d, ...d.querySelectorAll("*")].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1); return s ? Math.round(s.scrollHeight - s.clientHeight - s.scrollTop) : 0; })()`);
      if (end === null) notes.push("the sheet closed while scrolling it");
      else if (end > 2) notes.push(`the sheet stops ${end}px before its end`);
      row(check, notes.length ? "covered" : "clear", notes, pics);
    });
    await typing("filters box", "/builders", [{ text: "Filters", exact: false, css: "button[aria-haspopup=dialog]" }, { text: "Location", in: "[role=dialog]" }], { css: "[role=dialog] input:not([type=checkbox]):not([type=radio]):not([type=range])", at: -1 }, { css: "[role=dialog] button", at: -1 });
    // A list under a box: when the keys hide it, pressing Done must leave it open (2026-12-22, use-list-past-keys.ts).
    await one("hours list", "/builders", async () => {
      const box = { css: "[role=dialog] [aria-label='My hours start']" }, list = { css: "[role=dialog] [role=listbox]" }, rows = { css: "[role=dialog] [role=option]", first: true };
      await tap({ text: "Filters", exact: false, css: "button[aria-haspopup=dialog]" });
      await tap({ text: "Time Zone", exact: false, in: "[role=dialog]" });
      let k = null;
      for (let go = 1; go <= 2 && !k; go++) { if (go > 1) { await p.ask("document.activeElement?.blur()"); await p.sleep(1500); } await tap(box); k = await keys(); }
      if (!k) { row("hours list", "could not check", ["the keyboard did not open"], [await p.shot("hours-list-no-keyboard")]); return; }
      await p.sleep(700);
      const pics = [await p.shot("hours-list-keys")], up = hidden(await look(p, rows));
      let how = "";
      for (const name of ["Done", "Done Editing", "selected", "checkmark"]) if (!how && (await p.order({ do: "press", name })).pressed) how = name;
      if (!how) { p.say(`    no Done found: ${[...new Set((await p.order({ do: "tree" })).tree.match(/Button, .*/g) ?? [])].slice(0, 40).join(" | ").slice(0, 3000)}`); await p.ask("document.activeElement.blur()"); }
      await p.sleep(1500);
      const { l, after } = await settled(async () => { const l = await look(p, list), after = hidden(await look(p, rows)); return { l, after, covered: after }; });
      pics.push(await p.shot("hours-list-done"));
      p.say(`    keys up: the first row is ${up || "seen"}; after ${how ? `pressing "${how}"` : "leaving the box from the page, no Done button found"}: ${l ? `open at ${Math.round(l.top)}-${Math.round(l.bottom)}, the screen shows ${l.view.map(Math.round)}` : "closed"}`);
      row("hours list", up && after ? "covered" : "clear", up && after ? [`the keys hide the list, and after Done it is ${l ? after : "closed"}`] : [], pics);
    });
    await typing("feedback", "/", [{ css: "[data-floating-widget]", text: "Feedback", exact: false }], "typing", { css: "[role=dialog] button", at: -1 });
    await typing("feedback box tapped", "/faq", [{ css: "[data-floating-widget]", text: "Feedback", exact: false }], { css: "[role=dialog] textarea" }, { css: "[role=dialog] button", at: -1 });
    await typing("feedback email", "/faq", [{ css: "[data-floating-widget]", text: "Feedback", exact: false }], { css: "[role=dialog] input[type=email]" }, { css: "[role=dialog] button", at: -1 });
    // `main`: the top bar has a search box of its own on a Pro Max held sideways.
    await typing("log in", "/login", [], { css: "main form input", first: true });
    // The email box: a new password brings Safari's "Use Strong Password?" sheet, not the keys.
    await typing("sign up", "/signup", [], { css: "main form input", first: true });
    await typing("contact", "/contact", [], { css: "main form textarea" });
  }
  return out;
}
