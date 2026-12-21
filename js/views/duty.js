// Duty, the part of the day that decides when the internship ends.
// • Countdown: days to your last day, what missed days already added, where your recent miss rate
//   puts the end, and what the next missed day (or an approved leave) would cost.
// • Kit: what goes in the bag, checked the night before or the morning of a shift.
// • On call: a long or overnight shift (or one you mark) keeps NOW to essentials; the day after is
//   a post-call day that starts with sleep, not guilt.
// • Rotations: your postings with dates; the current one, days left, what's next, and attendance
//   in each.
// Duty itself (the plan and your answers) lives in PG27; this reads it and never writes to it.
import { S, h, today, addDays, fmtDay, parseD, plural, dur, hm, uid, touch, day, peekDay, stampDay, startMoment, running } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet, askConfirm } from '../ui.js';
import { SECTIONS, push } from '../nav.js';
import { ACT, INPUT, CHANGE, commit } from '../act.js';
import { card, sec, note, group, row, stats, go } from './kit.js';
import { internBalance, dutyPlanned, dutyAttend, pgUrl } from '../pg27.js';
import { dutyLog } from '../analysis.js';

const between = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const segsOf = d => dutyPlanned(d)?.segs || [];
// A day's own shifts: not the tail of last night's one that runs past midnight.
const carried = d => segsOf(addDays(d, -1)).some(([, b]) => b >= 1440);
const ownSegs = d => segsOf(d).filter(([a]) => a > 0 || !carried(d));
// "8a–5p", or "8a–8a next day" for a shift that runs past midnight.
const spanOf = (d, s) => { const nx = segsOf(addDays(d, 1))[0]; return `${hm(s[0])}–${s[1] >= 1440 && nx?.[0] === 0 ? `${hm(nx[1])} next day` : hm(s[1] % 1440)}`; };

/* ---------- countdown ---------- */
// Days left to the last day, how much of the internship is behind you, and where the end goes if
// the last 30 days' miss rate holds: each future missed day adds one, and those days can be missed
// at the same rate (so remaining × rate ÷ (1 − rate)).
export function internCount(t = today()) {
  const B = internBalance(); if (!B?.end) return null;
  const left = Math.max(0, between(t, B.end)), total = B.start ? between(B.start, B.end) + 1 : null;
  const done = B.start ? Math.min(total, Math.max(0, between(B.start, t))) : null;
  const W = dutyLog(30), ans = W.in + W.missed, rate = ans >= 5 ? W.missed / ans : null;
  const planned = W.rows.filter(r => r.pl && r.d <= t).length, frac = Math.min(1, planned / 31);
  const remDuty = Math.round(left * frac);
  const proj = rate ? Math.round(remDuty * rate / (1 - Math.min(rate, 0.5))) : 0;
  return { B, left, total, done, frac: total ? done / total : null, rate, ans, missed30: W.missed, remDuty, proj, projEnd: proj ? addDays(B.end, proj) : null };
}
export function countCard() {
  const K = internCount(); if (!K) return '';
  const { B } = K, tone = B.over ? 'bad' : K.proj ? 'warn' : 'good';
  const why = B.over ? `${plural(B.over, 'day')} added (${B.missed ? plural(B.missed, 'missed day') : ''}${B.missed && B.leaveOver ? ' + ' : ''}${B.leaveOver ? plural(B.leaveOver, 'leave') + ' over ' + B.limit : ''}) to ${B.end0 ? fmtDay(B.end0) : 'the scheduled end'}.` : `On schedule: nothing added.`;
  const projT = K.rate == null ? '' : K.proj
    ? `At your last 30 days' rate (${K.missed30} missed of ${K.ans} answered), about <b class="bad-t">${plural(K.proj, 'more day')}</b> ${K.proj === 1 ? 'gets' : 'get'} added: last day around ${fmtDay(K.projEnd)}.`
    : `Last 30 days: no missed duty. Keep that and ${fmtDay(B.end)} holds.`;
  const nextT = `Next missed day: ${fmtDay(addDays(B.end, 1))}.${B.left ? ` An approved leave costs nothing (${plural(B.left, 'leave')} left).` : ' Leaves are used up, so a leave costs a day too.'}`;
  return card(`<div class="ic ${tone}"><div class="ic-h"><b class="num ic-n">${K.left}</b><span>${K.left === 1 ? 'day' : 'days'} to go</span><span class="ic-end">🎓 ${fmtDay(B.end)}</span></div>
    ${K.frac != null ? `<div class="ic-bar" aria-label="${Math.round(K.frac * 100)}% of the internship done"><i style="width:${(K.frac * 100).toFixed(1)}%"></i></div><p class="small muted ic-s">Day ${K.done} of ${K.total}</p>` : ''}
    <p class="small">${why} ${projT}</p><p class="small muted" style="margin-top:4px">${nextT}</p></div>`, 'ic');
}

