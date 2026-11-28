// Short UI sounds through Web Audio. The "ambient" audio session respects the iPhone silent switch.
//
// iOS home-screen web apps have WebKit bugs where an AudioContext goes silent after the app was in the
// background (state "interrupted", or even "running" but mute). So: the context is created on the first
// touch, re-created after every return from the background, and resumed + "unlocked" with a silent
// buffer on each touch. Sound files are fetched once and decoded into each new context.
const NAMES = ['plus', 'minus', 'goal'];
const raw = {};                 // name -> ArrayBuffer (kept to decode into a fresh context)
let buffers = {};               // name -> AudioBuffer for the current context
let ctx = null;
let stale = false;              // app went to background: rebuild the context on the next touch
let unlocked = false;
let enabled = true;

const AC = window.AudioContext || window.webkitAudioContext;
const loaded = Promise.all(NAMES.map(async n => {
  try { raw[n] = await (await fetch(`sounds/${n}.wav`)).arrayBuffer(); } catch (e) { console.warn('sound', n, e); }
}));

export function setSoundEnabled(v) { enabled = v; }

function decodeAll(c) {
  loaded.then(() => NAMES.forEach(n => {
    if (!raw[n]) return;
    c.decodeAudioData(raw[n].slice(0), b => { if (c === ctx) buffers[n] = b; }, e => console.warn('decode', n, e));
  }));
}

function newContext() {
  if (ctx) { try { ctx.close(); } catch (e) { /* ignore */ } }
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* not supported */ }
  ctx = new AC();
  buffers = {};
  unlocked = false;
  decodeAll(ctx);
}

// called early in every touch (pointerdown): make sure a healthy context exists and decoding has started
function prepare() {
  if (!AC) return;
  if (!ctx || stale || ctx.state === 'closed' || ctx.state === 'interrupted') { stale = false; newContext(); }
}

// called at the end of every touch (a user gesture on iOS): resume and unlock with a silent buffer
function unlock() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!unlocked) {
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
    unlocked = true;
  }
}

export function initAudio() {
  document.addEventListener('pointerdown', prepare, true);
  ['pointerup', 'touchend', 'click'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stale = true; });
  window.addEventListener('pagehide', () => { stale = true; });
}

export function play(name) {
  if (!enabled || !ctx) return;
  unlock();
  const b = buffers[name];
  if (!b) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.connect(ctx.destination);
  src.start(0);
}
