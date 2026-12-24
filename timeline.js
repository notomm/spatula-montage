// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The Montage timeline: tracks, clips, trimming, snapping, the playhead. Drops from the bin, the Assets panel and the computer.
import { H, el, esc, ic, clamp, on, emit } from './host.js';
import { M, ST, edit, editM, changed, clip, track, selected, end, length, select, frame, kindOf, hasSound, trimStart, trimEnd, split, carve, remove, addTrack, freeTrack, targetOf, range } from './model.js';
import { peaksOf, isMissing } from './media.js';
import { setTime, stop, levels } from './compose.js';
import { STATE } from './pan.js';
import { T } from './i18n.js';

let root, bar, heads, lanes, ruler, ph, scroll, timeEl, strip, meter, zoomEl, A = {};
// the tools, with Premiere's keys
export const TOOLS = [['sel', 'mouse-pointer-2', 'v'], ['fwd', 'chevrons-right', 'a'], ['ripple', 'move-horizontal', 'b'], ['razor', 'scissors', 'c'], ['slip', 'arrow-right-to-line', 'y'], ['hand', 'hand', 'h'], ['zoom', 'search', 'z']];
export function setTool(k) { ST.tool = k; for (const b of strip.children) b.classList.toggle('on', b.dataset.k === k); lanes.dataset.tool = k; }
const px = (t) => t * ST.zoom, tAt = (e) => Math.max(0, (e.clientX - lanes.getBoundingClientRect().left) / ST.zoom);
export const tc = (t) => { const f = M().fps, n = Math.round(t * f), p = (x) => String(x).padStart(2, '0'); return `${p(Math.floor(n / f / 3600))}:${p(Math.floor(n / f / 60) % 60)}:${p(Math.floor(n / f) % 60)}:${p(n % f)}`; };
const btn = (icon, tip, fn, o = {}) => { const b = el(`<button class="icb ${o.on ? 'on' : ''} ${o.cls || ''}" ${o.off ? 'disabled' : ''} title="${esc(tip)}">${ic(icon)}${o.label ? `<span>${esc(o.label)}</span>` : ''}</button>`); b.onclick = fn; return b; };

