// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The only file that touches Spatula's own modules. The documented plug-in API (docs/PLUGINS.md) has no workspaces, docks or
// rendering, so these come from Spatula itself; that is why this plug-in is GPL (PLUGIN-EXCEPTION.md). If an update renames
// something, activation stops with a clear message.
export const H = {};
const FILES = { ui: 'ui.js', icons: 'icons.js', doc: 'core/doc.js', anim: 'core/anim.js', cut: 'core/cutscene.js', layout: 'layout.js', vp: 'viewport.js', kits: 'kits.js', kitpanel: 'kitpanel.js', lips: 'lipsync.js', sheet: 'spritesheet.js', tl: 'timeline.js', video: 'io/render.js', bridge: 'bridge.js' };
const NEED = { ui: 'toast ask menu menuAt esc safeName fileDialog openDocs setSetting SET NATIVE', icons: 'ic', doc: 'P BLOBS on emit checkpoint markDirty obj animByName uniqueAnimName clipsFor is2D', anim: 'ease EASES newId newAnimation', cut: 'cutscenes camAt flatten',
  layout: 'EDITORS registerWorkspace registerPanel renderTabs currentWs showPanel', vp: 'VP renderShot worldBox entryOf invalidate', kits: 'characters', kitpanel: 'openKitBytes', lips: 'analyseSimple writeLips lipTarget', sheet: 'subjectBox makeCamera', tl: 'stop', video: 'canMp4', bridge: 'info' };
export async function loadHost(api) {
  const at = (f) => import(new URL(f, document.baseURI).href), keys = Object.keys(FILES);
  const mods = await Promise.all(keys.map((k) => at('js/' + FILES[k]))); keys.forEach((k, i) => { H[k] = mods[i]; });
  const missing = keys.flatMap((k) => NEED[k].split(' ').filter((n) => !(n in H[k])));
  if (missing.length) throw new Error(`this version of Spatula changed (${missing.join(', ')}). Update the Montage plug-in.`);
  Object.assign(H, { api, at, THREE: await at('vendor/three.module.js'), Z: await at('vendor/jsm/libs/fflate.module.js'), P: H.doc.P, N: H.ui.NATIVE, info: await H.bridge.info() });
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
export const esc = (s) => H.ui.esc(s);
export const ic = (n, s = 14) => H.icons.ic(n, s);
// bus of this plug-in: 'edit' (the montage changed), 'sel', 'time', 'play', 'media', 'kit', 'pan'
const L = {}; export const on = (ev, f) => { (L[ev] ||= []).push(f); }; export const emit = (ev, ...a) => { for (const f of L[ev] || []) f(...a); };
