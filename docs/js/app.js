import * as db from './db.js';
import { play, setSoundEnabled, initAudio } from './sound.js';
import { attachSnow, isPowder } from './snow.js';
import { icon } from './icons.js';
import {
  h, esc, popMenu, actionSheet, confirmDialog, promptDialog, toast,
  bindRow, closeSwiped, inlineRename, makeDraggable, onLongPress,
} from './ui.js';

const VERSION = '1.0.2';
const SUPPORT_EMAIL = 'kekwaiting@gmail.com';
const MAX_GROUPS = 100;
const MAX_COUNTERS = 200;
// 4 rows x 6: neutrals, blues/teals, greens/yellows/oranges, reds/pinks/violets; dark and light tones mixed
const PALETTE = ['default', '#6b7280', '#a3aab5', '#d8dce3', '#e9dfcc', '#8a6a4f',
  '#1e3a8a', '#2563eb', '#38bdf8', '#a5d8ff', '#0f9d9a', '#7ee0c8',
  '#15803d', '#84cc16', '#facc15', '#fde68a', '#f59e0b', '#ea580c',
  '#fdba8c', '#dc2626', '#f9a8b8', '#db2777', '#c4b5fd', '#7c3aed'];
const PERIODS = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']];

const S = {
  groups: new Map(),
  counters: new Map(),
  settings: { theme: 'dark', sounds: true, lastGroupId: null },
};
const appEl = document.getElementById('app');
let stack = [];
let cur = { el: null, snows: [] };

/* ================= helpers ================= */
const now = () => Date.now();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : now().toString(36) + Math.random().toString(36).slice(2));
const fmt = n => String(n).replace('-', '−');
const toInt = (v, def) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : def; };
const q = (s) => `“${esc(s)}”`;

