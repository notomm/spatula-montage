// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Characters and cutscenes as clips. Spatula poses the rig (its own clips, faces and Animation tracks); the character is then
// drawn with a transparent background by a small renderer of our own, so it can stand on footage and be moved like a picture.
import { H } from './host.js';
import { edit, end, kindOf, M } from './model.js';
import { soundOf } from './media.js';
import { T } from './i18n.js';

let gl = null, scene = null, key = null; const boxes = new Map(), flats = new Map();
export const cast = () => (H.P.doc ? H.kits.characters() : []);
export const clipsOf = (o) => H.P.doc.anims.filter((a) => a.name !== 'RESET' && !a.cutscene && H.doc.clipsFor(o.id).includes(a));
const loops = (a) => a.loop && a.loop !== 'none';
export const animTime = (a, u) => (loops(a) ? u % Math.max(1e-3, a.length) : Math.min(u, a.length));
function setup() {
  const Q = H.THREE; gl = new Q.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setClearColor(0, 0); gl.outputColorSpace = Q.SRGBColorSpace;
  scene = new Q.Scene(); scene.add(new Q.HemisphereLight(0xffffff, 0x444455, 2.2)); key = new Q.DirectionalLight(0xffffff, 1.7); scene.add(key, key.target);   // the same light as Spatula's sprite sheets
}
/** the character of a clip at time t (from the clip's start), filling a w × h picture; null while its model loads */
export function drawChar(c, u, w, h) {
  const o = H.doc.obj(c.obj), e = o && H.vp.entryOf(o); if (!e || (o.type === 'model' && !e.inst)) return null; if (!gl) setup();
  const dim = H.doc.is2D(o) ? '2d' : '3d', body = H.doc.animByName(c.anim), face = c.face && H.doc.animByName(c.face.anim), V = H.vp.VP, layers = [], s = c.in + u * c.speed, keep = [V.layers, V.rest];
  const fu = face ? s - c.face.at : -1, talking = face && fu >= 0 && fu <= face.length, own = talking && new Set(face.tracks.map((t) => t.type + t.path));
  if (body) layers.push({ anim: own ? { ...body, tracks: body.tracks.filter((t) => !own.has(t.type + t.path)) } : body, t: animTime(body, s), w: 1 }); if (talking) layers.push({ anim: face, t: fu, w: 1 });
  const root = e.group, home = root.parent, vis = root.visible;
  try {
    const bk = [o.id, c.anim, H.P.doc.anims.length, JSON.stringify(o.props)].join('|'); let box = boxes.get(bk);
    if (!box) { V.rest = false; box = H.sheet.subjectBox(dim, o.id, body ? [body] : []); boxes.set(bk, box); if (boxes.size > 40) boxes.delete(boxes.keys().next().value); }
    V.layers = () => layers; V.rest = false; H.vp.worldBox(o.id);   // this is what poses the rig
    const { camera, target } = H.sheet.makeCamera(dim, box, { pitch: c.pitch || 0, yaw: c.yaw || 0, proj: 'persp', fov: 30, margin: 0.06, zoom: 1 }, '', w / h);
    if (dim === '3d') { key.position.copy(camera.position).add(new H.THREE.Vector3(-3, 4, 0)); key.target.position.copy(target); key.target.updateMatrixWorld(); }
    if (gl.domElement.width !== w || gl.domElement.height !== h) gl.setSize(w, h, false);
    scene.add(root); root.visible = true; gl.render(scene, camera); return gl.domElement;
  } finally { root.visible = vis; home?.add(root); [V.layers, V.rest] = keep; H.vp.invalidate(); }
}
/** a Director cutscene as one picture, through its own cameras and cuts */
export function flat(a) { const k = JSON.stringify(a) + a.tracks.map((t) => (t.type === 'animation' ? t.keys.map((x) => JSON.stringify(H.doc.animByName(x.anim)?.tracks.length)) : '')).join(); const f = flats.get(a.name); if (f?.k === k) return f.a; const n = H.cut.flatten(a); flats.set(a.name, { k, a: n }); return n; }
export function drawCut(c, u, w, h) {
  const a = H.doc.animByName(c.anim); if (!a) return null; const V = H.vp.VP, keep = V.layers, t = Math.min(a.length, c.in + u * c.speed), f = flat(a), mode = (H.P.doc.director?.mode || '3d').startsWith('2d') ? '2d' : '3d';
  try { V.layers = () => [{ anim: f, t, w: 1 }]; return H.vp.renderShot(w, h, { cam3: H.cut.camAt(a, t, 'camera3d'), cam2: H.cut.camAt(a, t, 'camera2d'), mode }); } finally { V.layers = keep; H.vp.invalidate(); }
}
/** lip-sync: the character's mouth follows the sound clip that overlaps it most (Spatula's own analysis and mouth shapes) */
export const voiceFor = (c) => M().clips.filter((x) => kindOf(x) === 'a' && x.start < end(c) && end(x) > c.start).sort((a, b) => Math.min(end(b), end(c)) - Math.max(b.start, c.start) - (Math.min(end(a), end(c)) - Math.max(a.start, c.start)))[0];
export async function talk(c) {
  const o = H.doc.obj(c.obj), v = voiceFor(c); if (!v) throw new Error(T('lip_none')); if (!H.lips.lipTarget(o)) throw new Error(T('lip_mouth', { name: o.name }));
  const b = await soundOf(M().media[v.media]); if (!b) throw new Error(T('lip_none')); const sr = b.sampleRate, from = Math.floor(v.in * sr), n = Math.min(b.length - from, Math.floor(v.len * v.speed * sr));
  const part = new AudioBuffer({ length: Math.max(1, n), sampleRate: sr, numberOfChannels: b.numberOfChannels }); for (let i = 0; i < b.numberOfChannels; i++) part.copyToChannel(b.getChannelData(i).subarray(from, from + n), i);
  const fps = H.P.doc.fps || 30, cues = H.lips.analyseSimple(part, fps).map((q) => ({ ...q, t: q.t / v.speed * c.speed })); if (!cues.some((q) => q.v !== 'sil')) throw new Error(T('lip_silent'));
  edit(T('lip'), () => { const old = c.face?.anim, name = H.doc.uniqueAnimName(`${o.name} lips ${M().media[v.media].name.replace(/\.\w+$/, '')}`), a = H.anim.newAnimation(name, { length: +(part.duration / v.speed * c.speed + 1 / fps).toFixed(3) }); a.owner = o.id; a.face = true; H.P.doc.anims.push(a);
    if (!H.lips.writeLips(o, a, cues, 0, fps).length) { H.P.doc.anims.pop(); throw new Error(T('lip_mouth', { name: o.name })); }
    if (old && !M().clips.some((x) => x !== c && x.face?.anim === old)) H.P.doc.anims = H.P.doc.anims.filter((x) => x.name !== old);
    c.face = { anim: name, at: +(c.in + (v.start - c.start) * c.speed).toFixed(4) }; });
}
