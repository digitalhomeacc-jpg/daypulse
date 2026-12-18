// Map: Duty timer, quick unplanned logging, and the 24-hour timeline. PG27 pre-paints sleep, duty
// and study (badged PG27), Screen Time fills in from the App automations, groups track the rest.
import { stopRoutine, routineOwns } from '../player.js';
import { S, h, today, iso, addDays, fmtDay, dur, hm, active, moment, showName, running, startMoment, toggleMoment, stopMoment, removeBlock, uid, dayOf, dayStart, parseD, screenMins, eventsOn, minOfDay, habit, kindOf, allowOf, touch, day, peekDay, stampDay } from '../core.js';
import { seg, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { paint } from '../ledger.js';
import { pgDay, pgLinked, sleepHours, pgCache } from '../pg27.js';
import { topBar } from './today.js';
import { openEditor } from './editor.js';
import * as sync from '../sync.js';
import { dayGuesses, guessedMins, guessAt, dropGuess } from '../guess.js';
import { fillNow } from './now.js';
import { SCREENS } from '../nav.js';
import { go } from './kit.js';
import { sec } from './kit.js';
import { taskBy, recalcTaskMins } from '../tasks.js';

const SRC = ['', 'PG27', '', 'Screen', 'Watch / iPhone'];
const MCOL = ['#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#f43f5e', '#a78bfa', '#2dd4bf', '#eab308', '#fb7185', '#22c55e'];
// The unmapped hours as guesses from your usual day: drop any that are wrong, fill the rest.
function guessBlock(d, G) {
  return `<p class="hint" style="margin:10px 0 6px">From your usual days, the unmapped hours were probably:</p>
    <div class="guesses">${G.map(g => `<div class="guess" data-key="gs-${h(g.k)}"><i style="background:${g.m.color}"></i><span class="grow">${h(g.m.icon)} ${h(showName(g.m))}</span><span class="num muted small">${hm(g.a)}–${hm(g.b)}</span><button class="x" data-act="g-drop" data-d="${d}" data-k="${h(g.k)}" aria-label="Not this one">×</button></div>`).join('')}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="g-fill" data-d="${d}">Fill in ${dur(guessedMins(G))}</button>`;
}
function nowView() {
  const d = today(), r = running(), L = paint(d), p = pgDay(d), G = dayGuesses(d);
  const rc = r ? moment(r.c) : null, rt = r?.task ? taskBy(d, r.task) : null;
  const du = moment('duty'), dutyLive = r?.c === 'duty', dutySegs = p?.planned?.segs || p?.duty?.segs || [], dutyMins = L.totals.duty || 0;
  const pgBits = [];
  if (p?.duty) pgBits.push(`Duty ${dur(p.duty.mins)}`);
  if (p?.study?.total) pgBits.push(`Study ${dur(p.study.total)}`);
  const sl = sleepHours(d); if (sl) pgBits.push(`Slept ${sl.checkin ? '~' : ''}${dur(sl.h * 60)}${sl.checkin ? ' (check-in)' : ''}`);
  const sc = screenMins(d);
  const blks = S.blocks.filter(b => dayOf(b.a) === d && b.c !== 'sleep' && b.c !== 'screen').slice().sort((a, b) => b.a - a.a);
  return `<div class="card${r ? ' glow' : ''}" data-key="live">
    ${r ? `<div class="livebar"><span style="font-size:34px">${h(rc?.icon || '⏺')}</span><div class="grow"><div class="small muted">Now · since ${hm(minOfDay(r.a))}</div><div style="font-weight:650;font-size:17px">${h(rt ? `${rt.name} · ${showName(rc)}` : showName(rc))}</div></div>
      <span class="clock" data-since="${r.a}">0:00</span></div>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="m-stop">${ICON.stop} Stop</button><button class="btn" data-act="m-note">Note</button></div>`
    : `<div class="hstack"><span style="font-size:28px">⏺</span><div class="grow"><b>Nothing running</b><div class="small muted">Start Duty, log something unplanned, or start a to-do from Today.</div></div></div>`}
  </div>
  ${du && !du.archived ? `<div class="card${dutyLive ? ' glow' : ''}" data-key="duty-card" style="--c:${du.color || '#38bdf8'}">
    <div class="hstack"><span style="font-size:28px">${h(du.icon || '🩺')}</span>
      <div class="grow"><b>${h(showName(du))} timer</b><div class="small muted num">${dutyLive ? `<span data-since="${r.a}"></span> live · started ${hm(minOfDay(r.a))}` : [dutyMins ? `${dur(dutyMins)} today` : '', dutySegs.length ? `shift ${dutySegs.map(([a, b]) => `${hm(a)}–${hm(b % 1440)}`).join(', ')}` : ''].filter(Boolean).join(' · ') || 'Hospital duty'}</div></div>
      <button class="btn sm${dutyLive ? '' : ' primary'}" data-act="m-duty">${dutyLive ? `${ICON.stop} Stop` : '▶ Start'}</button></div></div>` : ''}
  <div class="btns" style="margin-bottom:12px" data-key="nowbtns"><button class="btn primary grow" data-act="m-unplanned">${ICON.plus} Log something unplanned</button><button class="btn" data-act="m-edit">${ICON.edit} Groups</button></div>
  ${pgBits.length || sc.total || G.length ? `<div class="card" data-key="auto"><h2>Mapped for you <span class="end">${pgBits.length ? '<span class="pill pg">PG27</span>' : ''}</span></h2>
    ${pgBits.length || sc.total ? `<button class="small linkrow" ${go('day', { d })}>${[...pgBits, sc.total ? `Screen ${sc.est ? '~' : ''}${dur(sc.total)}` : ''].filter(Boolean).join(' · ')}<span class="faint">${ICON.chev}</span></button>` : ''}
    ${G.length ? guessBlock(d, G) : `<p class="hint">Time comes from your to-dos inside routines and mini plans, Duty, and Watch sleep. ${dur(L.unmapped)} unmapped so far.</p>`}</div>` : !sync.account() && !pgLinked() ? `<div class="card" data-key="auto"><h2>Link PG27</h2><p class="hint" style="margin:0">Sign in once (Settings → Cloud & PG27) and your Watch sleep, duty shifts and study sessions paint themselves here.</p></div>` : ''}
  ${blks.length ? `${sec('Logged today', 'm-log', `${blks.length} ${blks.length === 1 ? 'entry' : 'entries'}`)}<div class="card flush" data-key="m-logs">${blks.map(b => {
    const m = moment(b.c), bt = b.task ? taskBy(d, b.task) : null, endMs = b.b ?? Date.now(), mins = Math.max(1, Math.round((endMs - b.a) / 6e4));
    const title = bt ? `${showName(m)} · ${bt.name}` : showName(m);
    return `<button class="row" data-act="m-block" data-d="${d}" data-id="${b.id}"><span class="em">${h(m?.icon || '⏱')}</span><span class="grow"><div class="t">${h(title)}</div><div class="s num">${hm(minOfDay(b.a))}–${b.b == null ? 'now' : hm(minOfDay(b.b))} · ${dur(mins)}${b.note ? ` · ${h(b.note)}` : ''}</div></span><span class="faint">${ICON.chev}</span></button>`;
  }).join('')}</div>` : ''}`;
}

function timeline(L, d) {
  const isToday = d === clockDay(), sw = s => `<i style="left:${(s.a / 14.4).toFixed(2)}%;width:${((s.b - s.a) / 14.4).toFixed(2)}%;background:${s.cat.color}" class="${s.future ? 'f' : ''}${s.src === 1 ? ' pgs' : ''}"></i>`;
  const dots = eventsOn(d).filter(e => habit(e.k) || e.k === 'urge_resisted').map(e => `<span class="ev" style="left:${(minOfDay(e.at) / 14.4).toFixed(2)}%;${e.k === 'urge_resisted' ? 'background:var(--accent)' : ''}"></span>`).join('');
  return `<div class="tl">${L.runs.filter(s => s.cat).map(sw).join('')}${dots}${isToday ? `<b style="left:${(L.upTo / 14.4).toFixed(2)}%"></b>` : ''}</div>
    <div class="ticks"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>`;
}
// The 24-hour bar with its legend (each name opens its screen) and how much is mapped.
const LEG = { sleep: ['sleep'], inbed: ['sleep'], screen: ['screen'] };
export function tlCard(d) {
  const L = paint(d), mapped = L.upTo ? 1 - L.unmapped / L.upTo : 0, used = L.cats.filter(c => L.totals[c.id]);
  return `<div class="card" data-key="tl" style="margin-top:12px">${timeline(L, d)}
    <div class="legend">${used.map(c => { const sl = c.id === 'sleep' ? sleepHours(d) : null, to = LEG[c.id] || ['moment', { id: c.id }]; // the night that ended this morning, as Health counts it
      return `<button ${go(to[0], to[1])}><i style="background:${c.color}"></i>${sl ? "Night's sleep" : h(showName(c))} <b class="num">${sl ? `${sl.checkin ? '~' : ''}${dur(sl.h * 60)}` : dur(L.totals[c.id])}</b></button>`; }).join('')}</div>
    ${(() => { const M = active('moments'), g = M.filter(m => kindOf(m) === 'good').reduce((a, m) => a + (L.totals[m.id] || 0), 0), sk = M.filter(m => kindOf(m) === 'bad' && m.id !== 'screen'), b = sk.reduce((a, m) => a + (L.totals[m.id] || 0), 0), ov = sk.reduce((a, m) => a + Math.max(0, (L.totals[m.id] || 0) - allowOf(m)), 0);
      return g || b ? `<button class="hstack small gb-line" data-act="gb" data-key="gb-line" style="margin-top:12px;width:100%;text-align:left"><span class="grow muted">🌱 Good time <b class="num good-t">${dur(g)}</b></span><span class="muted">⏳ Time sinks <b class="num ${ov > 0 ? 'bad-t' : ''}">${dur(b)}</b>${ov > 0 ? ` <small class="bad-t">+${dur(ov)}</small>` : ''}</span></button>` : ''; })()}
    <div class="hstack small" style="margin-top:14px"><span class="grow muted">Mapped <b class="num" style="color:var(--text)">${Math.round(mapped * 100)}%</b> · PG27 auto <b class="num" style="color:var(--sky)">${dur(L.pgMin)}</b></span><span class="muted">Unmapped <b class="num warn-t">${dur(L.unmapped)}</b></span></div></div>`;
}
// Hour by hour: every block of the day, the gaps to name, and the guesses for them.
export function runsBlock(d) {
  const L = paint(d), rows = L.runs.filter(s => !s.future && (s.cat || s.b - s.a >= 10)), G = dayGuesses(d);
  return `${G.length ? `<button class="card tap bundle" data-key="fillday" data-act="g-fill" data-d="${d}"><span class="em">🪄</span><span class="grow"><b>Fill ${dur(guessedMins(G))} from your usual day</b><small>${G.length} ${G.length === 1 ? 'gap' : 'gaps'} below show the guess. Tap a gap to change it.</small></span><span class="btn sm">Fill</span></button>` : ''}
  <div class="card flush runs" data-key="runs">${rows.length ? rows.map(s => {
    const len = s.b - s.a, blk = s.src === 2 ? blockAt(d, s.a) : null;
    if (!s.cat) { const g = G.find(x => x.a < s.b && x.b > s.a); return `<button class="row gap" data-key="g-${s.a}" data-act="m-gap" data-d="${d}" data-a="${s.a}" data-b="${s.b}"><span class="tm">${hm(s.a)}<br>${hm(s.b)}</span><span class="sw"${g ? ` style="background:${g.m.color};opacity:.35"` : ''}></span><span class="grow"><div class="t">${g ? `Probably ${h(g.m.icon)} ${h(showName(g.m))}` : 'Unmapped · tap to name it'}</div>${g ? '<div class="s">From your usual days · tap to confirm or change</div>' : ''}</span><span class="small faint num">${dur(len)}</span></button>`; }
    return `<button class="row" data-key="r-${s.a}" ${blk ? `data-act="m-block" data-d="${d}" data-id="${blk.id}"` : ''}><span class="tm">${hm(s.a)}<br>${hm(s.b)}</span><span class="sw" style="background:${s.cat.color}"></span>
      <span class="grow"><div class="t">${h(s.cat.icon)} ${h(showName(s.cat))} ${SRC[s.src] ? `<span class="pill ${s.src === 1 ? 'pg' : ''}">${SRC[s.src]}</span>` : ''}${blk?.g ? '<span class="pill">Filled</span>' : ''}</div>${blk?.note ? `<div class="s">${h(blk.note)}</div>` : ''}</span><span class="small muted num">${dur(len)}</span></button>`;
  }).join('') : '<div class="empty">Nothing yet. The day fills in as you go.</div>'}</div>
  ${!pgLinked() ? '<p class="hint" data-key="pgh">Sign in under Settings → Cloud & PG27 to pre-paint Watch sleep, duty and study from PG27.</p>' : `<p class="hint" data-key="pgh">PG27 data as of ${pgCache()?.at ? new Date(pgCache().at).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }) : '—'}. Striped = from PG27. Edit duty and study in PG27.</p>`}`;
}
function dayView() {
  const d = S.ui.mapDay && S.ui.mapDay <= clockDay() ? S.ui.mapDay : clockDay();
  return `<div class="daynav" data-key="nav"><button data-act="m-day" data-v="-1" aria-label="Previous day">${ICON.chev.replace('M9 6l6 6-6 6', 'M15 6l-6 6 6 6')}</button><button class="dn-l" ${go('day', { d })}>${d === today() ? 'Today' : fmtDay(d)}<small>The whole day ›</small></button><button data-act="m-day" data-v="1" aria-label="Next day" ${d >= today() ? 'disabled style="opacity:.3"' : ''}>${ICON.chev}</button></div>
  ${tlCard(d)}${runsBlock(d)}`;
}
const blockAt = (d, a) => { const t = dayStart(d) + a * 6e4; return S.blocks.find(b => b.a <= t + 6e4 && (b.b ?? Date.now()) > t); };

