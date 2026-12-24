// SPDX-FileCopyrightText: 2026 Tommaso Monaco and the Kitchen Suite contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// One frame of the montage, its sound, playback and the video file.
import { H, clamp, emit } from './host.js';
import { M, ST, value, fade, track, length, end, hasSound, range } from './model.js';
import { bitmapOf, bufferOf, soundOf, videoOf, tidyVideos, pauseVideos } from './media.js';
import { drawChar, drawCut, flat } from './cast.js';
import { held, motion, pixels, iris } from './fx.js';

export const shown = (t) => { const m = M(), order = new Map(m.tracks.map((x, i) => [x.id, i])); return m.clips.filter((c) => t >= c.start - 1e-6 && t < end(c) - 1e-6 && track(c.track)?.kind === 'v' && !track(c.track).off).sort((a, b) => order.get(b.track) - order.get(a.track)); };
/** where a clip's picture is, in montage pixels: { x, y (centre), w, h, r } */
export function place(c, t) { const m = M(), src = c.type === 'media' ? m.media[c.media] : null, w = src?.w || m.w, h = src?.h || m.h, f = Math.min(m.w / w, m.h / h) * value(c, 'scale', t); return { x: m.w / 2 + value(c, 'x', t), y: m.h / 2 + value(c, 'y', t), w: w * f, h: h * f, r: value(c, 'rotation', t) }; }
function picture(c, t, k) {
  const m = M(), u = t - c.start; if (c.type === 'char') return drawChar(c, u, Math.round(m.w * k), Math.round(m.h * k)); if (c.type === 'cut') return drawCut(c, u, Math.round(m.w * k), Math.round(m.h * k));
  const s = m.media[c.media]; if (!s) return null; if (s.kind === 'image') return bitmapOf(s); const v = videoOf(c, s); return v.readyState >= 2 ? v : null;
}
export function draw(ctx, t, k) {
  const m = M(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = m.bg; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const c of shown(t)) { const a = value(c, 'opacity', t) * fade(c, t); if (a <= 0) continue; const val = (n) => value(c, n, t), q = held(c, t, m.fps, val), p = picture(c, q, k); if (!p) continue; const b = place(c, q), o = motion(c, q - c.start, val), r = (b.r + o.r) * Math.PI / 180, W = ctx.canvas.width, h = ctx.canvas.height;
    const paint = (g, pad) => { g.setTransform(k * Math.cos(r) * (c.flip ? -1 : 1), k * Math.sin(r) * (c.flip ? -1 : 1), -k * Math.sin(r), k * Math.cos(r), (b.x + o.x) * k + pad, (b.y + o.y) * k + pad); g.translate(0, b.h / 2); g.scale(o.sx, o.sy); g.imageSmoothingQuality = 'high'; g.drawImage(p, -b.w / 2, -b.h, b.w, b.h); };   // squash keeps the feet where they are
    const l = c.fx && pixels(c, W, h, k, val, paint); ctx.globalAlpha = a; if (l) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(l[0], -l[1], -l[1]); } else paint(ctx, 0); iris(ctx, c, W, h, k, val); }
}