function hexToRgb(hex) { const m = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(m.slice(i, i + 2), 16)); }
function luminance(hex) {
  const c = hexToRgb(hex).map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
function effectiveTheme() {
  if (S.settings.theme === 'system') return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return S.settings.theme === 'light' ? 'light' : 'dark';
}
const realColor = c => (!c || c === 'default' ? (effectiveTheme() === 'light' ? '#ffffff' : '#45484d') : c);
function colorVars(c) {
  const col = realColor(c);
  const L = luminance(col);
  const light = L > 0.4;                                          // light background -> dark text
  return {
    c: col,
    fg: light ? '#111214' : '#ffffff',
    btn: light ? `color-mix(in srgb, ${col} 90%, #000)` : `color-mix(in srgb, ${col} 82%, #fff)`,
    // goal rows: unfilled part is a paler (light colours) or darker (dark colours) tone of the same colour
    dim: light ? `color-mix(in srgb, ${col} 45%, #fff)` : `color-mix(in srgb, ${col} 45%, #000)`,
    fill: L > 0.85 ? `color-mix(in srgb, ${col} 70%, #5aaeff)` : col,
  };
}
const styleVars = v => `--c:${v.c};--fg:${v.fg};--btn:${v.btn};--dim:${v.dim};--fillc:${v.fill}`;

const groupsSorted = () => [...S.groups.values()].sort((a, b) => a.order - b.order);
const countersOf = gid => [...S.counters.values()].filter(c => c.groupId === gid).sort((a, b) => a.order - b.order);
const totalOf = gid => countersOf(gid).find(c => c.isTotal);
const sumFor = gid => countersOf(gid).filter(c => !c.isTotal && !c.excluded).reduce((s, c) => s + c.value, 0);
const valueOf = c => (c.isTotal ? sumFor(c.groupId) : c.value);
const maxOrder = list => list.reduce((m, x) => Math.max(m, x.order), -1);

function saveCounter(c) { return db.put('counters', c).catch(err => console.error(err)); }
function saveGroup(g) { return db.put('groups', g).catch(err => console.error(err)); }
function touchGroup(gid) { const g = S.groups.get(gid); if (g) { g.updatedAt = now(); saveGroup(g); } }
function setSetting(key, value) { S.settings[key] = value; db.setMeta(key, value).catch(err => console.error(err)); }

/* ================= navigation ================= */
function go(route) { stack.push(route); render(); }
function back() { if (stack.length > 1) stack.pop(); render(); }
function resetTo(routes) { stack = routes; render(); }
const refresh = () => render(true);

function render(keepScroll = false) {
  closeSwiped();
  let scroll = 0;
  if (keepScroll && cur.el) { const s = cur.el.querySelector('.scroller'); if (s) scroll = s.scrollTop; }
  cur.snows.forEach(s => s.destroy());
  const ctx = { later: [], snows: [] };
  const route = stack[stack.length - 1];
  const el = SCREENS[route.screen](route, ctx);
  appEl.replaceChildren(el);
  cur = { el, snows: ctx.snows };
  if (keepScroll) { const s = el.querySelector('.scroller'); if (s) s.scrollTop = scroll; }
  ctx.later.forEach(fn => fn());
}

function header({ left = '', title = '', right = '' }) {
  return `<header class="hdr">${left || '<span></span>'}${title}${right || '<span></span>'}</header>`;
}
const iconBtn = (a, name, label) => `<button class="ib" data-a="${a}" aria-label="${label}">${icon(name)}</button>`;
const actsHTML = list => `<div class="acts">${list.map(a => ({
  hist: `<button class="act a-hist" data-act="hist" aria-label="History">${icon('history')}</button>`,
  reset: `<button class="act a-reset" data-act="reset" aria-label="Reset">${icon('reset')}</button>`,
  del: `<button class="act a-del" data-act="del" aria-label="Delete">${icon('trash')}</button>`,
}[a])).join('')}</div>`;

/* ================= counter painting ================= */
function paintCounter(el, c) {
  const val = valueOf(c);
  const hasGoal = c.goalOn && c.goal > 0;
  el.querySelectorAll('.num').forEach(n => { n.textContent = fmt(val); });
  const fill = el.querySelector('.fill');
  if (fill) fill.style.width = hasGoal ? `${Math.max(0, Math.min(1, val / c.goal)) * 100}%` : '0';
  el.classList.toggle('done', hasGoal && val >= c.goal);
  const sub = el.querySelector('.r-sub, .cs-goal');
  if (sub) {
    sub.classList.toggle('off', !hasGoal);
    sub.querySelector('.goal-t').textContent = hasGoal ? `Goal: ${fmt(c.goal)}` : '';
  }
}

function updateViews(c) {
  if (!cur.el || !c) return;
  cur.el.querySelectorAll(`[data-cid="${c.id}"]`).forEach(el => paintCounter(el, c));
}

function counterRowHTML(c, mode) {
  const v = colorVars(c.color);
  const hasGoal = c.goalOn && c.goal > 0;
  const acts = mode === 'list' ? actsHTML(c.isTotal ? ['del'] : ['hist', 'reset', 'del']) : '';
  const right = mode === 'reorder'
    ? `<button class="r-btn handle" aria-label="Move">${icon('handle')}</button>`
    : c.isTotal ? '<div class="r-btn sigma" aria-hidden="true">Σ</div>'
      : `<button class="r-btn plus" aria-label="Add">${icon('plusBold')}</button>`;
  return `<div class="rw${c.isTotal ? ' is-total' : ''}" data-cid="${c.id}">${acts}
    <div class="row${hasGoal ? ' has-goal' : ''}" style="${styleVars(v)}">
      <div class="fill"></div>
      <div class="row-in">
        <div class="r-left"><div class="r-name">${esc(c.name)}</div>
          <div class="r-sub off"><span class="goal-t"></span><span class="chk">${icon('check')}</span></div></div>
        <div class="r-val"><span class="num"></span></div>
        ${right}
      </div>
    </div></div>`;
}

/* ================= value changes ================= */
function changeValue(c, dir) {
  const delta = dir * c.step;
  const old = c.value;
  const total = c.excluded ? null : totalOf(c.groupId);
  const oldTotal = total ? sumFor(c.groupId) : 0;
  c.value += delta;
  c.updatedAt = now();
  saveCounter(c);
  touchGroup(c.groupId);
  db.addHistory({ counterId: c.id, ts: c.updatedAt, kind: dir > 0 ? 'inc' : 'dec', delta, total: c.value }).catch(err => console.error(err));
  let goal = c.goalOn && c.goal > 0 && old < c.goal && c.value >= c.goal;
  if (total && total.goalOn && total.goal > 0) {
    const nt = sumFor(c.groupId);
    if (oldTotal < total.goal && nt >= total.goal) goal = true;
  }
  play(goal ? 'goal' : dir > 0 ? 'plus' : 'minus');
  updateViews(c);
  if (total) updateViews(total);
  cur.snows.forEach(s => s.refreshMask());
}

function setValue(c, value, kind) {
  const old = c.value;
  c.value = value;
  c.updatedAt = now();
  saveCounter(c);
  touchGroup(c.groupId);
  return db.addHistory({ counterId: c.id, ts: c.updatedAt, kind, delta: value - old, total: value });
}

function periodStart(period, t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));       // weeks start on Monday
  else if (period === 'month') d.setDate(1);
  else if (period === 'year') d.setMonth(0, 1);
  return d.getTime();
}

function checkAutoResets(rerender) {
  const t = now();
  let changed = false;
  S.counters.forEach(c => {
    if (!c.resetOn || c.isTotal) return;
    if ((c.lastResetAt || c.createdAt) < periodStart(c.resetPeriod, t)) {
      c.lastResetAt = t;
      setValue(c, c.resetTo || 0, 'auto');
      changed = true;
    }
  });
  // re-render only screens that show values (never wipe a form the user is filling in)
  if (changed && rerender && ['groups', 'group', 'counter'].includes(stack[stack.length - 1].screen)) refresh();
}

/* ================= actions ================= */
async function addGroup() {
  if (S.groups.size >= MAX_GROUPS) { toast(`Limit reached: ${MAX_GROUPS} groups`); return; }
  const name = await promptDialog({ title: 'New Group', confirm: 'Create' });
  if (!name) return;
  const t = now();
  const g = { id: uid(), name, order: maxOrder(groupsSorted()) + 1, createdAt: t, updatedAt: t, excludedCaption: '', totalAtBottom: false };
  S.groups.set(g.id, g);
  await saveGroup(g);
  openGroup(g);
}

function openGroup(g) { resetTo([{ screen: 'groups' }, { screen: 'group', gid: g.id }]); }

