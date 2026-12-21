// People and home: what slips first when the days get hard.
// • People: who you want to hear from, and how often. When it has been too long, NOW puts them in
//   front of you; one tap logs it (talked, texted or met), on the day it happened.
// • Room & laundry: the chores as a rhythm (laundry every 4 days, sheets weekly, a 10-minute room
//   reset at night), with when each was last done and how often it really happens.
// • Wind-down: a routine before your shutdown time that the player runs step by step. Finishing it
//   logs the shutdown, so the night is counted without a second tap.
import { S, h, today, addDays, parseD, plural, hm, uid, touch, day, peekDay, stampDay, active, chk, floorOn, tracked } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet, sheetOpen, askConfirm } from '../ui.js';
import { SECTIONS } from '../nav.js';
import { ACT, INPUT, CHANGE, commit, later } from '../act.js';
import { group, row, note, stats, related, sec, card } from './kit.js';
import { isDone, nextOf, scheduleText, openRepeat } from '../tasks.js';
import { applyQuick } from '../quick.js';
import { shutdownMin, shutdownEv, onTime, tonight } from '../coach.js';
import { ROUTINE_END, startRoutine } from '../player.js';

const isSnz = k => S.ui.snooze?.[k] > Date.now();
const snooze = (k, ms) => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; };
const gap = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const agoText = n => n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;

/* ---------- people ---------- */
export const people = () => S.lists.people || [];
const PPL_PRE = [['Mom', '👩', 2], ['Dad', '👨', 3], ['Sibling', '🧑', 7], ['Best friend', '🤝', 7], ['A batchmate, in person', '🩺', 7], ['Grandparents', '👵', 14]];
const EMO = ['👩', '👨', '🧑', '👵', '👴', '🤝', '🩺', '🏠', '💬', '⭐'];
const EVERY = [1, 2, 3, 7, 14, 30];
const HOW = { call: 'Talked', text: 'Texted', meet: 'Met' };
// Logged on the day itself: day.c['ppl:<id>'] = 'call' | 'text' | 'meet'.
export function lastTalk(p, d = today()) {
  for (let i = 0; i <= 180; i++) { const x = addDays(d, -i); const v = peekDay(x)?.c?.[`ppl:${p.id}`]; if (v) return { d: x, how: v, ago: i }; }
  return p.seed && p.seed <= d ? { d: p.seed, how: null, ago: gap(p.seed, d) } : null;
}
export function pplState(p, d = today()) {
  const L = lastTalk(p, d), ago = L ? L.ago : null, due = ago == null || ago >= +p.every;
  let n30 = 0; for (let i = 0; i < 30; i++) if (peekDay(addDays(d, -i))?.c?.[`ppl:${p.id}`]) n30++;
  return { L, ago, due, over: ago == null ? 99 : ago - +p.every, n30 };
}
export const peopleDue = (d = today()) => people().filter(p => pplState(p, d).due).length;
const dueList = (d = today()) => people().map(p => ({ p, s: pplState(p, d) })).filter(x => x.s.due).sort((a, b) => b.s.over / +b.p.every - a.s.over / +a.p.every);
function logTalk(p, d, how) {
  const r = day(d), k = `ppl:${p.id}`;
  if (r.c[k] === how) delete r.c[k]; else r.c[k] = how;
  stampDay(d); return !!r.c[k];
}

