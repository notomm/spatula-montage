// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The montage: P.doc.montage = { w, h, fps, bg, kit, tracks: [{ id, kind, name, off, lock }], media: { id: {...} }, clips: [...] }.
// tracks[0] is drawn last (the top one). A clip: { id, track, type: 'media' | 'char' | 'cut', start, len, in, speed, props, keys }.
// Key times count from the clip's start, so keys travel with it. The project's own undo covers all of this.
import { H, clamp, emit } from './host.js';
import { FXPROPS } from './fx.js';

export const PROPS = { x: [0, 1], y: [0, 1], scale: [1, 0.01, 0], rotation: [0, 1], opacity: [1, 0.01, 0, 1], volume: [1, 0.01, 0, 4], ...FXPROPS };   // default, step, min, max
export const ST = { time: 0, playing: false, sel: new Set(), zoom: 60, snap: true, quality: 0.5, tool: 'sel', target: { v: 'v1', a: 'a1' }, focus: 'prog' };
const nid = (p) => H.anim.newId(p);
export const blank = () => ({ w: 1920, h: 1080, fps: 30, bg: '#000000', kit: null, media: {}, clips: [], tracks: [['v', 'V3'], ['v', 'V2'], ['v', 'V1'], ['a', 'A1'], ['a', 'A2']].map(([kind, name]) => ({ id: name.toLowerCase(), kind, name })) });
export const M = () => H.P.doc?.montage || EMPTY; const EMPTY = blank();
export const editM = () => (H.P.doc.montage ||= blank());
export const edit = (label, fn) => { H.doc.checkpoint(label); const r = fn(editM()); changed(); return r; };
export const changed = () => { H.doc.markDirty('montage'); emit('edit'); };
export const clip = (id) => M().clips.find((c) => c.id === id);
export const track = (id) => M().tracks.find((t) => t.id === id);
export const selected = () => M().clips.filter((c) => ST.sel.has(c.id));
export const only = () => { const s = selected(); return s.length === 1 ? s[0] : null; };
export const end = (c) => c.start + c.len;
export const length = () => M().clips.reduce((m, c) => Math.max(m, end(c)), 0);
export const select = (ids) => { ST.sel = new Set([].concat(ids || [])); emit('sel'); };
export const frame = (t) => Math.round(t * M().fps) / M().fps;
export const kindOf = (c) => (c.type === 'media' && M().media[c.media]?.kind === 'audio' ? 'a' : 'v');
export const hasSound = (c) => (c.type === 'media' ? M().media[c.media]?.kind !== 'image' : c.type === 'cut');

// ---------- values and keys ----------
export function value(c, k, t) {
  const K = c.keys?.[k]; if (!K?.length) return c.props?.[k] ?? PROPS[k][0];
  const u = t - c.start; if (u <= K[0].t) return K[0].v; const z = K[K.length - 1]; if (u >= z.t) return z.v;
  let i = 0; while (K[i + 1].t <= u) i++; const a = K[i], b = K[i + 1]; return a.v + (b.v - a.v) * H.anim.ease((u - a.t) / (b.t - a.t), a.e ?? 1);
}
export function fade(c, t) { const u = t - c.start, a = c.fadeIn || 0, b = c.fadeOut || 0; return Math.min(a > 0 ? clamp(u / a, 0, 1) : 1, b > 0 ? clamp((c.len - u) / b, 0, 1) : 1); }
export const keyAt = (c, k, t) => c.keys?.[k]?.find((x) => Math.abs(x.t - (t - c.start)) < 0.5 / M().fps);
/** set a property: a key at t when the property is animated (as in Premiere), else its plain value */
export function setValue(c, k, v, t) { const [, , lo = -Infinity, hi = Infinity] = PROPS[k]; v = clamp(v, lo, hi); if (c.keys?.[k]?.length) putKey(c, k, v, t); else (c.props ||= {})[k] = v; }
export function putKey(c, k, v, t) { const x = keyAt(c, k, t); if (x) { x.v = v; return; } const K = ((c.keys ||= {})[k] ||= []); K.push({ t: +(t - c.start).toFixed(4), v, e: 1 }); K.sort((a, b) => a.t - b.t); }
export function toggleKey(c, k, t) { const x = keyAt(c, k, t); if (!x) return putKey(c, k, value(c, k, t), t); const v = x.v; c.keys[k] = c.keys[k].filter((y) => y !== x); if (!c.keys[k].length) { delete c.keys[k]; (c.props ||= {})[k] = v; } }