/* ---------- kit ---------- */
const KIT0 = [['steth', '🩺', 'Stethoscope'], ['id', '🪪', 'ID card'], ['coat', '🥼', 'Apron / coat'], ['pen', '🖊️', 'Pens + notebook'], ['torch', '🔦', 'Pen torch'], ['phone', '🔋', 'Phone charged'], ['water', '💧', 'Water bottle'], ['food', '🍱', 'Food or money for lunch']];
export const kitList = () => S.lists.kit || KIT0.map(([id, i, n]) => ({ id, i, n }));
export function kitOf(d) {
  const L = kitList(), c = peekDay(d)?.c || {}, got = L.filter(x => c[`kit:${x.id}`]).length;
  return { L, got, n: L.length, all: L.length > 0 && got === L.length };
}
let kitD = null, kitEdit = false;
function kitView() {
  const d = kitD, K = kitOf(d), seg = ownSegs(d)[0], c = peekDay(d)?.c || {};
  return `<h3>🎒 Duty kit · ${d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : fmtDay(d)}</h3>
    <p class="small muted" style="margin:-4px 0 10px">${seg ? `Shift ${spanOf(d, seg)}. ` : ''}${K.got} of ${K.n} packed.</p>
    <div class="kit" data-key="kit-${d}">${K.L.map(x => `<div class="kit-r${c[`kit:${x.id}`] ? ' on' : ''}" data-key="kr-${h(x.id)}"><button class="kit-t" data-act="kit-t" data-d="${d}" data-id="${h(x.id)}" aria-label="${c[`kit:${x.id}`] ? 'Unpack' : 'Packed'}: ${h(x.n)}"><span class="kit-c">${c[`kit:${x.id}`] ? '✓' : ''}</span><span>${h(x.i)} ${h(x.n)}</span></button>${kitEdit ? `<button class="link small dim" data-act="kit-del" data-id="${h(x.id)}" aria-label="Remove ${h(x.n)}">✕</button>` : ''}</div>`).join('')}</div>
    ${kitEdit ? `<div class="hstack" style="margin-top:10px"><input class="grow" data-in="kit-new" placeholder="Add something (e.g. 🧴 Sanitiser)" maxlength="40"><button class="btn sm" data-act="kit-add">Add</button></div>` : ''}
    <div class="hstack" style="margin-top:12px">${K.all ? '' : `<button class="btn primary grow" data-act="kit-all" data-d="${d}">All packed</button>`}<button class="btn grow" data-act="kit-ed">${kitEdit ? 'Done editing' : 'Edit the list'}</button></div>`;
}
export const openKit = d => { kitD = d || today(); kitEdit = false; openSheet(kitView); };
ACT['kit-open'] = el => openKit(el.dataset.d);
ACT['kit-t'] = el => {
  const d = el.dataset.d, k = `kit:${el.dataset.id}`, c = day(d).c;
  if (c[k]) delete c[k]; else c[k] = 1;
  stampDay(d); haptic(1); commit(); refreshSheet();
  if (kitOf(d).all) { haptic(3); toast('Bag packed. One less thing in the morning.'); }
};
ACT['kit-all'] = el => { const d = el.dataset.d, c = day(d).c; for (const x of kitList()) c[`kit:${x.id}`] = 1; stampDay(d); haptic(3); commit(); refreshSheet(); toast('All packed'); };
ACT['kit-ed'] = () => { kitEdit = !kitEdit; refreshSheet(); };
let kitNew = '';
INPUT['kit-new'] = el => { kitNew = el.value; };
ACT['kit-add'] = () => {
  const t = kitNew.trim(); if (!t) return toast('Type what to add first.');
  const m = t.match(/^(\p{Extended_Pictographic}️?)\s*(.+)$/u), L = kitList().slice();
  L.push({ id: uid(), i: m ? m[1] : '•', n: (m ? m[2] : t).slice(0, 40) });
  S.lists.kit = L; touch('lists'); kitNew = ''; haptic(1); commit(); refreshSheet(); toast(`Added to the kit: ${(m ? m[2] : t).slice(0, 40)}`);
};
ACT['kit-del'] = el => {
  const L = kitList(), x = L.find(y => y.id === el.dataset.id); if (!x) return;
  S.lists.kit = L.filter(y => y !== x); touch('lists'); commit(); refreshSheet(); toast(`Removed from the kit: ${x.n}`);
};

