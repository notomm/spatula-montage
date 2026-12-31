// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// The effects of a clip, always applied in this order. c.fx = { blur: 1 (on) | 0 (off) }, one of each; their numbers are ordinary
// properties (c.props / c.keys), so keys, splitting and undo need nothing special; colours and switches are in c.fxo.
// A property: [default, step, min, max], then how it is shown: [unit, factor, drag step].
export const FX = {
  hold: { p: { holdN: [[2, 1, 1, 12], ['f', 1, 0.05]] }, skip: 'video' },
  squash: { p: { squashA: [[-0.15, 0.01, -0.8, 2], ['%', 100, 0.5]] } },
  shake: { p: { shakeA: [[20, 1, 0, 500], ['px', 1, 0.5]], shakeS: [[4, 0.1, 0, 30], ['Hz', 1, 0.05]] } },
  color: { p: { colB: [[1, 0.01, 0, 4], ['%', 100, 0.5]], colC: [[1, 0.01, 0, 4], ['%', 100, 0.5]], colS: [[1, 0.01, 0, 4], ['%', 100, 0.5]] } },
  tint: { p: { tintA: [[0.5, 0.01, 0, 1], ['%', 100, 0.5]] }, color: '#ffffff' },
  blur: { p: { blurR: [[12, 0.5, 0, 200], ['px', 1, 0.25]] }, edge: true },
  outline: { p: { outW: [[10, 0.5, 0, 100], ['px', 1, 0.25]] }, color: '#ffffff' },
  shadow: { p: { shX: [[16, 1, -500, 500], ['px', 1, 0.5]], shY: [[16, 1, -500, 500], ['px', 1, 0.5]], shR: [[10, 0.5, 0, 200], ['px', 1, 0.25]], shA: [[0.5, 0.01, 0, 1], ['%', 100, 0.5]] }, color: '#000000' },
  iris: { p: { irisR: [[1, 0.01, 0, 1], ['%', 100, 0.5]], irisX: [[0, 1], ['px', 1, 1]], irisY: [[0, 1], ['px', 1, 1]] }, color: '#000000' },
};
const all = (i) => Object.fromEntries(Object.values(FX).flatMap((f) => Object.entries(f.p).map(([k, v]) => [k, v[i]])));
export const FXPROPS = all(0), FXSPEC = all(1);
const tone = (c, id) => c.fxo?.[id] || FX[id].color;
export function drop(c, id) { delete c.fx[id]; for (const k in FX[id].p) { delete c.props?.[k]; delete c.keys?.[k]; } delete c.fxo?.[id]; if (id === 'blur') delete c.fxo?.edge; }
/** is a picture free of transparent parts? */
export function solid(img) { if (!img) return false; const x = new OffscreenCanvas(16, 16).getContext('2d'); x.drawImage(img, 0, 0, 16, 16); return x.getImageData(0, 0, 16, 16).data.every((v, i) => i % 4 < 3 || v > 250); }

/** the time a clip is drawn at: Hold Frames repeats each drawing for n frames */
export function held(c, t, fps, val) { if (!c.fx?.hold) return t; const n = Math.max(1, Math.round(val('holdN'))); return c.start + Math.floor(Math.floor((t - c.start) * fps + 1e-3) / n) * n / fps; }
/** what the motion effects add to a clip's place */
export function motion(c, u, val) {
  const o = { x: 0, y: 0, r: 0, sx: 1, sy: 1 }; if (c.fx?.squash) { o.sy = 1 + val('squashA'); o.sx = 1 / o.sy; }
  if (c.fx?.shake) { const a = val('shakeA'), w = u * val('shakeS') * 2 * Math.PI, n = (s) => 0.65 * Math.sin(w + s) + 0.35 * Math.sin(w * 2.17 + s * 3.1); o.x = a * n(1.3); o.y = a * n(4.1); o.r = a * 0.03 * n(2.6); } return o;
}
const S = [0, 1, 2].map(() => new OffscreenCanvas(1, 1).getContext('2d'));
/** run the picture effects: paint(ctx, pad) draws the clip on an empty layer. Returns [canvas, pad], or null when there is nothing to do */
export function pixels(c, w, h, k, val, paint) {
  const f = c.fx || {}; if (!(f.color || f.tint || f.blur || f.outline || f.shadow)) return null;
  const blur = f.blur ? val('blurR') * k : 0, out = f.outline ? val('outW') * k : 0, sh = f.shadow ? [val('shX') * k, val('shY') * k, val('shR') * k] : [0, 0, 0];
  const pad = Math.ceil((blur * 3 + out + Math.max(Math.abs(sh[0]), Math.abs(sh[1])) + sh[2] * 3) / 64) * 64, W = w + 2 * pad, H = h + 2 * pad; let [A, B, C] = S;
  const clear = (x) => { if (x.canvas.width !== W || x.canvas.height !== H) { x.canvas.width = W; x.canvas.height = H; } x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H); return x; };
  const flat = (color) => { clear(C).drawImage(A.canvas, 0, 0); C.globalCompositeOperation = 'source-in'; C.fillStyle = color; C.fillRect(0, 0, W, H); return C.canvas; }, swap = () => { [A, B] = [B, A]; };
  paint(clear(A), pad); A.setTransform(1, 0, 0, 1, 0, 0);
  if (f.color) { clear(B).filter = `brightness(${val('colB')}) contrast(${val('colC')}) saturate(${val('colS')})`; B.drawImage(A.canvas, 0, 0); swap(); }
  if (f.tint) { A.filter = 'none'; A.globalAlpha = val('tintA'); A.globalCompositeOperation = 'source-atop'; A.fillStyle = tone(c, 'tint'); A.fillRect(0, 0, W, H); A.globalAlpha = 1; A.globalCompositeOperation = 'source-over'; }
  if (blur > 0) { clear(B).filter = `blur(${blur}px)`; B.drawImage(A.canvas, 0, 0); B.filter = 'none';
    if (c.fxo?.edge) { for (let i = 0; i < 4; i++) B.drawImage(B.canvas, 0, 0); B.globalCompositeOperation = 'destination-in'; B.drawImage(A.canvas, 0, 0); } swap(); }   // the picture's own edge stays sharp and opaque
  if (out > 0) { const s = flat(tone(c, 'outline')), n = Math.round(Math.min(40, 12 + out)); clear(B); for (const q of out > 6 ? [1, 0.5] : [1]) for (let i = 0; i < n; i++) B.drawImage(s, out * q * Math.cos(i / n * 2 * Math.PI), out * q * Math.sin(i / n * 2 * Math.PI)); B.drawImage(A.canvas, 0, 0); swap(); }
  if (f.shadow) { const s = flat(tone(c, 'shadow')); clear(B); if (sh[2] > 0) B.filter = `blur(${sh[2]}px)`; B.globalAlpha = val('shA'); B.drawImage(s, sh[0], sh[1]); B.filter = 'none'; B.globalAlpha = 1; B.drawImage(A.canvas, 0, 0); swap(); }
  return [A.canvas, pad];
}
/** the iris covers everything drawn so far, except its circle */
export function iris(ctx, c, w, h, k, val) {
  if (!c.fx?.iris) return; const x = w / 2 + val('irisX') * k, y = h / 2 + val('irisY') * k, r = val('irisR') * Math.hypot(Math.max(x, w - x), Math.max(y, h - y)); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = tone(c, 'iris');
  ctx.beginPath(); ctx.rect(0, 0, w, h); if (r > 0) ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill('evenodd');
}