export function render() {
  return `${topBar('Map', S.ui.map === 'day' ? 'Your 24 hours' : 'Duty, unplanned & day log')}
  <div data-key="mseg" style="margin-bottom:14px">${seg('m-seg', S.ui.map === 'day' ? 'day' : 'now', [['now', 'Now'], ['day', '24h Timeline']])}</div>
  ${S.ui.map === 'day' ? dayView() : nowView()}`;
}
SCREENS.map24 = {
  title: () => '24h Map & Gaps',
  action: () => '<button class="link" data-act="m-unplanned">Log</button>',
  render(p = {}) { const d = p.d || S.ui.mapDay || clockDay(); return `${tlCard(d)}${runsBlock(d)}`; },
};

/* ---------- actions ---------- */
ACT['m-seg'] = el => { S.ui.map = el.dataset.v; haptic(); app.render(); };
ACT['m-day'] = el => { const cur = S.ui.mapDay || clockDay(), n = addDays(cur, +el.dataset.v); if (n > clockDay()) return; S.ui.mapDay = n; haptic(); app.render(); };
ACT['m-duty'] = () => {
  const was = running(), r = toggleMoment('duty');
  for (const b of S.blocks) if (b === was || b === r) b.u = Date.now();
  haptic(1, r ? 'start' : 'stop'); commit();
  if (r) toast('Duty timer started'); else stoppedToast(was, showName(moment('duty')));
};
// Stopped within a minute is usually a mis-tap: say so, and offer to drop it instead of keeping 1 minute.
function stoppedToast(b, name) {
  if (Date.now() - b.a < 60000) toast(`${name ? `${name} s` : 'S'}topped within a minute`, () => { removeBlock(b.id); commit(); }, 'Remove');
  else toast(`${name ? `${name} s` : 'S'}topped · ${dur((b.b - b.a) / 6e4)}`);
}
ACT['m-stop'] = () => { const r0 = running(); if (r0?.task && routineOwns(r0.task) && stopRoutine()) { haptic(); return; } const r = stopMoment(Date.now(), { resume: true }); if (r) { r.u = Date.now(); haptic(); commit(); stoppedToast(r); } };
ACT['m-edit'] = () => openEditor('moments');

