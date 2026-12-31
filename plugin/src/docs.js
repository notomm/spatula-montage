// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The plug-in's manual (docs/manual.html) inside the program's own manual window: F1, the ? buttons and "Open in docs ›" in tooltips.
// A tooltip or panel names its chapter as "<plug-in id>:<chapter>" in data-doc. The program opens its manual window with that name, and
// this file puts the plug-in's manual in that window instead. The page is handed over as text, with its pictures as blobs, because
// Spatula does not allow frames from a plug-in's folder.
const HERE = import.meta.url, at = (p) => new URL('../docs/' + p, HERE).href;
let page = null;
/** manual.html with its pictures and fonts inside it, made once */
const load = () => (page ||= (async () => {
  const r = await fetch(at('manual.html')); if (!r.ok) throw new Error('docs/manual.html');
  let html = await r.text(); const data = (b) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
  for (const f of new Set([...html.matchAll(/url\((fonts\/[^)]+)\)/g)].map((m) => m[1]))) html = html.replaceAll(`url(${f})`, `url(${await data(await (await fetch(at(f))).blob())})`);
  await Promise.all([...new Set([...html.matchAll(/src="(img\/[^"]+)"/g)].map((m) => m[1]))].map(async (f) => { const r2 = await fetch(at(f)); if (!r2.ok) return; const u = URL.createObjectURL(await r2.blob()); html = html.replaceAll(`src="${f}"`, `src="${u}"`); }));
  return html;
})().catch((e) => { page = null; throw e; }));

/** o: { id, title (of the manual), host (name of the program's manual), hostDoc, open(chapter): opens the program's manual window, active(): is the plug-in in front?, help: selector of the program's ? button } */
export function setupDocs(o) {
  const mine = o.id + ':', openDocs = (chapter = 'welcome') => o.open(mine + chapter);
  const chapterOf = (f) => { try { const h = decodeURIComponent((f.getAttribute('src') || '').split('#')[1] || ''); return h.startsWith(mine) ? h.slice(mine.length) || 'welcome' : null; } catch { return null; } };
  async function take(f, chapter) {
    f.removeAttribute('src'); f.title = o.title; const head = f.previousElementSibling, close = head?.querySelector('[data-x], [data-a=close]');
    if (head) {
      const b = head.querySelector('b'), m = head.querySelector('.muted'); if (b) b.textContent = o.title; if (m) m.textContent = '';
      const pdf = head.querySelector('[data-pdf], [data-a=pdf]'), other = document.createElement('button'); other.textContent = o.host; other.onclick = () => { close?.click(); o.open(o.hostDoc); };
      if (pdf) pdf.replaceWith(other); else close?.before(other);
    }
    let html; try { html = await load(); } catch (e) { console.error(e); html = `<p style="font:15px sans-serif;padding:24px">${o.title}: docs/manual.html is missing. Install the plug-in again.</p>`; }
    if (!f.isConnected) return;
    f.onload = () => {
      const d = f.contentDocument, go = (id) => d.getElementById(id)?.scrollIntoView(); if (!d) return; if (chapter !== 'welcome') { d.documentElement.style.scrollBehavior = 'auto'; go(chapter); d.documentElement.style.scrollBehavior = ''; }
      d.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a) return; e.preventDefault(); const h = a.getAttribute('href'); if (h[0] === '#') go(h.slice(1)); else if (/^https:/.test(h)) window.open(h); });
      f.contentWindow.focus();   // so that Esc and the arrow keys work at once
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'F1') { e.preventDefault(); close?.click(); } });
    };
    f.srcdoc = html;
  }
  new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) for (const f of n.matches('iframe') ? [n] : n.querySelectorAll('iframe')) { const c = chapterOf(f); if (c) take(f, c); } }).observe(document.body, { childList: true, subtree: true });
  addEventListener('keydown', (e) => { if (e.key !== 'F1' || !o.active() || document.querySelector('.k-docwin')) return; e.preventDefault(); e.stopImmediatePropagation(); openDocs(); }, true);
  if (o.help) document.addEventListener('click', (e) => { if (e.target.closest?.(o.help) && o.active()) { e.preventDefault(); e.stopImmediatePropagation(); openDocs(); } }, true);
  return openDocs;
}
