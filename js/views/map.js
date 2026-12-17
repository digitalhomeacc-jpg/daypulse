// Map: what you're doing Now, and the 24-hour timeline. PG27 pre-paints sleep, duty and study
// (badged PG27), Screen Time fills in from the App automations, you map what's left.
import { stopRoutine, routineOwns } from '../player.js';
import { S, h, today, iso, addDays, fmtDay, dur, hm, active, moment, showName, running, toggleMoment, stopMoment, removeBlock, uid, dayStart, parseD, screenMins, eventsOn, minOfDay, habit, kindOf, allowOf } from '../core.js';
import { seg, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { paint } from '../ledger.js';
import { pgDay, pgLinked, sleepHours, pgCache } from '../pg27.js';
import { topBar } from './today.js';
import { openEditor } from './editor.js';
import * as sync from '../sync.js';
import { dayGuesses, guessedMins, guessAt, dropGuess } from '../guess.js';
import { fillNow } from './now.js';
import { SCREENS, push } from '../nav.js';
import { gymOn } from '../body.js';
import { go } from './kit.js';
import { chunkTask, isRoutine, startTask, taskBy } from '../tasks.js';
import { startRoutine, playing } from '../player.js';

const SRC = ['', 'PG27', '', 'Screen', 'Watch / iPhone'];
// The unmapped hours as guesses from your usual day: drop any that are wrong, fill the rest.
function guessBlock(d, G) {
  return `<p class="hint" style="margin:10px 0 6px">From your usual days, the unmapped hours were probably:</p>
    <div class="guesses">${G.map(g => `<div class="guess" data-key="gs-${h(g.k)}"><i style="background:${g.m.color}"></i><span class="grow">${h(g.m.icon)} ${h(showName(g.m))}</span><span class="num muted small">${hm(g.a)}–${hm(g.b)}</span><button class="x" data-act="g-drop" data-d="${d}" data-k="${h(g.k)}" aria-label="Not this one">×</button></div>`).join('')}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="g-fill" data-d="${d}">Fill in ${dur(guessedMins(G))}</button>`;
}
function nowView() {
  const d = today(), r = running(), L = paint(d), p = pgDay(d), cats = active('moments'), G = dayGuesses(d);
  const rc = r ? moment(r.c) : null;
  const pgBits = [];
  if (p?.duty) pgBits.push(`Duty ${dur(p.duty.mins)}`);
  if (p?.study?.total) pgBits.push(`Study ${dur(p.study.total)}`);
  const sl = sleepHours(d); if (sl) pgBits.push(`Slept ${sl.checkin ? '~' : ''}${dur(sl.h * 60)}${sl.checkin ? ' (check-in)' : ''}`);
  const sc = screenMins(d);
  return `<div class="card${r ? ' glow' : ''}" data-key="live">
    ${r ? `<div class="livebar"><span style="font-size:34px">${h(rc?.icon || '⏺')}</span><div class="grow"><div class="small muted">Now · since ${hm(minOfDay(r.a))}</div><div style="font-weight:650;font-size:17px">${h(showName(rc))}</div></div>
      <span class="clock" data-since="${r.a}">0:00</span></div>
      <div class="btns" style="margin-top:14px"><button class="btn" data-act="m-stop">${ICON.stop} Stop</button><button class="btn" data-act="m-note">Note</button></div>`
    : `<div class="hstack"><span style="font-size:28px">⏺</span><div class="grow"><b>Nothing running</b><div class="small muted">Tap a moment to start it. Tap again to stop.</div></div></div>`}
  </div>
  ${pgBits.length || sc.total || G.length ? `<div class="card" data-key="auto"><h2>Mapped for you <span class="end">${pgBits.length ? '<span class="pill pg">PG27</span>' : ''}</span></h2>
    ${pgBits.length || sc.total ? `<button class="small linkrow" ${go('day', { d })}>${[...pgBits, sc.total ? `Screen ${sc.est ? '~' : ''}${dur(sc.total)}` : ''].filter(Boolean).join(' · ')}<span class="faint">${ICON.chev}</span></button>` : ''}
    ${G.length ? guessBlock(d, G) : `<p class="hint">Only the hours left over are yours to map. ${dur(L.unmapped)} unmapped so far.</p>`}</div>` : !sync.account() && !pgLinked() ? `<div class="card" data-key="auto"><h2>Link PG27</h2><p class="hint" style="margin:0">Sign in once (Settings → Cloud & PG27) and your Watch sleep, duty shifts and study sessions paint themselves here.</p></div>` : ''}
  <div class="tiles" data-key="tiles">${cats.filter(c => !c.noTimer).map(c => {
    const live = r?.c === c.id, mins = L.totals[c.id] || 0, auto = ['duty', 'study', 'sleep'].includes(c.id) && pgLinked();
    // The to-do this timer runs now (its time lands on both): named under it, started by the tap.
    const ct = !live && d === today() ? chunkTask(c.id, d) : null, rt = live && r.task ? taskBy(d, r.task) : null, P = live && (!r.task || r.task.startsWith('f:')) ? playing() : null;
    const what = live ? (P ? P.name : rt && !rt.key.startsWith('f:') ? rt.name : '') : ct ? ct.t.name : '';
    return `<button class="tile${live ? ' live' : ''}" style="--c:${c.color}" data-key="t-${c.id}" data-act="m-tap" data-id="${c.id}">
      <span class="em">${h(c.icon)}</span>${auto ? '<span class="pill pg">PG27</span>' : ''}
      <span><b>${h(showName(c))}</b><br><small class="num">${live ? `<span data-since="${r.a}"></span> live` : mins ? `${dur(mins)} today` : 'Tap to start'}</small>${what ? `<small class="tile-td">${live ? '' : '▶ '}${h(what)}</small>` : ''}</span></button>`;
  }).join('')}</div>
  <div class="btns" style="margin-top:12px" data-key="nowbtns"><button class="btn" data-act="m-past">${ICON.plus} Log a past block</button><button class="btn" data-act="m-edit">${ICON.edit} Moments</button></div>`;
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
  return `${topBar('Map', S.ui.map === 'day' ? 'Your 24 hours' : 'Live moment mapper')}
  <div data-key="mseg" style="margin-bottom:14px">${seg('m-seg', S.ui.map === 'day' ? 'day' : 'now', [['now', 'Now'], ['day', '24h Timeline']])}</div>
  ${S.ui.map === 'day' ? dayView() : nowView()}`;
}

/* ---------- actions ---------- */
ACT['m-seg'] = el => { S.ui.map = el.dataset.v; haptic(); app.render(); };
ACT['m-day'] = el => { const cur = S.ui.mapDay || clockDay(), n = addDays(cur, +el.dataset.v); if (n > clockDay()) return; S.ui.mapDay = n; haptic(); app.render(); };
// A thumb bounce (the same tile twice within 1.2 s) counts once: never start-then-stop.
let lastTap = { id: '', at: 0 };
ACT['m-tap'] = el => {
  if (lastTap.id === el.dataset.id && Date.now() - lastTap.at < 1200) return; lastTap = { id: el.dataset.id, at: Date.now() };
  const c = moment(el.dataset.id), was = running();
  const ct = was?.c !== c.id ? chunkTask(c.id) : null;
  if (ct) {
    if (ct.t.kind === 'repeat' && isRoutine(ct.t.it)) startRoutine(ct.t.key); else { if (was?.task && was.task !== ct.t.key) was.pause = 1; startTask(ct.t.key); haptic(); commit(); }
    if (c.id === 'gym' && gymOn(today()).length) { toast(`🏋️ ${ct.t.name}: first exercise up`); push('gym'); return; }
    toast(`${ct.t.name} started · ${showName(c)}`); return;
  }
  const r = toggleMoment(c.id); for (const b of S.blocks) if (b === was || b === r) b.u = Date.now();
  haptic(1, r ? 'start' : 'stop'); commit();
  if (r) toast(`${showName(c)} started`); else stoppedToast(was, showName(c));
};
// Stopped within a minute is usually a mis-tap: say so, and offer to drop it instead of keeping 1 minute.
function stoppedToast(b, name) {
  if (Date.now() - b.a < 60000) toast(`${name ? `${name} s` : 'S'}topped within a minute`, () => { removeBlock(b.id); commit(); }, 'Remove');
  else toast(`${name ? `${name} s` : 'S'}topped · ${dur((b.b - b.a) / 6e4)}`);
}
ACT['m-stop'] = () => { const r0 = running(); if (r0?.task && routineOwns(r0.task) && stopRoutine()) { haptic(); return; } const r = stopMoment(Date.now(), { resume: true }); if (r) { r.u = Date.now(); haptic(); commit(); stoppedToast(r); } };
ACT['m-edit'] = () => openEditor('moments');

// Log a block: from the "Log a past block" button, a gap, or editing an existing block.
let B = null;
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromHM = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
function blockSheet() {
  if (!B) return '';
  const cats = active('moments').filter(c => !['screen'].includes(c.id));
  return `<h3>${B.id ? 'Edit block' : 'Map a block'}</h3><p class="lead">${B.d === clockDay() ? 'Today' : fmtDay(B.d)}${B.g && !B.id ? ' · picked from your usual day' : ''}</p>
    <div class="chips" style="padding:0 0 14px">${cats.map(c => `<button class="chip${B.c === c.id ? ' on' : ''}" data-act="b-cat" data-id="${c.id}">${h(c.icon)} ${h(showName(c))}</button>`).join('')}</div>
    <div class="edx"><label class="field"><span>From</span><input class="in" type="time" data-in="b-time" data-f="a" value="${toHM(B.a)}"></label><label class="field"><span>To</span><input class="in" type="time" data-in="b-time" data-f="b" value="${toHM(B.b)}"></label></div>
    <label class="field"><span>Note (optional)</span><input class="in" data-in="b-note" value="${h(B.note || '')}" placeholder="Barbell: squat 5×5"></label>
    <button class="btn primary block" data-act="b-save" ${B.c ? '' : 'disabled style="opacity:.5"'}>Save</button>
    ${B.id ? '<button class="btn danger block" style="margin-top:8px" data-act="b-del">Delete block</button>' : ''}`;
}
const clockDay = () => iso(new Date());
// The Map is the clock's day (a night shift's hours after midnight sit on the next date here).
ACT['m-past'] = () => { const n = minOfDay(Date.now()); B = { d: iso(new Date()), a: Math.max(0, n - 60), b: n, c: null }; openSheet(blockSheet); };
ACT['m-gap'] = el => {
  const d = el.dataset.d || (S.ui.mapDay && S.ui.mapDay <= clockDay() ? S.ui.mapDay : clockDay()), a = +el.dataset.a, b = +el.dataset.b, g = guessAt(d, a, b);
  // The guess for this gap comes pre-picked, so confirming it is one tap on Save.
  B = { d, a: g ? Math.max(a, g.a) : a, b: g ? Math.min(b, g.b) : b, c: g?.c || null, g: g ? 1 : 0 }; openSheet(blockSheet);
};
ACT['g-fill'] = el => fillNow(el.dataset.d || today());
ACT['g-drop'] = el => { dropGuess(el.dataset.d, el.dataset.k); haptic(); commit(); };
ACT['m-block'] = el => { const x = S.blocks.find(b => b.id === el.dataset.id); if (!x) return; const dd = el.dataset.d || S.ui.mapDay || clockDay(), d0 = dayStart(dd); B = { id: x.id, d: dd, a: Math.max(0, Math.round((x.a - d0) / 6e4)), b: Math.min(1440, Math.round(((x.b ?? Date.now()) - d0) / 6e4)), c: x.c, note: x.note }; openSheet(blockSheet); };
ACT['m-note'] = () => { const r = running(); if (!r) return; const cd = iso(new Date()), d0 = dayStart(cd); B = { id: r.id, d: cd, a: Math.round((r.a - d0) / 6e4), b: minOfDay(Date.now()), c: r.c, note: r.note, live: true }; openSheet(blockSheet); };
ACT['b-cat'] = el => { B.c = el.dataset.id; haptic(); refreshSheet(); };
INPUT['b-time'] = el => { if (el.value) B[el.dataset.f] = fromHM(el.value); };
INPUT['b-note'] = el => { B.note = el.value.slice(0, 140); };
ACT['b-save'] = () => {
  if (!B?.c) return;
  const d0 = dayStart(B.d); let a = d0 + B.a * 6e4, b = d0 + B.b * 6e4; if (b <= a) b += 864e5; // crosses midnight
  const x = B.id ? S.blocks.find(y => y.id === B.id) : null;
  if (x) { x.c = B.c; x.note = B.note || ''; x.a = a; if (!B.live) x.b = b; x.u = Date.now(); }
  else S.blocks.push({ id: uid(), c: B.c, a, b, note: B.note || '', u: Date.now() });
  B = null; haptic(); commit(); closeSheet(); toast('Mapped');
};
ACT['b-del'] = () => { removeBlock(B.id); B = null; commit(); closeSheet(); toast('Block deleted'); };
export const _parse = parseD;