// Log something unplanned, fill a gap, or edit/delete an existing entry.
let B = null;
const toHM = m => `${String(((Math.floor(m / 60) % 24) + 24) % 24).padStart(2, '0')}:${String(((Math.round(m) % 60) + 60) % 60).padStart(2, '0')}`;
const fromHM = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
function blockSheet() {
  if (!B) return '';
  const cats = active('moments').filter(c => B.id ? !['screen'].includes(c.id) : !['screen', 'sleep'].includes(c.id));
  const curLen = B.b >= B.a ? B.b - B.a : B.b + 1440 - B.a;
  return `<h3>${B.id ? 'Edit entry' : 'Log something unplanned'}</h3><p class="lead">${B.d === clockDay() ? 'Today' : fmtDay(B.d)}${B.g && !B.id ? ' · picked from your usual day' : ''}</p>
    ${!B.id && !B.g ? `<div class="seg" style="margin-bottom:12px" data-key="b-mode"><button data-act="b-mode" data-v="past" aria-pressed="${B.mode !== 'now'}">Log past time</button><button data-act="b-mode" data-v="now" aria-pressed="${B.mode === 'now'}">Time it now</button></div>` : ''}
    <div class="lbl" style="margin-top:0">Group</div>
    <div class="chips" style="padding:4px 0 12px">${cats.map(c => `<button class="chip${B.c === c.id ? ' on' : ''}" data-act="b-cat" data-id="${c.id}">${h(c.icon)} ${h(showName(c))}</button>`).join('')}<button class="chip${B.newg ? ' on' : ''}" data-act="b-newg">＋ New group</button></div>
    ${B.newg ? `<div class="card" data-key="b-newg" style="padding:10px 12px;margin:0 0 12px"><div class="lbl" style="margin-top:0">A new group</div>
      <div class="hstack" style="gap:8px"><input class="in sm em" style="width:48px;padding:0;text-align:center" data-in="b-gi" value="${h(B.newg.icon)}" aria-label="Icon"><input class="in" data-in="b-gn" value="${h(B.newg.name)}" placeholder="Name, e.g. Errands" aria-label="Group name"></div>
      <div class="chips flat" style="margin:8px 0">${[['good', 'Good'], ['bad', 'Leisure']].map(([k, l]) => `<button class="chip${B.newg.kind === k ? ' on' : ''}" data-act="b-gk" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="hstack" style="gap:8px"><button class="btn sm primary" data-act="b-gadd">Add group</button><button class="btn sm" data-act="b-newg">Cancel</button></div></div>` : ''}
    ${B.mode === 'now' ? '' : `${!B.id ? `<div class="chips flat" style="margin:0 0 10px">${[15, 30, 45, 60, 90].map(m => `<button class="chip${curLen === m ? ' on' : ''}" data-act="b-len" data-m="${m}">${dur(m)}</button>`).join('')}</div>` : ''}
      <div class="edx"><label class="field"><span>From</span><input class="in" type="time" data-in="b-time" data-f="a" value="${toHM(B.a)}"></label><label class="field"><span>${B.live ? 'Running till now' : 'To'}</span><input class="in" type="time" data-in="b-time" data-f="b" value="${toHM(B.b)}"${B.live ? ' disabled' : ''}></label></div>`}
    <label class="field"><span>Note (optional)</span><input class="in" data-in="b-note" value="${h(B.note || '')}" placeholder="Barbell: squat 5×5"></label>
    ${B.mode === 'now' ? `<button class="btn primary block" data-act="b-start" ${B.c ? '' : 'disabled style="opacity:.5"'}>▶ Start timer</button>`
      : `<button class="btn primary block" data-act="b-save" ${B.c ? '' : 'disabled style="opacity:.5"'}>Save</button>`}
    ${B.id ? '<button class="btn danger block" style="margin-top:8px" data-act="b-del">Delete entry</button>' : ''}`;
}
const clockDay = () => iso(new Date());
export function openBlockEdit(id, dd = null) {
  const x = S.blocks.find(b => b.id === id); if (!x) return;
  const d = dd || dayOf(x.a) || clockDay(), d0 = dayStart(d);
  B = { id: x.id, d, a: Math.max(0, Math.round((x.a - d0) / 6e4)), b: Math.max(0, Math.round(((x.b ?? Date.now()) - d0) / 6e4)), c: x.c, note: x.note || '', live: x.b == null };
  openSheet(blockSheet);
}
// Unplanned logging starts on today's clock date.
ACT['m-unplanned'] = ACT['m-past'] = () => { const n = minOfDay(Date.now()); B = { d: iso(new Date()), a: Math.max(0, n - 30), b: n, c: null, mode: 'past' }; openSheet(blockSheet); };
ACT['m-gap'] = el => {
  const d = el.dataset.d || (S.ui.mapDay && S.ui.mapDay <= clockDay() ? S.ui.mapDay : clockDay()), a = +el.dataset.a, b = +el.dataset.b, g = guessAt(d, a, b);
  // The guess for this gap comes pre-picked, so confirming it is one tap on Save.
  B = { d, a: g ? Math.max(a, g.a) : a, b: g ? Math.min(b, g.b) : b, c: g?.c || null, g: g ? 1 : 0 }; openSheet(blockSheet);
};
ACT['g-fill'] = el => fillNow(el.dataset.d || today());
ACT['g-drop'] = el => { dropGuess(el.dataset.d, el.dataset.k); haptic(); commit(); };
ACT['m-block'] = el => openBlockEdit(el.dataset.id, el.dataset.d || S.ui.mapDay || clockDay());
ACT['m-note'] = () => { const r = running(); if (!r) return; openBlockEdit(r.id, dayOf(r.a) || iso(new Date())); };
ACT['b-mode'] = el => { if (!B) return; B.mode = el.dataset.v; haptic(); refreshSheet(); };
ACT['b-len'] = el => { if (!B) return; const n = minOfDay(Date.now()); B.b = n; B.a = Math.max(0, n - +el.dataset.m); haptic(); refreshSheet(); };
ACT['b-cat'] = el => { if (!B) return; B.c = el.dataset.id; haptic(); refreshSheet(); };
ACT['b-newg'] = () => { if (!B) return; B.newg = B.newg ? null : { name: '', icon: '⏱', kind: 'good' }; haptic(); refreshSheet(); if (B.newg) setTimeout(() => document.querySelector('[data-in="b-gn"]')?.focus(), 80); };
INPUT['b-gn'] = el => { if (B?.newg) B.newg.name = el.value; };
INPUT['b-gi'] = el => { if (B?.newg) B.newg.icon = el.value; };
ACT['b-gk'] = el => { if (!B?.newg) return; B.newg.kind = el.dataset.v; haptic(); refreshSheet(); };
ACT['b-gadd'] = () => {
  if (!B?.newg) return;
  const n = String(B.newg.name || '').trim(); if (!n) { toast('Give the group a name'); return; }
  const same = active('moments').find(m => [m.name, m.alias].some(x => String(x || '').trim().toLowerCase() === n.toLowerCase()));
  if (same) { B.c = same.id; B.newg = null; toast(`${showName(same)} already exists`); refreshSheet(); return; }
  const m = { id: `m${uid()}`, name: n, alias: n, icon: String(B.newg.icon || '').trim() || '⏱', color: MCOL[(S.lists.moments || []).length % MCOL.length], kind: B.newg.kind === 'bad' ? 'bad' : 'good' };
  (S.lists.moments ||= []).push(m); touch('lists'); B.c = m.id; B.newg = null;
  haptic(); commit(); toast(`New group: ${m.icon} ${n}`); refreshSheet();
};
INPUT['b-time'] = el => { if (B && el.value) B[el.dataset.f] = fromHM(el.value); };
INPUT['b-note'] = el => { if (B) B.note = el.value.slice(0, 140); };
ACT['b-start'] = () => {
  if (!B?.c) return;
  const r = startMoment(B.c); if (r) { if (B.note) r.note = B.note; r.u = Date.now(); }
  const name = showName(moment(B.c)); B = null; haptic(1, 'start'); commit(); closeSheet(); toast(`${name} started`);
};
ACT['b-save'] = () => {
  if (!B?.c) return;
  const d0 = dayStart(B.d); let a = d0 + B.a * 6e4, b = d0 + B.b * 6e4; if (b <= a) b += 864e5; // crosses midnight
  const x = B.id ? S.blocks.find(y => y.id === B.id) : null;
  const taskKey = x?.task;
  if (x) { x.c = B.c; x.note = B.note || ''; x.a = a; if (!B.live) x.b = b; x.u = Date.now(); }
  else S.blocks.push({ id: uid(), c: B.c, a, b, note: B.note || '', u: Date.now() });
  if (taskKey && !B.live) {
    const dd = dayOf(a), m = recalcTaskMins(dd, taskKey), r = day(dd);
    if (m > 0) (r.tm ||= {})[taskKey] = m; else if (r.tm) delete r.tm[taskKey];
    stampDay(dd);
  }
  B = null; haptic(); commit(); closeSheet(); toast('Saved');
};
ACT['b-del'] = () => {
  const x = B?.id ? S.blocks.find(y => y.id === B.id) : null;
  const copy = x ? { ...x } : null, dd = copy ? dayOf(copy.a) : null, prevTm = copy?.task ? peekDay(dd)?.tm?.[copy.task] : undefined;
  removeBlock(B.id);
  if (copy?.task && dd) {
    const m = recalcTaskMins(dd, copy.task), r = day(dd);
    if (m > 0) (r.tm ||= {})[copy.task] = m; else if (r.tm) delete r.tm[copy.task];
    stampDay(dd);
  }
  B = null; haptic(); commit(); closeSheet();
  toast('Entry deleted', copy ? () => {
    delete S.gone[copy.id]; S.blocks.push(copy); S.blocks.sort((p, q) => p.a - q.a);
    if (copy.task && dd) { const r = day(dd); if (prevTm === undefined) { if (r.tm) delete r.tm[copy.task]; } else (r.tm ||= {})[copy.task] = prevTm; stampDay(dd); }
    commit();
  } : null);
};
export const _parse = parseD;