async function deleteGroup(g) {
  const ok = await confirmDialog({ message: `Delete group ${q(g.name)} and all its counters?` });
  if (!ok) return;
  const ids = countersOf(g.id).map(c => c.id);
  ids.forEach(id => S.counters.delete(id));
  S.groups.delete(g.id);
  await db.deleteCounters(ids);
  await db.remove('groups', g.id);
  if (S.settings.lastGroupId === g.id) setSetting('lastGroupId', null);
  refresh();
}

function addCounter(g) {
  if (countersOf(g.id).length >= MAX_COUNTERS) { toast(`Limit reached: ${MAX_COUNTERS} counters in a group`); return; }
  go({ screen: 'edit', gid: g.id });
}

async function resetCounter(c) {
  const ok = await confirmDialog({ message: `Reset ${q(c.name)} to 0?` });
  if (!ok) return;
  await setValue(c, 0, 'reset');
  refresh();
}

async function deleteCounter(c, fromCounterScreen = false) {
  const ok = await confirmDialog({ message: `Delete ${q(c.name)}? Its history will be deleted too.` });
  if (!ok) return;
  S.counters.delete(c.id);
  await db.deleteCounters([c.id]);
  touchGroup(c.groupId);
  if (fromCounterScreen) back(); else refresh();
}

const COUNTER_SORTS = [['name', 'Name (A-Z)'], ['name-desc', 'Name (Z-A)'], ['value-desc', 'Value (Highest First)'],
  ['value', 'Value (Lowest First)'], ['updated', 'Last Updated'], ['newest', 'Newest First'], ['oldest', 'Oldest First']];
const GROUP_SORTS = [['name', 'Name (A-Z)'], ['name-desc', 'Name (Z-A)'], ['updated', 'Last Updated'],
  ['newest', 'Newest First'], ['oldest', 'Oldest First']];
function comparator(kind) {
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  return {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    value: (a, b) => valueOf(a) - valueOf(b),
    'value-desc': (a, b) => valueOf(b) - valueOf(a),
    updated: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
  }[kind];
}

async function sortCounters(g) {
  const kind = await actionSheet(COUNTER_SORTS);
  if (!kind) return;
  const all = countersOf(g.id).filter(c => !c.isTotal);
  const changed = [];
  [all.filter(c => !c.excluded), all.filter(c => c.excluded)].forEach(sec => {
    sec.sort(comparator(kind)).forEach((c, i) => { c.order = i; changed.push(c); });
  });
  await db.putMany('counters', changed);
  refresh();
}

async function sortGroups() {
  const kind = await actionSheet(GROUP_SORTS);
  if (!kind) return;
  const list = groupsSorted().sort(comparator(kind));
  list.forEach((g, i) => { g.order = i; });
  await db.putMany('groups', list);
  refresh();
}

/* ================= screens ================= */
function GroupsScreen(route, ctx) {
  const groups = groupsSorted();
  const el = h(`<div class="screen">
    ${header({ left: iconBtn('add', 'plusCircle', 'Add group'), title: '<div class="title">Groups</div>', right: iconBtn('menu', 'menu', 'Menu') })}
    <div class="scroller"><div class="list"></div></div></div>`);
  const list = el.querySelector('.list');
  if (!groups.length) {
    list.innerHTML = `<div class="empty">Create your first group.<br><br>Tap ${icon('plusCircle', 'inline')} to start.</div>`;
  } else {
    list.innerHTML = `<div class="sec">${groups.map(g => groupRowHTML(g, 'list')).join('')}</div>`;
    list.querySelectorAll('[data-gid]').forEach(rw => {
      const g = S.groups.get(rw.dataset.gid);
      bindRow(rw, {
        onTap: () => openGroup(g),
        onLong: () => go({ screen: 'reorder' }),
        actions: { del: () => deleteGroup(g) },
      });
    });
  }
  el.querySelector('[data-a=add]').onclick = addGroup;
  el.querySelector('[data-a=menu]').onclick = () => popMenu([
    { label: 'Sort', icon: 'sort', action: sortGroups },
    { label: 'Settings', icon: 'gear', action: () => go({ screen: 'settings' }) },
  ]);
  return el;
}

function groupRowHTML(g, mode) {
  const v = colorVars('default');
  const right = mode === 'reorder'
    ? `<button class="r-btn handle" aria-label="Move">${icon('handle')}</button>`
    : `<span class="r-chev">${icon('chevronRight')}</span>`;
  return `<div class="rw grp" data-gid="${g.id}">${mode === 'list' ? actsHTML(['del']) : ''}
    <div class="row" style="${styleVars(v)}"><div class="row-in">
      <div class="r-left"><div class="r-name">${esc(g.name)}</div></div>${right}
    </div></div></div>`;
}