let pD = null; // the person being edited
function personView() {
  const X = pD, isNew = !people().some(p => p.id === X.id), t = today(), y = addDays(t, -1);
  const st = isNew ? null : pplState(X), vT = peekDay(t)?.c?.[`ppl:${X.id}`], vY = peekDay(y)?.c?.[`ppl:${X.id}`];
  const tel = String(X.tel || '').replace(/[^\d+]/g, '');
  const log = isNew ? '' : `<div class="gh">Today</div><div class="chips" style="padding:0">${Object.entries(HOW).map(([k, l]) => `<button class="chip${vT === k ? ' on' : ''}" data-act="ppl-log" data-id="${X.id}" data-how="${k}" data-d="${t}">${l}</button>`).join('')}</div>
    <div class="gh">Yesterday</div><div class="chips" style="padding:0">${Object.entries(HOW).map(([k, l]) => `<button class="chip${vY === k ? ' on' : ''}" data-act="ppl-log" data-id="${X.id}" data-how="${k}" data-d="${y}">${l}</button>`).join('')}</div>
    ${tel ? `<a class="btn primary block" style="margin-top:10px" href="tel:${h(tel)}">📞 Call ${h(X.n)}</a><p class="hint">Calling doesn't log it: tap Talked when you've spoken.</p>` : ''}`;
  return `<h3>${isNew ? 'Someone to keep in touch with' : `${h(X.e)} ${h(X.n)}`}</h3>
    ${st ? `<p class="lead">${st.L ? `${HOW[st.L.how] || 'Last in touch'} ${agoText(st.ago)}` : 'Not logged yet'} · every ${plural(+X.every, 'day')}${st.n30 ? ` · ${st.n30} in 30 days` : ''}</p>` : ''}
    ${log}
    ${isNew ? `<div class="chips" style="padding:0">${PPL_PRE.map((p, i) => `<button class="chip" data-act="ppl-pre" data-i="${i}">${p[1]} ${h(p[0])}</button>`).join('')}</div>` : ''}
    <label class="fld"><span>Name</span><input data-in="ppl-n" value="${h(X.n || '')}" maxlength="40" placeholder="Mom"></label>
    <div class="chips" style="padding:0">${EMO.map(e => `<button class="chip${X.e === e ? ' on' : ''}" data-act="ppl-e" data-v="${e}">${e}</button>`).join('')}</div>
    <div class="gh">How often</div><div class="chips" style="padding:0">${EVERY.map(n => `<button class="chip${+X.every === n ? ' on' : ''}" data-act="ppl-every" data-v="${n}">${n === 1 ? 'Daily' : `Every ${n} days`}</button>`).join('')}</div>
    ${isNew ? `<div class="gh">Last time you spoke</div><div class="chips" style="padding:0">${[[0, 'Today'], [3, '~3 days ago'], [7, 'A week ago'], [21, 'Weeks ago']].map(([n, l]) => `<button class="chip${X.seedN === n ? ' on' : ''}" data-act="ppl-seed" data-v="${n}">${l}</button>`).join('')}</div>` : ''}
    <label class="fld"><span>Phone (optional, for one-tap call)</span><input data-in="ppl-tel" type="tel" value="${h(X.tel || '')}" maxlength="20" placeholder="+91…"></label>
    <button class="btn primary block" data-act="ppl-save">${isNew ? 'Add' : 'Save'}</button>${isNew ? '' : `<button class="btn block" style="margin-top:8px" data-act="ppl-del" data-id="${X.id}">Remove</button>`}`;
}
export function openPerson(id) {
  const x = people().find(p => p.id === id);
  pD = x ? { ...x } : { id: uid(), n: '', e: '👩', every: 3 };
  openSheet(personView, { onClose: () => { pD = null; } });
}
ACT['ppl-add'] = () => openPerson(null);
ACT['ppl-open'] = el => openPerson(el.dataset.id);
ACT['ppl-pre-new'] = el => { const [n, e, every] = PPL_PRE[+el.dataset.i]; openPerson(null); pD = { ...pD, n, e, every }; refreshSheet(); };
ACT['ppl-pre'] = el => { const [n, e, every] = PPL_PRE[+el.dataset.i]; pD = { ...pD, n, e, every }; refreshSheet(); };
ACT['ppl-e'] = el => { pD.e = el.dataset.v; refreshSheet(); };
ACT['ppl-every'] = el => { pD.every = +el.dataset.v; refreshSheet(); };
ACT['ppl-seed'] = el => { pD.seedN = +el.dataset.v; refreshSheet(); };
INPUT['ppl-n'] = el => { pD.n = el.value; };
INPUT['ppl-tel'] = el => { pD.tel = el.value; };
ACT['ppl-save'] = () => {
  const X = pD; if (!X?.n?.trim()) return toast('Add a name first.');
  const old = people().find(p => p.id === X.id);
  const o = { id: X.id, n: X.n.trim().slice(0, 40), e: X.e || '👩', every: Math.max(1, +X.every || 3) };
  const tel = String(X.tel || '').trim().slice(0, 20); if (tel) o.tel = tel;
  if (old?.seed) o.seed = old.seed; else if (X.seedN != null) o.seed = addDays(today(), -X.seedN);
  o.start = old?.start || today();
  S.lists.people = old ? people().map(p => p.id === o.id ? o : p) : [...people(), o];
  touch('lists'); closeSheet(); haptic(2); commit(); toast(old ? `Saved: ${o.n}` : `Added ${o.n} · every ${plural(o.every, 'day')}`);
};
ACT['ppl-del'] = async el => {
  const x = people().find(p => p.id === el.dataset.id); if (!x || !(await askConfirm({ title: `Remove ${x.n}? Past check-ins stay on their days.`, confirmLabel: 'Delete', danger: true }))) return;
  S.lists.people = people().filter(p => p !== x); touch('lists'); closeSheet(); commit(); toast(`Removed ${x.n}`);
};
ACT['ppl-log'] = el => {
  const p = people().find(x => x.id === el.dataset.id); if (!p) return;
  const on = logTalk(p, el.dataset.d, el.dataset.how); haptic(on ? 2 : 1); commit(); refreshSheet();
  toast(on ? `${HOW[el.dataset.how]}: ${p.n}${el.dataset.d === today() ? '' : ' (yesterday)'}` : `Cleared: ${p.n}`);
};

