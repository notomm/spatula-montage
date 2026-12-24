// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The renders kit: a local folder with the finished videos and a renders.json that lists them. Made the first time Montage
// opens a project that has none: next to a saved project, else in SpatulaData/Renders. It also holds the sounds sent to Pan.
import { H, emit } from './host.js';
import { editM, M } from './model.js';

export const KIT = { dir: '', items: [], error: '' };
const sep = () => (/\\/.test(H.info.data) ? '\\' : '/'), dirOf = (p) => p.replace(/[\\/][^\\/]*$/, ''), read = async (dir) => { const f = dir + sep() + 'renders.json'; if (!(await H.N.statFile(f)).exists) return null; try { const j = JSON.parse(new TextDecoder().decode(await H.N.readFile(f))); return j.format === 'spatula-renders-kit' ? j : null; } catch { return null; } };
export const join = (...a) => a.join(sep());
const save = () => H.N.writeFile(join(KIT.dir, 'renders.json'), new TextEncoder().encode(JSON.stringify({ format: 'spatula-renders-kit', version: 1, project: H.P.doc.name, items: KIT.items }, null, 1)));
let busy = null;
export const ensureKit = () => (busy ||= ensure().catch((e) => { KIT.error = e.message; }).finally(() => { busy = null; emit('kit'); }));
async function ensure() {
  if (!H.N || !H.P.doc) return; const name = H.ui.safeName(H.P.doc.name), beside = H.P.path && join(dirOf(H.P.path), name + ' Renders'), home = join(H.info.data.replace(/[\\/]+$/, ''), 'Renders', name); KIT.error = '';
  for (const dir of [M().kit, beside, home].filter(Boolean)) { const j = await read(dir); if (j) { KIT.dir = dir; KIT.items = j.items || []; bind(); return; } }
  KIT.dir = beside || home; KIT.items = []; await save(); bind();
}
const bind = () => { editM().kit = KIT.dir; };   // not an edit by the user: no undo step, and the project is not marked as changed
export async function addRender(r, fmt) { await ensureKit(); const d = new Date(), p = (x) => String(x).padStart(2, '0'), file = `${H.ui.safeName(H.P.doc.name)} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.${fmt}`; await H.N.writeFile(join(KIT.dir, file), r.bytes); KIT.items.unshift({ file, w: r.w, h: r.h, fps: r.fps, dur: +r.dur.toFixed(2), when: d.toISOString() }); await save(); emit('kit'); return join(KIT.dir, file); }