function GroupScreen(route, ctx) {
  const g = S.groups.get(route.gid);
  if (!g) { stack = [{ screen: 'groups' }]; return GroupsScreen(stack[0], ctx); }
  if (S.settings.lastGroupId !== g.id) setSetting('lastGroupId', g.id);
  const el = h(`<div class="screen">
    ${header({
      left: iconBtn('add', 'plusCircle', 'Add counter'),
      title: `<button class="title" data-a="groups" aria-label="All groups"><span>${esc(g.name)}</span>${icon('chevronDown')}</button>`,
      right: iconBtn('menu', 'menu', 'Menu'),
    })}
    <div class="scroller"><div class="list"></div></div></div>`);
  buildCounterList(el.querySelector('.list'), g, 'list', ctx);
  el.querySelector('[data-a=add]').onclick = () => addCounter(g);
  el.querySelector('[data-a=groups]').onclick = () => resetTo([{ screen: 'groups' }]);
  el.querySelector('[data-a=menu]').onclick = () => popMenu([
    { label: 'Sort', icon: 'sort', action: () => sortCounters(g) },
    { label: 'Settings', icon: 'gear', action: () => go({ screen: 'settings', gid: g.id }) },
  ]);
  return el;
}

function buildCounterList(list, g, mode, ctx) {
  const all = countersOf(g.id);
  const total = all.find(c => c.isTotal);
  const main = all.filter(c => !c.isTotal && !c.excluded);
  const excl = all.filter(c => !c.isTotal && c.excluded);
  if (!all.length) {
    list.innerHTML = `<div class="empty">No counters yet.<br><br>Tap ${icon('plusCircle', 'inline')} to add one.</div>`;
    return;
  }
  const parts = [];
  const totalHTML = total ? counterRowHTML(total, mode) : '';
  if (total && !g.totalAtBottom) parts.push(`<div class="total-slot top">${totalHTML}</div>`);
  parts.push(`<div class="sec" data-sec="main">${main.map(c => counterRowHTML(c, mode)).join('')}</div>`);
  if (excl.length) {
    const cap = g.excludedCaption || '';
    const editable = mode === 'reorder';
    parts.push(`<div class="divider${cap ? '' : ' empty'}${editable ? ' editable' : ''}">
      <span class="cap${cap ? '' : ' placeholder'}">${cap ? esc(cap) : editable ? 'Add caption' : ''}</span></div>`);
    parts.push(`<div class="sec" data-sec="excl">${excl.map(c => counterRowHTML(c, mode)).join('')}</div>`);
  }
  if (total && g.totalAtBottom) parts.push(`<div class="total-slot bottom">${totalHTML}</div>`);
  list.innerHTML = parts.join('');
  const divider = list.querySelector('.divider');
  if (divider && mode === 'list') onLongPress(divider, () => go({ screen: 'reorder', gid: g.id }));
  list.querySelectorAll('[data-cid]').forEach(rw => {
    const c = S.counters.get(rw.dataset.cid);
    paintCounter(rw, c);
    if (mode !== 'list') return;
    bindRow(rw, {
      onTap: t => { if (t.closest('.r-btn.plus')) changeValue(c, 1); else go({ screen: 'counter', cid: c.id }); },
      onLong: () => go({ screen: 'reorder', gid: g.id }),
      actions: { hist: () => go({ screen: 'history', cid: c.id }), reset: () => resetCounter(c), del: () => deleteCounter(c) },
    });
    if (isPowder(c.name)) {
      ctx.later.push(() => ctx.snows.push(attachSnow(rw.querySelector('.row'), {
        mode: 'row', color: realColor(c.color),
        protect: () => [...rw.querySelectorAll('.r-name, .r-sub:not(.off), .r-val, .r-btn')],
      })));
    }
  });
}

function ReorderScreen(route, ctx) {
  const g = route.gid ? S.groups.get(route.gid) : null;
  if (route.gid && !g) { stack = [{ screen: 'groups' }]; return GroupsScreen(stack[0], ctx); }
  const el = h(`<div class="screen">
    ${header({ left: iconBtn('back', 'back', 'Back'), title: '<div class="title">List Reordering</div>' })}
    <div class="scroller"><div class="list reorder"></div></div></div>`);
  el.querySelector('[data-a=back]').onclick = back;
  const list = el.querySelector('.list');
  const scroller = el.querySelector('.scroller');

  if (!g) {
    list.innerHTML = `<div class="sec">${groupsSorted().map(x => groupRowHTML(x, 'reorder')).join('')}</div>`;
  } else {
    buildCounterList(list, g, 'reorder', ctx);
  }

  // rename by tapping a name; edit the caption of the "excluded" block
  list.addEventListener('click', e => {
    const name = e.target.closest('.r-name');
    if (name) {
      const rw = name.closest('.rw');
      const item = rw.dataset.gid ? S.groups.get(rw.dataset.gid) : S.counters.get(rw.dataset.cid);
      inlineRename(name, item.name, v => {
        item.name = v;
        name.textContent = v;
        (rw.dataset.gid ? saveGroup : saveCounter)(item);
      });
      return;
    }
    const cap = e.target.closest('.divider.editable .cap');
    if (cap && g) {
      inlineRename(cap, g.excludedCaption || '', v => {
        g.excludedCaption = v;
        saveGroup(g);
        refresh();
      }, { allowEmpty: true, placeholder: 'Caption' });
    }
  });

  list.querySelectorAll('.sec > .rw').forEach(rw => makeDraggable(rw, scroller, sec => {
    const items = [...sec.children].map(r => (r.dataset.gid ? S.groups.get(r.dataset.gid) : S.counters.get(r.dataset.cid)));
    items.forEach((it, i) => { it.order = i; });
    db.putMany(g ? 'counters' : 'groups', items);
  }));
  const totalRw = list.querySelector('.total-slot > .rw');
  if (totalRw && g) {
    makeDraggable(totalRw, scroller, (sec, centre) => {
      const bottom = centre > list.scrollHeight / 2;
      if (bottom !== !!g.totalAtBottom) { g.totalAtBottom = bottom; saveGroup(g); }
      refresh();
    }, { free: true });
  }
  return el;
}

