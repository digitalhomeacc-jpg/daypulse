// Movable To-Do Groups with Breathing Rest Timers.
// Stored per day in day(d).groups = [{ id, name, at: '19:30', restMin: 5, keys: ['pg:...', 't:...'] }].
// Moving a group or changing its rest timer cascades l:<key> onto every member so Flow and widgets stay in sync.
import { slot, S, h, today, peekDay, day, stampDay, nowMin, dur, hm, uid } from './core.js';
import { openSheet, closeSheet, refreshSheet, toast, haptic, ICON, CHECK, pushSheet } from './ui.js';
import { ACT, CHANGE, INPUT, commit, app } from './act.js';
import { tasksOn, taskBy, isDone, taskIcon, autoOf, timerOf, usualOf, guessMin } from './tasks.js';
import { pgToday, pgDay, pgFlow } from './pg27.js';
import { startGroup } from './player.js';
import { playSfx } from './sfx.js';
import { daySlotsHtml } from './replan.js';
import { dd, entSections, dangerZone } from './dd.js';

const toMin = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
const toHM = m => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 1440) + 1440) % 1440 % 60).padStart(2, '0')}`;
const REST_OPTS = [0, 2, 5, 10, 15];
const PGI = { lectures: '🎬', new: '🎬', revision: '🔁', rev: '🔁', mis: '🎯', anki: '🃏', qbank: '❓', pyq: '📜', notes: '📝', blk: '📚' };

export const groupsOf = d => (peekDay(d)?.groups || []).filter(g => g && Array.isArray(g.keys) && g.keys.length);
export const groupedKeysOf = d => new Set(groupsOf(d).flatMap(g => g.keys));

export function resolveItem(d, key) {
  const t = taskBy(d, key);
  if (t) {
    const len = Math.max(5, Math.round(+t.est || usualOf(t.key, d) || guessMin(t.name) || 30));
    return { key, name: t.name, icon: taskIcon(t), len, done: isDone(d, key), kind: t.kind, pg: t.pg || null, t };
  }
  if (key.startsWith('pg:')) {
    const pk = key.slice(3);
    const it = (pgToday(d)?.items || []).find(x => x?.k === pk);
    if (it) return { key, name: it.t || 'Study', icon: PGI[it.kind] || '📚', len: Math.max(10, Math.round(+it.m || 30)), done: !!it.done, kind: 'pg', pg: it, t: null };
  }
  return null;
}

export function resolveGroup(d, g) {
  const base = toMin(g.at);
  const at = base != null ? slot(base) : Math.ceil((nowMin() + 5) / 5) * 5;
  const restMin = Math.max(0, Math.round(+g.restMin || 0));
  const items = [];
  let cur = at;
  for (const key of g.keys || []) {
    const it = resolveItem(d, key);
    if (!it) continue;
    if (items.length && restMin > 0) cur += restMin;
    const start = cur, end = cur + it.len;
    items.push({ ...it, start, end });
    cur = end;
  }
  const totalLen = Math.max(5, cur - at);
  return { g, at, end: at + totalLen, totalLen, restMin, items, doneCount: items.filter(x => x.done).length };
}

export function syncGroupTimes(d, g) {
  const r = day(d); r.c ||= {};
  const res = resolveGroup(d, g);
  // The first time an item is set by its set, what it had is kept (g.orig), so Ungroup can put it back.
  g.orig ||= {};
  for (const it of res.items) {
    const hmStr = toHM(it.start);
    const tk = it.key.startsWith('t:') ? (r.tasks || []).find(x => `t:${x.id}` === it.key) : null;
    if (!(it.key in g.orig)) g.orig[it.key] = { l: r.c[`l:${it.key}`] ?? null, at: tk ? (tk.at ?? null) : null };
    r.c[`l:${it.key}`] = hmStr;
    // Only its time changes: "first thing" (when: 'wake'), skipped (x:) and Inbox (ib:) are left as they are.
    if (tk) tk.at = hmStr;
  }
  stampDay(d);
  return res;
}
// Put back the times the items had before they went into set g (all of them, or only `keys`).
export function restoreGroupTimes(d, g, keys = null) {
  const r = day(d); r.c ||= {};
  for (const [k, o] of Object.entries(g.orig || {})) {
    if (keys && !keys.includes(k)) continue;
    if (o.l == null) delete r.c[`l:${k}`]; else r.c[`l:${k}`] = o.l;
    const tk = k.startsWith('t:') ? (r.tasks || []).find(x => `t:${x.id}` === k) : null;
    if (tk) { if (o.at == null) delete tk.at; else tk.at = o.at; }
    if (g.orig) delete g.orig[k];
  }
  stampDay(d);
}

// Compute a clean new start minute when tapping ↑ Earlier or ↓ Later relative to adjacent blocks in Flow.
export function shiftTimeRelative(d, excludeKeys, dir, curAt, curLen) {
  const ex = new Set(Array.isArray(excludeKeys) ? excludeKeys : [excludeKeys]);
  const r = peekDay(d), rows = [];
  const gKeys = groupedKeysOf(d);
  for (const g of groupsOf(d)) {
    if (g.keys.some(k => ex.has(k))) continue;
    const rg = resolveGroup(d, g);
    if (rg.items.length) rows.push({ at: rg.at, len: rg.totalLen });
  }
  for (const t of tasksOn(d)) {
    if (ex.has(t.key) || gKeys.has(t.key) || r?.c?.[`x:${t.key}`] || r?.c?.[`ib:${t.key}`]) continue;
    if (!['plan', 'repeat', 'pg'].includes(t.kind)) continue;
    const raw = r?.c?.[`l:${t.key}`] || t.at;
    const m = toMin(raw); if (m == null) continue;
    rows.push({ at: slot(m), len: Math.max(10, Math.round(+t.est || 30)) });
  }
  for (const [a, b] of (pgDay(d)?.planned?.segs || pgDay(d)?.duty?.segs || [])) {
    if (b > a) rows.push({ at: a, len: b - a });
  }
  const hasIndivLecs = (pgToday(d)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
  for (const b of pgFlow(d)) {
    if (hasIndivLecs && b.kind === 'lectures') continue;
    const m = toMin(b.from); if (m != null) rows.push({ at: slot(m), len: Math.max(10, Math.round(+b.m || 30)) });
  }
  rows.sort((p, q) => p.at - q.at);
  if (dir < 0) {
    const prev = [...rows].reverse().find(x => x.at < curAt - 2);
    if (prev) {
      const target = Math.max(240, Math.floor((prev.at - curLen - 5) / 5) * 5);
      return target < curAt ? target : Math.max(240, curAt - 30);
    }
    return Math.max(240, curAt - 30);
  }
  const next = rows.find(x => x.at > curAt + 2);
  if (next) {
    const target = Math.min(1655, Math.ceil((next.at + next.len + 5) / 5) * 5);
    return target > curAt ? target : Math.min(1655, curAt + 30);
  }
  return Math.min(1655, curAt + 30);
}

// Candidates eligible to be added to a group on day d.
function groupCandidates(d, excludeSet = new Set()) {
  const r = peekDay(d), out = [], seen = new Set();
  for (const t of tasksOn(d)) {
    if (!['plan', 'repeat', 'pg'].includes(t.kind)) continue;
    if (t.kind !== 'pg' && (autoOf(t.it) || timerOf(t.it)?.vault)) continue;
    if (t.kind === 'pg' && (!t.pg || t.pg.kind === 'blk')) continue;
    if (isDone(d, t.key) || r?.c?.[`x:${t.key}`] || excludeSet.has(t.key) || seen.has(t.key)) continue;
    seen.add(t.key);
    out.push(resolveItem(d, t.key));
  }
  for (const it of (pgToday(d)?.items || [])) {
    if (!it?.k || it.kind === 'blk' || it.done) continue;
    const k = `pg:${it.k}`;
    if (r?.c?.[`x:${k}`] || excludeSet.has(k) || seen.has(k)) continue;
    seen.add(k);
    const ri = resolveItem(d, k);
    if (ri) out.push(ri);
  }
  return out.filter(Boolean);
}

/* ---------- Flow Group Card renderer ---------- */
export function groupRow(d, res, M, ovName = '') {
  const { g, at, end, totalLen, restMin, items, doneCount } = res;
  const allDone = items.length > 0 && doneCount === items.length;
  const isT = d === today(), isNow = isT && !allDone && M >= at && M < end;
  const body = items.map((it, idx) => {
    const restPill = idx > 0 && restMin > 0
      ? `<div class="grp-rest" aria-label="${restMin} minute breathing rest"><span>🌬 ${restMin}m breathing rest</span></div>`
      : '';
    return `${restPill}<button type="button" class="grp-it${it.done ? ' done' : ''}" data-key="gi-${h(it.key)}" data-act="grp-item-tap" data-k="${h(it.key)}" data-d="${d}">
      <span class="grp-tm num">${hm(it.start)}–${hm(it.end % 1440)}</span>
      <span class="grp-ic">${h(it.icon)}</span>
      <span class="grow grp-nm">${h(it.name)}</span>
      <span class="grp-ln num">${dur(it.len)}${it.done ? ' ✓' : ''}</span>
    </button>`;
  }).join('');
  const dragAttrs = !allDone ? ` data-drag-k="grp:${h(g.id)}" data-drag-kind="grp" data-drag-d="${d}" data-drag-at="${at}" data-drag-len="${totalLen}" data-drag-name="${h(g.name)}"` : '';
  const ovTag = ovName ? ` · <span class="fl-ov-tag">⚠️ Overlaps ${h(ovName)}</span>` : '';
  return `<div class="fl-i fl-grp${allDone ? ' s-done' : ''}${isNow ? ' fl-cur' : ''}${ovName ? ' is-ov' : ''}" data-key="fl-grp-${h(g.id)}"${dragAttrs} style="--c:#4cc9c0">
    <button class="fl-tm num" data-act="grp-open" data-id="${h(g.id)}" data-d="${d}" aria-label="Edit group ${h(g.name)}">${hm(at)}<small>${hm(end % 1440)}</small></button>
    <div class="fl-p fl-pv" style="--c:#4cc9c0;height:44px"><span>📦</span></div>
    <div class="fl-b grp-card">
      <div class="grp-hd">
        <button class="grp-title grow" data-act="grp-open" data-id="${h(g.id)}" data-d="${d}">
          <b>${h(g.name)}</b>
          <small class="num">${hm(at)}–${hm(end % 1440)} · ${dur(totalLen)}${restMin ? ` (incl. ${restMin}m rests)` : ''} · ${doneCount}/${items.length}${ovTag}</small>
        </button>
        <div class="grp-acts">
          ${!allDone && isT ? `<button class="btn sm primary" data-act="grp-play" data-id="${h(g.id)}" data-d="${d}">▶︎ Play Focus Set</button>` : ''}
        </div>
      </div>
      <div class="grp-list">${body}</div>
    </div>
    ${!allDone ? '<span class="fl-drag" role="button" aria-label="Drag to reschedule">⋮⋮</span>' : '<span></span>'}
  </div>`;
}

export function todayGroupCard(d, res) {
  const { g, at, end, totalLen, restMin, items, doneCount } = res;
  const allDone = items.length > 0 && doneCount === items.length;
  const isT = d === today();
  const chips = items.map(it => `<button type="button" class="td-grp-chip${it.done ? ' done' : ''}" data-act="grp-item-tap" data-k="${h(it.key)}" data-d="${d}"><span>${h(it.icon)}</span><span class="td-grp-nm">${h(it.name)}</span><small class="num">${it.done ? '✓' : hm(it.start)}</small></button>`).join('');
  return `<div class="td-grp${allDone ? ' done' : ''}" data-key="td-grp-${h(g.id)}">
    <div class="td-grp-hd">
      <button class="td-grp-t grow" data-act="grp-open" data-id="${h(g.id)}" data-d="${d}">
        <span class="td-grp-ic">📦</span>
        <span class="grow">
          <b>${h(g.name)}</b>
          <small class="num">${hm(at)}–${hm(end % 1440)} · ${dur(totalLen)} · ${doneCount}/${items.length}${restMin ? ` · <span class="td-grp-rb">🌬 ${restMin}m rest</span>` : ''}</small>
        </span>
      </button>
      <div class="grp-acts">
        ${!allDone && isT ? `<button class="btn sm primary" data-act="grp-play" data-id="${h(g.id)}" data-d="${d}">▶︎ Play</button>` : ''}
        <button type="button" class="dd-more" data-act="ent-open" data-type="set" data-id="${h(g.id)}" data-d="${d}" aria-label="${h(g.name)} settings">⋯</button>
      </div>
    </div>
    <div class="td-grp-chips">${chips}</div>
  </div>`;
}

/* ---------- Create Group Sheet ---------- */
let C = null; // { d, name, at, restMin, keys: Set }
export function openGroupCreate(d = today(), preselectKey = null) {
  const defAt = toHM(Math.ceil((nowMin() + 5) / 5) * 5);
  C = { d, name: '', at: defAt, restMin: 5, keys: new Set(preselectKey ? [preselectKey] : []) };
  haptic();
  openSheet(createView, { cls: 'tm', onClose: () => { C = null; } });
}
function createView() {
  if (!C) return '';
  const { d } = C, existing = groupedKeysOf(d);
  const cands = groupCandidates(d, new Set([...existing].filter(k => !C.keys.has(k))));
  const sel = cands.filter(x => C.keys.has(x.key));
  const total = sel.reduce((s, x) => s + x.len, 0) + Math.max(0, sel.length - 1) * C.restMin;
  return `<div class="shead"><h3>New Focus Set</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    <p class="lead">Put 2+ items into one Focus Set that moves as one, with breathing rests between them.</p>
    <input class="in" data-in="grp-cname" value="${h(C.name)}" maxlength="48" placeholder="Group name (e.g. Evening study sprint)">
    <div class="lbl bl-lbl"><span>Pick items (${C.keys.size} selected)</span></div>
    ${cands.length ? `<div class="card flush bl-steps">${cands.map(x => {
      const on = C.keys.has(x.key);
      return `<button class="row${on ? ' on' : ''}" data-act="grp-ctog" data-k="${h(x.key)}"><span class="chk">${CHECK}</span><span class="em">${h(x.icon)}</span><span class="grow"><div class="t">${h(x.name)}</div><div class="s num">${dur(x.len)}${x.kind === 'pg' ? ' · PG27' : ''}</div></span></button>`;
    }).join('')}</div>` : '<p class="hint">No ungrouped open tasks or PG27 items left today.</p>'}
    <div class="lbl bl-lbl"><span>Start time & breathing rest</span>${sel.length >= 2 ? `<span class="faint num">Total ${dur(total)}</span>` : ''}</div>
    <div class="card grp-cfg">
      <div class="grp-cfg-r"><span class="grow">Starts at</span><input type="time" class="in sm" data-ch="grp-cat" value="${C.at}" aria-label="Group start time"></div>
      <div class="grp-cfg-r" style="margin-top:8px"><span>Rest between items</span></div>
      <div class="chips scroll" style="margin-top:6px">${REST_OPTS.map(m => `<button class="chip${C.restMin === m ? ' on' : ''}" data-act="grp-crest" data-v="${m}">${m ? `🌬 ${m}m` : 'No rest'}</button>`).join('')}</div>
    </div>
    <details class="bl-det" style="margin-top:8px"><summary class="link small">Free windows</summary>${daySlotsHtml(d, total || 30, 'grp-slot')}</details>
    <button class="btn primary block" style="margin-top:14px" data-act="grp-csave"${C.keys.size >= 2 ? '' : ' disabled'}>Create group (${C.keys.size})</button>`;
}

/* ---------- Edit / Move Group Sheet ---------- */
let E = null; // { d, id, adding }
export function openGroupEdit(d, id) {
  if (!groupsOf(d).find(g => g.id === id)) return;
  E = { d, id, adding: false };
  haptic();
  openSheet(editView, { cls: 'tm', onClose: () => { E = null; } });
}
function editView() {
  if (!E) return '';
  const { d, id } = E, g = (peekDay(d)?.groups || []).find(x => x.id === id);
  if (!g) return '';
  const res = resolveGroup(d, g), isT = d === today(), allDone = res.items.length > 0 && res.doneCount === res.items.length;
  const addCands = E.adding ? groupCandidates(d, groupedKeysOf(d)) : [];
  const identity = `<div class="lbl">Title</div><input class="in" data-ch="grp-name" data-key="grp-name" maxlength="40" value="${h(g.name)}" aria-label="Focus Set title" enterkeyhint="done" style="margin:8px 0 10px">
    ${dd('ent:gat', `<span>Starts</span>`, `<div class="chips flat"><button type="button" class="chip" data-act="grp-nudge" data-v="-15">−15m</button><button type="button" class="chip" data-act="grp-nudge" data-v="15">+15m</button><label class="chip tpick">🕐 Pick<input type="time" data-ch="grp-eat" value="${toHM(res.at)}" aria-label="Focus Set start time"></label></div>
      <details class="bl-det" style="margin-top:8px"><summary class="link small">Free windows</summary>${daySlotsHtml(d, res.totalLen, 'grp-slot', `grp:${g.id}`)}</details>`, { sub: `${hm(res.at)}–${hm(res.end % 1440)} · ${dur(res.totalLen)}` })}
    ${dd('ent:grest', '<span>Breathing rest between items</span>', `<div class="chips flat">${REST_OPTS.map(m => `<button type="button" class="chip${res.restMin === m ? ' on' : ''}" data-act="grp-erest" data-v="${m}" aria-pressed="${res.restMin === m}">${m ? `🌬 ${m}m` : 'No rest'}</button>`).join('')}</div>`, { sub: res.restMin ? `${res.restMin}m` : 'None' })}`;
  const membership = `<div class="lbl bl-lbl"><span>Items (${res.items.length})</span><button type="button" class="link small" data-act="grp-eadd-tog">${E.adding ? 'Done' : '+ Add item'}</button></div>
    <div class="card flush bl-steps">${res.items.map((it, i) => `<div class="frow bl-srow${it.done ? ' is-done' : ''}" data-key="ge-${h(it.key)}">
      <div class="row"><span class="em">${h(it.icon)}</span><span class="grow"><div class="t">${h(it.name)}</div><div class="s num">${hm(it.start)}–${hm(it.end % 1440)} · ${dur(it.len)}</div></span></div>
      <div class="bl-sacts">
        <button class="iconbtn sm" data-act="grp-move" data-i="${i}" data-v="-1"${i === 0 ? ' disabled' : ''} aria-label="Move up">↑</button>
        <button class="iconbtn sm" data-act="grp-move" data-i="${i}" data-v="1"${i === res.items.length - 1 ? ' disabled' : ''} aria-label="Move down">↓</button>
        <button class="iconbtn sm bl-sdel" data-act="grp-rem" data-k="${h(it.key)}" aria-label="Take ${h(it.name)} out of the Focus Set">×</button>
      </div>
    </div>`).join('')}</div>
    ${E.adding ? `<div class="card flush bl-steps" style="margin-top:8px">${addCands.length ? addCands.map(x => `<button class="row" data-act="grp-eadd" data-k="${h(x.key)}"><span class="em">＋</span><span class="em">${h(x.icon)}</span><span class="grow"><div class="t">${h(x.name)}</div><div class="s num">${dur(x.len)}</div></span></button>`).join('') : '<p class="hint" style="padding:10px 14px">No more open items today that aren\'t in a Focus Set.</p>'}</div>` : ''}
    <p class="hint">× only takes an item out of this Focus Set; it stays on your day with its own time.</p>`;
  const rules = `<div class="card flush tm-list">
      <button class="row" data-act="grp-inbox"><span class="em">📥</span><span class="grow"><div class="t">Not today → Inbox (all items)</div></span><span class="faint">›</span></button>
    </div>`;
  const danger = dangerZone('set', { id: g.id, d }, g.name, 'Removes this Focus Set only. Its items stay on your day at their own times. Undo brings the set back.');
  return `<div class="tm-h"><span class="tm-ic">📦</span><div class="grow"><h3>${h(g.name)}</h3><p class="sh-sub num">Focus Set · ${hm(res.at)}–${hm(res.end % 1440)} · ${dur(res.totalLen)}${res.restMin ? ` · ${res.restMin}m breathing rests` : ''} · ${res.doneCount}/${res.items.length} done</p></div></div>
    ${isT && !allDone ? `<div class="bl-prim"><button class="btn primary grow" data-act="grp-play" data-id="${h(g.id)}" data-d="${d}">▶︎ Play Focus Set</button></div>` : ''}
    ${entSections({ identity, membership, rules, danger })}`;
}
CHANGE['grp-name'] = el => editGroup(g => { const v = el.value.trim(); if (v) g.name = v.slice(0, 40); });

/* ---------- Add Single Item to Group Sheet ---------- */
let A = null; // { d, key }
export function openAddToGroup(d, key) {
  A = { d, key };
  haptic();
  openSheet(addToView, { cls: 'tm', onClose: () => { A = null; } });
}
function addToView() {
  if (!A) return '';
  const { d, key } = A, it = resolveItem(d, key), gs = groupsOf(d);
  return `<div class="shead"><h3>Add to a Focus Set</h3><button class="navbtn" data-act="sheet-close">Close</button></div>
    ${it ? `<p class="lead">${h(it.icon)} ${h(it.name)} · ${dur(it.len)}</p>` : ''}
    ${gs.length ? `<div class="lbl">Your Focus Sets</div><div class="card flush tm-list">${gs.map(g => {
      const res = resolveGroup(d, g), has = g.keys.includes(key);
      return `<button class="row" data-act="grp-put" data-id="${h(g.id)}"${has ? ' disabled' : ''}><span class="em">📦</span><span class="grow"><div class="t">${h(g.name)}</div><div class="s num">${hm(res.at)} · ${res.items.length} items${has ? ' · already in' : ''}</div></span><span class="faint">${has ? '✓' : '＋'}</span></button>`;
    }).join('')}</div>` : ''}
    <button class="btn primary block" style="margin-top:12px" data-act="grp-new-with">＋ New Focus Set with this item</button>`;
}

/* ---------- Actions ---------- */
ACT['grp-create'] = el => openGroupCreate(el.dataset.d || today());
ACT['grp-open'] = el => openGroupEdit(el.dataset.d || today(), el.dataset.id);
ACT['grp-item-tap'] = el => {
  const d = el.dataset.d || today(), key = el.dataset.k;
  if (!key) return;
  haptic();
  if (key.startsWith('pg:') && ACT['fl-pg-open']) { ACT['fl-pg-open']({ dataset: { d, k: key } }); return; }
  import('./menu.js').then(m => m.openMenu(d, key));
};
ACT['grp-add-for'] = el => { const d = el.dataset.d || today(), k = el.dataset.k; pushSheet(() => openAddToGroup(d, k), { opener: true, back: 'Back' }); };
ACT['grp-play'] = el => {
  const d = el.dataset.d || today(), g = groupsOf(d).find(x => x.id === el.dataset.id);
  if (!g) return;
  const res = resolveGroup(d, g);
  closeSheet();
  startGroup(d, { id: g.id, name: g.name, restMin: res.restMin, items: res.items });
};

INPUT['grp-cname'] = el => { if (C) C.name = el.value; };
CHANGE['grp-cat'] = el => { if (C && el.value) { C.at = el.value; refreshSheet(); } };
ACT['grp-crest'] = el => { if (!C) return; C.restMin = +el.dataset.v; haptic(); refreshSheet(); };
ACT['grp-ctog'] = el => {
  if (!C) return;
  const k = el.dataset.k;
  if (C.keys.has(k)) C.keys.delete(k); else C.keys.add(k);
  haptic(); refreshSheet();
};
ACT['grp-csave'] = () => {
  if (!C || C.keys.size < 2) return;
  const { d, at, restMin, keys } = C;
  const name = C.name.trim() || 'Focus Set';
  const g = { id: uid(), name, at, restMin, keys: [...keys] };
  const r = day(d);
  r.groups = [...(r.groups || []), g];
  syncGroupTimes(d, g);
  closeSheet(); haptic(2); commit();
  toast(`📦 ${name} · ${hm(toMin(at))}`);
};

function editGroup(fn, msg) {
  if (!E) return;
  const { d, id } = E, r = day(d), g = (r.groups || []).find(x => x.id === id);
  if (!g) return;
  fn(g, r);
  syncGroupTimes(d, g);
  playSfx('tick'); haptic(); commit(); refreshSheet();
  if (msg) toast(typeof msg === 'function' ? msg(g) : msg);
}
CHANGE['grp-eat'] = el => { if (el.value) editGroup(g => { g.at = el.value; }, g => `📦 ${g.name} · ${hm(toMin(g.at))}`); };
ACT['grp-slot'] = el => {
  if (!el.dataset.v) return;
  if (C) { C.at = el.dataset.v; playSfx('tick'); haptic(); refreshSheet(); return; }
  if (E) editGroup(g => { g.at = el.dataset.v; }, g => `📦 ${g.name} · ${hm(toMin(g.at))}`);
};
ACT['grp-nudge'] = el => {
  if (!E) return;
  const { d, id } = E, g = (peekDay(d)?.groups || []).find(x => x.id === id); if (!g) return;
  const res = resolveGroup(d, g), to = toHM(res.at + +el.dataset.v);
  editGroup(x => { x.at = to; }, x => `📦 ${x.name} · ${hm(toMin(x.at))}`);
};
ACT['grp-erest'] = el => editGroup(g => { g.restMin = +el.dataset.v; });
ACT['grp-move'] = el => {
  const i = +el.dataset.i, dv = +el.dataset.v;
  editGroup(g => {
    const j = i + dv;
    if (j < 0 || j >= g.keys.length) return;
    [g.keys[i], g.keys[j]] = [g.keys[j], g.keys[i]];
  });
};
ACT['grp-rem'] = el => {
  if (!E) return;
  const { d, id } = E, r = day(d), g = (r.groups || []).find(x => x.id === id); if (!g) return;
  restoreGroupTimes(d, g, [el.dataset.k]);
  g.keys = g.keys.filter(k => k !== el.dataset.k);
  if (!g.keys.length) { r.groups = (r.groups || []).filter(x => x.id !== id); stampDay(d); closeSheet(); haptic(); commit(); toast('Out of the Focus Set · the item is kept (the set is empty, so it\'s gone)'); return; }
  syncGroupTimes(d, g); haptic(); commit(); refreshSheet(); toast('Out of the Focus Set · the item is kept');
};
ACT['grp-eadd-tog'] = () => { if (!E) return; E.adding = !E.adding; haptic(); refreshSheet(); };
ACT['grp-eadd'] = el => editGroup(g => { if (!g.keys.includes(el.dataset.k)) g.keys.push(el.dataset.k); E.adding = false; });
ACT['grp-ungroup'] = () => {
  if (!E) return;
  const { d, id } = E, r = day(d), g = (r.groups || []).find(x => x.id === id); if (!g) return;
  const copy = JSON.parse(JSON.stringify(g));
  r.groups = (r.groups || []).filter(x => x.id !== id);
  restoreGroupTimes(d, g);
  stampDay(d); closeSheet(); haptic(); commit();
  toast(`Focus Set removed · ${copy.name} · items kept`, () => { const R = day(d); R.groups = [...(R.groups || []), copy]; syncGroupTimes(d, copy); commit(); });
};
ACT['grp-inbox'] = () => {
  if (!E) return;
  const { d, id } = E, r = day(d), g = (r.groups || []).find(x => x.id === id); if (!g) return;
  const snap = JSON.parse(JSON.stringify(r));
  for (const k of g.keys) {
    delete r.c[`l:${k}`];
    if (k.startsWith('t:')) { const tk = (r.tasks || []).find(x => `t:${x.id}` === k); if (tk) delete tk.at; }
    r.c[`ib:${k}`] = 1;
  }
  r.groups = (r.groups || []).filter(x => x.id !== id);
  stampDay(d); closeSheet(); haptic(); commit();
  toast(`Moved ${g.name} to Inbox`, () => { S.days[d] = snap; stampDay(d); commit(); });
};
// Put a to-do in / take it out of a focus set from its menu. The to-do itself is never touched.
export function toggleInGroup(d, gid, key) {
  const r = day(d), g = (r.groups || []).find(x => x.id === gid); if (!g) return null;
  const had = g.keys.includes(key);
  if (had) { g.keys = g.keys.filter(k => k !== key); restoreGroupTimes(d, g, [key]); } else g.keys.push(key);
  if (!g.keys.length) r.groups = r.groups.filter(x => x.id !== gid); else syncGroupTimes(d, g);
  stampDay(d); return !had;
}
ACT['grp-put'] = el => {
  if (!A) return;
  const { d, key } = A, r = day(d), g = (r.groups || []).find(x => x.id === el.dataset.id); if (!g) return;
  if (!g.keys.includes(key)) g.keys.push(key);
  syncGroupTimes(d, g); closeSheet(); haptic(2); commit();
  toast(`Added to 📦 ${g.name}`);
};
ACT['grp-new-with'] = () => {
  if (!A) return;
  const { d, key } = A;
  pushSheet(() => openGroupCreate(d, key), { opener: true, back: 'Groups' });
};
