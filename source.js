// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The Source monitor: look at one item of the project, mark its In and Out, then insert or overwrite it on the timeline.
import { H, el, esc, on, emit, clamp } from './host.js';
import { M, ST, newClip } from './model.js';
import { bitmapOf, peaksOf, urlOf } from './media.js';
import { drawChar, drawCut } from './cast.js';
import { stop as stopProgram } from './compose.js';
import { transport, scrubber, btn } from './monitor.js';
import { tc } from './timeline.js';
import { T } from './i18n.js';

export const SRC = { d: null, t: 0, a: null, b: null, playing: false };
let root, cv, name, A = {}, bar, scrub, tEl, dEl, v = null, last = 0, dirty = true;
const media = () => SRC.d?.type === 'media' && M().media[SRC.d.media], len = () => { const m = media(); return m ? (m.kind === 'image' ? 4 : m.dur || 0) : SRC.d?.len || 0; };
const span = () => [SRC.a ?? 0, SRC.b ?? len()];
/** what an edit or a drag puts on the timeline: the item between In and Out */
export const sourceItem = () => { if (!SRC.d) return null; const [a, b] = span(); return { ...SRC.d, in: media()?.kind === 'image' ? 0 : a, len: Math.max(1 / M().fps, b - a) }; };
export function createSource(host, acts) {
  A = acts; root = el('<div class="mmon msrc"><div class="mname"></div><div class="mstage" draggable="true"><canvas></canvas><div class="mempty"></div></div></div>'); host.append(root); name = root.children[0]; cv = root.querySelector('canvas'); root.querySelector('.mempty').innerHTML = `<p>${T('src_empty')}</p>`;
  const st = root.children[1]; st.ondragstart = (e) => { const d = sourceItem(); if (!d) return e.preventDefault(); e.dataTransfer.setData('text/spatula-montage', JSON.stringify(d)); e.dataTransfer.effectAllowed = 'copy'; }; st.ondragover = (e) => e.preventDefault(); st.ondrop = (e) => A.dropSource(e); st.onclick = () => SRC.d && toggleSource();
  const s = scrubber({ get: () => ({ t: SRC.t, len: len(), a: SRC.a, b: SRC.b }), set: seek }); scrub = s; const info = el('<div class="minfo"><b class="mtc"></b><span class="spacer"></span><span class="mtc muted"></span></div>'); [tEl, , dEl] = info.children;
  bar = transport({ in: () => markSource('a'), out: () => markSource('b'), first: () => seek(span()[0]), back: () => step(-1), play: toggleSource, next: () => step(1), last: () => seek(span()[1]) }, [btn('arrow-down-from-line', T('insert') + ' (,)', () => A.edit(true)), btn('arrow-down-to-line', T('overwrite') + ' (.)', () => A.edit(false))]);
  root.append(info, s.el, bar.el); new ResizeObserver(() => { dirty = true; }).observe(st); for (const ev of ['media', 'edit']) on(ev, () => { if (SRC.d?.type === 'media' && !media()) openSource(null); dirty = true; }); on('play', () => ST.playing && stopSource());
  (function loop() { requestAnimationFrame(loop); if (SRC.playing) tick(); if (dirty && root.offsetParent) { dirty = false; paint(); } })();
}
export function openSource(d, c = null) {
  stopSource(); if (v) { v.pause(); v.removeAttribute('src'); v.load(); v = null; } SRC.d = d; const m = media(); Object.assign(SRC, { t: c?.in || 0, a: c && m?.kind !== 'image' ? c.in : null, b: c && m?.kind !== 'image' ? Math.min(len(), c.in + c.len * c.speed) : null }); ST.focus = d ? 'src' : 'prog';
  if (m && m.kind !== 'image') { const e = (v = document.createElement('video')); e.preload = 'auto'; for (const x of ['seeked', 'loadeddata']) e.addEventListener(x, () => { dirty = true; }); urlOf(m).then((u) => { if (v === e) { e.src = u; e.currentTime = SRC.t; } }, () => {}); } dirty = true; emit('focus');
}
export function seek(t) { SRC.t = clamp(t, 0, len()); if (v && v.readyState) v.currentTime = Math.min(SRC.t, Math.max(0, len() - 0.01)); last = performance.now(); dirty = true; }
const step = (n) => { stopSource(); seek(Math.round(SRC.t * M().fps + n) / M().fps); }; export const stepSource = step;
export const markSource = (k) => { if (!SRC.d) return; SRC[k] = SRC.t; if (k === 'a' && SRC.b != null && SRC.b <= SRC.t) SRC.b = null; if (k === 'b' && SRC.a != null && SRC.a >= SRC.t) SRC.a = null; dirty = true; };
export const clearSource = () => { SRC.a = SRC.b = null; dirty = true; };
export function stopSource() { if (!SRC.playing) return; SRC.playing = false; v?.pause(); bar.playing(false); }
export function toggleSource() { if (SRC.playing) return stopSource(); if (!SRC.d || media()?.kind === 'image') return; stopProgram(); if (SRC.t >= span()[1] - 0.03) seek(span()[0]); SRC.playing = true; last = performance.now(); v?.play().catch(() => stopSource()); bar.playing(true); }
function tick() { const now = performance.now(), e = span()[1]; SRC.t = v ? v.currentTime : SRC.t + (now - last) / 1000; last = now; dirty = true; if (SRC.t >= e - 0.01 || v?.ended) { stopSource(); SRC.t = e; } }
function paint() {
  const st = root.children[1], m = media(), mm = M(), W = st.clientWidth - 16, h = st.clientHeight - 16, g = cv.getContext('2d'), w0 = m?.w || mm.w, h0 = m?.h || mm.h; name.textContent = SRC.d ? A.nameOf(newClip({ ...SRC.d })) : T('src_none'); st.querySelector('.mempty').hidden = !!SRC.d; cv.hidden = !SRC.d; tEl.textContent = tc(SRC.t); dEl.textContent = tc(span()[1] - span()[0]); scrub.draw(); if (!SRC.d || W < 10 || h < 10) return;
  const k = Math.min(W / w0, h / h0), cw = m?.kind === 'audio' ? W : Math.round(w0 * k), ch = m?.kind === 'audio' ? h : Math.round(h0 * k); if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch; g.clearRect(0, 0, cw, ch);
  if (m?.kind === 'audio') { const p = peaksOf(m), css = getComputedStyle(root); if (!p) return; g.fillStyle = css.getPropertyValue('--acc'); for (let x = 0; x < cw; x++) { let q = 0; for (let i = Math.floor(x / cw * p.length); i <= (x + 1) / cw * p.length && i < p.length; i++) q = Math.max(q, p[i]); const y = Math.max(1, q * ch * 0.85); g.fillRect(x, (ch - y) / 2, 1, y); } g.fillStyle = css.getPropertyValue('--text'); g.fillRect(SRC.t / len() * cw, 0, 1, ch); return; }
  g.fillStyle = mm.bg; g.fillRect(0, 0, cw, ch); const c = newClip({ ...SRC.d }), pic = !m ? (c.type === 'char' ? drawChar(c, SRC.t, cw, ch) : drawCut(c, SRC.t, cw, ch)) : m.kind === 'image' ? bitmapOf(m) : v?.readyState >= 2 ? v : null; if (pic) g.drawImage(pic, 0, 0, cw, ch);
}