function CounterScreen(route, ctx) {
  const c = S.counters.get(route.cid);
  if (!c) { stack.pop(); return SCREENS[stack[stack.length - 1].screen](stack[stack.length - 1], ctx); }
  const g = S.groups.get(c.groupId);
  const v = colorVars(c.color);
  const el = h(`<div class="screen">
    ${header({ left: iconBtn('back', 'back', 'Back'), title: `<div class="title">${esc(g ? g.name : '')}</div>`, right: iconBtn('menu', 'menu', 'Menu') })}
    <div class="cs-body" data-cid="${c.id}" style="${styleVars(v)}">
      <div class="cs-in">
        <div class="cs-name">${esc(c.name)}</div>
        <div class="cs-val"><span class="num"></span></div>
        <div class="cs-goal off"><span class="goal-t"></span><span class="chk">${icon('check')}</span></div>
        ${c.isTotal ? '<div class="cs-note">Σ Sum of all other counters in this group</div>'
          : `<button class="cs-btn plus" aria-label="Add">${icon('plusBold')}</button>
             <button class="cs-btn minus" aria-label="Subtract">${icon('minusBold')}</button>`}
      </div>
    </div></div>`);
  const body = el.querySelector('.cs-body');
  paintCounter(body, c);
  el.querySelector('[data-a=back]').onclick = back;
  if (!c.isTotal) {
    el.querySelector('.cs-btn.plus').onclick = () => changeValue(c, 1);
    el.querySelector('.cs-btn.minus').onclick = () => changeValue(c, -1);
  }
  el.querySelector('[data-a=menu]').onclick = () => popMenu(c.isTotal ? [
    { label: 'Edit', icon: 'edit', action: () => go({ screen: 'edit', gid: c.groupId, cid: c.id }) },
    { label: 'Delete', icon: 'trash', danger: true, action: () => deleteCounter(c, true) },
  ] : [
    { label: 'Edit', icon: 'edit', action: () => go({ screen: 'edit', gid: c.groupId, cid: c.id }) },
    { label: 'History', icon: 'history', action: () => go({ screen: 'history', cid: c.id }) },
    { label: 'Reset', icon: 'reset', action: () => resetCounter(c) },
    { label: 'Delete', icon: 'trash', danger: true, action: () => deleteCounter(c, true) },
  ]);
  if (isPowder(c.name)) {
    ctx.later.push(() => ctx.snows.push(attachSnow(body, {
      mode: 'screen', color: realColor(c.color),
      protect: () => [...body.querySelectorAll('.cs-name, .cs-val, .cs-goal:not(.off), .cs-note, .cs-btn')],
    })));
  }
  return el;
}

const sw = (k, on) => `<span class="switch"><input type="checkbox" data-k="${k}"${on ? ' checked' : ''}><span></span></span>`;

