// What keyboard.mjs checks, page by page. `p` is the iPhone (phoneTool in keyboard.mjs).
// Signed-out public pages only.

/** Pages served from the Mac itself: a blank one to aim with, and the self-test. */
export const TEST_PAGES = {
  "/__blank": `<body style="margin:0;height:100vh"><script>addEventListener("touchstart",e=>{window.touched=[e.touches[0].clientX,e.touches[0].clientY]})</script>`,
  // One box the keyboard must cover, and one it cannot. The check has to say so.
  "/__covered": `<body style="margin:0;font:16px system-ui"><button id="go" style="position:fixed;top:120px;left:20px;width:200px;height:60px" onclick="document.querySelector('input').focus()">Open</button><div style="position:fixed;left:0;right:0;bottom:0"><input aria-label="low box" style="font-size:16px"><button id="send">Send</button></div>`,
  "/__clear": `<body style="margin:0;font:16px system-ui"><button id="go" style="position:fixed;top:120px;left:20px;width:200px;height:60px" onclick="document.querySelector('input').focus()">Open</button><div style="position:fixed;left:0;right:0;top:200px"><input aria-label="high box" style="font-size:16px"><button id="send">Send</button></div>`,
};

// ── run inside the page ─────────────────────────────────────────────────────
/** Finds one thing: {css} or {text, in}. The last one drawn wins (a pop-up is last). */
const FIND = `(q) => {
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const root = q.in ? [...document.querySelectorAll(q.in)].filter(shown).at(-1) : document;
  if (!root) return null;
  const words = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || "").trim().replace(/\\s+/g, " ");
  let all = [...root.querySelectorAll(q.css || "button, a, [role=button], summary, [role=tab]")].filter(shown);
  if (q.text) all = all.filter((e) => q.exact === false ? words(e).startsWith(q.text) : words(e) === q.text);
  return all.at(q.at ?? (q.first ? 0 : -1)) ?? null;
}`;
const LOOK = `((q) => {
  const find = ${FIND};
  const e = q === "typing" ? (document.activeElement === document.body ? null : document.activeElement) : find(q);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  const v = visualViewport;
  const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = r.top + Math.min(r.height / 2, 20);
  const top = document.elementFromPoint(cx, cy);
  return {
    what: (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.name || e.tagName).trim().slice(0, 40), tag: e.tagName,
    x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right,
    view: [v.offsetTop, v.offsetTop + v.height], scale: v.scale, inner: [innerWidth, innerHeight], root: document.documentElement.clientHeight, scrollY, pageTop: v.pageTop,
    over: top && top !== e && !e.contains(top) && !top.contains(e) ? (top.tagName + "." + String(top.className).slice(0, 60)) : "",
  };
})`;
export const look = (p, q) => p.ask(`${LOOK}(${JSON.stringify(q)})`);

/** How much of it the reader cannot see: under the keyboard, above the screen, or under something else. */
export function hidden(l, keysTop = Infinity) {
  if (!l) return "not on the page";
  const bottom = Math.min(l.view[1], keysTop), top = l.view[0];
  const seen = Math.min(l.bottom, bottom) - Math.max(l.top, top);
  const tall = l.bottom - l.top;
  // A tall writing box may run on below; what is typed is at its top.
  const need = Math.min(tall, l.tag === "TEXTAREA" ? 40 : tall) - 1;
  if (seen < need) return `${Math.round(Math.max(0, seen))} of ${Math.round(tall)}px can be seen (it is at ${Math.round(l.top)} to ${Math.round(l.bottom)}, the screen shows ${Math.round(top)} to ${Math.round(bottom)})`;
  if (l.top >= top && l.over) return `under ${l.over}`;
  return "";
}