SECTIONS.people = {
  title: () => 'People',
  action: () => '<button class="link" data-act="ppl-add">Add</button>',
  render() {
    const L = people(), t = today();
    if (!L.length) return `${note('The people you want to hear from, and how often. When it has been too long they show up on Now, and one tap logs it. Five minutes on the phone counts.')}
      ${group('Start with', PPL_PRE.map(([n, e, every], i) => row({ act: 'ppl-pre-new', data: `data-i="${i}"`, key: `ppl-pre-${i}`, icon: e, title: h(n), sub: every === 1 ? 'Daily' : `Every ${every} days`, value: '<span class="link">Add</span>' })), 'ppl-pre')}
      <button class="btn block" data-act="ppl-add" data-key="ppl-first">＋ Someone else</button>`;
    const S7 = L.reduce((a, p) => { for (let i = 0; i < 7; i++) if (peekDay(addDays(t, -i))?.c?.[`ppl:${p.id}`]) a++; return a; }, 0);
    const rows = L.map(p => ({ p, s: pplState(p, t) })).sort((a, b) => b.s.over / +b.p.every - a.s.over / +a.p.every);
    const due = rows.filter(x => x.s.due), ok = rows.filter(x => !x.s.due);
    const r = ({ p, s }) => row({ act: 'ppl-open', data: `data-id="${p.id}"`, key: `ppl-${p.id}`, icon: h(p.e), title: h(p.n),
      sub: `${s.L ? `${HOW[s.L.how] || 'In touch'} ${agoText(s.ago)}` : 'Not logged yet'} · every ${plural(+p.every, 'day')}`,
      value: s.due ? `<b class="warn-t">${s.ago == null ? 'Due' : `${s.over + +p.every}d`}</b>` : `<span class="good-t">✓</span>` });
    const longest = Math.max(0, ...rows.map(x => x.s.ago ?? 0));
    return `${stats([[S7, 'check-ins, 7 days'], [due.length, 'due now', due.length ? 'warn-t' : 'good-t'], [`${longest}d`, 'longest gap']])}
      ${group(due.length ? 'Due' : '', due.map(r), 'ppl-due')}${group(ok.length && due.length ? 'In touch' : '', ok.map(r), 'ppl-ok')}
      ${note('Tap a person to log talked, texted or met, today or yesterday. On a hard night, a call to someone on this list does more than scrolling, and more than the message you shouldn\'t send.')}`;
  },
};