function EditScreen(route, ctx) {
  const g = S.groups.get(route.gid);
  const ex = route.cid ? S.counters.get(route.cid) : null;
  if (!g || (route.cid && !ex)) { stack.pop(); return SCREENS[stack[stack.length - 1].screen](stack[stack.length - 1], ctx); }
  const otherTotal = countersOf(g.id).find(c => c.isTotal && c.id !== route.cid);
  const d = ex
    ? { ...ex, value: ex.isTotal ? sumFor(g.id) : ex.value, goal: ex.goal || '' }
    : { name: '', value: 0, step: 1, isTotal: false, goalOn: false, goal: '', resetOn: false, resetTo: 0, resetPeriod: 'day', excluded: false, color: 'default' };
  const customColor = PALETTE.includes(d.color) ? '#3a7bff' : d.color;

  const el = h(`<div class="screen">
    ${header({
      left: `<button class="ib cancel" data-a="cancel" aria-label="Cancel">${icon('xCircle')}</button>`,
      title: `<div class="title">${ex ? 'Edit Counter' : 'New Counter'}</div>`,
      right: `<button class="ib save" data-a="save" aria-label="Save">${icon('check')}</button>`,
    })}
    <div class="scroller"><div class="form">
      <div class="card">
        <label class="field"><span>Name</span><input data-f="name" type="text" maxlength="60" placeholder="Name" enterkeyhint="done"></label>
        <label class="field" data-show="notTotal"><span>Current Value</span><input data-f="value" type="number" step="1" inputmode="numeric"></label>
        <label class="field col" data-show="notTotal"><span class="field-row"><span>Step</span><input data-f="step" type="number" step="1"></span>
          <span class="hint">The value that will be added with each tap.</span></label>
      </div>
      ${otherTotal ? '' : `<div class="card"><label class="field col"><span class="field-row"><span>Total Counter</span>${sw('isTotal', d.isTotal)}</span>
          <span class="hint">Sums all other counters in this group</span></label></div>`}
      <div class="card">
        <label class="field"><span>Set a Goal</span>${sw('goalOn', d.goalOn)}</label>
        <label class="field" data-show="goal"><span>Goal Value</span><input data-f="goal" type="number" step="1"></label>
      </div>
      <div class="card" data-show="notTotal">
        <label class="field"><span>Reset Counter</span>${sw('resetOn', d.resetOn)}</label>
        <label class="field" data-show="reset"><span>Reset to</span><input data-f="resetTo" type="number" step="1"></label>
        <div data-show="reset"><div class="seg">${PERIODS.map(([k, l]) => `<button type="button" data-p="${k}">${l}</button>`).join('')}</div>
          <div class="hint reset-hint"></div></div>
      </div>
      <div class="card" data-show="excl"><label class="field col"><span class="field-row"><span>Exclude from Total</span>${sw('excluded', d.excluded)}</span>
          <span class="hint">This counter won't be added to Total</span></label></div>
      <div class="card">
        <div class="field"><span>Color</span></div>
        <div class="colors">
          ${PALETTE.map(col => `<button type="button" class="sw" data-color="${col}" style="background:${realColor(col)}" aria-label="Color"></button>`).join('')}
          <label class="sw custom" aria-label="Custom color"><input type="color" value="${customColor}"></label>
        </div>
      </div>
    </div></div></div>`);

  const $ = s => el.querySelector(s);
  ['name', 'value', 'step', 'goal', 'resetTo'].forEach(k => {
    const input = $(`[data-f="${k}"]`);
    input.value = d[k];
    input.addEventListener('input', () => { d[k] = input.value; });
  });
  const customSw = $('.sw.custom');
  const customInput = customSw.querySelector('input');
  const paintColors = () => {
    el.querySelectorAll('.sw[data-color]').forEach(b => b.classList.toggle('on', b.dataset.color === d.color));
    const isCustom = !PALETTE.includes(d.color);
    customSw.classList.toggle('on', isCustom);
    customSw.style.background = isCustom ? d.color : '';
  };
  const update = () => {
    el.querySelectorAll('[data-show]').forEach(n => {
      const k = n.dataset.show;
      n.hidden = !(k === 'notTotal' ? !d.isTotal
        : k === 'goal' ? d.goalOn
          : k === 'reset' ? d.resetOn
            : k === 'excl' ? !d.isTotal && (!!otherTotal || d.excluded) : true);
    });
    el.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === d.resetPeriod));
    $('.reset-hint').textContent = `Counter resets every ${d.resetPeriod}.`;
    paintColors();
  };
  el.querySelectorAll('.switch input').forEach(inp => inp.addEventListener('change', () => {
    d[inp.dataset.k] = inp.checked;
    if (inp.dataset.k === 'isTotal' && inp.checked && !d.name.trim()) { d.name = 'Total'; $('[data-f="name"]').value = 'Total'; }
    update();
  }));
  el.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { d.resetPeriod = b.dataset.p; update(); }));
  el.querySelectorAll('.sw[data-color]').forEach(b => b.addEventListener('click', () => { d.color = b.dataset.color; update(); }));
  customInput.addEventListener('input', () => { d.color = customInput.value; update(); });
  update();

  $('[data-a=cancel]').onclick = back;
  $('[data-a=save]').onclick = async () => {
    const name = String(d.name).trim();
    if (!name) { toast('Enter a name'); $('[data-f="name"]').focus(); return; }
    const goal = toInt(d.goal, 0);
    if (d.goalOn && goal <= 0) { toast('Goal must be greater than 0'); return; }
    const t = now();
    const isNew = !ex;
    if (isNew && countersOf(g.id).length >= MAX_COUNTERS) { toast(`Limit reached: ${MAX_COUNTERS} counters in a group`); return; }
    const c = ex || { id: uid(), groupId: g.id, createdAt: t, value: 0, order: 0, lastResetAt: t };
    const was = isNew ? null : { isTotal: c.isTotal, excluded: c.excluded, resetOn: c.resetOn };
    const oldValue = isNew ? 0 : (c.isTotal ? sumFor(g.id) : c.value);
    Object.assign(c, {
      name,
      step: toInt(d.step, 1) || 1,
      color: d.color,
      isTotal: !!d.isTotal,
      goalOn: !!d.goalOn,
      goal,
      resetOn: !d.isTotal && !!d.resetOn,
      resetTo: toInt(d.resetTo, 0),
      resetPeriod: d.resetPeriod,
      excluded: !d.isTotal && !!d.excluded,
      updatedAt: t,
    });
    let hist = null;
    if (c.isTotal) {
      if (!was || !was.isTotal) g.totalAtBottom = false;
    } else {
      const newValue = toInt(d.value, 0);
      if (newValue !== oldValue) hist = { counterId: c.id, ts: t, kind: 'manual', delta: newValue - oldValue, total: newValue };
      c.value = newValue;
    }
    if (c.resetOn && (!was || !was.resetOn)) c.lastResetAt = t;
    if (isNew || was.excluded !== c.excluded || (was.isTotal && !c.isTotal)) {
      c.order = maxOrder(countersOf(g.id).filter(x => x.id !== c.id)) + 1;
    }
    S.counters.set(c.id, c);
    await saveCounter(c);
    g.updatedAt = t;
    await saveGroup(g);
    if (hist) await db.addHistory(hist);
    back();
  };
  return el;
}

