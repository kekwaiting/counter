// Short UI sounds through Web Audio. On iPhone, Web Audio in the "ambient" session
// respects the silent switch, so nothing plays when the phone is on silent.
const NAMES = ['plus', 'minus', 'goal'];
const buffers = {};
let ctx = null;
let enabled = true;

export function setSoundEnabled(v) { enabled = v; }

function ensureContext() {
  if (!ctx) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* not supported */ }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    NAMES.forEach(async name => {
      try {
        const data = await (await fetch(`sounds/${name}.wav`)).arrayBuffer();
        buffers[name] = await new Promise((res, rej) => ctx.decodeAudioData(data, res, rej));
      } catch (e) { console.warn('sound not loaded:', name, e); }
    });
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// iOS only allows audio after a user gesture: create/resume the context on the first touches.
export function unlockAudio() { ensureContext(); }

export function play(name) {
  if (!enabled) return;
  const c = ensureContext();
  const b = buffers[name];
  if (!c || !b) return;
  const src = c.createBufferSource();
  src.buffer = b;
  src.connect(c.destination);
  src.start();
}
