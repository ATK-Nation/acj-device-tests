// WHAT SITS AT THE BOTTOM OF A PHONE'S SCREEN (Andy, 2026-12-21: "not just like type boxes ...
// Show Builders at the very bottom ... it might be hard for them to click"). Runs in the page.
// Used by `pnpm check:keyboard` (every page and pop-up, here) and by the real iPhone run.
//
// Safari's own bar is outside the page while it is big, and floats lower than the page while
// it is small (measured, docs/team-memory/iphone-sim-test.md). So a button is safe when it
// ends above the page's own edge with a little air, and nothing else lies over it.
export const AIR = 8;
export const BOTTOMS = `(() => {
  const H = Math.min(innerHeight, visualViewport.height), out = [];
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.opacity !== "0" && !e.closest("[inert], nextjs-portal"); };
  const held = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.position === "fixed" || (s.position === "sticky" && s.bottom !== "auto")) return p; } return null; };
  const words = (e) => (e.getAttribute("aria-label") || e.innerText || e.textContent || e.placeholder || e.tagName).trim().replace(/\\s+/g, " ").slice(0, 40);
  const end = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2;
  const modal = [...document.querySelectorAll("[role=dialog],[role=alertdialog],[data-popup-panel]")].filter(shown).at(-1);
  for (const e of document.querySelectorAll("a[href], button, input, textarea, select, [role=button], [role=tab], summary")) {
    if (!shown(e) || (modal && !modal.contains(e))) continue;
    const r = e.getBoundingClientRect();
    if (r.bottom < H - 140 || r.top > H - 4 || r.left > innerWidth || r.right < 0) continue;
    const mine = held(e);
    let cut = H, more = false; // where the part it scrolls in ends, and is there more to scroll
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const y = getComputedStyle(p).overflowY; if (y !== "visible") cut = Math.min(cut, p.getBoundingClientRect().bottom); if (/auto|scroll/.test(y) && p.scrollHeight - p.clientHeight - p.scrollTop > 2) more = true; if (p === mine) break; }
    if (r.bottom > cut + 1) continue; // still scrolls up
    // Not with the keys up on a phone held sideways: 46px is left there, and the box alone is 40 (its own check: "the box is hidden").
    if (mine && H > 200 && H - r.bottom < ${AIR} - 0.5) out.push('"' + words(e) + '" ends ' + Math.round(H - r.bottom) + "px from the edge");
    // Under something that floats: fine if you can scroll it out, so only at the page's end, or if it floats itself.
    if (mine ? more : !end) continue;
    // In a pop-up both ends count too: Feedback sat on the end of the calendar card's Save, and the middle was clear.
    const inset = Math.min(8, r.width / 4), xs = mine ? [r.left + r.width / 2, r.left + inset, r.right - inset] : [r.left + r.width / 2];
    for (const x of xs) {
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), r.top + r.height / 2);
    if (!top || e.contains(top) || top.contains(e) || top.closest("nextjs-portal, [data-toasts], .pop, [role=menu], [role=listbox], [popover]") || // an open menu lies over the page on purpose
      (e.labels && [...e.labels].some((l) => l.contains(top)))) continue;
    const over = held(top);
    if (over && over.getBoundingClientRect().height >= H - 2 && over.getBoundingClientRect().width >= innerWidth - 2) continue; // a full-screen page covers all of it on purpose
    if (over && over !== mine) { out.push('"' + words(e) + '" lies under "' + words(top.closest("button, a") || over) + '"'); break; }
    }
  }
  return out;
})()`;