function fmtDate(ts) {
  const d = new Date(ts);
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const date = `${String(d.getDate()).padStart(2, '0')} ${mon} ${String(d.getFullYear()).slice(-2)}`;
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${date}, <span class="t">${time}</span>`;
}
const UPDATE_LABEL = { manual: 'Manual input', reset: 'Reset', auto: 'Auto reset' };

function HistoryScreen(route, ctx) {
  const c = S.counters.get(route.cid);
  if (!c) { stack.pop(); return SCREENS[stack[stack.length - 1].screen](stack[stack.length - 1], ctx); }
  const el = h(`<div class="screen">
    ${header({ left: iconBtn('back', 'back', 'Back'), title: '<div class="title">History</div>', right: iconBtn('clear', 'trash', 'Delete history') })}
    <div class="scroller">
      <div class="h-head"><span>Date/Time</span><span>Update</span><span>Total</span></div>
      <div class="h-list"></div>
    </div></div>`);
  el.querySelector('[data-a=back]').onclick = back;
  el.querySelector('[data-a=clear]').onclick = async () => {
    if (!await confirmDialog({ message: 'Delete this counter\'s history?' })) return;
    await db.clearHistory([c.id]);
    refresh();
  };
  const list = el.querySelector('.h-list');
  db.historyFor(c.id).then(entries => {
    entries.sort((a, b) => b.ts - a.ts || b.id - a.id);
    if (!entries.length) { list.innerHTML = '<div class="empty small">No history yet</div>'; return; }
    list.innerHTML = entries.map(e => `<div class="rw" data-hid="${e.id}">${actsHTML(['del'])}
      <div class="row h-row"><span class="h-date">${fmtDate(e.ts)}</span>
      <span class="h-upd">${UPDATE_LABEL[e.kind] || (e.delta > 0 ? '+' : '') + fmt(e.delta)}</span>
      <span class="h-tot">${fmt(e.total)}</span></div></div>`).join('');
    list.querySelectorAll('.rw').forEach(rw => bindRow(rw, {
      actions: {
        del: async () => {
          if (!await confirmDialog({ message: 'Delete this entry?' })) return;
          await db.remove('history', +rw.dataset.hid);
          rw.remove();
        },
      },
    }));
  });
  return el;
}

function SettingsScreen(route, ctx) {
  const g = route.gid ? S.groups.get(route.gid) : null;
  const all = !g;
  const theme = S.settings.theme;
  const el = h(`<div class="screen">
    ${header({ left: iconBtn('back', 'back', 'Back'), title: '<div class="title">Settings</div>' })}
    <div class="scroller"><div class="form">
      <div class="card"><button class="set-item" data-a="report">${icon('alert')}<span>Report an Issue</span></button></div>
      <div class="card">
        <label class="set-item">${icon('sound')}<span>Sounds</span>${sw('sounds', S.settings.sounds)}</label>
        <div class="set-item">${icon('theme')}<span>Theme</span>
          <div class="seg mini">${[['system', 'System'], ['dark', 'Dark'], ['light', 'Light']].map(([k, l]) =>
            `<button type="button" data-theme="${k}" class="${theme === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      </div>
      <div class="card">
        <button class="set-item" data-a="export">${icon('export')}<span>Export Data</span></button>
        <button class="set-item" data-a="import">${icon('import')}<span>Import Data</span></button>
      </div>
      <div class="card-cap">${all ? 'All groups' : `Group ${q(g.name)}`}</div>
      <div class="card">
        <button class="set-item" data-a="clear">${icon('clearHistory')}<span>Clear All Counters History</span></button>
        <button class="set-item" data-a="reset">${icon('reset')}<span>Reset All Counters</span></button>
        <button class="set-item danger" data-a="delete">${icon('trash')}<span>${all ? 'Delete All Data' : 'Delete All Counters'}</span></button>
      </div>
      <div class="ver">Counter v${VERSION}</div>
    </div></div></div>`);
  const $ = s => el.querySelector(s);
  $('[data-a=back]').onclick = back;
  $('[data-a=report]').onclick = report;
  $('.switch input').addEventListener('change', e => { setSetting('sounds', e.target.checked); setSoundEnabled(e.target.checked); });
  el.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', async () => {
    S.settings.theme = b.dataset.theme;
    await db.setMeta('theme', b.dataset.theme);
    themeChanged();
  }));
  $('[data-a=export]').onclick = exportData;
  $('[data-a=import]').onclick = importData;

  const scopeCounters = () => (all ? [...S.counters.values()] : countersOf(g.id));
  const ALL = '<b class="caps">ALL</b>';
  $('[data-a=clear]').onclick = async () => {
    const msg = all ? `Clear the history of ${ALL} counters in ${ALL} groups?` : `Clear the history of all counters in ${q(g.name)}?`;
    if (!await confirmDialog({ message: msg })) return;
    await db.clearHistory(scopeCounters().map(c => c.id));
    toast('History cleared');
  };
  $('[data-a=reset]').onclick = async () => {
    const msg = all ? `Reset ${ALL} counters in ${ALL} groups to 0?` : `Reset all counters in ${q(g.name)} to 0?`;
    if (!await confirmDialog({ message: msg })) return;
    const list = scopeCounters().filter(c => !c.isTotal && c.value !== 0);
    const t = now();
    const hist = list.map(c => ({ counterId: c.id, ts: t, kind: 'reset', delta: -c.value, total: 0 }));
    list.forEach(c => { c.value = 0; c.updatedAt = t; });
    await db.putMany('counters', list);
    await db.addHistoryMany(hist);
    toast('Counters reset');
  };
  $('[data-a=delete]').onclick = async () => {
    const msg = all
      ? `Delete <b class="caps">ALL DATA</b>? All groups, counters and history will be permanently deleted.`
      : `Delete all counters in ${q(g.name)}? Their history will be deleted too.`;
    if (!await confirmDialog({ message: msg, confirm: 'Delete' })) return;
    if (all) {
      await db.clearData();
      S.groups.clear();
      S.counters.clear();
      setSetting('lastGroupId', null);
      resetTo([{ screen: 'groups' }]);
    } else {
      const ids = countersOf(g.id).map(c => c.id);
      ids.forEach(id => S.counters.delete(id));
      await db.deleteCounters(ids);
      back();
    }
  };
  return el;
}

