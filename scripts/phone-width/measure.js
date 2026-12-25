// Phone-width check, run INSIDE a page. One expression, so it can be pasted
// into a browser console, sent through a browser tool, or evaluated by
// scripts/check-phone-width.mjs. Rules: docs/phone-width.md.
//
// Returns { width, pageWidth, sideways, wrapped, pillWraps, pillSpills, clipped, smallTaps, smallFields, stretched,
//           nameFlush, contrastFail, lowContrast, sizeMismatch, knobGap }.
// Measure at a real phone width (about 390px). A page measured while skeletons
// are still showing measures the skeleton, so wait for content first.
(() => {
  // The phone width asked for. A phone browser widens its own viewport to fit
  // a page that is too wide, so innerWidth alone would hide exactly that bug.
  const W = window.__PHONE_WIDTH || window.innerWidth;
  const out = { url: location.pathname, width: W, pageWidth: Math.max(document.documentElement.scrollWidth, window.innerWidth), sideways: [], wrapped: [], pillWraps: [], pillSpills: [], clipped: [], smallTaps: [], smallFields: [], stretched: [], nameFlush: [], contrastFail: [], lowContrast: [], sizeMismatch: [], knobGap: [] };
  const shown = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const label = (el) => {
    const t = (el.getAttribute("aria-label") || el.title || el.innerText || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const c = typeof el.className === "string" ? el.className.split(/\s+/).slice(0, 4).join(".") : "";
    return `${el.tagName.toLowerCase()}${c ? "." + c : ""} "${t}"`;
  };
  // Inside a box that scrolls or clips sideways, and that box fits the screen.
  const inStrip = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return p.getBoundingClientRect().right <= W + 1;
    }
    return false;
  };
  const all = [...document.body.querySelectorAll("*")].filter((el) => !(el instanceof SVGElement) && !["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName));

  // Inside a CSS `zoom` (the builder letter cards are zoom: 0.75 on phones),
  // WebKit reports the box BEFORE the zoom, so a card that fits looks a third
  // wider than it is. Chromium reports it after. The page-wide scroll check
  // still catches a real overflow there.
  const zoomed = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) if (+getComputedStyle(p).zoom !== 1) return true;
    return false;
  };

  // 1. Past the right edge, not inside a scroll strip (rule 4). Outermost only.
  for (const el of all) {
    if (!shown(el) || zoomed(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= W + 1 || r.left >= W || inStrip(el)) continue;
    const pr = el.parentElement?.getBoundingClientRect();
    if (!pr || pr.right <= W + 1 || el.parentElement === document.body) out.sideways.push(`${label(el)} reaches ${Math.round(r.right)}px`);
  }

  // 2. Short labels that wrap onto 2+ lines (rule 1). Prose is skipped.
  for (const el of document.body.querySelectorAll("button, a, [role=tab], label, th, td, span, div")) {
    if (!shown(el) || el.closest(".sr-only, p, li, h1, h2")) continue;
    const text = (el.innerText || "").trim();
    if (!text || text.length > 32 || text.includes("\n") || el.children.length > 3) continue;
    const tops = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      if (!n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1) tops.push(r.top);
    }
    const lines = tops.sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > 8).length;
    if (lines > 1) out.wrapped.push(`${label(el)} on ${lines} lines`);
  }

  // 2b. A PILL WHOSE TEXT WRAPS (Andy, 2026-11-21, of the cancel reasons
  // wrapping to 3 lines inside fully round bubbles: "it's absolutely ugly.
  // Let's make sure we never have a display look like that on those type of
  // bubbles"). A pill is a box rounded to half its height or more; its text
  // must sit on ONE line at every width. Any length counts, unlike check 2:
  // a long option still belongs on one line, or the layout gives it a row.
  const textLines = (el) => {
    const tops = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      // Screen-reader-only text is a 1px clipped box: it is not seen, so it
      // is not a line (the header search bar's "Keyword search for...").
      const host = n.parentElement;
      if (!n.textContent.trim() || !host || !shown(host) || host.getBoundingClientRect().width <= 1 || host.closest(".sr-only")) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1) tops.push(r.top);
    }
    return tops.sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > 8).length;
  };
  for (const el of all) {
    if (!shown(el) || el.closest(".sr-only") || !(el.innerText || "").trim()) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 30) continue; // one line of text-sm with padding is under this
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    if (radius < r.height / 2 - 1) continue;
    const lines = textLines(el);
    if (lines > 1) out.pillWraps.push(`${label(el)} on ${lines} lines`);
    // On one line but wider than its pill: the words run out over both ends
    // ("Feature for 30 days · $30" on Pricing, 2026-12-21, seen only by a subscriber).
    if (/(hidden|clip)/.test(getComputedStyle(el).overflowX)) continue;
    const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = words.nextNode(); t; t = words.nextNode()) {
      const host = t.parentElement;
      if (!t.textContent.trim() || host.closest(".sr-only") || !shown(host) || host.clientWidth === 1) continue;
      // Cut on purpose, or placed over the edge on purpose (a count on the bell).
      let aside = false;
      for (let q = host; q && q !== el && !aside; q = q.parentElement) aside = /(hidden|clip)/.test(getComputedStyle(q).overflowX) || getComputedStyle(q).position === "absolute";
      if (aside) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const w = range.getBoundingClientRect();
      if (w.width && (w.left < r.left - 1 || w.right > r.right + 1)) { out.pillSpills.push(`${label(el)} by ${Math.round(Math.max(r.left - w.left, w.right - r.right))}px`); break; }
    }
  }

  // 3. Text cut off with no "…", and placeholders cut mid-letter (rule 1).
  const ctx = document.createElement("canvas").getContext("2d");
  for (const el of all) {
    // Screen-reader-only text (`sr-only`, `max-sm:sr-only`) is a 1px box on purpose.
    if (!shown(el) || el.closest(".sr-only") || el.clientWidth <= 1) continue;
    const s = getComputedStyle(el);
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText && el.scrollWidth > el.clientWidth + 1 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis") out.clipped.push(`${label(el)} cut at ${el.clientWidth}px`);
    if (el.tagName === "INPUT" && el.placeholder && !el.value && s.textOverflow !== "ellipsis") {
      ctx.font = s.font;
      const inner = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      if (ctx.measureText(el.placeholder).width > inner + 1) out.clipped.push(`${label(el)} placeholder cut`);
    }
  }

  // 4. Tap targets under 24px (rule 3). Links inside running text are skipped.
  for (const el of document.querySelectorAll("a[href], button, [role=button], [role=tab], select, summary")) {
    if (!shown(el) || el.closest(".sr-only")) continue;
    if (el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li, td, label")) continue;
    // Also a link with sentence text right beside it, in a box that is not a
    // <p> (the summary box on /copyright, 2026-11-07).
    if (el.tagName === "A" && getComputedStyle(el).display === "inline" && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
    // An inline [role=button] is a piece of text (a spoiler cover in a
    // message): as tall as its line, like a link in a sentence.
    if (el.getAttribute("role") === "button" && getComputedStyle(el).display === "inline") continue;
    // So is a button that reads as a link in a sentence: underlined, no box
    // (copy an email address, copy-email.tsx). A bigger invisible tap area
    // there covered the next link in the sentence (2026-11-07).
    if (el.tagName === "BUTTON" && el.closest("p, li, td, label") && getComputedStyle(el).textDecorationLine.includes("underline") && getComputedStyle(el).borderTopWidth === "0px") continue;
    // `.hit` draws an invisible tap area 12px past each side on touch, so
    // even a tiny glyph is a 24px+ target there (globals.css).
    if (el.classList.contains("hit") && matchMedia("(pointer: coarse)").matches) continue;
    // A stretched link (after:inset-0) makes its whole card the tap target.
    if (typeof el.className === "string" && el.className.includes("after:inset-0")) continue;
    const r = el.getBoundingClientRect();
    // The place you press can be bigger than what is drawn: `hit` and
    // `after:-inset-2` add an invisible ring (an ::after laid over the button).
    // Count that ring, scaled like the button (a card drawn at 75% zoom), or a
    // 24px button with a 40px ring reads as too small (false alarm on the job
    // cards' Save, 2026-12-04).
    let w = r.width, h = r.height;
    const a = getComputedStyle(el, "::after");
    if (a.content !== "none" && a.position === "absolute" && el.offsetWidth) {
      const k = r.width / el.offsetWidth;
      const px = (v) => parseFloat(v) || 0;
      w = Math.max(w, (el.offsetWidth - px(a.left) - px(a.right)) * k);
      h = Math.max(h, (el.offsetHeight - px(a.top) - px(a.bottom)) * k);
    }
    if (w < 24 || h < 24) out.smallTaps.push(`${label(el)} ${Math.round(w)}x${Math.round(h)}`);
  }

  // 5. Fields under 16px: iPhone zooms the page when one is tapped.
  for (const el of document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=range],[type=hidden],[type=file],[type=color]), textarea, select, [contenteditable="true"]')) {
    if (!shown(el)) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 16) out.smallFields.push(`${label(el)} ${size}px`);
  }

  // 6. Pictures squashed or stretched (object-fit: fill with the wrong shape).
  for (const el of document.querySelectorAll("img")) {
    if (!shown(el) || !el.naturalWidth || getComputedStyle(el).objectFit !== "fill") continue;
    const r = el.getBoundingClientRect();
    const want = el.naturalWidth / el.naturalHeight;
    if (Math.abs(r.width / r.height - want) / want > 0.06) out.stretched.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }

  // A short CSS-ish path for a report line: up to 3 levels, tag#id.class.class.
  const cssPath = (el) => {
    const parts = [];
    for (let p = el; p && p !== document.body && parts.length < 3; p = p.parentElement) {
      const c = typeof p.className === "string" ? p.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "";
      parts.unshift(`${p.tagName.toLowerCase()}${p.id ? "#" + p.id : ""}${c ? "." + c : ""}`);
    }
    return parts.join(" > ");
  };
  const textRect = (n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    return range.getBoundingClientRect();
  };
  const visibleTextNodes = () => {
    const nodes = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      const host = n.parentElement;
      if (!n.textContent.trim() || !host || host.closest(".sr-only, script, style, noscript, template, select, option, [aria-hidden=true]") || !shown(host)) continue;
      const r = textRect(n);
      if (r.width > 1 && r.height > 1) nodes.push({ n, host, r });
    }
    return nodes;
  };
  const texts = visibleTextNodes();

  // 7. A NAME FLUSH ON ITS BOX (Andy, 2026-11-21 and 2026-12-04,
  // .claude/rules/design.md "Every name or title over a box starts 5 further
  // in than the box"). The name's TEXT (not its padded element) must start at
  // least 3px right of the box's left edge. Centred names (the activity grid's
  // dates), names beside their box and boxes with no name above are skipped.
  for (const box of document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=hidden],[type=file],[type=range],[type=color],[type=submit],[type=button],[type=reset],[type=image]), textarea, select, [role=combobox]')) {
    if (!shown(box) || box.closest(".sr-only")) continue;
    const br = box.getBoundingClientRect();
    let best = null;
    for (const t of texts) {
      if (box.contains(t.host) || t.host.closest("button, a, [role=button]")) continue;
      const gap = br.top - t.r.bottom;
      if (gap < -2 || gap > 12 || t.r.right <= br.left || t.r.left >= br.right) continue;
      if (!best || t.r.bottom > best.r.bottom + 1 || (Math.abs(t.r.bottom - best.r.bottom) <= 1 && t.r.left < best.r.left)) best = t;
    }
    if (!best) continue;
    const name = best.n.textContent.trim().replace(/\s+/g, " ");
    if (name.length > 60 || getComputedStyle(best.host).textAlign === "center") continue;
    const offset = best.r.left - br.left;
    if (offset < 3) out.nameFlush.push(`"${name.slice(0, 40)}" starts ${Math.round(offset * 10) / 10}px in on ${cssPath(box)}`);
  }

  // 8. LOW CONTRAST TEXT (WCAG). Colours go through a 1px canvas, so the
  // oklab()/oklch()/color() strings Tailwind v4 computes come out as sRGB.
  // FAIL under 3:1 for any text; WARN under 4.5:1 for text that is not large
  // (under 24px, or under 18.66px when bold). Text over a background image, a
  // gradient, a picture or a video could not be checked, so it is skipped.
  const px = document.createElement("canvas");
  px.width = px.height = 1;
  const pctx = px.getContext("2d", { willReadFrequently: true });
  const colorCache = new Map();
  const rgba = (str) => {
    if (colorCache.has(str)) return colorCache.get(str);
    pctx.clearRect(0, 0, 1, 1);
    pctx.fillStyle = "rgba(0,0,0,0)";
    pctx.fillStyle = str;
    pctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pctx.getImageData(0, 0, 1, 1).data;
    const c = [r, g, b, a / 255];
    colorCache.set(str, c);
    return c;
  };
  const over = (top, under) => {
    const a = top[3] + under[3] * (1 - top[3]);
    if (!a) return [0, 0, 0, 0];
    return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a);
  };
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const media = "img, video, canvas, picture, iframe, svg image";
  const bgCache = new Map();
  // The colour under an element: its own background over its parent's, up to
  // the first opaque one (the page is white under everything). null = could not check.
  const bgOf = (el) => {
    if (!el || el === document.documentElement.parentNode) return [255, 255, 255, 1];
    if (bgCache.has(el)) return bgCache.get(el);
    const s = getComputedStyle(el);
    let res;
    if (s.backgroundImage !== "none") res = null;
    else {
      const own = rgba(s.backgroundColor);
      if (own[3] >= 0.999) res = own;
      else {
        const under = bgOf(el.parentElement || (el === document.body ? document.documentElement : null));
        res = under && over(own, under);
      }
    }
    bgCache.set(el, res);
    return res;
  };
  const seen = new Map();
  // White words on the brand orange are KEPT (Andy, 2026-12-04: "orange in a
  // white room ... it'll stand out hard"; a darker orange would not help).
  // About 3:1, so they are left out of the under-4.5 warning, never the FAIL.
  const brand = rgba(getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "transparent");
  const isBrandWhite = (fg, bg) =>
    brand[3] > 0 && fg.slice(0, 3).every((v) => v >= 250) && [0, 1, 2].every((i) => Math.abs(bg[i] - brand[i]) <= 3);
  // Bright Bold Orange TEXT in light mode is KEPT (Andy, 2026-12-04, picked it on /home-preview/bright-orange
  // over the deeper "dirty dark orange", knowing it is 3.0:1 on white, 2.76:1 on the grey page and 2.5:1 on
  // --primary-soft). So it is neither a FAIL nor a warning (Andy, 2026-12-22: "stop calling it a fault"); chats
  // kept reporting it and proposing a darker orange. Only that exact colour, and only down to 2.4:1: orange
  // text on an orange fill, or any other colour, is still caught.
  const brandText = rgba(getComputedStyle(document.documentElement).getPropertyValue("--primary-text").trim() || "transparent");
  // Bright green, gold and blue words stay bright on white (Andy, 2026-12-25). Never darken
  // one to pass here. The same list: BRIGHT_ON_LIGHT in scripts/lib/a11y-rules.mjs.
  const BRIGHT = ["#14c65c", "#00bcff", "#ffb900", "#fe9a00"].map((h) => rgba(h));
  const isBright = (fg, bg) => lum(bg) >= 0.7 && BRIGHT.some((b) => [0, 1, 2].every((i) => Math.abs(fg[i] - b[i]) <= 3));
  const isBrandText = (fg, ratio) => brandText[3] > 0 && ratio >= 2.4 && [0, 1, 2].every((i) => Math.abs(fg[i] - brandText[i]) <= 3);
  for (const { n, host, r } of texts) {
    if (host.closest(":disabled, [aria-disabled=true]")) continue;
    // A picture or video painted under this text, not inside its own box.
    const cx = r.left + Math.min(r.width, 20) / 2;
    const cy = r.top + r.height / 2;
    if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) {
      const stack = document.elementsFromPoint(cx, cy);
      const i = stack.findIndex((e) => e === host || host.contains(e));
      if (stack.slice(Math.max(i, 0)).some((e) => e.matches(media) && !e.contains(host))) continue;
    }
    const bg = bgOf(host);
    if (!bg) continue;
    const s = getComputedStyle(host);
    let fg = rgba(s.color);
    let alpha = fg[3];
    for (let p = host; p && p !== document.documentElement; p = p.parentElement) alpha *= +getComputedStyle(p).opacity;
    if (alpha <= 0.02) continue; // transparent text (gradient text clips a background)
    fg = over([fg[0], fg[1], fg[2], alpha], bg);
    const L1 = lum(fg), L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
    const level = isBrandText(fg, ratio) || isBright(fg, bg) ? null : ratio < 3 ? "contrastFail" : ratio < 4.5 && !large && !isBrandWhite(fg, bg) ? "lowContrast" : null;
    if (!level) continue;
    const key = `${level}|${hex(fg)}|${hex(bg)}|${typeof host.className === "string" ? host.className : host.tagName}`;
    const hit = seen.get(key);
    if (hit) hit.count++;
    else seen.set(key, { level, count: 1, line: `"${n.textContent.trim().replace(/\s+/g, " ").slice(0, 40)}" ${ratio.toFixed(2)}:1 ${hex(fg)} on ${hex(bg)} ${size}px at ${cssPath(host)}` });
  }
  for (const { level, count, line } of seen.values()) out[level].push(count > 1 ? `${line} (x${count})` : line);

  // 9. PILLS OR CIRCLES SIDE BY SIDE WITH DIFFERENT HEIGHTS (a 32px "Message"
  // pill beside a 40px round Save button). Same row = centres within 4px,
  // under 24px apart, same parent or grandparent. 2px or more apart is a finding.
  const round = [...document.querySelectorAll("button, a[href], [role=button]")].filter((el) => {
    if (!shown(el) || el.closest(".sr-only")) return false;
    const r = el.getBoundingClientRect();
    return r.height >= 24 && r.height <= 60 && (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) >= r.height / 2 - 1;
  });
  const near = (a, b) => {
    const pa = a.parentElement, pb = b.parentElement;
    return pa === pb || pa?.parentElement === pb?.parentElement || pa === pb?.parentElement || pa?.parentElement === pb;
  };
  for (let i = 0; i < round.length; i++) {
    for (let j = i + 1; j < round.length; j++) {
      const a = round[i], b = round[j];
      if (a.contains(b) || b.contains(a) || !near(a, b)) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      if (Math.abs(ra.top + ra.height / 2 - (rb.top + rb.height / 2)) > 4) continue;
      const gap = Math.max(rb.left - ra.right, ra.left - rb.right);
      if (gap < -1 || gap >= 24 || Math.abs(ra.height - rb.height) < 2) continue;
      out.sizeMismatch.push(`${label(a)} ${Math.round(ra.height)}px beside ${label(b)} ${Math.round(rb.height)}px`);
    }
  }

  // THE SWITCH GAP IS MATH, not a look (Andy, 2026-12-14: "the math has to check out
  // ... if we ever change designs at any size it should be able to do the math").
  // A sliding knob sits height / 20 in on every side, never under 2: Apple's Mac
  // switch (Wi-Fi, 20 tall) and iPhone switch (31) both use 2, ours (40) too, and a
  // 60 switch gets 3. docs/corners.md "A pill inside a pill fits". The knob's corner then
  // follows (inner radius = outer radius - gap) because both are full pills.
  for (const t of document.querySelectorAll(".slide-track")) {
    if (!shown(t)) continue;
    const k = t.querySelector(".thumb-raised");
    if (!k) continue;
    const tb = t.getBoundingClientRect(), ts = getComputedStyle(t), ks = getComputedStyle(k), kb = k.getBoundingClientRect();
    if (kb.width < 1) continue;
    const line = parseFloat(ts.borderTopWidth) || 0;
    const inner = tb.height - 2 * line;
    const want = Math.max(2, Math.round(inner / 20));
    const top = kb.top + parseFloat(ks.borderTopWidth) - (tb.top + line);
    const bottom = tb.bottom - line - (kb.bottom - parseFloat(ks.borderBottomWidth));
    // The knob's clear border is the gap's own drawing on every side it has one.
    const kl = kb.left + parseFloat(ks.borderLeftWidth), kr = kb.right - parseFloat(ks.borderRightWidth);
    // Only the end options meet the track: the first on the left, the last on
    // the right. Every picked option is covered exactly, middle ones too.
    const opts = [...t.querySelectorAll(":scope > [data-seg]")].map((o) => o.getBoundingClientRect());
    const at = opts.findIndex((o) => (kl + kr) / 2 >= o.left && (kl + kr) / 2 <= o.right);
    const sides = [];
    if (at <= 0) sides.push(kl - (tb.left + line));
    if (at === opts.length - 1) sides.push(tb.right - line - kr);
    const off = [top, bottom, ...sides].filter((g) => Math.abs(g - want) > 0.6);
    if (off.length) out.knobGap.push(`${label(t)}: knob ${[top, bottom, ...sides].map((g) => g.toFixed(1)).join(" / ")} from a ${Math.round(inner)} track, wants ${want} on every side`);
    else if (at >= 0 && Math.max(Math.abs(kl - opts[at].left), Math.abs(kr - opts[at].right)) > 0.6) out.knobGap.push(`${label(t)}: knob ${(kr - kl).toFixed(1)} wide on an option ${opts[at].width.toFixed(1)} wide`);
  }

  for (const k of ["sideways", "wrapped", "pillWraps", "pillSpills", "clipped", "smallTaps", "smallFields", "stretched", "nameFlush", "contrastFail", "lowContrast", "sizeMismatch", "knobGap"]) out[k] = [...new Set(out[k])].slice(0, 25);
  return out;
})()
