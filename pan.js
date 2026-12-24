// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Edit in Pan. Pan opens .pan projects (not sounds), so the clip travels as a small .pan with the sound on a track, trimmed as in
// the montage. Pan alone can play its effects back, so what comes home is the WAV exported from Pan: Montage watches that file.
import { H, emit } from './host.js';
import { M, edit, clip, editM } from './model.js';
import { bytesOf, addMedia, extOf } from './media.js';
import { KIT, ensureKit, join } from './kit.js';
import { T } from './i18n.js';

export const PAN = { exe: null, name: 'Pan' };
/** Pan writes itself into the suite's registry (Kitchen/apps/pan.json) when it starts */
export async function detectPan() {
  PAN.exe = null; if (H.N) try { const s = /\\/.test(H.info.data) ? '\\' : '/', root = H.info.data.replace(/[\\/]+$/, '').split(/[\\/]/).slice(0, -2).join(s), j = JSON.parse(new TextDecoder().decode(await H.N.readFile([root, 'Kitchen', 'apps', 'pan.json'].join(s)))); if (j.exe && (await H.N.statFile(j.exe)).exists) PAN.exe = j.exe; } catch { /* not installed */ }
  emit('pan');
}
function panProject(c, m, bytes, name) {
  const asset = 'montage', ext = extOf(m.name), doc = { format: 'pan-project', version: 2, name, app: 'Pan', created: Date.now(), workspace: 'mix', assets: { [asset]: { name: m.name.replace(/\.\w+$/, ''), file: `media/${asset}.${ext}`, meta: {} } },
    mixer: { bpm: 120, sig: 4, tracks: [{ id: 't_montage', type: 'audio', name: 'Montage', color: '#5ebf56', vol: 0, pan: 0, mute: false, solo: false, arm: false, monitor: false, inCh: 0, fx: [], clips: [{ id: 'c_montage', asset, start: 0, offset: c.in, len: +(c.len * c.speed).toFixed(4), gain: 0, rate: 1, fadeIn: 0, fadeOut: 0, name }] }], master: { vol: 0, pan: 0, fx: [] }, buses: [], loop: { on: false, a: 0, b: 8 }, metro: false, zoom: 60, th: 72, snap: 'beat', pos: 0 } };
  return H.Z.zipSync({ 'project.json': H.Z.strToU8(JSON.stringify(doc)), [`media/${asset}.${ext}`]: bytes }, { level: 0 });
}
export async function editInPan(c) {
  if (!PAN.exe) return; let L = c.link;
  if (!L || !(await H.N.statFile(L.pan)).exists) {   // an earlier Pan project of this clip is opened again, never overwritten
    await ensureKit(); const m = M().media[c.media], name = H.ui.safeName(m.name.replace(/\.\w+$/, '')) + ' ' + c.id.slice(-4), dir = join(KIT.dir, 'Pan', name); L = { pan: join(dir, name + '.pan'), wav: join(dir, name + '.wav'), live: true, seen: 0 };
    await H.N.writeFile(L.pan, panProject(c, m, await bytesOf(m), name)); L.made = (await H.N.statFile(L.pan)).mtime; edit(T('pan_edit'), () => { clip(c.id).link = L; });
  }
  const why = await H.N.openPath(L.pan);   // .pan files open in Pan; a portable Pan may not be registered for them
  if (why) { await H.N.openPath(PAN.exe); H.N.showItem(L.pan); H.ui.toast(T('pan_assoc'), 'warn'); }
  emit('pan');
}
const base = (p) => p.split(/[\\/]/).pop();
export async function resync(c) {
  const L = c.link, st = await H.N.statFile(L.wav); if (!st.exists) throw new Error(T('pan_nowav')); const m0 = await H.N.readFile(L.wav);
  H.doc.checkpoint(T('pan_sync')); let m; try { m = await addMedia({ name: base(L.wav), bytes: m0 }); } catch (e) { H.P.undo.pop(); throw e; }
  c = clip(c.id); if (!c) return; const old = c.media, first = !c.link.synced; c.media = m.id; c.link.seen = st.mtime; c.link.synced = true;
  if (first) { c.in = 0; c.len = +(m.dur / c.speed).toFixed(4); } else c.len = +Math.min(c.len, Math.max(0.04, (m.dur - c.in) / c.speed)).toFixed(4);
  if (!first && !M().clips.some((x) => x.media === old)) { const o = M().media[old]; delete editM().media[old]; if (o?.asset) delete H.P.doc.assets[o.asset]; }   // the bytes stay for undo, as Spatula does
  H.doc.markDirty('montage'); emit('edit'); H.ui.toast(T('pan_done', { name: base(L.wav) }));
}
/** state of a link: 'wait' (nothing exported yet), 'saved' (edited in Pan, not exported), 'new' (a newer WAV), 'ok' */
export async function linkState(c) { const L = c.link, [w, p] = await Promise.all([H.N.statFile(L.wav), H.N.statFile(L.pan)]); const state = w.exists && w.mtime > L.seen + 1 ? 'new' : p.exists && p.mtime > Math.max(L.made || 0, w.mtime || 0) + 1500 ? 'saved' : L.synced ? 'ok' : 'wait'; return { state, size: w.size, mtime: w.mtime }; }
export const STATE = new Map(); const sizes = new Map(); let looking = false;
export async function watchLinks() {
  if (looking || !H.N) return; looking = true; try { for (const c of M().clips.filter((x) => x.link)) { const s = await linkState(c), was = STATE.get(c.id); STATE.set(c.id, s.state);
    if (s.state === 'new' && c.link.live) { const k = s.size + '|' + s.mtime; if (sizes.get(c.id) === k) { sizes.delete(c.id); await resync(c).catch((e) => { const x = clip(c.id); if (x?.link) x.link.seen = s.mtime; H.ui.toast(e.message === 'codec' ? T('e_codec', { name: base(c.link.wav) }) : e.message, 'warn'); }); STATE.set(c.id, 'ok'); } else sizes.set(c.id, k); }   // wait until Pan has finished writing
    if (was !== STATE.get(c.id)) emit('pan'); } } finally { looking = false; }
}