const SCREENS = {
  groups: GroupsScreen, group: GroupScreen, reorder: ReorderScreen, counter: CounterScreen,
  edit: EditScreen, history: HistoryScreen, settings: SettingsScreen,
};

/* ================= settings actions ================= */
function report() {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)(?:_(\d+))?/);
  const ios = m ? m.slice(1).filter(Boolean).join('.') : '';
  const body = `\n\n\n—\nCounter v${VERSION}${ios ? `\niOS ${ios}` : ''}`;
  location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Counter v${VERSION}`)}&body=${encodeURIComponent(body)}`;
}

async function exportData() {
  const data = await db.exportData();
  const payload = { app: 'counter', format: 1, version: VERSION, exportedAt: new Date().toISOString(), ...data };
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = `counter-backup-${stamp}.json`;
  const file = new File([JSON.stringify(payload)], name, { type: 'application/json' });
  const ok = await confirmDialog({
    title: 'Backup ready',
    message: `${data.groups.length} groups, ${data.counters.length} counters, ${data.history.length} history entries.<br>Save the file to Files or iCloud Drive.`,
    confirm: 'Save', danger: false,
  });
  if (!ok) return;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('Could not save the file'); }
  } else {
    const url = URL.createObjectURL(file);
    const a = h(`<a download="${name}" href="${url}"></a>`);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

function importData() {
  const input = h('<input type="file" accept="application/json,.json" style="display:none">');
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.remove();
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
      if (data.app !== 'counter' || !['groups', 'counters', 'history'].every(k => Array.isArray(data[k]))) throw new Error('bad');
    } catch (e) { toast('This file is not a Counter backup'); return; }
    const when = data.exportedAt ? new Date(data.exportedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'unknown date';
    const ok = await confirmDialog({
      title: 'Import backup',
      message: `Replace <b class="caps">ALL DATA</b> with the backup from ${esc(when)}?<br>${data.groups.length} groups, ${data.counters.length} counters. Current data will be deleted.`,
      confirm: 'Replace',
    });
    if (!ok) return;
    await db.replaceData(data);
    await loadState();
    setSetting('lastGroupId', null);
    resetTo([{ screen: 'groups' }]);
    toast('Backup imported');
  });
  input.click();
}

/* ================= theme & startup ================= */
function applyTheme() {
  const t = effectiveTheme();
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('counter-theme', S.settings.theme); } catch (e) { /* private mode */ }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === 'light' ? '#f2f2f7' : '#000000';
}

// iOS home-screen apps repaint the status bar only when the page loads, so after a theme change
// the app reloads itself and comes back to the same screen. In a normal browser tab no reload is needed.
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function themeChanged() {
  applyTheme();
  if (!isStandalone()) { refresh(); return; }
  try { sessionStorage.setItem('counter-stack', JSON.stringify(stack)); } catch (e) { /* private mode */ }
  location.reload();
}

async function loadState() {
  const [groups, counters, meta] = await Promise.all([db.getAll('groups'), db.getAll('counters'), db.getMeta()]);
  S.groups = new Map(groups.map(g => [g.id, g]));
  S.counters = new Map(counters.map(c => [c.id, c]));
  Object.assign(S.settings, meta);
}

async function init() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
  await loadState();
  applyTheme();
  setSoundEnabled(S.settings.sounds);
  checkAutoResets(false);
  const last = S.settings.lastGroupId && S.groups.get(S.settings.lastGroupId);
  let saved = null;            // screens to return to after a theme-change reload
  try { saved = JSON.parse(sessionStorage.getItem('counter-stack')); sessionStorage.removeItem('counter-stack'); } catch (e) { /* none */ }
  stack = Array.isArray(saved) && saved.length && saved.every(r => r && SCREENS[r.screen]) ? saved
    : last ? [{ screen: 'groups' }, { screen: 'group', gid: last.id }] : [{ screen: 'groups' }];
  render();

  initAudio();
  document.addEventListener('touchstart', () => {}, { passive: true });     // enables :active on iOS
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (S.settings.theme === 'system') themeChanged();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAutoResets(true); });
  setInterval(() => checkAutoResets(true), 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW', err));
}

init().catch(err => {
  console.error(err);
  appEl.innerHTML = `<div class="empty">Could not open the app storage.<br>${esc(err && err.message)}</div>`;
});