// ---------- clips ----------
export const newClip = (o) => ({ id: nid('mc'), type: 'media', start: 0, len: 3, in: 0, speed: 1, props: {}, ...o });
/** how much source a clip can still show: a movie or sound ends, pictures and characters do not */
export function maxLen(c) { if (c.type === 'media') { const m = M().media[c.media]; return m && m.kind !== 'image' && m.dur ? Math.max(0.04, (m.dur - c.in) / c.speed) : Infinity; } if (c.type === 'cut') { const a = H.doc.animByName(c.anim); return a ? Math.max(0.04, (a.length - c.in) / c.speed) : Infinity; } return Infinity; }
/** cut dt off the front of a clip; its keys stay where they are in time */
export function trimStart(c, start) {
  let d = start - c.start; const free = c.type === 'char' || (c.type === 'media' && M().media[c.media]?.kind === 'image'); if (!free) d = Math.max(d, -c.in / c.speed); d = clamp(d, -c.start, c.len - 1 / M().fps);
  c.start = +(c.start + d).toFixed(5); c.len = +(c.len - d).toFixed(5); if (!(c.type === 'media' && free)) c.in = +(c.in + d * c.speed).toFixed(5); for (const K of Object.values(c.keys || {})) for (const x of K) x.t = +(x.t - d).toFixed(4);
}
export function trimEnd(c, t) { c.len = +clamp(t - c.start, 1 / M().fps, maxLen(c)).toFixed(5); }
export function split(c, t) {
  if (t <= c.start + 1e-3 || t >= end(c) - 1e-3) return null; const b = JSON.parse(JSON.stringify(c)); b.id = nid('mc'); trimStart(b, t); c.len = +(t - c.start).toFixed(5); c.fadeOut = 0; b.fadeIn = 0; delete b.link; M().clips.push(b); return b;
}
/** Premiere's overwrite: what lies under the placed clips on their tracks is trimmed, split or removed */
export function carve(placed) {
  const ids = new Set(placed.map((c) => c.id)), m = M();
  for (const p of placed) for (const c of [...m.clips]) { if (ids.has(c.id) || c.track !== p.track || end(c) <= p.start + 1e-4 || c.start >= end(p) - 1e-4) continue;
    if (c.start < p.start && end(c) > end(p)) { split(c, end(p)); c.len = +(p.start - c.start).toFixed(5); } else if (c.start < p.start) c.len = +(p.start - c.start).toFixed(5); else if (end(c) > end(p)) trimStart(c, end(p)); else m.clips = m.clips.filter((x) => x !== c); }
}
export function remove(ids, ripple) { const m = M(), gone = m.clips.filter((c) => ids.has(c.id)); m.clips = m.clips.filter((c) => !ids.has(c.id)); if (ripple) for (const g of gone.sort((a, b) => b.start - a.start)) for (const c of m.clips) if (c.track === g.track && c.start >= g.start - 1e-4) c.start = Math.max(0, +(c.start - g.len).toFixed(5)); }
/** make room at t for an insert edit: everything after it moves right by len (locked tracks stay) */
export function openGap(t, len) { for (const c of [...M().clips]) { if (track(c.track)?.lock) continue; const b = c.start < t - 1e-4 && end(c) > t + 1e-4 ? split(c, t) : c.start >= t - 1e-4 ? c : null; if (b) b.start = +(b.start + len).toFixed(5); } }
/** Lift (leave a gap) or Extract (close it): empty the time a-b on every unlocked track */
export function clearRange(a, b, close) { const m = M(), open = (c) => !track(c.track)?.lock; for (const t of m.tracks) if (!t.lock) carve([{ id: '-', track: t.id, start: a, len: b - a }]); if (close) for (const c of m.clips) if (open(c) && c.start >= b - 1e-4) c.start = +(c.start - (b - a)).toFixed(5); }
/** the In / Out range of the program, else the whole montage */
export const range = () => { const k = M().mark || {}, L = length(), a = Math.min(k.a ?? 0, L), b = Math.min(k.b ?? L, L); return b > a ? [a, b] : [0, L]; };
export function mark(k, t) { const m = editM(), x = (m.mark ||= {}); if (t == null) delete x[k]; else x[k] = t; if (k === 'a' && x.b <= t) delete x.b; if (k === 'b' && x.a >= t) delete x.a; changed(); }
export const targetOf = (kind) => { const l = M().tracks.filter((t) => t.kind === kind); return (l.find((t) => t.id === ST.target[kind]) || (kind === 'v' ? l[l.length - 1] : l[0]))?.id; };
export function addTrack(kind) { const m = editM(), n = m.tracks.filter((t) => t.kind === kind).length + 1, t = { id: nid('mt'), kind, name: (kind === 'v' ? 'V' : 'A') + n }; if (kind === 'v') m.tracks.unshift(t); else m.tracks.push(t); return t; }
/** a track with room at that time: the asked one, else the lowest free one, else a new one */
export function freeTrack(kind, start, len, want) {
  const m = editM(), ok = (t) => !t.lock && !m.clips.some((c) => c.track === t.id && c.start < start + len - 1e-4 && end(c) > start + 1e-4), w = want && track(want); if (w && w.kind === kind && !w.lock) return w.id;
  const list = m.tracks.filter((t) => t.kind === kind); if (kind === 'v') list.reverse(); return (list.find(ok) || addTrack(kind)).id;
}
