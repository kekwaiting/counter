// Small UI building blocks: element from HTML, popover menu, action sheet, dialogs, toast,
// and row gestures (tap / long press / swipe-left actions).
import { icon } from './icons.js';

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layer(onClose) {
  const o = h('<div class="overlay"></div>');
  o.addEventListener('click', onClose);
  document.body.appendChild(o);
  return o;
}

// items: [{ label, icon, danger, action }]
export function popMenu(items) {
  const close = () => { o.remove(); m.remove(); };
  const o = layer(close);
  const m = h(`<div class="popmenu">${items.map((it, i) =>
    `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${icon(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</div>`);
  m.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    close();
    items[+b.dataset.i].action();
  });
  document.body.appendChild(m);
}

// options: [[value, label]] -> Promise<value|null>
export function actionSheet(options) {
  return new Promise(resolve => {
    const close = v => { o.remove(); s.remove(); resolve(v); };
    const o = layer(() => close(null));
    const s = h(`<div class="sheet"><div class="group">${options.map(([v, l]) =>
      `<button data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div><div class="group"><button data-v="">Cancel</button></div></div>`);
    s.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) close(b.dataset.v || null);
    });
    document.body.appendChild(s);
  });
}

// message is HTML (callers escape user text)
export function confirmDialog({ title = 'Confirmation', message = '', confirm = 'Confirm', danger = true } = {}) {
  return new Promise(resolve => {
    const close = v => { o.remove(); d.remove(); resolve(v); };
    const o = layer(() => close(false));
    const d = h(`<div class="dialog" role="dialog"><h3>${esc(title)}</h3>${message ? `<p>${message}</p>` : ''}
      <div class="btns"><button data-v="0">Cancel</button><button data-v="1" class="${danger ? 'danger' : 'primary'}">${esc(confirm)}</button></div></div>`);
    d.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) close(b.dataset.v === '1');
    });
    document.body.appendChild(d);
  });
}

export function promptDialog({ title, placeholder = '', value = '', confirm = 'Save' }) {
  return new Promise(resolve => {
    const close = v => { o.remove(); d.remove(); resolve(v); };
    const o = layer(() => close(null));
    const d = h(`<div class="dialog" role="dialog"><h3>${esc(title)}</h3>
      <input type="text" maxlength="60" placeholder="${esc(placeholder)}" enterkeyhint="done">
      <div class="btns"><button data-v="0">Cancel</button><button data-v="1" class="primary">${esc(confirm)}</button></div></div>`);
    const input = d.querySelector('input');
    input.value = value;
    const ok = () => { const v = input.value.trim(); if (v) close(v); else input.focus(); };
    d.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) b.dataset.v === '1' ? ok() : close(null);
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    document.body.appendChild(d);
    input.focus();
  });
}

let toastTimer = null;
export function toast(text) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = h(`<div class="toast">${esc(text)}</div>`);
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2600);
}

/* ---------------- row gestures ---------------- */
let openRow = null;          // the .row currently swiped open
let swallowTap = false;      // a touch that only closed an open row must not also act

export function closeSwiped() {
  if (!openRow) return;
  openRow.style.transform = '';
  openRow = null;
}

document.addEventListener('pointerdown', e => {
  if (openRow && !openRow.parentElement.contains(e.target)) {
    closeSwiped();
    swallowTap = true;
  }
}, true);
document.addEventListener('pointerup', () => setTimeout(() => { swallowTap = false; }, 0), true);

/**
 * rw: .rw wrapper containing optional .acts (buttons with data-act) and .row.
 * onTap(target), onLong(), actions: { [act]: fn }
 */