// ---------- sound: the same scheduling for playback and for the file ----------
/** every sound of the montage: [{ c, buf, at, from, dur, rate }] on the montage's clock */
async function sounds() {
  const m = M(), out = [], solo = m.tracks.some((t) => t.solo && !t.off); for (const c of m.clips) { const tr = track(c.track); if (!tr || tr.off || (solo && !tr.solo) || !hasSound(c)) continue;
    if (c.type === 'media') { const b = await soundOf(m.media[c.media]); if (b) out.push({ c, buf: b, at: c.start, from: c.in, dur: c.len, rate: c.speed }); continue; }
    const a = H.doc.animByName(c.anim); if (!a) continue;
    for (const x of flat(a).tracks) if (x.type === 'audio' && x.enabled !== false) for (const q of x.keys) { const by = q.stream && H.doc.BLOBS.get(q.stream); if (!by) continue; const b = await soundOf({ asset: q.stream }); if (!b) continue;
      let at = c.start + (q.t - c.in) / c.speed, from = q.start || 0, dur = (b.duration - from - (q.end || 0)) / c.speed; if (at < c.start) { from += (c.start - at) * c.speed; dur -= c.start - at; at = c.start; } dur = Math.min(dur, end(c) - at); if (dur > 0.005) out.push({ c, buf: b, at, from, dur, rate: c.speed }); } }
  return out;
}
/** start them so that montage time t is at context time t0 */
function schedule(ctx, list, t, t0, out = ctx.destination) {
  return list.filter((s) => s.at + s.dur > t + 0.005).map((s) => {
    const n = ctx.createBufferSource(), g = ctx.createGain(), skip = Math.max(0, t - s.at), at = t0 + Math.max(0, s.at - t), dur = s.dur - skip; n.buffer = s.buf; n.playbackRate.value = s.rate; n.connect(g); g.connect(out);
    const N = Math.max(2, Math.min(4000, Math.ceil(dur * 40))), cv = new Float32Array(N); for (let i = 0; i < N; i++) { const q = s.at + skip + dur * i / (N - 1); cv[i] = value(s.c, 'volume', q) * fade(s.c, q); } g.gain.setValueCurveAtTime(cv, at, Math.max(0.005, dur));
    n.start(at, s.from + skip * s.rate, dur * s.rate); return n; });
}
let master = null, taps = null;
function output() {   // playback passes through two analysers, one for each side, for the meters
  if (!master) { master = AC.createGain(); master.channelCount = 2; master.channelCountMode = 'explicit'; const s = AC.createChannelSplitter(2); master.connect(s); master.connect(AC.destination); taps = [0, 1].map((i) => { const a = AC.createAnalyser(); a.fftSize = 2048; a.buf = new Float32Array(2048); s.connect(a, i); return a; }); } return master;
}
/** the level of each side now, in dB */
export const levels = () => (taps && ST.playing ? taps.map((a) => { a.getFloatTimeDomainData(a.buf); let v = 0; for (const x of a.buf) v = Math.max(v, Math.abs(x)); return 20 * Math.log10(v + 1e-6); }) : [-90, -90]);
let AC = null, live = [], run = 0, t0 = 0, from = 0;
export async function play(at = ST.time) {
  stop(); H.tl.stop(); const L = length(); if (!L) return; if (at >= L - 0.02) at = 0; const me = ++run; AC ||= new AudioContext({ latencyHint: 'interactive' }); await AC.resume(); const list = await sounds(); if (me !== run) return;
  from = at; t0 = AC.currentTime + 0.06; live = schedule(AC, list, at, t0, output()); ST.playing = true; ST.time = at; emit('play'); requestAnimationFrame(function tick() {
    if (me !== run) return; const t = from + Math.max(0, AC.currentTime - t0); if (t >= L) { stop(); setTime(L); return; } ST.time = t; syncVideos(true); emit('time'); requestAnimationFrame(tick); });
}
export function stop() { run++; if (!ST.playing) return; ST.playing = false; for (const n of live) try { n.stop(); } catch { /* over already */ } live = []; pauseVideos(); syncVideos(false); emit('play'); }
export const toggle = () => (ST.playing ? stop() : play());
export function setTime(t) { t = Math.max(0, t); if (ST.playing) { play(t); return; } ST.time = t; syncVideos(false); emit('time'); }
const isMovie = (c) => c.type === 'media' && M().media[c.media]?.kind === 'video';
export function syncVideos(playing) {
  const t = ST.time, near = M().clips.filter((c) => isMovie(c) && t > c.start - 1.5 && t < end(c) + 0.2); tidyVideos(new Set(M().clips.filter((c) => isMovie(c) && t > c.start - 20 && t < end(c) + 20).map((c) => c.id)));   // only movies near the playhead stay open
  for (const c of near) { const v = videoOf(c, M().media[c.media]); if (v.readyState < 1) continue; const on = t >= c.start && t < end(c), want = c.in + clamp(t - c.start, 0, c.len - 0.001) * c.speed;
    if (playing && on) { const d = v.currentTime - want; if (Math.abs(d) > 0.25) { if (!v.seeking) v.currentTime = want + 0.05; } else v.playbackRate = clamp(c.speed * (1 - d * 0.8), 0.0625, 16); if (v.paused) v.play().catch(() => {}); }
    else { if (!v.paused) v.pause(); if (!v.seeking && Math.abs(v.currentTime - want) > 0.008) v.currentTime = want; } }
}
/** paused and exact: every movie at t shows its own frame */
async function settle(t) {
  await Promise.all(shown(t).map(async (c) => { const m = M().media[c.media]; if (c.type !== 'media') return; if (m?.kind === 'image') { await bitmapOf(m, true); return; } if (m?.kind !== 'video') return; const v = videoOf(c, m), want = Math.min(c.in + (t - c.start) * c.speed + 0.001, Math.max(0, m.dur - 0.01));
    // looking again and again is surer than waiting for one event: 'loadeddata' does not come twice, and an earlier seek can still be running
    const ready = async () => { for (let i = 0; v.seeking || v.readyState < 2; i++) { if (v.error || i > 3000) throw new Error(m.name); await new Promise((r) => setTimeout(r, i < 50 ? 1 : 8)); } };
    v.pause(); await ready(); if (Math.abs(v.currentTime - want) > 1e-3) { v.currentTime = want; await ready(); } }));
}
/** the picture at the playhead as a PNG, full size */
export async function still() { const m = M(), c = new OffscreenCanvas(m.w, m.h); await settle(ST.time); draw(c.getContext('2d'), ST.time, 1); return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); }
export async function render({ fmt, onProgress, signal }) {
  if (!window.VideoEncoder) throw new Error('WebCodecs'); stop(); const m = M(), w = m.w - m.w % 2, h = m.h - m.h % 2, fps = m.fps, [from, to] = range(), L = to - from, n = Math.max(1, Math.round(L * fps)), mp4 = fmt === 'mp4', RATE = 48000, keep = ST.time;
  const X = await H.at(`vendor/${mp4 ? 'mp4' : 'webm'}-muxer.mjs`), list = await sounds(); let snd = null; if (list.length) { const o = new OfflineAudioContext(2, Math.ceil(L * RATE), RATE); schedule(o, list, from, 0); snd = await o.startRendering(); }
  const target = new X.ArrayBufferTarget(), mux = new X.Muxer({ target, video: { codec: mp4 ? 'avc' : 'V_VP9', width: w, height: h, frameRate: fps }, ...(snd ? { audio: { codec: mp4 ? 'aac' : 'A_OPUS', sampleRate: RATE, numberOfChannels: 2 } } : {}), ...(mp4 ? { fastStart: 'in-memory' } : {}) });
  let err = null; const ve = new VideoEncoder({ output: (c, i) => mux.addVideoChunk(c, i), error: (e) => { err = e; } }), cv = new OffscreenCanvas(w, h), ctx = cv.getContext('2d');
  ve.configure({ codec: mp4 ? 'avc1.640033' : 'vp09.00.40.08', width: w, height: h, bitrate: Math.round(w * h * fps * 0.12), framerate: fps, latencyMode: 'quality' });
  try {
    for (let i = 0; i < n; i++) { if (signal.aborted) throw new Error('cancelled'); if (err) throw err; const t = from + i / fps; await settle(t); draw(ctx, t, 1); const f = new VideoFrame(cv, { timestamp: Math.round(i / fps * 1e6), duration: Math.round(1e6 / fps) }); ve.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); onProgress((i + 1) / n);
      while (ve.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4)); if (i % 4 === 3) await new Promise((r) => setTimeout(r)); }
    await ve.flush(); if (err) throw err;
    if (snd) { const ae = new AudioEncoder({ output: (c, i) => mux.addAudioChunk(c, i), error: (e) => { err = e; } }); ae.configure({ codec: mp4 ? 'mp4a.40.2' : 'opus', sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 });
      const a = snd.getChannelData(0), b = snd.getChannelData(1); for (let s = 0; s < snd.length; s += 4800) { const q = Math.min(4800, snd.length - s), d = new Float32Array(q * 2); d.set(a.subarray(s, s + q)); d.set(b.subarray(s, s + q), q); const x = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: q, numberOfChannels: 2, timestamp: Math.round(s / RATE * 1e6), data: d }); ae.encode(x); x.close(); } await ae.flush(); ae.close(); if (err) throw err; }
    mux.finalize(); return { bytes: new Uint8Array(target.buffer), w, h, fps, dur: L };
  } finally { if (ve.state !== 'closed') ve.close(); setTime(keep); }
}