/* ---------- room & laundry ---------- */
const CHORES = [
  { k: 'laundry', re: /laundry|wash(ing)? clothes|kapde/i, name: 'Laundry', icon: '🧺', n: 4, est: 40, why: 'Clean clothes for duty without the Sunday mountain.' },
  { k: 'sheets', re: /bed ?sheet/i, name: 'Change bedsheets', icon: '🛏️', n: 7, est: 10, why: 'Sleep in a clean bed, weekly.' },
  { k: 'reset', re: /room reset|room deep|clean (the )?room/i, name: 'Room reset', icon: '🧹', at: '21:45', est: 10, why: 'Ten minutes at night: floor, table, clothes away.' },
];
const ROOMF = /jhaadu|sweep|pocha|mop|room|table|desk|clothes/i;
const repOf = c => (S.lists.repeats || []).find(rp => !rp.archived && (rp.chore === c.k || c.re.test(rp.name || '')));
function makeChore(c) {
  const steps = c.k === 'reset' ? floorOn().filter(f => ROOMF.test(f.name)).map(f => ({ f: f.id })) : [];
  const o = { id: uid(), start: today(), name: c.name, icon: c.icon, est: c.est, chore: c.k };
  if (c.n) o.n = c.n; if (c.at) o.at = c.at;
  if (steps.length) o.steps = [...steps, { n: 'Clothes away, bag ready for tomorrow', icon: '👕', min: 3 }];
  return o;
}
// Done days for a repeat over the last n days, and the average gap between them.
function choreHist(rp, n = 90) {
  const t = today(), ds = []; for (let i = n - 1; i >= 0; i--) { const x = addDays(t, -i); if (chk(x, `r:${rp.id}`)) ds.push(x); }
  const gaps = ds.slice(1).map((x, i) => gap(ds[i], x));
  return { ds, last: ds.at(-1) || null, avg: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null };
}
ACT['home-add'] = el => {
  const c = CHORES.find(x => x.k === el.dataset.k); if (!c || repOf(c)) return;
  S.lists.repeats = [...(S.lists.repeats || []), makeChore(c)]; touch('lists'); haptic(2); commit(); toast(`Added ${c.name}`);
};
ACT['home-all'] = () => {
  const add = CHORES.filter(c => !repOf(c)); if (!add.length) return;
  S.lists.repeats = [...(S.lists.repeats || []), ...add.map(makeChore)]; touch('lists'); haptic(2); commit(); toast(`Added ${add.map(c => c.name).join(', ')}`);
};
ACT['home-edit'] = el => openRepeat(el.dataset.id);

