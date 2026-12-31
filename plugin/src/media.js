// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Files: movies are linked by path (they can be huge), pictures and sounds are kept inside the .spat like other assets.
// Montage's assets have kind 'video' in P.doc.assets, so Spatula's Assets panel neither lists nor clears them as unused.
import { H, emit } from './host.js';
import { M, editM } from './model.js';

export const EXT = { video: ['mp4', 'm4v', 'mov', 'webm'], image: ['png', 'jpg', 'jpeg', 'webp'], audio: ['wav', 'mp3', 'ogg'], kit: ['skit', 'sanim'] };
export const extOf = (n) => String(n).split('.').pop().toLowerCase();
export const kindOfFile = (n) => Object.keys(EXT).find((k) => EXT[k].includes(extOf(n)));
const base = (p) => String(p).split(/[\\/]/).pop();
const urls = new Map(), bmps = new Map(), bufs = new Map(), vids = new Map();   // media key -> loaded thing
export const missing = new Set();
const keyOf = (m) => m.asset || m.path;
export async function bytesOf(m) { if (m.asset) { const b = H.doc.BLOBS.get(m.asset); if (!b) throw new Error('gone'); return b; } return H.N.readFile(m.path); }
export function urlOf(m) { const k = keyOf(m); if (!urls.has(k)) urls.set(k, bytesOf(m).then((b) => URL.createObjectURL(new Blob([b])), (e) => { missing.add(k); urls.delete(k); emit('media'); throw e; })); return urls.get(k); }
export const isMissing = (m) => missing.has(keyOf(m));

export function store(name, bytes) { const id = H.anim.newId('a'), ext = extOf(name); H.P.doc.assets[id] = { name, kind: 'video', file: `assets/${id}.${ext}`, size: bytes.length, meta: { montage: true } }; H.doc.BLOBS.set(id, bytes); return id; }
const probeVideo = (url) => new Promise((res, rej) => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = () => { if (isFinite(v.duration)) return res(v); v.currentTime = 1e7; v.ondurationchange = () => isFinite(v.duration) && res(v); }; v.onerror = () => rej(new Error('codec')); v.src = url; });

/** f: { name, path?, file?, bytes? } -> a media entry in the montage. The caller made the undo step. */
export async function addMedia(f) {
  const name = base(f.name || f.path), kind = kindOfFile(name), m = { id: H.anim.newId('mm'), name, kind }; if (!EXT[kind] || kind === 'kit') throw new Error('type');
  const path = f.path || (f.file && H.N?.pathForFile(f.file)) || '';
  if (kind === 'video' && path) { m.path = path; const had = Object.values(M().media).find((x) => x.path === path); if (had) return had; if (f.file) urls.set(path, Promise.resolve(URL.createObjectURL(f.file))); }
  else m.asset = store(name, f.bytes || (f.file ? new Uint8Array(await f.file.arrayBuffer()) : await H.N.readFile(path)));
  try {
    if (kind === 'image') { const b = await bitmapOf(m, true); [m.w, m.h] = [b.width, b.height]; } else if (kind === 'audio') m.dur = +(await bufferOf(m, true)).duration.toFixed(3);
    else { const v = await probeVideo(await urlOf(m)); Object.assign(m, { w: v.videoWidth, h: v.videoHeight, dur: +v.duration.toFixed(3) }); }
  } catch (e) { if (m.asset) { delete H.P.doc.assets[m.asset]; H.doc.BLOBS.delete(m.asset); } throw new Error(e.message === 'gone' ? 'gone' : 'codec'); }
  editM().media[m.id] = m; return m;
}
const later = (map, k, make, wait) => { if (!map.has(k)) { const p = make().then((v) => { map.set(k, v); emit('media'); return v; }, (e) => { map.set(k, null); if (wait) { map.delete(k); throw e; } }); map.set(k, p); } const v = map.get(k); return wait ? Promise.resolve(v) : v instanceof Promise ? null : v; };
export const bitmapOf = (m, wait) => later(bmps, keyOf(m), async () => createImageBitmap(new Blob([await bytesOf(m)])), wait);
/** the sound of a media, decoded (null while loading, or when a movie has none) */
export const bufferOf = (m, wait) => later(bufs, keyOf(m), async () => { const b = await bytesOf(m); return new OfflineAudioContext(2, 1, 48000).decodeAudioData(b.slice().buffer); }, wait);
export async function soundOf(m) { try { return await bufferOf(m, true); } catch { return null; } }
export const peaks = new Map();
export function peaksOf(m) { const k = keyOf(m); if (peaks.has(k)) return peaks.get(k); const b = bufferOf(m); if (!b) return null; const d = b.getChannelData(0), n = Math.ceil(b.duration * 100), st = d.length / n, out = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let j = Math.floor(i * st); j < (i + 1) * st; j += 8) v = Math.max(v, Math.abs(d[j] || 0)); out[i] = v; } peaks.set(k, out); return out; }

// one <video> for each movie clip, made when it is first needed
export function videoOf(c, m) {
  let v = vids.get(c.id); if (v && v.key !== keyOf(m)) { drop(c.id); v = null; }
  if (!v) { const e = document.createElement('video'); e.muted = true; e.preload = 'auto'; e.playsInline = true; v = { e, key: keyOf(m) }; vids.set(c.id, v); urlOf(m).then((u) => { e.src = u; }, () => {}); for (const ev of ['seeked', 'loadeddata']) e.addEventListener(ev, () => emit('media')); }
  return v.e;
}
const thumbs = new Map();
/** a small picture of a movie or an image for the Project panel (null until it is made) */
export function thumbOf(m) {
  const k = keyOf(m); if (thumbs.has(k)) return thumbs.get(k); thumbs.set(k, null); const c = document.createElement('canvas'), put = (x, w, h) => { const f = Math.min(160 / w, 90 / h); c.width = Math.max(1, w * f); c.height = Math.max(1, h * f); c.getContext('2d').drawImage(x, 0, 0, c.width, c.height); thumbs.set(k, c.toDataURL('image/webp', 0.7)); emit('media'); };
  if (m.kind === 'image') bitmapOf(m, true).then((b) => put(b, b.width, b.height), () => {}); else urlOf(m).then((u) => { const v = document.createElement('video'); v.muted = true; v.src = u; v.onloadedmetadata = () => { v.currentTime = Math.min(1, m.dur / 3); }; v.onseeked = () => { put(v, v.videoWidth, v.videoHeight); v.onseeked = null; v.removeAttribute('src'); v.load(); }; }, () => {}); return null;
}
function drop(id) { const v = vids.get(id); if (v) { v.e.pause(); v.e.removeAttribute('src'); v.e.load(); vids.delete(id); } }
export function tidyVideos(keep) { for (const id of vids.keys()) if (!keep.has(id)) drop(id); }
export const pauseVideos = () => { for (const v of vids.values()) v.e.pause(); };
export function forgetAll() { for (const id of [...vids.keys()]) drop(id); for (const u of urls.values()) u.then((x) => URL.revokeObjectURL(x), () => {}); for (const m of [urls, bmps, bufs, peaks, missing, thumbs]) m.clear(); }
export function relink(m, path) { missing.delete(keyOf(m)); m.path = path; m.name = base(path); }