/* ---------- on call ---------- */
// A shift counts as on call when it is 12 hours or longer, or runs past midnight; your own mark
// (call: 1 / 0 on the day) wins either way.
export function callOf(d) {
  const s = ownSegs(d), nx = segsOf(addDays(d, 1))[0];
  const over = !!s.length && s[s.length - 1][1] >= 1440 && nx?.[0] === 0;
  const mins = s.reduce((a, [p, q]) => a + q - p, 0) + (over ? nx[1] : 0);
  const auto = !!s.length && (mins >= 720 || !!over), m = peekDay(d)?.call;
  return { on: m === 1 ? true : m === 0 ? false : auto, auto, mark: m ?? null, has: !!s.length, mins };
}
// The day after an on-call shift you were on (or haven't answered yet).
export function postCall(d) {
  const y = addDays(d, -1), c = callOf(y), a = dutyAttend(y)?.s;
  return c.on && c.has && a !== 'missed' && a !== 'leave';
}
// On call right now: inside today's shift (or last night's one running past midnight).
export function onCallNow(M, d = today()) {
  const inS = s => s.some(([a, b]) => a <= M && b > M);
  if (callOf(d).on && inS(segsOf(d))) return true;
  const y = addDays(d, -1); return callOf(y).on && segsOf(d)[0]?.[0] === 0 && inS([segsOf(d)[0]]);
}
ACT['call-t'] = el => {
  const d = el.dataset.d, c = callOf(d), r = day(d);
  r.call = c.on ? 0 : 1; if ((r.call === 1) === c.auto) delete r.call;
  stampDay(d); haptic(2); commit(); toast(callOf(d).on ? `${fmtDay(d)}: on call. NOW keeps to essentials during the shift.` : `${fmtDay(d)}: not on call.`);
};
// What NOW keeps during an on-call shift: duty itself, eating and drinking, the Shield and
// slips, a short nap. Everything else waits for tomorrow.
const CALL_KEEP = /^(duty|kit-|call-|post-|meal|water|prot|slip|win-|over-|held-|clear|wres-)/;
export function callFilter(list, M) {
  if (!onCallNow(M)) return list;
  return list.filter(m => CALL_KEEP.test(m.k) || m.pri >= 90);
}
export function dutyMoves(add, d, H, M) {
  // The night before or the morning of a shift: is the bag packed?
  const tm = addDays(d, 1), sT = ownSegs(tm)[0], s0 = ownSegs(d).find(([a]) => a > M);
  const kd = s0 && M < s0[0] && s0[0] - M <= 180 ? d : sT && H >= 19 && sT[0] > 0 ? tm : null;
  if (kd) {
    const K = kitOf(kd), seg = ownSegs(kd)[0];
    if (!K.all && K.n) add({ k: `kit-${kd}`, pri: kd === d ? 83 : 70, icon: '🎒', tag: kd === d ? `Duty in ${dur(seg[0] - M)}` : 'Duty tomorrow', title: `Pack for duty: ${K.got} of ${K.n}`,
      why: `${K.L.filter(x => !(peekDay(kd)?.c || {})[`kit:${x.id}`]).slice(0, 3).map(x => x.n).join(', ')}${K.n - K.got > 3 ? '…' : ''} still to pack for ${hm(seg[0])}.${callOf(kd).on ? ' It\'s an on-call shift: pack food and a charger.' : ''}`,
      go: ['Check the kit', () => openKit(kd)] });
  }
  // On call now: one line that says what matters for the next hours.
  if (onCallNow(M, d)) {
    const r = running();
    add({ k: `call-${d}`, pri: 60, icon: '📟', tag: 'On call', title: 'Essentials only until the shift ends', why: 'Eat when there\'s a gap, keep water near, and nap 20 minutes when it\'s quiet. Study and the rest wait for tomorrow; NOW is showing only what matters.',
      go: r?.c === 'duty' ? ['Got it', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`call-${d}`]: Date.now() + 4 * 36e5 }; commit(); }] : ['Start the Duty timer', () => { startMoment('duty'); commit(); haptic(2); toast('Duty timer on. Say yes in PG27 so it counts.'); }] });
  }
  // Post-call: sleep first, then a lighter day.
  if (postCall(d) && H >= 6 && H < 16 && !segsOf(d).some(([a, b]) => a <= M && b > M) && running()?.c !== 'sleep' && !(peekDay(d)?.c || {})['post:nap']) {
    add({ k: `post-${d}`, pri: 81, icon: '😴', tag: 'Post-call', title: 'Sleep before anything else', why: 'After a night on call, 90 minutes of sleep now does more for today than any plan. Then a light day: one study block is a win.',
      go: ['Start a nap', () => { startMoment('sleep'); day(d).c['post:nap'] = 1; stampDay(d); commit(); haptic(2); toast('Nap timer on. Stop it when you wake up.'); }],
      alt: ['Already slept', () => { day(d).c['post:nap'] = 1; stampDay(d); commit(); }] });
  }
  rotMoves(add, d);
}