/* ---------- wind-down ---------- */
const NIGHTF = /\bpm\b|night|before (sleep|bed)|oil|bed before/i;
export const windDown = () => (S.lists.repeats || []).find(rp => !rp.archived && rp.wd === 1) || null;
const wdAt = () => { const T = shutdownMin(); const m = ((T ?? 23 * 60 + 30) - 30 + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
ACT['wd-make'] = () => {
  if (windDown()) return;
  const fl = floorOn().filter(f => NIGHTF.test(f.name) && !ROOMF.test(f.name)).map(f => ({ f: f.id }));
  const o = { id: uid(), start: today(), name: 'Wind-down', icon: '🌙', at: wdAt(), est: 30, wd: 1,
    steps: [...fl, { n: 'Brush teeth', icon: '🪥', min: 3 }, { n: 'Alarm set, phone on the charger across the room', icon: '🔌', min: 1 }, { n: 'Lights down · read or breathe, no screen', icon: '📖', min: 10 }] };
  S.lists.repeats = [...(S.lists.repeats || []), o]; touch('lists'); haptic(2); commit();
  toast(`Wind-down set for ${hm(o.at.split(':').reduce((a, b) => a * 60 + +b, 0))}, ${o.steps.length} steps`);
};
ACT['wd-play'] = () => { const w = windDown(); if (!w) return; if (sheetOpen()) { closeSheet(); later('Wind-down', () => startRoutine(`r:${w.id}`), 340); } else startRoutine(`r:${w.id}`); };
// Finishing the wind-down logs the shutdown (once a night).
// (Registered after load, so the order modules load in doesn't matter.)
queueMicrotask(() => ROUTINE_END.push((d, P) => {
  const w = windDown(); if (!w || P.src !== `r:${w.id}`) return null;
  const ev = shutdownEv(tonight()); if (ev) return { msg: 'Shutdown was already logged tonight. Phone stays on the charger.', night: 1 };
  applyQuick({ kind: 'shutdown' }); const e2 = shutdownEv(tonight());
  return { msg: `Shut down at ${new Date(e2?.at || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${shutdownMin() != null ? (onTime(e2) ? ' · on time' : ' · later than your time') : ''}. Phone stays on the charger now.`, night: 1 };
}));
// On nights the wind-down ran vs not: how often the shutdown was on time (last 28 nights).
export function wdEffect(n = 28) {
  const w = windDown(); if (!w || shutdownMin() == null) return null;
  const last = addDays(today(), new Date().getHours() < 6 ? -2 : -1), A = { n: 0, ok: 0 }, B = { n: 0, ok: 0 };
  for (let i = 0; i < n; i++) {
    const N = addDays(last, -i); if (N < (w.start || '')) break; if (!tracked(N) && !tracked(addDays(N, 1))) continue;
    // A wind-down after midnight sits on the next calendar day.
    const wd = w.at && w.at < '12:00' ? addDays(N, 1) : N, X = isDone(wd, `r:${w.id}`) ? A : B;
    X.n++; if (onTime(shutdownEv(N))) X.ok++;
  }
  return { A, B };
}

SECTIONS.home = {
  title: () => 'Room, laundry & nights',
  render() {
    const rows = CHORES.map(c => {
      const rp = repOf(c);
      if (!rp) return row({ act: 'home-add', data: `data-k="${c.k}"`, key: `ch-${c.k}`, icon: c.icon, title: c.name, sub: `${c.n ? `Every ${c.n} days` : `Daily · ${hm(c.at.split(':').reduce((a, b) => a * 60 + +b, 0))}`} · ${c.why}`, value: '<span class="link">Add</span>' });
      const H = choreHist(rp), nx = nextOf(rp), last = H.last ? gap(H.last, today()) : null;
      const late = rp.n && last != null && last > +rp.n;
      return row({ act: 'home-edit', data: `data-id="${rp.id}"`, key: `ch-${c.k}`, icon: h(rp.icon || c.icon), title: h(rp.name),
        sub: `${h(scheduleText(rp))} · ${last == null ? 'not done yet' : `done ${agoText(last)}`}${H.avg ? ` · really every ${Math.round(H.avg * 10) / 10} days` : ''}`,
        value: isDone(today(), `r:${rp.id}`) ? '<span class="good-t">✓</span>' : nx === today() ? `<b class="${late ? 'warn-t' : ''}">Today</b>` : nx ? `<span class="faint">${gap(today(), nx)}d</span>` : '' });
    });
    const miss = CHORES.filter(c => !repOf(c)).length;
    const rf = floorOn().filter(f => ROOMF.test(f.name)), t = today();
    const fl = rf.map(f => { let n = 0, of = 0; for (let i = 0; i < 14; i++) { const x = addDays(t, -i); if (!tracked(x)) continue; of++; if (chk(x, `f:${f.id}`)) n++; } return { f, n, of }; }).filter(x => x.of);
    const w = windDown(), E = wdEffect(), T = shutdownMin(), ran = w && isDone(t, `r:${w.id}`), sdn = shutdownEv(tonight());
    const wdCard = w ? card(`<div class="hstack"><span class="grow"><b>🌙 Wind-down · ${h(scheduleText(w))}</b><div class="tiny faint">${(w.steps || []).length} steps, then the shutdown is logged for you${T == null ? ' (set a shutdown time in Widgets & Shortcuts to see if you\'re on time)' : ''}</div></span></div>
        ${E && E.A.n + E.B.n >= 3 ? `<p class="tiny" style="margin:8px 0 0">Shutdown on time: <b>${E.A.ok}/${E.A.n}</b> nights you ran it · <b>${E.B.ok}/${E.B.n}</b> nights you didn't.</p>` : ''}
        <div class="btns" style="margin-top:10px">${ran || sdn ? '<span class="good-t">Done tonight ✓</span>' : '<button class="btn primary" data-act="wd-play">▶︎ Start wind-down</button>'}<button class="btn" data-act="home-edit" data-id="${w.id}">Edit steps</button></div>`, 'wd-card')
      : card(`<b>🌙 A wind-down before shutdown</b><p class="tiny faint" style="margin:6px 0 10px">Half an hour before ${T != null ? hm(T) : 'bed'}: your night Floor items, brush, phone on the charger, lights down. The player runs it step by step and logs the shutdown at the end.</p><button class="btn primary" data-act="wd-make">Set it up</button>`, 'wd-card');
    return `${group('Chores', rows, 'chores')}${miss >= 2 ? '<button class="btn block" data-act="home-all" data-key="home-all">＋ Add the whole rhythm</button>' : ''}
      ${fl.length ? group('Room, last 14 tracked days', fl.map(({ f, n, of }) => row({ key: `rf-${f.id}`, icon: h(f.icon || '🧹'), title: h(f.name), value: `<b class="${n / of >= 0.7 ? 'good-t' : n / of < 0.4 ? 'warn-t' : ''}">${n}/${of}</b>` })), 'roomf') : ''}
      ${sec('Nights', 'nights')}${wdCard}
      ${note('Tap a chore to change how often or when. A chore that slips shows on To do until it is done, and twice missed it comes back as a two-minute start.')}
      ${related([['people', null, '🤝', 'People'], ['repeats', null, '🔁', 'All repeats & chores']])}`;
  },
};

/* ---------- NOW ---------- */
export function lifeMoves(add, d, H, M, busy) {
  if (busy) return;
  // The most overdue person, in the afternoon and evening.
  if (H >= 12 && H < 22) {
    const x = dueList(d)[0];
    if (x && !isSnz(`ppl-${x.p.id}`)) {
      const { p, s } = x;
      add({ k: `ppl-${p.id}-${d}`, pri: 44, icon: p.e, tag: `Every ${plural(+p.every, 'day')}`, title: `Call ${p.n}`,
        why: s.L ? `Last ${(HOW[s.L.how] || 'in touch').toLowerCase()} ${agoText(s.ago)}. Five minutes counts.` : 'Not logged yet. Five minutes counts.',
        go: ['Talked ✓', () => { if (!chk(d, `ppl:${p.id}`)) logTalk(p, d, 'call'); commit(); }],
        alt: ['Tomorrow', () => { snooze(`ppl-${p.id}`, 14 * 36e5); commit(); }] });
    }
  }
  // Wind-down time, when it's set up and not run yet tonight.
  const w = windDown();
  if (w?.at && !isDone(d, `r:${w.id}`) && !shutdownEv(tonight())) {
    const a = w.at.split(':').reduce((x, y) => x * 60 + +y, 0), m = (M - a + 1440) % 1440;
    if (m < 90 && !isSnz(`wd-${d}`)) add({ k: `wd-${d}`, pri: 57, icon: '🌙', tag: `Wind-down · ${hm(a)}`, title: 'Start the wind-down',
      why: `${(w.steps || []).length} steps, then the phone goes on the charger. Finishing it logs your shutdown.`,
      go: ['Start', () => startRoutine(`r:${w.id}`)], alt: ['20 min', () => { snooze(`wd-${d}`, 20 * 6e4); commit(); }] });
  }
}
