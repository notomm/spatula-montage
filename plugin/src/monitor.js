// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The Montage monitor (the centre editor): the picture at the playhead, with handles to move, scale and turn the selected clip.
import { H, el, esc, ic, on } from './host.js';
import { M, ST, only, clip, select, value, setValue, changed, end, kindOf, length, frame, range, mark } from './model.js';
import { draw, shown, place, setTime, stop, toggle } from './compose.js';
import { tc } from './timeline.js';
import { T } from './i18n.js';

let root, cv, box, stage, bar, scrub, tEl, dEl, title, dirty = true, zoom = 0, A = {};
export const redraw = () => { dirty = true; };
export const btn = (icon, tip, fn, o = {}) => { const b = el(`<button class="ghost ${o.cls || ''}" title="${esc(tip)}">${ic(icon, 16)}</button>`); b.onclick = fn; return b; };
/** the row of buttons under a monitor, in Premiere's order; `more` go on the right */
export function transport(f, more) {
  const row = el('<div class="mtrans"></div>'), sep = () => el('<span class="msep"></span>'), mk = (t, tip, fn) => { const b = el(`<button class="ghost mbr" title="${esc(tip)}">${t}</button>`); b.onclick = fn; return b; }, play = btn('play', T('play'), f.play, { cls: 'mplay' });
  row.append(mk('{', T('mark_in') + ' (I)', f.in), mk('}', T('mark_out') + ' (O)', f.out), sep(), btn('skip-back', T('go_in') + ' (Shift+I)', f.first), btn('chevron-left', T('back') + ' (←)', f.back), play, btn('chevron-right', T('next') + ' (→)', f.next), btn('skip-forward', T('go_out') + ' (Shift+O)', f.last), sep(), ...more);
  return { el: row, playing: (on_) => { play.innerHTML = ic(on_ ? 'pause' : 'play', 16); } };
}
/** the thin time bar above the transport, with the In-Out range */
export function scrubber({ get, set }) {
  const b = el('<div class="mscrub"><i class="rng"></i><i class="hd"></i></div>'), [r, h] = b.children;
  b.onpointerdown = (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); const go = (ev) => { const q = b.getBoundingClientRect(); set(Math.max(0, Math.min(1, (ev.clientX - q.left) / q.width)) * get().len); }; go(e); b.onpointermove = go; b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; }; };
  return { el: b, draw() { const s = get(), L = s.len || 1; h.style.left = Math.min(100, s.t / L * 100) + '%'; const on_ = s.a != null || s.b != null; r.hidden = !on_; r.style.left = (s.a ?? 0) / L * 100 + '%'; r.style.right = 100 - Math.min(L, s.b ?? L) / L * 100 + '%'; } };
}
export function createMonitor(host, acts) {
  A = acts; root = el('<div class="mmon"><div class="gtabs mtitle"><b class="gtab on"></b><span class="gsp"></span></div><div class="mstage"><canvas></canvas><div class="mbox"><i data-h="s" class="ctl"></i><i data-h="s" class="ctr"></i><i data-h="s" class="cbl"></i><i data-h="s" class="cbr"></i><i data-h="r" class="rot"></i></div><div class="mempty"></div></div><div class="minfo"></div></div>'); host.append(root);
  title = root.querySelector('.gtab'); stage = root.children[1]; [cv, box] = stage.children; const go = el(`<button class="icb primary" title="${esc(T('render_tip'))} (Ctrl+M)">${ic('upload')}<span>${esc(T('render'))}</span></button>`); go.onclick = () => A.render(); root.children[0].append(go);
  scrub = scrubber({ get: () => ({ t: ST.time, len: length(), a: M().mark?.a, b: M().mark?.b }), set: (t) => { stop(); setTime(frame(t)); } });
  bar = transport({ in: () => mark('a', ST.time), out: () => mark('b', ST.time), first: () => setTime(range()[0]), back: () => setTime(frame(ST.time - 1 / M().fps)), play: toggle, next: () => setTime(frame(ST.time + 1 / M().fps)), last: () => setTime(range()[1]) }, [btn('arrow-up-from-line', T('lift') + ' (;)', () => A.lift(false)), btn('arrow-left-to-line', T('extract') + " (')", () => A.lift(true)), btn('camera', T('still_tip'), A.still)]); root.append(scrub.el, bar.el);
  for (const ev of ['edit', 'time', 'media', 'sel', 'play']) on(ev, redraw); on('edit', drawBar); on('play', () => bar.playing(ST.playing)); new ResizeObserver(() => redraw()).observe(stage); stage.onpointerdown = down;
  stage.ondragover = (e) => { e.preventDefault(); }; stage.ondrop = (e) => A.drop(e, ST.time, null);
  (function loop() { requestAnimationFrame(loop); if (dirty && root.offsetParent) { dirty = false; paint(); } })(); drawBar();
}
export function drawBar() {
  const m = M(), sel = (o, v, tip, f) => { const s = el(`<select title="${esc(tip)}">${o.map(([k, l]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`); s.onchange = () => { f(+s.value); s.blur(); redraw(); }; return s; }, info = root.querySelector('.minfo');
  title.textContent = `${T('program')}: ${H.P.doc?.name || ''}`; tEl = el('<b class="mtc"></b>'); dEl = el('<span class="mtc muted"></span>');
  info.replaceChildren(tEl, sel([[0, T('fit')], [0.25, '25%'], [0.5, '50%'], [1, '100%'], [2, '200%']], zoom, T('zoom'), (v) => { zoom = v; }), el('<span class="spacer"></span>'), sel([[1, T('q1')], [0.5, '1/2'], [0.25, '1/4']], ST.quality, T('q_tip'), (v) => { ST.quality = v; }), btn('settings', `${T('seq')}: ${m.w} × ${m.h}, ${m.fps} fps`, A.sequence), btn('circle-help', T('manual_tip'), () => A.docs()), dEl);
}
let S = 1;
function paint() {
  const m = M(), W = stage.clientWidth - 24, h = stage.clientHeight - 24; if (W < 10 || h < 10) return; S = zoom ? zoom / devicePixelRatio : Math.min(W / m.w, h / m.h); tEl.textContent = tc(ST.time); dEl.textContent = tc(range()[1] - range()[0]); scrub.draw(); const k = ST.quality, cw = Math.round(m.w * k), ch = Math.round(m.h * k); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  cv.style.width = m.w * S + 'px'; cv.style.height = m.h * S + 'px'; draw(cv.getContext('2d'), ST.time, k);
  const e = stage.querySelector('.mempty'); e.hidden = m.clips.length > 0; if (!e.hidden && !e.firstChild) e.innerHTML = `<p>${T('empty')}</p>`;
  const c = only(), t = ST.time; box.hidden = !c || kindOf(c) !== 'v' || t < c.start || t >= end(c) || ST.playing; if (box.hidden) return; const b = place(c, t); box.style.cssText = `left:${cv.offsetLeft + b.x * S}px;top:${cv.offsetTop + b.y * S}px;width:${b.w * S}px;height:${b.h * S}px;transform:translate(-50%,-50%) rotate(${b.r}deg)`;
}
function down(e) {
  if (e.button || ST.playing) return; const m = M(), r = cv.getBoundingClientRect(), at = (ev) => [(ev.clientX - r.left) / S, (ev.clientY - r.top) / S], p0 = at(e), t = ST.time, h = e.target.dataset.h; let c = only();
  if (!h) { const inside = (x) => { const b = place(x, t), a = -b.r * Math.PI / 180, dx = p0[0] - b.x, dy = p0[1] - b.y; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2; }; const hit = shown(t).reverse().filter(inside); if (!(c && hit.includes(c))) { c = hit[0]; select(c ? c.id : []); } }
  if (!c || m.tracks.find((x) => x.id === c.track)?.lock) return; const b = place(c, t), v0 = Object.fromEntries(['x', 'y', 'scale', 'rotation'].map((k) => [k, value(c, k, t)])), d0 = Math.hypot(p0[0] - b.x, p0[1] - b.y) || 1, a0 = Math.atan2(p0[1] - b.y, p0[0] - b.x); let moved = false; stage.setPointerCapture(e.pointerId);
  stage.onpointermove = (ev) => { const p = at(ev); if (!moved && Math.hypot(p[0] - p0[0], p[1] - p0[1]) * S < 3) return; if (!moved) H.doc.checkpoint(T('move')); moved = true; const x = clip(c.id);
    if (h === 's') setValue(x, 'scale', +(v0.scale * Math.hypot(p[0] - b.x, p[1] - b.y) / d0).toFixed(4), t); else if (h === 'r') { let a = v0.rotation + (Math.atan2(p[1] - b.y, p[0] - b.x) - a0) * 180 / Math.PI; if (ev.shiftKey) a = Math.round(a / 15) * 15; setValue(x, 'rotation', +a.toFixed(2), t); }
    else { let dx = p[0] - p0[0], dy = p[1] - p0[1]; if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0); setValue(x, 'x', Math.round(v0.x + dx), t); setValue(x, 'y', Math.round(v0.y + dy), t); } redraw(); };
  stage.onpointerup = stage.onpointercancel = () => { stage.onpointermove = stage.onpointerup = stage.onpointercancel = null; if (moved) changed(); };
}