export function bindRow(rw, { onTap, onLong, actions } = {}) {
  const row = rw.querySelector('.row');
  const acts = rw.querySelector('.acts');
  const actsWidth = () => (acts ? acts.offsetWidth : 0);
  let st = null;

  rw.addEventListener('contextmenu', e => e.preventDefault());
  rw.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.acts') || e.target.closest('input')) return;
    st = { x: e.clientX, y: e.clientY, id: e.pointerId, mode: 'pending', base: openRow === row ? -actsWidth() : 0, target: e.target, t: 0 };
    rw.classList.add('pressed');
    if (onLong) {
      st.timer = setTimeout(() => {
        if (st && st.mode === 'pending' && !swallowTap) { st.mode = 'done'; rw.classList.remove('pressed'); onLong(); }
      }, 480);
    }
  });
  rw.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (st.mode === 'pending' && Math.hypot(dx, dy) > 8) {
      clearTimeout(st.timer);
      rw.classList.remove('pressed');
      if (acts && Math.abs(dx) > Math.abs(dy)) {
        st.mode = 'swipe';
        row.classList.add('no-anim');
        try { rw.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (openRow && openRow !== row) closeSwiped();
      } else st.mode = 'scroll';
    }
    if (st.mode === 'swipe') {
      st.t = Math.max(-actsWidth() - 40, Math.min(0, st.base + dx));
      row.style.transform = `translateX(${st.t}px)`;
    }
  });
  const end = e => {
    if (!st || e.pointerId !== st.id) return;
    clearTimeout(st.timer);
    rw.classList.remove('pressed');
    if (st.mode === 'swipe') {
      row.classList.remove('no-anim');
      if (st.t < -actsWidth() / 2) { row.style.transform = `translateX(${-actsWidth()}px)`; openRow = row; }
      else { row.style.transform = ''; if (openRow === row) openRow = null; }
    } else if (st.mode === 'pending' && e.type === 'pointerup') {
      if (openRow === row) closeSwiped();
      else if (!swallowTap && onTap) onTap(st.target);
    }
    st = null;
  };
  rw.addEventListener('pointerup', end);
  rw.addEventListener('pointercancel', end);
  if (acts && actions) {
    acts.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      closeSwiped();
      actions[b.dataset.act]();
    });
  }
}

// plain long press (no tap / swipe), e.g. on the caption line between blocks
export function onLongPress(el, fn) {
  let st = null;
  const cancel = () => { if (st) { clearTimeout(st.timer); st = null; } };
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    st = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(() => { st = null; fn(); }, 480) };
  });
  el.addEventListener('pointermove', e => {
    if (st && e.pointerId === st.id && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) cancel();
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
}

/* ---------------- inline rename (like F2 in a file manager) ---------------- */
export function inlineRename(el, current, onSave, { allowEmpty = false, placeholder = '' } = {}) {
  const input = h(`<input class="rename" type="text" maxlength="60" enterkeyhint="done" placeholder="${esc(placeholder)}">`);
  input.value = current;
  el.replaceWith(input);
  input.focus();
  input.setSelectionRange(0, input.value.length);
  let finished = false;
  const finish = save => {
    if (finished) return;
    finished = true;
    const v = input.value.trim();
    input.replaceWith(el);
    if (save && v !== current && (v || allowEmpty)) onSave(v);
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('pointerdown', e => e.stopPropagation());
}

/* ---------------- drag to reorder ---------------- */
/**
 * Drag a .rw by its .handle inside its parent section (siblings only).
 * free=true: the row is not swapped with siblings, onDrop gets the drop centre (list coords).
 */
export function makeDraggable(rw, scroller, onDrop, { free = false } = {}) {
  const handle = rw.querySelector('.handle');
  if (!handle) return;
  handle.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const sec = rw.parentElement;
    const startY = e.clientY + scroller.scrollTop;
    const startTop = rw.offsetTop;
    let lastY = e.clientY, raf = 0, want = startTop;
    rw.classList.add('dragging');

    const place = () => {
      raf = 0;
      want = startTop + (lastY + scroller.scrollTop - startY);
      if (!free) {
        let moved = true;
        while (moved) {
          moved = false;
          const centre = want + rw.offsetHeight / 2;
          const prev = rw.previousElementSibling, next = rw.nextElementSibling;
          if (prev && centre < prev.offsetTop + prev.offsetHeight / 2) { sec.insertBefore(rw, prev); moved = true; }
          else if (next && centre > next.offsetTop + next.offsetHeight / 2) { sec.insertBefore(next, rw); moved = true; }
        }
      }
      rw.style.transform = `translateY(${want - rw.offsetTop}px)`;
      const r = scroller.getBoundingClientRect();
      const v = lastY < r.top + 60 ? -8 : lastY > r.bottom - 60 ? 8 : 0;
      if (v) {
        const before = scroller.scrollTop;
        scroller.scrollTop += v;
        if (scroller.scrollTop !== before) raf = requestAnimationFrame(place);
      }
    };
    const pid = e.pointerId;
    const move = ev => {
      if (ev.pointerId !== pid) return;
      lastY = ev.clientY;
      if (!raf) raf = requestAnimationFrame(place);
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      if (ev.type === 'pointerup') lastY = ev.clientY;
      cancelAnimationFrame(raf);
      place();                                          // apply the last pointer position
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      rw.classList.remove('dragging');
      rw.style.transform = '';
      onDrop(sec, want + rw.offsetHeight / 2);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}