export async function runChecks(p, only) {
  const out = [];
  const row = (check, status, notes, pictures = []) => {
    out.push({ check, way: p.way, status, notes, pictures });
    p.say(`${status.padEnd(16)} ${check} (${p.way})${notes.length ? `: ${notes.join("; ")}` : ""}`);
  };
  /** Taps one thing with the finger. Brings it on screen first, as a person would. */
  const tap = async (q) => {
    let l = await look(p, q);
    if (!l) throw new Error(`cannot find ${JSON.stringify(q)}`);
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
  const one = async (check, path, fn) => {
    if (only.length && !only.some((o) => check.startsWith(o))) return;
    try {
      const at = path ? await p.open(path) : "";
      if (path && at !== path.split("?")[0]) p.say(`  ${path} opened ${at}`);
      await fn();
    } catch (e) {
      row(check, "could not check", [e.message.slice(0, 300)], [await p.shot(`${check}-failed`).catch(() => "")]);
    }
  };
  /** Open a box with the finger, then: can the box and its button be seen? */
  const typing = (check, path, steps, box, button) => one(check, path, async () => {
    const pics = [];
    for (const s of steps) await tap(s);
    const bodyBefore = await p.ask("[scrollY, visualViewport.offsetTop, visualViewport.height, document.documentElement.clientHeight]");
    if (box !== "typing") await tap(box);
    const k = await keys();
    if (!k) { row(check, "could not check", ["the keyboard did not open"], [await p.shot(`${check}-no-keyboard`)]); return; }
    await p.sleep(700);
    pics.push(await p.shot(`${check}-keyboard`));
    const notes = [], info = [];
    const l = await look(p, "typing");
    const h = hidden(l);
    if (h) notes.push(`the box you type in: ${h}`);
    info.push(`box ${JSON.stringify(l && [l.what, Math.round(l.top), Math.round(l.bottom), l.view.map(Math.round), l.root, Math.round(l.scrollY)])}, keys ${k.keys.map(Math.round)}`);
    if (button) {
      const b = await look(p, button);
      const hb = hidden(b);
      if (hb) notes.push(`${button.text ?? button.css}: ${hb}`);
    }
    // Then away with the keyboard: nothing may stay out of place.
    await p.ask("document.activeElement.blur()");
    await p.sleep(1200);
    const after = await p.ask("[scrollY, visualViewport.offsetTop, visualViewport.height, document.documentElement.clientHeight]");
    if (Math.abs(after[1]) > 1) notes.push(`after the keyboard closes, the page stays ${Math.round(after[1])}px out of place`);
    if (Math.abs(after[2] - bodyBefore[2]) > 2) info.push(`the screen shows ${Math.round(after[2])}px after, ${Math.round(bodyBefore[2])}px before`);
    pics.push(await p.shot(`${check}-closed`));
    p.say(`    ${info.join("; ")}`);
    row(check, notes.length ? "covered" : "clear", notes, pics);
  });

  // ── the self-test: the check must catch a covered box, and pass a clear one
  await p.aim();
  if (!only.length || only.includes("self-test")) {
    for (const [page, want] of [["/__covered", true], ["/__clear", false]]) {
      await p.open(page);
      await tap({ css: "#go" });
      const k = await keys();
      if (!k) throw new Error("the on-screen keyboard never opened, so no picture here would mean anything");
      await p.sleep(600);
      const l = await look(p, "typing"), b = await look(p, { css: "#send" });
      const pic = await p.shot(`self-test-${page.slice(3)}`);
      p.say(`  self-test ${page}: keys ${k.keys.map(Math.round)}, box ${Math.round(l.top)}-${Math.round(l.bottom)}, view ${l.view.map(Math.round)}, root ${l.root}, inner ${l.inner}; ${hidden(b) || "clear"} ${pic}`);
      out.selfTest = { ...(out.selfTest ?? {}), [page]: { hidden: hidden(b), want } };
    }
  }

  for (const way of ["upright", "sideways"]) {
    if (way === "sideways" && !only.includes("sideways") && only.length) break;
    if (way === "sideways") { await p.turn("sideways"); await p.aim(); }
    await one("filters", "/builders", async () => {
      p.say(`    bars: ${JSON.stringify((await p.order({ do: "bars" })).bars)}`);
      await tap({ text: "Filters", exact: false, css: "button[aria-haspopup=dialog]" });
      const pics = [await p.shot("filters-open")];
      const b = await look(p, { css: "[role=dialog] button", at: -1 });
      p.say(`    ${JSON.stringify(b)}`);
      p.say(`    bars: ${JSON.stringify((await p.order({ do: "bars" })).bars)}`);
      const notes = [hidden(b)].filter(Boolean);
      await p.swipe(b.x, b.top - 120, b.top - 420);
      await p.swipe(b.x, b.top - 120, b.top - 420);
      await p.swipe(b.x, b.top - 120, b.top - 420);
      pics.push(await p.shot("filters-scrolled"));
      row("filters", notes.length ? "covered" : "clear", notes, pics);
    });
    await typing("filters box", "/builders", [{ text: "Filters", exact: false, css: "button[aria-haspopup=dialog]" }], { css: "[role=dialog] input:not([type=checkbox]):not([type=radio]):not([type=range])", at: -1 }, { css: "[role=dialog] button", at: -1 });
    await typing("feedback", "/", [{ css: "[data-floating-widget]" }], "typing", { text: "Send Feedback", css: "[role=dialog] button" });
    await typing("feedback box tapped", "/faq", [{ css: "[data-floating-widget]" }], { css: "[role=dialog] textarea" }, { css: "[role=dialog] button", at: -1 });
    await typing("feedback email", "/faq", [{ css: "[data-floating-widget]" }], { css: "[role=dialog] input[type=email]" }, { css: "[role=dialog] button", at: -1 });
    await typing("log in", "/login", [], { css: "form input", first: true });
    await typing("sign up", "/signup", [], { css: "form input", at: -1 });
    await typing("contact", "/contact", [], { css: "form textarea" });
  }
  return out;
}