export function createTimeline(host, acts) {
  A = acts; root = el('<div class="mtl"><div class="mtl-body"><div class="mtl-tools"></div><div class="mtl-left"><div class="mtl-bar"></div><div class="mtl-heads"></div><label class="mtl-zoom"><input type="range" min="0" max="100"></label></div><div class="mtl-scroll"><div class="mtl-in"><canvas class="mtl-ruler" height="58"></canvas><div class="mtl-lanes"></div><i class="mtl-ph"></i></div></div><canvas class="mtl-meter" width="34"></canvas></div></div>'); host.append(root);
  bar = root.querySelector('.mtl-bar'); strip = root.querySelector('.mtl-tools'); meter = root.querySelector('.mtl-meter'); zoomEl = root.querySelector('.mtl-zoom input'); zoomEl.title = T('zoom');
  for (const [k, i, key] of TOOLS) { const b = btn(i, `${T('t_' + k)} (${key.toUpperCase()})`, () => setTool(k), { cls: 'ghost' }); b.dataset.k = k; strip.append(b); }
  zoomEl.oninput = () => { ST.zoom = 2 * Math.pow(600, zoomEl.value / 100); draw(); scroll.scrollLeft = px(ST.time) - scroll.clientWidth / 2; }; let peak = [-90, -90];
  (function vu() { requestAnimationFrame(vu); if (!root.offsetParent) return; const l = levels(); if (!ST.playing && peak[0] <= -90 && meter.dataset.h === String(meter.clientHeight)) return; peak = peak.map((p, i) => Math.max(l[i], p - 1.2, -90)); drawMeter(peak); })(); heads = root.querySelector('.mtl-heads'); scroll = root.querySelector('.mtl-scroll'); ruler = root.querySelector('.mtl-ruler'); lanes = root.querySelector('.mtl-lanes'); lanes.dataset.tool = 'sel'; strip.firstChild.classList.add('on'); ph = root.querySelector('.mtl-ph');
  for (const ev of ['edit', 'media', 'pan']) on(ev, draw); on('sel', () => { drawBar(); mark(); }); on('time', head);
  scroll.onscroll = () => { heads.scrollTop = scroll.scrollTop; drawRuler(); }; new ResizeObserver(() => drawRuler()).observe(scroll);
  scroll.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.altKey) return; e.preventDefault(); const x = e.clientX - scroll.getBoundingClientRect().left, t = (scroll.scrollLeft + x) / ST.zoom; ST.zoom = clamp(ST.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 2, 1200); draw(); scroll.scrollLeft = t * ST.zoom - x; }, { passive: false });
  ruler.onpointerdown = (e) => { if (e.button) return; ruler.setPointerCapture(e.pointerId); const go = (ev) => setTime(snap(tAt(ev), new Set(), ev)); stop(); go(e); ruler.onpointermove = go; ruler.onpointerup = () => { ruler.onpointermove = null; }; };
  lanes.onpointerdown = down; lanes.oncontextmenu = context; lanes.ondblclick = (e) => { const c = ST.tool === 'sel' && clip(e.target.closest('.mclip')?.dataset.id); if (c) A.openSource(c.type === 'media' ? { type: 'media', media: c.media } : { type: c.type, obj: c.obj, anim: c.anim, len: H.doc.animByName(c.anim)?.length || 3 }, c); };
  lanes.ondragover = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const l = e.target.closest('.mlane'); for (const x of lanes.children) x.classList.toggle('over', x === l); }; lanes.ondragleave = () => { for (const x of lanes.children) x.classList.remove('over'); };
  lanes.ondrop = (e) => { lanes.ondragleave(); A.drop(e, snap(tAt(e), new Set(), e), e.target.closest('.mlane')?.dataset.id); };
}
function snap(t, skip, e, len = 0) {
  t = frame(t); if (!ST.snap === !e?.shiftKey) return t; const tol = 8 / ST.zoom, pts = [0, ST.time]; for (const c of M().clips) if (!skip.has(c.id)) pts.push(c.start, end(c)); let best = t, d = tol; for (const p of pts) for (const o of len ? [0, len] : [0]) { const q = Math.abs(p - t - o); if (q < d) { d = q; best = p - o; } } return Math.max(0, best);
}
export function draw() {
  if (!root?.isConnected || !root.offsetParent) return; const m = M(); drawBar();
  heads.replaceChildren(...m.tracks.map((t) => { const h = el(`<div class="mhead ${t.kind}"></div>`), tg = el(`<button class="mtarget ${targetOf(t.kind) === t.id ? 'on' : ''}" title="${esc(T('target'))}">${esc(t.name)}</button>`), set = (k) => () => edit(T('track'), () => { track(t.id)[k] = !t[k]; }); const word = (l, tip, k) => { const b = el(`<button class="ghost mword ${t[k] ? 'on' : ''}" title="${esc(tip)}">${l}</button>`); b.onclick = set(k); return b; }; tg.onclick = () => { ST.target[t.kind] = t.id; draw(); };
    h.append(btn(t.lock ? 'lock' : 'lock-open', T('tr_lock'), set('lock'), { on: t.lock, cls: 'ghost' }), tg, el('<span class="spacer"></span>'), ...(t.kind === 'v' ? [btn(t.off ? 'eye-off' : 'eye', T('tr_hide'), set('off'), { on: t.off, cls: 'ghost' })] : [word('M', T('tr_mute'), 'off'), word('S', T('tr_solo'), 'solo')])); h.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); trackMenu(e, t); }; return h; }));
  const w = Math.max(scroll.clientWidth, px(length()) + scroll.clientWidth * 0.6); lanes.style.width = w + 'px';
  lanes.replaceChildren(...m.tracks.map((t) => { const l = el(`<div class="mlane ${t.kind} ${t.off ? 'off' : ''} ${t.lock ? 'lock' : ''}" data-id="${t.id}"></div>`); l.append(...m.clips.filter((c) => c.track === t.id).map(clipEl)); return l; }));
  drawRuler(); head();
}
export function nameOf(c) { if (c.type === 'media') return M().media[c.media]?.name || '?'; if (c.type === 'cut') return c.anim; return `${H.doc.obj(c.obj)?.name || '?'} · ${c.anim || T('still')}`; }
function clipEl(c) {
  const m = c.type === 'media' && M().media[c.media], k = c.type === 'media' ? m?.kind : c.type, icon = { video: 'film', image: 'image', audio: 'audio-lines', char: 'person-standing', cut: 'clapperboard' }[k] || 'file', w = Math.max(3, px(c.len));
  const gone = m ? isMissing(m) : c.type === 'char' ? !H.doc.obj(c.obj) : !H.doc.animByName(c.anim);
  const d = el(`<div class="mclip ${k} ${ST.sel.has(c.id) ? 'sel' : ''} ${gone ? 'gone' : ''}" data-id="${c.id}" style="left:${px(c.start)}px;width:${w}px" title="${esc(nameOf(c))}${gone ? ' · ' + esc(T('gone')) : ''}"><canvas height="30"></canvas><span class="mn">${ic(icon, 12)}${c.link ? ic(STATE.get(c.id) === 'new' ? 'refresh-cw' : 'link', 12) : ''}${c.face ? ic('mouth', 12) : ''}<span data-user>${esc(nameOf(c))}</span></span><i class="h l"></i><i class="h r"></i></div>`);
  if (k === 'audio') wave(d.firstChild, c, m, w); else d.firstChild.remove();
  for (const t of new Set(Object.values(c.keys || {}).flat().map((x) => x.t))) if (t >= 0 && t <= c.len) d.append(el(`<i class="mkey" data-t="${t}" style="left:${px(t)}px" title="${esc(T('key_tip'))}"></i>`)); return d;
}
function wave(cv, c, m, w) { const p = m && peaksOf(m); cv.width = Math.min(4000, Math.ceil(w)); if (!p) return; const g = cv.getContext('2d'), W = cv.width; g.fillStyle = getComputedStyle(root).getPropertyValue('--text'); g.globalAlpha = 0.55; for (let x = 0; x < W; x++) { const a = (c.in + (x / W) * c.len * c.speed) * 100, b = Math.max(a + 1, a + (c.len * c.speed * 100) / W); let v = 0; for (let i = Math.floor(a); i < b && i < p.length; i++) v = Math.max(v, p[i]); const h = Math.max(1, v * 26); g.fillRect(x, 15 - h / 2, 1, h); } }
function mark() { for (const d of lanes.querySelectorAll('.mclip')) d.classList.toggle('sel', ST.sel.has(d.dataset.id)); }
function head() { if (!root?.isConnected) return; ph.style.left = px(ST.time) + 'px'; if (timeEl) timeEl.textContent = tc(ST.time); if (ST.playing) { const x = px(ST.time) - scroll.scrollLeft; if (x > scroll.clientWidth - 30 || x < 0) scroll.scrollLeft = px(ST.time) - 40; } }
function drawRuler() {
  const W = scroll.clientWidth, g = ruler.getContext('2d'), css = getComputedStyle(root), x0 = scroll.scrollLeft; ruler.width = W; ruler.style.left = x0 + 'px'; ruler.style.width = W + 'px'; ruler.style.transform = `translateX(${x0}px)`; ruler.style.left = 0;
  if (M().mark && (M().mark.a != null || M().mark.b != null)) { const [a, b] = range(); g.fillStyle = css.getPropertyValue('--acc'); g.globalAlpha = 0.35; g.fillRect(px(a) - x0, 40, px(b - a), 18); g.globalAlpha = 1; }
  zoomEl.value = Math.log(ST.zoom / 2) / Math.log(600) * 100;
  const step = [1 / M().fps, 0.1, 0.5, 1, 2, 5, 10, 30, 60, 300, 600].find((s) => s * ST.zoom >= 78) || 1800; g.fillStyle = css.getPropertyValue('--muted'); g.font = '10px "Segoe UI", sans-serif';
  for (let i = Math.floor(x0 / ST.zoom / step); i * step * ST.zoom < x0 + W; i++) { const x = Math.round(i * step * ST.zoom - x0) + 0.5; g.fillRect(x, 46, 1, 12); g.fillText(tc(i * step), x + 4, 38); for (let j = 1; j < 5; j++) g.fillRect(x + (j * step * ST.zoom) / 5, 53, 1, 5); }
}
function drawBar() {
  if (!bar) return; const s = selected(), one = s.length === 1 && s[0];
  bar.replaceChildren((timeEl = el(`<b class="mtc" title="${esc(T('tc'))}">${tc(ST.time)}</b>`)), el('<div class="mtl-icons"></div>'));
  bar.lastChild.append(btn('magnet', T('snap_tip'), () => { ST.snap = !ST.snap; drawBar(); }, { on: ST.snap, cls: 'ghost' }), btn('audio-lines', T('pan_edit') + ' · ' + A.panTip(one), () => A.pan(one), { off: !A.panOk(one), cls: 'ghost' }), btn('plus', T('add_track'), (e) => H.ui.menuAt(e.currentTarget, [[T('add_v'), () => edit(T('track'), () => addTrack('v')), '', false, false, 'film'], [T('add_a'), () => edit(T('track'), () => addTrack('a')), '', false, false, 'audio-lines']]), { cls: 'ghost' }), btn('expand', T('zoom_all'), zoomAll, { cls: 'ghost' }));
}
function drawMeter(db) {
  const h = meter.clientHeight, g = meter.getContext('2d'), css = getComputedStyle(root), v = (k) => css.getPropertyValue(k); meter.height = h; meter.dataset.h = h; const y = (d) => 8 + (1 - clamp((d + 60) / 60, 0, 1)) * (h - 16); g.fillStyle = v('--muted'); g.font = '9px "Segoe UI", sans-serif';
  for (const d of [0, -6, -12, -18, -24, -36, -48]) g.fillText(d, 1, y(d) + 3);
  db.forEach((d, i) => { const x = 18 + i * 8; g.fillStyle = v('--field') || v('--bg'); g.fillRect(x, 8, 6, h - 16); g.fillStyle = v('--acc'); g.fillRect(x, y(d), 6, h - 8 - y(d)); if (d > -3) { g.fillStyle = v('--danger'); g.fillRect(x, y(d), 6, y(-3) - y(d)); } });
}
export function zoomAll() { ST.zoom = clamp((scroll.clientWidth - 40) / Math.max(1, length()), 2, 1200); draw(); scroll.scrollLeft = 0; }
const free = (c) => !track(c.track)?.lock;
export function splitNow() { const t = ST.time, s = selected(), list = (s.length ? s : M().clips).filter((c) => free(c) && t > c.start + 1e-3 && t < end(c) - 1e-3); if (!list.length) return H.ui.toast(T('split_none')); edit(T('split'), () => { for (const c of list) split(clip(c.id), t); }); }
export function del(ripple) { const ids = new Set(selected().filter(free).map((c) => c.id)); if (!ids.size) return; edit(T('del'), () => remove(ids, ripple)); select([]); }
export function detach(c) { edit(T('detach'), (m) => { c = clip(c.id); const a = { ...JSON.parse(JSON.stringify(c)), id: H.anim.newId('mc'), track: null, props: {}, keys: {} }; const src = m.media[c.media], snd = { ...src, id: H.anim.newId('mm'), kind: 'audio' }; m.media[snd.id] = snd; a.media = snd.id; a.track = freeTrack('a', a.start, a.len); (c.props ||= {}).volume = 0; if (c.keys) delete c.keys.volume; m.clips.push(a); ST.sel = new Set([a.id]); }); emit('sel'); }