/* ---------- rotations ---------- */
// Usual lengths to start from: your college's schedule is the one that counts, so dates are yours.
const ROT = [['Community Medicine', '🏘️', 60], ['General Medicine', '🫀', 60], ['General Surgery', '🔪', 60], ['Obstetrics & Gynaecology', '🤰', 60], ['Paediatrics', '🧒', 30], ['Orthopaedics', '🦴', 30], ['Emergency / Casualty', '🚑', 15], ['Psychiatry', '🧠', 15], ['Anaesthesia', '💉', 15], ['ENT', '👂', 15], ['Ophthalmology', '👁️', 15], ['Forensic Medicine', '⚖️', 15], ['Elective', '⭐', 15]];
export const rots = () => (S.lists.rot || []).slice().sort((a, b) => a.a.localeCompare(b.a));
export const rotOn = (d = today()) => rots().find(r => r.a <= d && r.b >= d) || null;
export const rotNext = (d = today()) => rots().find(r => r.a > d) || null;
function rotAtt(r) {
  const t = today(), to = r.b < t ? r.b : t; let n = 0, inn = 0, miss = 0, lv = 0, open = 0;
  if (r.a > t) return null;
  for (let d = r.a; d <= to; d = addDays(d, 1)) {
    const pl = !!segsOf(d).length, a = dutyAttend(d)?.s;
    if (!pl && !a) continue; n++;
    if (a === 'in') inn++; else if (a === 'missed') miss++; else if (a === 'leave') lv++; else if (d < t) open++;
  }
  return { n, inn, miss, lv, open };
}
export function rotLine(d = today()) {
  const r = rotOn(d); if (!r) return '';
  const left = between(d, r.b);
  return `${r.i} ${r.n} · ${left ? `${plural(left, 'day')} left` : 'last day'}`;
}
function rotMoves(add, d) {
  const r = rotOn(d), L = rots(); if (!L.length) return;
  if (r) {
    const left = between(d, r.b), nx = rotNext(d);
    if (left <= 3 && !(S.ui.snooze?.[`rot-${r.id}`] > Date.now())) add({ k: `rot-${r.id}`, pri: 38, icon: r.i, tag: left ? `${plural(left, 'day')} left` : 'Last day', title: nx ? `${nx.n} from ${fmtDay(nx.a)}` : `${r.n} ends ${fmtDay(r.b)}: what's next?`,
      why: nx ? `${r.n} ends ${fmtDay(r.b)}. Find out the new timings and who to report to, so the first day isn't a missed one.` : 'Add your next posting so the countdown and the duty days stay right.',
      go: nx ? ['See rotations', () => push('rot')] : ['Add the next one', () => openRot(null)], alt: ['Got it', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`rot-${r.id}`]: Date.now() + 864e5 }; commit(); }] });
  }
}
let rotD = null;
function rotView() {
  const R = rotD, isNew = !S.lists.rot?.some(x => x.id === R.id), len = R.a && R.b ? between(R.a, R.b) + 1 : null;
  return `<h3>${isNew ? 'Add a posting' : 'Edit posting'}</h3>
    <div class="chips" style="padding:0;margin-bottom:10px">${ROT.map(([n, i, l]) => `<button class="chip${R.n === n ? ' on' : ''}" data-act="rot-pick" data-n="${h(n)}" data-i="${i}" data-l="${l}">${i} ${h(n)}</button>`).join('')}</div>
    <label class="fld"><span>Name</span><input data-in="rot-n" value="${h(R.n || '')}" placeholder="e.g. General Medicine" maxlength="40"></label>
    <div class="hstack"><label class="fld grow"><span>From</span><input type="date" data-ch="rot-a" value="${R.a || ''}"></label><label class="fld grow"><span>To (last day)</span><input type="date" data-ch="rot-b" value="${R.b || ''}"></label></div>
    <p class="small muted">${len ? `${plural(len, 'day')}. ` : ''}Lengths are the usual ones; your college's schedule wins, so check the dates.</p>
    <button class="btn primary block" data-act="rot-save">Save</button>${isNew ? '' : `<button class="btn block" style="margin-top:8px" data-act="rot-del" data-id="${R.id}">Delete this posting</button>`}`;
}
export function openRot(id) {
  const x = id && S.lists.rot?.find(r => r.id === id);
  if (x) rotD = { ...x };
  else { const last = rots().slice(-1)[0], a = last && last.b >= today() ? addDays(last.b, 1) : today(); rotD = { id: uid(), n: '', i: '🏥', a, b: null }; }
  openSheet(rotView);
}
ACT['rot-add'] = () => openRot(null);
ACT['rot-edit'] = el => openRot(el.dataset.id);
ACT['rot-pick'] = el => { rotD.n = el.dataset.n; rotD.i = el.dataset.i; if (rotD.a) rotD.b = addDays(rotD.a, +el.dataset.l - 1); refreshSheet(); };
INPUT['rot-n'] = el => { rotD.n = el.value; };
CHANGE['rot-a'] = el => { const len = rotD.a && rotD.b ? between(rotD.a, rotD.b) : null; rotD.a = el.value || null; if (rotD.a && len != null) rotD.b = addDays(rotD.a, len); refreshSheet(); };
CHANGE['rot-b'] = el => { rotD.b = el.value || null; refreshSheet(); };
ACT['rot-save'] = () => {
  const R = rotD; if (!R?.n?.trim()) return toast('Give the posting a name.');
  if (!R.a || !R.b || R.b < R.a) return toast('Set both dates, with the last day on or after the first.');
  const clash = rots().find(x => x.id !== R.id && x.a <= R.b && x.b >= R.a);
  const o = { id: R.id, n: R.n.trim().slice(0, 40), i: R.i || '🏥', a: R.a, b: R.b };
  S.lists.rot = [...(S.lists.rot || []).filter(x => x.id !== R.id), o]; touch('lists'); closeSheet(); haptic(2); commit();
  toast(`${o.i} ${o.n}: ${fmtDay(o.a)} – ${fmtDay(o.b)}${clash ? ` · overlaps ${clash.n}` : ''}`);
};
ACT['rot-del'] = async el => {
  const x = S.lists.rot?.find(r => r.id === el.dataset.id); if (!x || !(await askConfirm({ title: `Delete ${x.n}?`, confirmLabel: 'Delete', danger: true }))) return;
  S.lists.rot = S.lists.rot.filter(r => r !== x); touch('lists'); closeSheet(); commit(); toast(`Deleted ${x.n}`);
};
SECTIONS.rot = {
  title: () => 'Rotations',
  render() {
    const L = rots(), t = today(), r = rotOn(t), nx = rotNext(t);
    if (!L.length) return `${card(`<p class="small" style="margin:0 0 10px;line-height:1.5">Add your postings (Medicine, Surgery, OBG…) with their dates. DayPulse then shows where you are, the days left in each, what's next a few days before it changes, and your attendance in each posting.</p><button class="btn primary block" data-act="rot-add">Add your current posting</button>`, 'rot-e')}`;
    const A = r && rotAtt(r), len = r && between(r.a, r.b) + 1, dn = r && between(r.a, t) + 1;
    const cur = r ? card(`<div class="hstack"><span class="em" style="font-size:30px">${r.i}</span><span class="grow"><b>${h(r.n)}</b><small class="muted" style="display:block">${fmtDay(r.a)} – ${fmtDay(r.b)} · day ${dn} of ${len}</small></span><b class="num" style="font-size:22px">${between(t, r.b)}</b><small class="muted">&nbsp;days left</small></div>
      <div class="ic-bar" style="margin-top:10px"><i style="width:${(dn / len * 100).toFixed(1)}%"></i></div>
      ${A?.n ? `<p class="small" style="margin:8px 0 0">${plural(A.inn, 'day')} on duty${A.miss ? ` · <b class="bad-t">${A.miss} missed</b>` : ''}${A.lv ? ` · ${A.lv} on leave` : ''}${A.open ? ` · ${A.open} not answered (<a class="link small" href="${pgUrl('att')}">PG27</a>)` : ''}</p>` : ''}`, 'rot-cur')
      : card(`<p class="small" style="margin:0">No posting set for today.${nx ? ` Next: ${nx.i} ${h(nx.n)} from ${fmtDay(nx.a)}.` : ''}</p>`, 'rot-none');
    return `${cur}${group('All postings', L.map(x => { const a = rotAtt(x), past = x.b < t; return row({ act: 'rot-edit', data: `data-id="${x.id}"`, key: `rot-${x.id}`, icon: x.i, title: h(x.n), cls: past ? 'dim' : '', sub: `${fmtDay(x.a)} – ${fmtDay(x.b)} · ${plural(between(x.a, x.b) + 1, 'day')}${a?.n ? ` · ${a.inn}/${a.n} on duty${a.miss ? `, ${a.miss} missed` : ''}` : x.a > t ? ` · in ${plural(between(t, x.a), 'day')}` : ''}`, value: x === r ? '<b class="good-t">Now</b>' : '' }); }), 'rot-all')}
      <button class="btn block" data-act="rot-add" data-key="rot-add">＋ Add a posting</button>
      ${note('Missed days in a posting are usually made up in that posting, so the attendance per posting is worth watching. Your college decides; these are your own dates.')}`;
  },
};

/* ---------- upcoming shifts (on call, kit) ---------- */
export function shiftsCard() {
  const t = today(), list = [];
  for (let i = 0; i < 7; i++) { const d = addDays(t, i), s = ownSegs(d); if (s.length) list.push([d, s[0]]); }
  if (!list.length) return '';
  return group('Next 7 days', list.map(([d, s]) => { const c = callOf(d), K = kitOf(d); return `<div class="row sh-r" data-key="sh-${d}"><span class="em">🩺</span><span class="grow"><b>${d === t ? 'Today' : d === addDays(t, 1) ? 'Tomorrow' : fmtDay(d)}</b><small class="muted" style="display:block">${spanOf(d, s)} · ${dur(c.mins)}${rotOn(d) ? ` · ${rotOn(d).i} ${h(rotOn(d).n)}` : ''}</small></span>
    <button class="chip${c.on ? ' on' : ''}" data-act="call-t" data-d="${d}" aria-label="${c.on ? 'On call' : 'Not on call'}: ${fmtDay(d)}">📟 ${c.on ? 'On call' : 'Call?'}</button><button class="chip${K.all ? ' on' : ''}" data-act="kit-open" data-d="${d}">🎒 ${K.got}/${K.n}</button></div>`; }), 'sh');
}