const drag = (e, move, up) => { lanes.setPointerCapture(e.pointerId); lanes.onpointermove = move; lanes.onpointerup = lanes.onpointercancel = () => { lanes.onpointermove = lanes.onpointerup = lanes.onpointercancel = null; up?.(); }; };
function down(e) {
  if (e.button) return; const d = e.target.closest('.mclip'), c = clip(d?.dataset.id), tool = e.target.dataset.t ? 'sel' : ST.tool;
  if (tool === 'hand') { const x = e.clientX, y = e.clientY, l = scroll.scrollLeft, t = scroll.scrollTop; return drag(e, (ev) => { scroll.scrollLeft = l + x - ev.clientX; scroll.scrollTop = t + y - ev.clientY; }); }
  if (tool === 'zoom') { const x = e.clientX - scroll.getBoundingClientRect().left, t = tAt(e); ST.zoom = clamp(ST.zoom * (e.altKey ? 1 / 1.6 : 1.6), 2, 1200); draw(); scroll.scrollLeft = t * ST.zoom - x; return; }
  if (tool === 'razor') { if (!c) return; const t = snap(tAt(e), new Set([c.id]), e), list = (e.shiftKey ? M().clips : [c]).filter((x) => free(x) && t > x.start + 1e-3 && t < end(x) - 1e-3); if (list.length) edit(T('split'), () => { for (const x of list) split(clip(x.id), t); }); return; }
  if (tool === 'fwd') { const t = tAt(e), lane = e.target.closest('.mlane')?.dataset.id; select(M().clips.filter((x) => end(x) > t && (!e.shiftKey || x.track === lane)).map((x) => x.id)); if (!ST.sel.size) return; }
  if (!c) { if (tool === 'fwd') return; if (!e.ctrlKey) select([]); setTime(snap(tAt(e), new Set(), e)); return; }
  if (e.target.dataset.t) { setTime(c.start + +e.target.dataset.t); }
  if (e.ctrlKey || e.metaKey) { const s = new Set(ST.sel); s.has(c.id) ? s.delete(c.id) : s.add(c.id); select([...s]); return; } if (!ST.sel.has(c.id)) select(c.id); if (!free(c)) return;
  if (tool === 'slip') { const j = JSON.stringify(c), x0 = e.clientX, src = c.type === 'media' && M().media[c.media]; if (src?.kind === 'image' || (c.type === 'char' && !c.anim)) return; let on_ = false; return drag(e, (ev) => { if (!on_) { if (Math.abs(ev.clientX - x0) < 3) return; on_ = true; H.doc.checkpoint(T('t_slip')); } const x = clip(c.id), o = JSON.parse(j), full = c.type === 'char' ? Infinity : c.type === 'cut' ? H.doc.animByName(c.anim)?.length || 0 : src?.dur || 0; x.in = +clamp(o.in - (ev.clientX - x0) / ST.zoom * o.speed, 0, Math.max(0, full - o.len * o.speed)).toFixed(4); draw(); emit('time'); }, () => on_ && changed()); }
  const side = e.target.classList.contains('h') ? (e.target.classList.contains('l') ? 'l' : 'r') : e.target.dataset.t ? 'k' : '', ripple = tool === 'ripple' && (side === 'l' || side === 'r'), t0 = tAt(e), kt = +e.target.dataset.t, x0 = e.clientX, y0 = e.clientY, ids = new Set(side ? [c.id] : selected().filter(free).map((x) => x.id)), before = new Map([...ids].map((id) => [id, JSON.stringify(clip(id))]));
  let moved = false; const lo = Math.min(...[...ids].map((id) => clip(id).start)), span = Math.max(...[...ids].map((id) => end(clip(id)))) - lo; const rest = ripple ? M().clips.filter((x) => x.track === c.track && x.start >= end(c) - 1e-4).map((x) => [x.id, x.start]) : [], len0 = c.len, st0 = c.start; lanes.setPointerCapture(e.pointerId);
  lanes.onpointermove = (ev) => {
    if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; if (!moved) { moved = true; H.doc.checkpoint(T(side ? 'trim' : 'move')); } const dt = tAt(ev) - t0; for (const [id, j] of before) Object.assign(clip(id), JSON.parse(j));
    const x = clip(c.id); if (side === 'l') trimStart(x, snap(x.start + dt, ids, ev)); else if (side === 'r') trimEnd(x, snap(end(x) + dt, ids, ev));
    else if (side === 'k') { const nt = clamp(frame(kt + dt), 0, x.len); for (const K of Object.values(x.keys)) { const y = K.find((q) => q.t === kt); if (y && !K.some((q) => q !== y && Math.abs(q.t - nt) < 1e-4)) y.t = nt; K.sort((a, b) => a.t - b.t); } }
    else { const by = snap(lo + dt, ids, ev, span) - lo, lane = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.mlane'), tr = lane && track(lane.dataset.id); for (const id of ids) clip(id).start = +Math.max(0, clip(id).start + by).toFixed(5); if (tr && ids.size === 1 && tr.kind === kindOf(x) && !tr.lock) x.track = tr.id; }
    if (ripple) { if (side === 'l') x.start = st0; for (const [id, t] of rest) clip(id).start = +Math.max(0, t + x.len - len0).toFixed(5); }   // the clips after it follow
    draw(); emit('time');
  };
  lanes.onpointerup = lanes.onpointercancel = () => { lanes.onpointermove = lanes.onpointerup = lanes.onpointercancel = null; if (!moved) return; if (side !== 'k' && !ripple) carve([...ids].map(clip)); changed(); };
}
function context(e) {
  e.preventDefault(); e.stopPropagation(); const c = clip(e.target.closest('.mclip')?.dataset.id); if (!c) return; if (!ST.sel.has(c.id)) select(c.id); const m = c.type === 'media' && M().media[c.media], u = +e.target.dataset.t;
  if (e.target.dataset.t) return H.ui.menu(e, [...H.anim.EASES.map(([v, l]) => [l, () => edit(T('ease'), () => { for (const K of Object.values(clip(c.id).keys)) for (const k of K) if (k.t === u) k.e = v; }), '', false, Object.values(c.keys).some((K) => K.some((k) => k.t === u && (k.e ?? 1) === v))]), null, [T('key_del'), () => edit(T('key_del'), () => { const x = clip(c.id); for (const k in x.keys) { const v = x.keys[k].find((q) => q.t === u)?.v; x.keys[k] = x.keys[k].filter((q) => q.t !== u); if (!x.keys[k].length) { delete x.keys[k]; (x.props ||= {})[k] = v; } } })]]);
  H.ui.menu(e, [[T('split'), splitNow, 'Ctrl+K', false, false, 'scissors'], ...(m?.kind === 'video' && hasSound(c) ? [[T('detach'), () => detach(c), '', false, false, 'unlink']] : []), ...(kindOf(c) === 'a' ? [[T('pan_edit'), () => A.pan(c), '', !A.panOk(c), false, 'audio-lines']] : []), ...(c.type === 'char' ? [[T('lip'), () => A.talk(c), '', false, false, 'mouth']] : []), ...(m ? [[T('relink'), () => A.relink(c), '', !m.path, false, 'replace']] : []), null, [T('del'), () => del(false), 'Del', false, false, 'trash-2'], [T('ripple'), () => del(true), 'Shift+Del', false, false, 'arrow-left-to-line']]);
}
function trackMenu(e, t) { const empty = !M().clips.some((c) => c.track === t.id); H.ui.menu(e, [[T('add_v'), () => edit(T('track'), () => addTrack('v')), '', false, false, 'plus'], [T('add_a'), () => edit(T('track'), () => addTrack('a')), '', false, false, 'plus'], null, [T(empty ? 'tr_del' : 'tr_del_full'), () => edit(T('track'), (m) => { m.tracks = m.tracks.filter((x) => x.id !== t.id); }), '', !empty || M().tracks.filter((x) => x.kind === t.kind).length < 2, false, 'trash-2']]); }
