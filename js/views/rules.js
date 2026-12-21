// Rules for tomorrow (9.21): something decided the night before ("from tomorrow, no J's with
// people, only darts") is written down, shown first thing the next day, checked against what
// you actually log, and counted. The private habit can never be picked or named here.
import { S, h, today, addDays, fmtDay, parseD, plural, dur, clock, uid, touch, day, peekDay, stampDay, dayStart, running, active, showName, habit, moment, eventsOn, withOf, shareTxt, tracked, lateNight, slot, hm, startMoment, countOn, floorPct, screenMins, DOW, DEFAULT_NORTH_STAR, addEvent, removeEvent } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet, sheetOpen, sheetBack, bar, ICON, askConfirm } from '../ui.js';
import { SECTIONS, push } from '../nav.js';
import { ACT, INPUT, app, commit, CHANGE } from '../act.js';
import { card, note, group, row, go, pct, sec, bars, related } from './kit.js';
import { hideBar, ladRules } from './deep.js';
import { tasksOn, taskBy, isDone, addTask, dueOn, repeats, wakeAt } from '../tasks.js';
import { openFocus } from '../focus.js';
import { mondayOf } from '../coach.js';
import { paint } from '../ledger.js';
import { dutyLog } from '../analysis.js';
import { pgUrl } from '../pg27.js';
import { MODES, CONDS, ANCHORS, METRICS, PILLAR_METRICS, MODE_LABEL, pillarMath, planFor, plansOf, STARTERS, fmtMins, metricUnit, targets } from '../playbooks.js';
export const rules = () => S.lists.rules || [];
const nowH = () => new Date().getHours();
// After midnight and before 4 am it's still last night: "tomorrow" is the day you wake into.
export const tonightOf = () => lateNight() ? addDays(today(), -1) : today();
export const tomorrowOf = () => lateNight() ? today() : addDays(today(), 1);
export const onDay = (r, d) => r.from <= d && (!r.to || d <= r.to);
export const rulesOn = (d = today()) => [...rules().filter(r => onDay(r, d)), ...ladRules(d)];
const findRule = (id, d = today()) => rules().find(x => x.id === id) || ladRules(d).find(x => x.id === id); // a plan's rule as on that day
const SOCIAL = new Set(['gang', 'poker']);
const watchable = () => active('habits').filter(x => !x.vault);
const watchedHabit = r => { const x = r.hb && habit(r.hb); return x && !x.vault ? x : null; };
const watchedMoment = r => (r.mo && moment(r.mo)) || null;

// Logged while with people: 2 or more of you, or during a gang or poker timer.
function social(e) {
  if (withOf(e) >= 2) return true;
  return S.blocks.some(b => SOCIAL.has(b.c) && b.a <= e.at && (b.b == null ? Date.now() : b.b) >= e.at);
}
function blockMinsOn(c, d) {
  const a0 = dayStart(d), a1 = dayStart(addDays(d, 1)), now = Date.now(); let m = 0;
  for (const b of S.blocks) if (b.c === c) { const a = Math.max(a0, b.a), z = Math.min(a1, b.b == null ? now : b.b); if (z > a) m += (z - a) / 6e4; }
  return Math.round(m);
}
// What broke the rule on day d, from your logs: [{at, txt, id}]. Empty: kept so far.
export function breaches(r, d = today()) {
  const hb = watchedHabit(r);
  if (hb) return eventsOn(d, hb.id).filter(e => !r.soc || social(e)).map(e => ({ id: e.id, at: e.at, txt: `${showName(hb)} at ${clock(e.at)}${withOf(e) >= 2 ? ` · ${shareTxt(withOf(e))}` : r.soc ? ' · during time with people' : ''}` }));
  const mo = watchedMoment(r);
  if (mo) {
    const m = blockMinsOn(mo.id, d), max = +r.max || 0;
    if (m > max || (max === 0 && m > 0)) { const first = S.blocks.filter(b => b.c === mo.id && (b.b == null ? Date.now() : b.b) > dayStart(d) && b.a < dayStart(addDays(d, 1))).sort((x, y) => x.a - y.a).pop(); // the latest: the one that went over
      return [{ id: first?.id, at: first?.a, txt: `${showName(mo)} ${dur(m)}${max ? ` (limit ${dur(max)})` : ''}${running()?.c === mo.id ? ' · running now' : ''}` }]; }
  }
  return [];
}
// The day's verdict: 1 kept, 0 broke, null not known yet. Your own tap wins over the guess,
// except that "Kept" can't hide a logged breach.
export function verdict(r, d) {
  const v = peekDay(d)?.c?.[`rl:${r.id}`], br = breaches(r, d).length > 0;
  if (br || v === 0) return 0;
  if (v === 1) return 1;
  if (d < today() && (watchedHabit(r) || watchedMoment(r)) && tracked(d)) return 1;
  return null;
}
export function ruleStats(r, upto = today()) {
  let ok = 0, no = 0; const end = r.to && r.to < upto ? r.to : upto;
  for (let d = r.from, i = 0; d <= end && i < 400; d = addDays(d, 1), i++) { const v = verdict(r, d); if (v === 1) ok++; else if (v === 0) no++; }
  return { ok, no, n: ok + no };
}
const dayN = (r, d) => Math.round((dayStart(d) - dayStart(r.from)) / 864e5) + 1;
const lenOf = r => r.to ? Math.round((dayStart(r.to) - dayStart(r.from)) / 864e5) + 1 : 0;
const isoOf = a => `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}-${String(a.getDate()).padStart(2, '0')}`;
// When you decided it, in words: "Decided last night", "Decided Mon night", "Decided today".
export function when(r) {
  if (r.virt) return r.why;
  if (!r.at) return ''; const a = new Date(r.at), H = a.getHours(), night = H >= 18 || H < 4, dd = H < 4 ? addDays(isoOf(a), -1) : isoOf(a), t = today();
  if (night) return dd === addDays(t, -1) ? 'Decided last night' : dd === t ? 'Decided tonight' : `Decided ${fmtDay(dd)} night`;
  return dd === t ? 'Decided today' : dd === addDays(t, -1) ? 'Decided yesterday' : `Decided ${fmtDay(dd)}`;
}
const spanTxt = (r, d) => r.to ? (lenOf(r) === 1 ? 'Just today' : `Day ${dayN(r, d)} of ${lenOf(r)}`) : `Day ${dayN(r, d)} · until you stop it`;
export const watchTxt = (r, ic = true) => { const hb = watchedHabit(r), mo = watchedMoment(r);
  return hb ? `${ic ? `${hb.icon} ` : ''}${showName(hb)}${r.soc ? ' with people' : ''}` : mo ? `${ic ? `${mo.icon} ` : ''}${showName(mo)}${+r.max ? ` over ${dur(+r.max)}` : ''}` : ''; };

/* ---------- Today ---------- */
function ruleRow(r, d) {
  const br = breaches(r, d), v = verdict(r, d), H = nowH(), watched = !!(watchedHabit(r) || watchedMoment(r));
  const status = br.length ? `<span class="bad-t">⚠ ${h(br[0].txt)}${br.length > 1 ? ` · +${br.length - 1} more` : ''}</span>`
    : v === 1 ? '<span class="good-t">✓ Kept today</span>' : v === 0 ? '<span class="bad-t">Broke it today</span>'
    : watched ? '<span class="good-t">✓ Kept so far</span>' : '<span class="muted">Tick it tonight</span>';
  const ask = v == null && (H >= 20 || H < 4 || d < today());
  return `<div class="rl-r" data-key="rl-${r.id}"><button class="rl-t" ${r.virt ? go('quitplan', { id: r.hb }) : `data-act="rl-open" data-id="${r.id}"`}><span class="em">📌</span><span class="grow"><b>${h(r.text)}</b><small>${h(when(r) ? `${when(r)} · ` : '')}${h(spanTxt(r, d))}${watched ? ` · checks ${h(watchTxt(r, false))}` : ''}</small><small>${status}</small></span></button>
    ${ask ? `<div class="btns rl-b">${br.length ? '' : `<button class="btn sm primary" data-act="rl-v" data-id="${r.id}" data-d="${d}" data-v="1">Kept ✓</button>`}<button class="btn sm" data-act="rl-v" data-id="${r.id}" data-d="${d}" data-v="0">Broke it</button></div>` : ''}</div>`;
}
export function rulesCard() {
  const d = today(), L = rulesOn(d), H = nowH(), tm = tomorrowOf(), night = H >= 20 || H < 4;
  const next = rules().filter(r => r.from === tm && !onDay(r, d));
  // Last night's rule after midnight is still today's (the day you're still in).
  const prev = H < 4 ? rulesOn(addDays(d, -1)).filter(r => !onDay(r, d)) : [];
  const ask = night && !next.length && !rulesOn(tm).some(r => !r.virt) && !peekDay(tonightOf())?.c?.rlask;
  if (!L.length && !prev.length && !next.length && !ask) return '';
  return `<div class="card rules" data-key="rules">
    ${L.length || prev.length ? `<div class="gh" style="margin-top:0">Your rule${L.length + prev.length > 1 ? 's' : ''} for today<span class="end"><button class="link small" ${go('rules')}>All</button></span></div>${[...prev.map(r => ruleRow(r, addDays(d, -1))), ...L.map(r => ruleRow(r, d))].join('')}` : ''}
    ${next.length ? `<div class="rl-next" data-key="rl-next">🌙 From tomorrow: ${next.map(r => `<button class="link" data-act="rl-open" data-id="${r.id}">${h(r.text)}</button>`).join(' · ')}</div>` : ''}
    ${ask ? `<div class="rl-ask" data-key="rl-ask"><span class="grow"><b>Decided something for tomorrow?</b><small>Write it now. It's the first thing on this screen in the morning, and DayPulse checks it against what you log.</small></span><div class="btns"><button class="btn sm primary" data-act="rl-add">Write it</button><button class="btn sm" data-act="rl-noask">Not tonight</button></div></div>` : ''}
  </div>`;
}

/* ---------- the rule sheet ---------- */
let R = null, viaBack = false;
function presets() {
  const J = habit('joints'), D = habit('darts'), P = moment('poker'), G = moment('gang'), ok = x => x && !x.archived && !x.vault;
  return [
    ok(J) && { text: `No ${showName(J)} with people${ok(D) ? `, only ${showName(D)}` : ''}`, hb: J.id, soc: 1 },
    ok(J) && { text: `No ${showName(J)} at all`, hb: J.id },
    ok(P) && { text: `No ${showName(P)}`, mo: P.id, max: 0 },
    ok(G) && { text: `${showName(G)}: one hour, then leave`, mo: G.id, max: 60 },
    { text: 'Phone stays off the bed' },
  ].filter(Boolean);
}
function ruleView() {
  const isNew = !rules().some(r => r.id === R.id), hbs = watchable(), mos = active('moments'), tm = tomorrowOf();
  const hb = R.hb && habit(R.hb), mo = R.mo && moment(R.mo);
  const chip = (on, act, data, txt) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${data}>${txt}</button>`;
  return `<h3>${isNew ? 'A rule for tomorrow' : 'Your rule'}</h3>
    ${isNew ? `<p class="lead" style="margin-top:-4px">Decided tonight, kept tomorrow. It opens Today in the morning, and a log that breaks it asks you first.</p>
    <div class="chips" style="padding:0;margin-bottom:10px">${presets().map((p, i) => `<button class="chip" data-act="rl-pre" data-i="${i}">${h(p.text)}</button>`).join('')}</div>` : ''}
    <label class="fld"><span>The rule</span><input data-in="rl-text" value="${h(R.text || '')}" placeholder="e.g. No J's with people, only darts" maxlength="90"></label>
    <div class="gh">Starts</div><div class="chips" style="padding:0">${chip(R.from === tm, 'rl-from', `data-v="${tm}"`, `Tomorrow · ${fmtDay(tm)}`)}${chip(R.from === today() && tm !== today(), 'rl-from', `data-v="${today()}"`, 'Today')}${R.from !== tm && R.from !== today() ? chip(true, 'rl-from', `data-v="${R.from}"`, fmtDay(R.from)) : ''}</div>
    <div class="gh">For</div><div class="chips" style="padding:0">${[[1, 'Just that day'], [3, '3 days'], [7, '7 days'], [0, 'Until I stop it']].map(([n, l]) => chip((R.len ?? 1) === n, 'rl-len', `data-v="${n}"`, l)).join('')}</div>
    <div class="gh">Check it against</div><div class="chips" style="padding:0">${chip(!R.hb && !R.mo, 'rl-w', 'data-v=""', 'Nothing, I\'ll tick it')}${hbs.map(x => chip(R.hb === x.id, 'rl-w', `data-v="h:${x.id}"`, `${h(x.icon)} ${h(showName(x))}`)).join('')}${mos.map(x => chip(R.mo === x.id, 'rl-w', `data-v="m:${x.id}"`, `${h(x.icon)} ${h(showName(x))}`)).join('')}</div>
    ${hb?.share ? `<div class="chips" style="padding:0;margin-top:8px">${chip(!R.soc, 'rl-soc', 'data-v="0"', 'Any time')}${chip(!!R.soc, 'rl-soc', 'data-v="1"', 'Only with people')}</div><p class="hint">With people: logged as 2 or more of you, or during a ${h(showName(moment('gang')) || 'gang')} or ${h(showName(moment('poker')) || 'poker')} timer. Alone stays allowed.</p>` : ''}
    ${mo ? `<div class="chips" style="padding:0;margin-top:8px">${[[0, 'None at all'], [30, 'Up to 30 min'], [60, 'Up to 1 hour'], [120, 'Up to 2 hours']].map(([n, l]) => chip((+R.max || 0) === n, 'rl-max', `data-v="${n}"`, l)).join('')}</div>` : ''}
    <button class="btn primary block" style="margin-top:14px" data-act="rl-save">${isNew ? 'Save the rule' : 'Save'}</button>
    ${isNew ? '' : `${(R.to == null || R.to >= today()) && R.from <= today() ? `<button class="btn block" style="margin-top:8px" data-act="rl-stop" data-id="${R.id}">Stop it after today</button>` : ''}<button class="btn block" style="margin-top:8px" data-act="rl-del" data-id="${R.id}">Delete</button>`}`;
}
export function openRule(id, opts = {}) {
  const r = id && rules().find(x => x.id === id);
  R = r ? { ...r, len: r.to ? lenOf(r) : 0 } : { id: uid(), text: '', from: tomorrowOf(), len: 1 };
  viaBack = !!opts.back; openSheet(ruleView, { ...opts, onClose: () => { R = null; } });
}
ACT['rl-add'] = () => openRule(null);
ACT['rl-open'] = el => openRule(el.dataset.id);
ACT['rl-pre'] = el => { const p = presets()[+el.dataset.i]; if (!p) return; R = { ...R, text: p.text, hb: p.hb || '', mo: p.mo || '', soc: p.soc || 0, max: p.max || 0 }; refreshSheet(); };
INPUT['rl-text'] = el => { if (R) R.text = el.value; };
ACT['rl-from'] = el => { R.from = el.dataset.v; refreshSheet(); };
ACT['rl-len'] = el => { R.len = +el.dataset.v; refreshSheet(); };
ACT['rl-w'] = el => { const v = el.dataset.v; R.hb = v.startsWith('h:') ? v.slice(2) : ''; R.mo = v.startsWith('m:') ? v.slice(2) : ''; if (!habit(R.hb)?.share) R.soc = 0; if (!R.mo) R.max = 0; refreshSheet(); };
ACT['rl-soc'] = el => { R.soc = +el.dataset.v; refreshSheet(); };
ACT['rl-max'] = el => { R.max = +el.dataset.v; refreshSheet(); };
ACT['rl-save'] = () => {
  const X = R; if (!X?.text?.trim()) return toast('Write the rule first.');
  if (X.hb && habit(X.hb)?.vault) X.hb = '';
  const len = X.len ?? 1, o = { id: X.id, text: X.text.trim().slice(0, 90), from: X.from, to: len ? addDays(X.from, len - 1) : null, at: X.at || Date.now(),
    ...(X.hb ? { hb: X.hb, soc: X.soc ? 1 : 0 } : {}), ...(X.mo ? { mo: X.mo, max: +X.max || 0 } : {}) };
  // Editing an old rule keeps where it was; a new one goes last.
  const L = rules(), i = L.findIndex(r => r.id === o.id);
  S.lists.rules = i >= 0 ? L.map(r => r.id === o.id ? o : r) : [...L, o]; touch('lists');
  const back = viaBack; R = null; if (back) sheetBack(); else closeSheet();
  haptic(2); commit();
  toast(o.from <= today() ? `📌 Rule for today: ${o.text}` : `📌 ${o.from === addDays(today(), 1) ? 'From tomorrow' : `From ${fmtDay(o.from)}`}: ${o.text}. It'll be at the top of Today.`);
};
ACT['rl-stop'] = el => { const r = rules().find(x => x.id === el.dataset.id); if (!r) return; S.lists.rules = rules().map(x => x.id === r.id ? { ...x, to: today() } : x); touch('lists'); const back = viaBack; R = null; if (back) sheetBack(); else closeSheet(); commit(); toast(`Stopped after today: ${r.text}`); };
ACT['rl-del'] = async el => { const r = rules().find(x => x.id === el.dataset.id); if (!r || !(await askConfirm({ title: 'Delete this rule and its record?', confirmLabel: 'Delete', danger: true }))) return; S.lists.rules = rules().filter(x => x.id !== r.id); touch('lists'); const back = viaBack; R = null; if (back) sheetBack(); else closeSheet(); commit(); toast(`Deleted: ${r.text}`); };
ACT['rl-v'] = el => { const d = el.dataset.d || today(), r = findRule(el.dataset.id, d); if (!r) return; day(d).c[`rl:${r.id}`] = +el.dataset.v; stampDay(d); haptic(+el.dataset.v ? 2 : 1); commit(); toast(+el.dataset.v ? `Kept: ${r.text}` : `Noted. ${r.to && r.to > d ? 'Tomorrow counts too.' : 'Write tomorrow\'s rule tonight.'}`); };
ACT['rl-noask'] = () => { const d = tonightOf(); day(d).c.rlask = 1; stampDay(d); commit(); };

/* ---------- before and after a log ---------- */
// On the "who with?" sheet: today's rule about this habit, before you pick.
export function ruleBanner(hbId) {
  const L = rulesOn(today()).filter(r => r.hb === hbId); if (!L.length) return '';
  return L.map(r => `<div class="rl-ban" data-key="rlb-${r.id}">📌 <b>${h(r.text)}</b><small>${h(when(r) || 'Your rule')} · ${r.soc ? 'Alone keeps it. 2 or more of you breaks it.' : 'Any one breaks it.'}</small></div>`).join('');
}
// After a tap that logged something: if it breaks today's rule, say so once, with Undo.
const told = new Set();
export function checkTap(n0, b0, undo) {
  const d = today(), L = rulesOn(d); if (!L.length) return;
  const fresh = new Set([...S.events.slice(n0).map(e => e.id), ...S.blocks.slice(b0).map(b => b.id)]); if (!fresh.size) return;
  for (const r of L) {
    const hit = breaches(r, d).find(x => x.id && fresh.has(x.id) && !told.has(`${r.id}:${x.id}`)); if (!hit) continue;
    told.add(`${r.id}:${hit.id}`);
    const show = (tries = 0) => {
      // Gone already (the toast's Undo)? Then nothing broke.
      if (!S.events.some(e => e.id === hit.id) && !S.blocks.some(b => b.id === hit.id)) return;
      if (sheetOpen()) { if (tries < 240) setTimeout(() => show(tries + 1), 500); return; }
      // This sheet has its own Undo: the log's toast and the trigger bar would only cover it.
      hideBar(); document.querySelector('.toast.on')?.classList.remove('on');
      openSheet(() => breachView(r, hit, undo));
    };
    setTimeout(show, 450); return;
  }
}
let undoFor = null;
function breachView(r, hit, undo) {
  undoFor = undo;
  const st = ruleStats(r, addDays(today(), -1));
  return `<div class="rl-hit"><div class="em">📌</div><h3>That breaks today's rule</h3>
    <p class="lead"><b>${h(r.text)}</b><br><span class="muted">${h(when(r) || 'Your rule')} · ${h(spanTxt(r, today()))}</span></p>
    <p class="small">${h(hit.txt)}.${st.n ? ` Before today: kept ${st.ok} of ${plural(st.n, 'day')}.` : ''}</p>
    <div class="vstack"><button class="btn primary block" data-act="rl-undo">Undo that log</button><button class="btn block" data-act="sheet-close">It happened · keep it logged</button></div>
    <p class="hint">Keeping it logged keeps your numbers true. The rule counts today as broken; tomorrow is a fresh day.</p></div>`;
}
ACT['rl-undo'] = () => { const u = undoFor; undoFor = null; closeSheet(); if (u) u(); };

/* ---------- NOW: in the morning, and while you're with people ---------- */
export function ruleMoves(add, d, H) {
  const isSnz = k => S.ui.snooze?.[k] > Date.now(), snooze = (k, ms) => () => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; commit(); };
  const run = running();
  for (const r of rulesOn(d)) {
    if (breaches(r, d).length || verdict(r, d) != null) continue;
    const sNow = run && (r.mo ? run.c === r.mo : r.soc && SOCIAL.has(run.c)), kM = `rlm-${r.id}-${d}`, kS = `rls-${r.id}-${run?.id}`;
    if (sNow && !isSnz(kS)) add({ k: kS, pri: 66, icon: '📌', tag: `${showName(moment(run.c)) || 'Timer'} running`, title: r.text, why: `${when(r) || 'Your rule'}. ${r.soc ? 'Alone is fine; with people, not tonight.' : r.mo && +r.max ? `The limit is ${dur(+r.max)}.` : 'You chose this when you were thinking clearly.'}`, go: ['Holding ✓', snooze(kS, 12 * 36e5)], alt: ['Open', () => r.virt ? push('quitplan', { id: r.hb }) : openRule(r.id)] });
    else if (H >= 4 && H < 12 && !isSnz(kM)) add({ k: kM, pri: 52, icon: '📌', tag: 'Your rule today', title: r.text, why: `${when(r) || 'Decided earlier'} · ${spanTxt(r, d)}. ${r.hb || r.mo ? `DayPulse checks it against ${watchTxt(r)}.` : 'Tick it tonight.'}`, go: ['Got it', snooze(kM, 20 * 36e5)], alt: ['Open', () => r.virt ? push('quitplan', { id: r.hb }) : openRule(r.id)] });
  }
}

/* ---------- the screen ---------- */
SECTIONS.rules = {
  title: () => 'Rules',
  action: () => '<button class="link" data-act="rl-add">Add</button>',
  render() {
    const t = today(), L = rules(), now = L.filter(r => onDay(r, t) || r.from > t), past = L.filter(r => r.to && r.to < t).reverse();
    const rowOf = r => { const st = ruleStats(r), up = r.from > t;
      return row({ act: 'rl-open', data: `data-id="${r.id}"`, key: `rl-${r.id}`, icon: '📌', title: h(r.text),
        sub: `${up ? `Starts ${fmtDay(r.from)}` : r.to ? (r.to < t ? (r.from === r.to ? fmtDay(r.from) : `${fmtDay(r.from)} – ${fmtDay(r.to)}`) : spanTxt(r, t)) : spanTxt(r, t)}${watchTxt(r) ? ` · ${h(watchTxt(r))}` : ''}${st.n ? ` · kept ${st.ok} of ${st.n}` : ''}`,
        value: st.n ? `<b class="${st.ok / st.n >= 0.7 ? 'good-t' : st.ok / st.n < 0.4 ? 'bad-t' : ''}">${pct(st.ok / st.n)}</b>` : '' }); };
    const all = L.map(r => ruleStats(r)).reduce((a, s) => ({ ok: a.ok + s.ok, n: a.n + s.n }), { ok: 0, n: 0 });
    return `${L.length ? '' : card(`<p class="small" style="margin:0 0 10px;line-height:1.5">At night you know what tomorrow should look like. By the next evening, with the gang, it's gone. Write it here: it opens Today in the morning, shows on NOW and the widget, sits on the "who with?" sheet, and a log that breaks it asks you first.</p><button class="btn primary block" data-act="rl-add">Write tomorrow's rule</button>`, 'rl-e')}
      ${all.n ? `<div class="card" data-key="rl-sum"><div class="hstack"><span class="grow"><b>Kept ${all.ok} of ${plural(all.n, 'day')}</b><small class="muted" style="display:block">Every rule, every day it ran</small></span><b class="num" style="font-size:22px">${pct(all.ok / all.n)}</b></div></div>` : ''}
      ${group('Now and next', now.map(rowOf), 'rl-now')}${group('Finished', past.map(rowOf), 'rl-past')}
      ${L.length ? '<button class="btn block" data-act="rl-add" data-key="rl-add">＋ Write a rule</button>' : ''}
      ${note('One rule at a time works best. Make it about the moment it gets hard ("with people"), not the whole day, and say what you do instead ("only darts").')}`;
  },
};

// ── Merged from views/drive.js (9.80) ──
// Getting things started, the part procrastination fights:
// • Top 3: in the morning, 60 seconds to pick the three things that make today count. They sit at
//   the top of To do, and NOW keeps the next one in front of you.
// • If-then plans: "after duty → shower, eat, one sprint", written once, shown when the moment comes,
//   and counted (did it / not today).
// • Two-minute rescue: a repeat missed twice in a row comes back as "just 2 minutes".
// • Focus score: the day's follow-through in one number, with what made it.
// • Sunday plan: next week's three goals and gym days, after the Sunday review.
// • Weekly image: the week on one picture, to keep or send (the private habit never on it).

const isSnz = k => S.ui.snooze?.[k] > Date.now();
const snooze = (k, ms) => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; };
const mins = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };

/* ---------- top 3 ---------- */
const candOf = d => tasksOn(d).filter(t => t.kind === 'plan' || t.kind === 'repeat' || t.kind === 'pg');
export const topOf = d => (peekDay(d)?.top || []).filter(k => taskBy(d, k));
let topD = null, topNew = '';
function topView() {
  const d = topD, L = candOf(d), sel = topOf(d), wk = weekGoals(mondayOf(d));
  return `<h3>Today's top 3</h3><p class="small muted" style="margin:-4px 0 10px">If only three things happen today, which ones? Tap in order of importance.</p>
    ${wk.length ? `<p class="small" style="margin:0 0 10px">This week: ${wk.map(x => h(x)).join(' · ')}</p>` : ''}
    <div class="top-l" data-key="top-${d}">${L.map(t => { const i = sel.indexOf(t.key); return `<button class="top-c${i >= 0 ? ' on' : ''}${isDone(d, t.key) ? ' done' : ''}" data-act="top-t" data-d="${d}" data-k="${h(t.key)}" data-key="tc-${h(t.key)}" aria-label="${i >= 0 ? `Top ${i + 1}` : 'Pick'}: ${h(t.name)}"><span class="top-n">${i >= 0 ? i + 1 : ''}</span><span class="grow">${h(t.name)}</span>${t.at ? `<small class="muted">${hm(mins(t.at))}</small>` : ''}</button>`; }).join('') || '<p class="small muted">Nothing on today yet: add one below.</p>'}</div>
    <div class="hstack" style="margin-top:10px"><input class="grow" data-in="top-new" placeholder="Something else, e.g. Call home" maxlength="80" value="${h(topNew)}"><button class="btn sm" data-act="top-add" data-d="${d}">Add</button></div>
    <button class="btn primary block" style="margin-top:12px" data-act="top-done">${sel.length ? `Done · ${sel.length} of 3` : 'Close'}</button>`;
}
export const openTop = (d = today()) => { topD = d; topNew = ''; openSheet(topView); };
ACT['top-open'] = el => openTop(el.dataset.d || today());
ACT['top-t'] = el => {
  const d = el.dataset.d, k = el.dataset.k, r = day(d), sel = topOf(d);
  if (sel.includes(k)) r.top = sel.filter(x => x !== k);
  else { if (sel.length >= 3) { toast('Three at most: untick one first.'); return; } r.top = [...sel, k]; }
  if (!r.top.length) delete r.top; stampDay(d); haptic(1); commit(); refreshSheet();
};
INPUT['top-new'] = el => { topNew = el.value; };
ACT['top-add'] = el => {
  const d = el.dataset.d, n = topNew.trim(); if (!n) return toast('Type it first.');
  const sel = topOf(d), t = addTask(d, n, 30, null);
  if (sel.length < 3) day(d).top = [...sel, `t:${t.id}`];
  stampDay(d); topNew = ''; haptic(2); commit(); refreshSheet(); toast(`Added: ${t.name}${sel.length < 3 ? ' (top ' + (sel.length + 1) + ')' : ''}`);
};
ACT['top-done'] = () => closeSheet();
// The strip at the top of To do.
export function topStrip(d = today()) {
  const sel = topOf(d); if (!sel.length) return '';
  const T = sel.map(k => taskBy(d, k)), n = T.filter(t => isDone(d, t.key)).length;
  return `<div class="card top-s" data-key="top-s"><div class="top-h"><b>Top 3</b><span class="muted small">${n} of ${sel.length} done</span><button class="link small end" data-act="top-open" data-d="${d}">Edit</button></div>
    ${T.map((t, i) => `<div class="top-r${isDone(d, t.key) ? ' done' : ''}" data-key="tr-${h(t.key)}"><span class="top-n">${i + 1}</span><span class="grow">${h(t.name)}</span>${isDone(d, t.key) ? '<span class="good-t">✓</span>' : d === today() ? `<button class="btn sm" data-act="top-go" data-k="${h(t.key)}">Start</button>` : ''}</div>`).join('')}</div>`;
}
ACT['top-go'] = el => openFocus(el.dataset.k, true);

/* ---------- if-then plans ---------- */
const EVN = { duty: 'duty ends', gym: 'the gym ends', study: 'a study block ends', wake: 'you wake up' };
const IF_PRE = [{ w: 'after', ev: 'duty', then: 'Shower, eat, then one 50-minute sprint' }, { w: 'after', ev: 'gym', then: 'Protein within 30 minutes' }, { w: 'after', ev: 'wake', then: 'Water and brush before the phone' }, { w: 'at', at: '21:30', then: 'Top 3 for tomorrow, 60 seconds' }, { w: 'at', at: '23:00', then: 'Phone on the charger across the room' }];
export const ifs = () => S.lists.ifs || [];
const ifText = x => x.w === 'at' ? `it's ${hm(mins(x.at))}` : EVN[x.ev] || x.ev;
// Did the "if" happen just now? A time: in the 30 minutes after it. An event: it ended (or you woke)
// in the last 45 minutes.
function fired(x, d, M) {
  if (x.w === 'at') { const a = mins(x.at); return M >= a && M < a + 30; }
  const now = Date.now();
  if (x.ev === 'wake') { const w = wakeAt(d); return !!w && now - w >= 0 && now - w < 60 * 6e4; }
  if (running()?.c === x.ev) return false;
  return S.blocks.some(b => b.c === x.ev && b.b && now - b.b >= 0 && now - b.b < 45 * 6e4 && b.b - b.a >= 10 * 6e4);
}
export function ifStats(x, n = 30) {
  let ok = 0, no = 0; const t = today();
  for (let i = 0; i < n; i++) { const v = peekDay(addDays(t, -i))?.c?.[`if:${x.id}`]; if (v === 1) ok++; else if (v === 0) no++; }
  return { ok, no, n: ok + no };
}
function ifMoves(add, d, M) {
  for (const x of ifs()) {
    if (peekDay(d)?.c?.[`if:${x.id}`] != null || !fired(x, d, M)) continue;
    const st = ifStats(x);
    add({ k: `if-${x.id}-${d}`, pri: 58, icon: '🔀', tag: `If ${ifText(x)}`, title: x.then, why: `Your plan: if ${ifText(x)}, then ${x.then.charAt(0).toLowerCase() + x.then.slice(1)}.${st.n ? ` Done ${st.ok} of ${st.n} times in 30 days.` : ' Deciding once beats deciding every time.'}`,
      go: ['Done ✓', () => { day(d).c[`if:${x.id}`] = 1; stampDay(d); commit(); haptic(2); toast(`Done: ${x.then}`); }],
      alt: ['Not today', () => { day(d).c[`if:${x.id}`] = 0; stampDay(d); commit(); }] });
  }
}
let ifD = null;
function ifView() {
  const X = ifD, isNew = !ifs().some(x => x.id === X.id);
  return `<h3>${isNew ? 'New if-then plan' : 'Edit plan'}</h3>
    ${isNew ? `<div class="chips" style="padding:0;margin-bottom:10px">${IF_PRE.map((p, i) => `<button class="chip" data-act="if-pre" data-i="${i}">${h(p.w === 'at' ? hm(mins(p.at)) : EVN[p.ev])} → ${h(p.then)}</button>`).join('')}</div>` : ''}
    <div class="gh">If</div><div class="chips" style="padding:0">${Object.entries(EVN).map(([k, l]) => `<button class="chip${X.w === 'after' && X.ev === k ? ' on' : ''}" data-act="if-w" data-w="after" data-ev="${k}">${h(l)}</button>`).join('')}<button class="chip${X.w === 'at' ? ' on' : ''}" data-act="if-w" data-w="at">At a time</button></div>
    ${X.w === 'at' ? `<label class="fld"><span>Time</span><input type="time" data-ch="if-at" value="${X.at || '21:30'}"></label>` : ''}
    <label class="fld"><span>Then</span><input data-in="if-then" value="${h(X.then || '')}" placeholder="e.g. Shower, then one sprint" maxlength="80"></label>
    <button class="btn primary block" data-act="if-save">Save</button>${isNew ? '' : `<button class="btn block" style="margin-top:8px" data-act="if-del" data-id="${X.id}">Delete</button>`}`;
}
export function openIf(id) { const x = ifs().find(y => y.id === id); ifD = x ? { ...x } : { id: uid(), w: 'after', ev: 'duty', then: '' }; openSheet(ifView); }
ACT['if-add'] = () => openIf(null);
ACT['if-edit'] = el => openIf(el.dataset.id);
ACT['if-pre'] = el => { const p = IF_PRE[+el.dataset.i]; ifD = { ...ifD, ...p }; refreshSheet(); };
ACT['if-w'] = el => { ifD.w = el.dataset.w; if (ifD.w === 'after') { ifD.ev = el.dataset.ev; delete ifD.at; } else { ifD.at = ifD.at || '21:30'; delete ifD.ev; } refreshSheet(); };
CHANGE['if-at'] = el => { ifD.at = el.value || '21:30'; };
INPUT['if-then'] = el => { ifD.then = el.value; };
ACT['if-save'] = () => {
  const X = ifD; if (!X?.then?.trim()) return toast('Write the "then": what you\'ll do.');
  const o = { id: X.id, w: X.w, then: X.then.trim().slice(0, 80), ...(X.w === 'at' ? { at: X.at || '21:30' } : { ev: X.ev }) };
  S.lists.ifs = [...ifs().filter(x => x.id !== o.id), o]; touch('lists'); closeSheet(); haptic(2); commit(); toast(`If ${ifText(o)}, then ${o.then.charAt(0).toLowerCase() + o.then.slice(1)}`);
};
ACT['if-del'] = async el => { const x = ifs().find(y => y.id === el.dataset.id); if (!x || !(await askConfirm({ title: 'Delete this plan?', confirmLabel: 'Delete', danger: true }))) return; S.lists.ifs = ifs().filter(y => y !== x); touch('lists'); closeSheet(); commit(); toast(`Deleted: ${x.then}`); };
SECTIONS.ifs = {
  title: () => 'If-then plans',
  action: () => '<button class="link" data-act="if-add">Add</button>',
  render() {
    const L = ifs();
    const list = L.length ? group('Your plans', L.map(x => { const st = ifStats(x); return row({ act: 'if-edit', data: `data-id="${x.id}"`, key: `if-${x.id}`, icon: '🔀', title: `${h(x.then)}`, sub: `If ${h(ifText(x))}${st.n ? ` · done ${st.ok} of ${st.n}, 30 days` : ''}`, value: st.n ? `<b class="${st.ok / st.n >= 0.7 ? 'good-t' : st.ok / st.n < 0.4 ? 'bad-t' : ''}">${pct(st.ok / st.n)}</b>` : '' }); }), 'ifs') : card(`<p class="small" style="margin:0 0 10px;line-height:1.5">Decide once, not every evening. "If duty ends, then shower, eat and one sprint." When the moment comes, NOW shows the plan; you tap Done or Not today, and this screen counts how often it holds.</p><button class="btn primary block" data-act="if-add">Write your first one</button>`, 'if-e');
    return `${list}${L.length ? '<button class="btn block" data-act="if-add" data-key="if-add">＋ Add a plan</button>' : ''}${note('Plans written as "if X, then Y" are followed about twice as often as plain intentions. Keep the "then" small enough to start in a minute.')}${related([['rules', null, '📌', 'Rules for tomorrow', 'Decided at night, shown and checked the next day']])}`;
  },
};

/* ---------- two-minute rescue ---------- */
// A repeat that was due and not done on each of its last two due days (skips don't count).
export function rescueOf(d = today()) {
  const out = [];
  for (const rp of repeats()) {
    const key = `r:${rp.id}`; if (!dueOn(rp, d) || isDone(d, key)) continue;
    const prev = []; for (let i = 1; i <= 14 && prev.length < 2; i++) { const x = addDays(d, -i); if (!tracked(x) && !peekDay(x)) continue; if (peekDay(x)?.c?.[`x:${key}`]) continue; if (dueOn(rp, x, true)) prev.push(x); }
    if (prev.length === 2 && prev.every(x => !isDone(x, key))) out.push({ rp, key, prev });
  }
  return out;
}
function rescueMoves(add, d, M) {
  if (M < 7 * 60 || M >= 22 * 60) return;
  for (const { rp, key } of rescueOf(d).slice(0, 1)) {
    if (rp.at && slot(mins(rp.at)) > M) continue; // its time hasn't come yet
    const k = `rescue-${rp.id}-${d}`; if (isSnz(k)) continue;
    add({ k, pri: 56, icon: '🛟', tag: 'Missed twice', title: `Just 2 minutes of ${rp.name}`, why: 'Two days in a row it didn\'t happen. Two minutes now keeps it alive: when the ring fills you can stop, and you usually won\'t.',
      go: ['Start · 2 min', () => openFocus(key, true)], alt: ['Later', () => { snooze(k, 2 * 36e5); commit(); }] });
  }
}

/* ---------- focus score ---------- */
// Follow-through, 0–100, from what you planned: how much got done (40), the top 3 (25), on time
// when you answered (15), and the phone (20: full under 2 h, none at 6 h). Parts with no data
// drop out and the rest are re-weighted.
export function focusScore(d = today()) {
  const L = tasksOn(d).filter(t => t.kind === 'plan' || t.kind === 'repeat'); if (!L.length) return null;
  const c = peekDay(d)?.c || {}, parts = [];
  parts.push({ k: 'done', n: 'Done', w: 40, v: L.filter(t => isDone(d, t.key)).length / L.length, s: `${L.filter(t => isDone(d, t.key)).length} of ${L.length} planned` });
  const top = topOf(d); if (top.length) parts.push({ k: 'top', n: 'Top 3', w: 25, v: top.filter(k => isDone(d, k)).length / top.length, s: `${top.filter(k => isDone(d, k)).length} of ${top.length}` });
  const vs = L.map(t => c[`v:${t.key}`]).filter(Boolean); if (vs.length) parts.push({ k: 'time', n: 'On time', w: 15, v: vs.filter(v => v === 'ok').length / vs.length, s: `${vs.filter(v => v === 'ok').length} of ${vs.length} answered` });
  const sm = screenMins(d).total; if (sm || tracked(d)) parts.push({ k: 'phone', n: 'Phone', w: 20, v: Math.max(0, Math.min(1, (360 - sm) / 240)), s: `${dur(sm)} on screens` });
  const W = parts.reduce((a, p) => a + p.w, 0);
  return { score: Math.round(parts.reduce((a, p) => a + p.w * p.v, 0) / W * 100), parts };
}
SECTIONS.fscore = {
  title: () => 'Focus score',
  render() {
    const d = today(), F = focusScore(d), L = [...Array(14)].map((_, i) => addDays(d, i - 13)), v = L.map(x => focusScore(x)?.score ?? null), a = v.slice(0, -1).filter(x => x != null);
    const avg = a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    return `${F ? card(`<div class="hstack"><b class="num" style="font-size:40px">${F.score}</b><span class="grow muted">&nbsp;today</span>${avg != null ? `<span class="small muted">usual ${avg}</span>` : ''}</div>`, 'fs-h') : card('<p class="small" style="margin:0">Plan something for today and the score starts counting.</p>', 'fs-e')}
      ${F ? group('What made it', F.parts.map(p => row({ key: `fs-${p.k}`, title: p.n, sub: p.s, value: `${Math.round(p.v * 100)}%` })), 'fs-p') : ''}
      ${sec('14 days', 'fs14')}${card(bars(v, { dayList: L, max: 100, color: 'var(--accent)', tip: x => `${x}` }), 'fs-b')}
      ${note('Done counts 40, the top 3 25, on time 15 (when you answered) and the phone 20 (full marks under 2 hours, none at 6). A part with no data that day is left out.')}
      ${related([['rules', null, '📌', 'Rules for tomorrow'], ['ifs', null, '🔀', 'If-then plans'], ['plan', null, '🗒️', 'Plan vs actual']])}`;
  },
};

/* ---------- Sunday plan ---------- */
export const weekGoals = mon => S.weeks?.[mon]?.goals || [];
let wpD = null;
function wpView() {
  const W = wpD;
  return `<h3>Plan the week of ${fmtDay(W.mon)}</h3><p class="small muted" style="margin:-4px 0 10px">Three things that would make it a good week, and the days you'll train.</p>
    ${[0, 1, 2].map(i => `<label class="fld"><span>${i + 1}.</span><input data-in="wkp-g" data-i="${i}" value="${h(W.goals[i] || '')}" placeholder="${['e.g. 500 questions', 'e.g. No missed duty', 'e.g. Call home twice'][i]}" maxlength="60"></label>`).join('')}
    <div class="gh">Gym days</div><div class="chips" style="padding:0">${[0, 1, 2, 3, 4, 5, 6].map(i => `<button class="chip${W.gym.includes(i) ? ' on' : ''}" data-act="wkp-gym" data-i="${i}">${DOW[(i + 1) % 7]}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="wkp-save">Save the week</button>`;
}
export function openWeekPlan(mon) { const w = S.weeks?.[mon] || {}; wpD = { mon, goals: [...(w.goals || [])], gym: [...(w.gymDays || [])] }; openSheet(wpView); }
ACT['wkp-open'] = el => openWeekPlan(el.dataset.mon || addDays(mondayOf(today()), 7));
INPUT['wkp-g'] = el => { wpD.goals[+el.dataset.i] = el.value; };
ACT['wkp-gym'] = el => { const i = +el.dataset.i; wpD.gym = wpD.gym.includes(i) ? wpD.gym.filter(x => x !== i) : [...wpD.gym, i].sort(); refreshSheet(); };
ACT['wkp-save'] = () => {
  const W = wpD, goals = W.goals.map(x => (x || '').trim()).filter(Boolean).slice(0, 3);
  S.weeks = { ...(S.weeks || {}), [W.mon]: { ...(S.weeks?.[W.mon] || {}), t: Date.now(), goals, gymDays: W.gym } };
  closeSheet(); haptic(2); commit(); toast(`Week of ${fmtDay(W.mon)}: ${goals.length ? plural(goals.length, 'goal') : 'no goals'}, ${plural(W.gym.length, 'gym day')}`);
};
const gymToday = d => (S.weeks?.[mondayOf(d)]?.gymDays || []).includes((parseD(d).getDay() + 6) % 7);
function weekMoves(add, d, H, M) {
  const dow = parseD(d).getDay(), nx = addDays(mondayOf(d), 7);
  if (dow === 0 && H >= 17 && !S.weeks?.[nx]?.goals && !isSnz(`wkplan-${nx}`)) add({ k: `wkplan-${nx}`, pri: 48, icon: '🗓️', tag: 'Sunday · 3 minutes', title: 'Plan next week', why: 'Three goals and your gym days. Monday morning starts with a plan instead of a decision.', go: ['Plan it', () => openWeekPlan(nx)], alt: ['Later', () => { snooze(`wkplan-${nx}`, 3 * 36e5); commit(); }] });
  if (gymToday(d) && H >= 16 && H < 22 && !S.blocks.some(b => b.c === 'gym' && b.a >= dayStart(d)) && running()?.c !== 'gym' && !isSnz(`gymday-${d}`)) add({ k: `gymday-${d}`, pri: 45, icon: '🏋️', tag: 'Gym day', title: 'You planned the gym for today', why: 'Sunday you picked today. Shoes on is the hard part; the rest follows.', go: ['Start Gym', () => { startMoment('gym'); commit(); haptic(2); }], alt: ['Not today', () => { snooze(`gymday-${d}`, 12 * 36e5); commit(); }] });
}

/* ---------- NOW ---------- */
export function driveMoves(add, d, H, M) {
  const C = candOf(d);
  if (H >= 5 && H < 12 && C.length && !topOf(d).length && !isSnz(`top3-${d}`)) add({ k: `top3-${d}`, pri: 54, icon: '🥇', tag: '60 seconds', title: 'Pick today\'s top 3', why: 'If only three things happen today, which ones? Picking now is how the day gets steered instead of drifted.', go: ['Pick 3', () => openTop(d)], alt: ['Not today', () => { snooze(`top3-${d}`, 18 * 36e5); commit(); }] });
  const top = topOf(d).map(k => taskBy(d, k)).filter(t => t && !isDone(d, t.key));
  if (H >= 13 && H < 23 && top.length && !isSnz(`top3n-${d}`)) { const t = top[0], n = topOf(d).length - top.length;
    add({ k: `top3n-${d}`, pri: 51, icon: '🥇', tag: `Top 3 · ${n} of ${topOf(d).length} done`, title: t.name, why: 'Next of today\'s top 3. Start with 2 minutes; when the ring fills, carry on or stop.', go: ['Start · 2 min', () => openFocus(t.key, true)], alt: ['Later', () => { snooze(`top3n-${d}`, 2 * 36e5); commit(); }] }); }
  ifMoves(add, d, M); rescueMoves(add, d, M); weekMoves(add, d, H, M); ruleMoves(add, d, H);
}

/* ---------- weekly image ---------- */
// One picture of the week: study, duty, gym, the Floor, focus score and each habit against its cap.
// The private habit is never drawn; under Stealth habits show by their alias.
export function weekImage(mon = mondayOf(addDays(today(), -1))) {
  // A week that hasn't started yet: last week instead (never an empty picture).
  if (mon > today()) mon = mondayOf(addDays(today(), -1));
  const D = [...Array(7)].map((_, i) => addDays(mon, i)).filter(x => x <= today());
  const study = D.map(x => paint(x).totals.study || 0), fl = D.map(x => tracked(x) ? floorPct(x) : null).filter(x => x != null);
  const gym = D.filter(x => S.blocks.some(b => b.c === 'gym' && b.a >= dayStart(x) && b.a < dayStart(addDays(x, 1)))).length;
  const du = dutyLog(Math.max(14, Math.round((dayStart(today()) - dayStart(mon)) / 864e5) + 1)).rows.filter( /* far enough back for any week */r => r.d >= mon && r.d <= D[D.length - 1]), din = du.filter(r => r.a === 'in').length, dm = du.filter(r => r.a === 'missed').length;
  const fs = D.map(x => focusScore(x)?.score).filter(x => x != null);
  const TD = D.filter(x => tracked(x));
  const hab = !TD.length ? [] : active('habits').filter(hb => !hb.vault && !hb.quiet && hb.unit !== 'min' && +hb.cap > 0).slice(0, 4).map(hb => ({ n: hb.alias || showName(hb), icon: hb.icon || '•', v: Math.round(TD.reduce((a, x) => a + countOn(x, hb.id), 0)), cap: +hb.cap * TD.length }));
  const cv = document.createElement('canvas'), W = 1080, H = 1350; cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
  const T = (t, x, y, sz, c = '#e8edf2', w = 600) => { g.fillStyle = c; g.font = `${w} ${sz}px -apple-system, system-ui, sans-serif`; g.fillText(t, x, y); };
  T('The week', 80, 140, 72, '#e8edf2', 800); T(`${fmtDay(mon)} – ${fmtDay(D[D.length - 1])}`, 80, 200, 36, '#8a96a3', 500);
  const tiles = [[dur(study.reduce((a, x) => a + x, 0)), 'studied'], [`${din}${dm ? ` · ${dm} missed` : ''}`, 'duty days'], [`${gym}`, gym === 1 ? 'gym day' : 'gym days'], [fl.length ? `${Math.round(fl.reduce((a, x) => a + x, 0) / fl.length * 100)}%` : '–', 'the Floor'], [fs.length ? `${Math.round(fs.reduce((a, x) => a + x, 0) / fs.length)}` : '–', 'focus score']];
  tiles.forEach(([v, l], i) => { const x = 80 + (i % 2) * 470, y = 290 + Math.floor(i / 2) * 190; g.fillStyle = '#151b23'; g.beginPath(); g.roundRect(x, y, 440, 160, 28); g.fill(); T(v, x + 36, y + 88, 58, '#4fd1c5', 800); T(l, x + 36, y + 132, 30, '#8a96a3', 500); });
  let y = 900; T('Study by day', 80, y, 34, '#e8edf2', 700); const mx = Math.max(60, ...study);
  study.forEach((m, i) => { const bh = Math.round(m / mx * 160); g.fillStyle = '#4c9aff'; g.beginPath(); g.roundRect(80 + i * 130, y + 200 - bh, 96, Math.max(6, bh), 14); g.fill(); T(DOW[parseD(D[i]).getDay()], 96 + i * 130, y + 245, 26, '#8a96a3', 500); });
  y = 1210; if (hab.length) T(`Against your caps, ${TD.length} tracked ${TD.length === 1 ? 'day' : 'days'}`, 80, y - 50, 26, '#8a96a3', 500); hab.forEach((x, i) => { T(`${x.icon} ${x.n}: ${x.v} / ${x.cap}`, 80 + (i % 2) * 470, y + Math.floor(i / 2) * 50, 30, x.v <= x.cap ? '#34d399' : '#ff6b6b', 600); });
  return cv;
}
export async function shareWeek(mon) {
  const cv = weekImage(mon), blob = await new Promise(r => cv.toBlob(r, 'image/png')), name = `week-${mon || 'last'}.png`;
  if (!blob) return 'failed'; // the phone couldn't make the picture (low memory)
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My week' }); return 'shared'; } catch { return 'cancelled'; } }
  const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); return 'saved';
}
ACT['wk-img'] = el => { shareWeek(el.dataset.mon || undefined).then(r => { if (r === 'saved') toast('Saved the week as an image'); else if (r === 'failed') toast("Couldn't make the picture. Try again."); }); };

// ── Merged from views/playbooks.js (9.80) ──
// Life Playbooks: plans for Study, Food, Gym, Duty & Sleep and Life & Habits, with live maths on top
// and rules that know the day (duty, post-call, Sunday), the clock and your numbers. The maths and
// rule evaluation live in ../playbooks.js; this file is the screen, the editor and the taps.

const PILLARS = [
  ['study', '📚 Study', 'Daily schedule, focus rules, revision rules'],
  ['food', '🍗 Food', 'Breakfast, lunch, pre/post-gym shake, dinner'],
  ['gym', '🏋️ Gym', 'Training rules & progression plan'],
  ['duty', '🩺 Duty & Sleep', 'Duty-day & post-call recovery protocol'],
  ['life', '🧭 Life & Habits', 'Daily non-negotiables & wind-down rules'],
];
const EMPTY_HINTS = {
  study: 'Add your daily schedule, focus blocks, or revision rules.',
  food: 'Add your meal slots: Breakfast, Lunch, Shake, Dinner.',
  gym: 'Add your split rules, progression targets, or warm-up cues.',
  duty: 'Add your duty-day and post-call sleep/recovery protocol.',
  life: 'Add your daily non-negotiables, social caps, or wind-down rules.',
};

const statRow = (label, right, frac, cls = '') =>
  `<div><div class="pb-stat-h"><b>${label}</b><span class="num">${right}</span></div>${bar(Math.max(0, Math.min(1, frac || 0)), cls)}</div>`;
const pill = (t, cls = '') => `<span class="pb-badge num ${cls}">${t}</span>`;
const pbClock = ms => hm(Math.round((ms - new Date(ms).setHours(0, 0, 0, 0)) / 6e4) % 1440);
const eq = t => `<div class="pb-eq num">${t}</div>`;
const sgn = n => (n > 0 ? '+' : '') + n;

/* ---------- the cockpit ---------- */
function cockpit(p, d, now) {
  const m = pillarMath(p, d, now), T = targets();
  const edit = p === 'life' ? '' : `<button type="button" class="pb-edit-t" data-act="pb-tg" data-p="${p}">Edit targets</button>`;
  const head = `<div class="pb-ch"><span class="pb-mode">${MODE_LABEL[m.mode]}</span>${pill(`Bed ${pbClock(m.fb.bedMs)} · ${fmtMins(m.fb.freeMinsLeft)} free`, 'teal')}${edit}</div>`;
  if (p === 'study') {
    const diff = m.done - m.pace, link = pgUrl();
    return `${card(`${head}<div class="pb-stats">${statRow('PG27 week', `${dur(m.done)} / ${dur(m.goal)}`, m.goal ? m.done / m.goal : 0, diff >= 0 ? '' : 'warn')}
      ${statRow('Today', `${fmtMins(m.studyToday)} / ${fmtMins(m.requiredToday)}`, m.requiredToday ? m.studyToday / m.requiredToday : 1, m.fits ? '' : 'warn')}</div>
      ${eq(`${fmtMins(m.remWeek)} left ÷ ${m.daysLeft} day${m.daysLeft > 1 ? 's' : ''} = <b>${fmtMins(m.rate)}</b>/day`)}
      ${eq(`Today: ${fmtMins(m.todayRem)} to go · ${fmtMins(m.fb.freeMinsLeft)} free before bed`)}
      <div class="pb-meta">${pill(m.fits ? '✓ Fits' : `⚠ ${m.feas}`, m.fits ? 'teal' : 'warn')}${pill(diff >= 0 ? `Ahead ${dur(Math.round(diff))}` : `Behind ${dur(Math.round(-diff))}`, diff >= 0 ? 'teal' : '')}${pill('Bat weight ×3', 'gold')}</div>`, 'pb-live-study')}
    <div class="pb-btns"><button class="btn primary grow" data-act="pb-go" data-id="study">Open Study ${ICON.chev}</button>${link ? `<a class="btn" href="${h(link)}">PG27 ↗</a>` : ''}</div>`;
  }
  if (p === 'food') {
    const a = m.audit;
    const aud = a.n ? `<div class="pb-audit" data-key="pb-audit"><div class="pb-stat-h"><b>Plan audit · ${a.n} meal${a.n > 1 ? 's' : ''}</b><span class="num">${a.p}g P${m.kcalGoal ? ` · ${a.kcal} kcal` : ''}</span></div>
      ${bar(m.proteinGoal ? a.p / m.proteinGoal : 0, a.dP < -10 ? 'warn' : '')}
      <div class="pb-meta">${pill(`Protein ${sgn(a.dP)}g vs goal`, Math.abs(a.dP) <= 10 ? 'teal' : 'warn')}${a.dK != null ? pill(`Calories ${sgn(a.dK)} vs goal`, Math.abs(a.dK) <= 150 ? 'teal' : 'warn') : ''}${pill(`${a.cb}g C · ${a.ft}g F`)}</div></div>` : '';
    return `${card(`${head}<div class="pb-stats">
        ${statRow('Protein today', `${m.pr} / ${m.proteinGoal} g`, m.proteinGoal ? m.pr / m.proteinGoal : 0)}
        ${m.kcalGoal ? statRow('Calories', `${m.kc} / ${m.kcalGoal} kcal`, m.kc / m.kcalGoal, m.kc > m.kcalGoal ? 'warn' : '') : statRow('Calories', `${m.kc} kcal`, 0)}
        ${statRow('Water', `${(m.wt / 1000).toFixed(1)} / ${(m.waterGoal / 1000).toFixed(1)} L`, m.waterGoal ? m.wt / m.waterGoal : 0)}</div>
      ${eq(`${m.remP}g left ÷ ${m.remMeals} meal${m.remMeals > 1 ? 's' : ''} = <b>${m.perMealP}g</b>${m.kcalGoal ? ` · ${m.perMealK} kcal` : ''} each`)}
      ${eq(`Water: ${m.remW} mL ÷ ${Math.max(1, Math.round(m.fb.hoursToBed))}h = <b>${m.waterPerHour} mL/h</b>`)}${aud}`, 'pb-live-food')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="fuel">Log Fuel ${ICON.chev}</button>`;
  }
  if (p === 'gym') {
    const c = m.cue;
    return `${card(`${head}<div class="pb-stats">${statRow('Sessions (7 days)', `${m.s7} / ${m.goal}`, m.goal ? m.s7 / m.goal : 0)}</div>
      ${eq(`${m.left} session${m.left === 1 ? '' : 's'} left · ${fmtMins(m.gymMins)} session ${m.fits ? 'fits' : `won't fit (biggest gap ${fmtMins(m.fb.largestGapMins)})`}`)}
      <div class="pb-mus" data-key="pb-mus">${m.sets.map(x => `<div class="pb-mu${x.under ? ' under' : ''}"><b class="num">${x.n}<small>/${m.per}</small></b><span>${h(x.m)}</span></div>`).join('')}</div>
      <div class="pb-meta">${m.planName ? pill(`Next: ${h(m.planName)}`, 'teal') : ''}${c ? pill(`${h(c.name)} ${c.kg != null ? `${c.kg} kg × ${c.reps}` : `${c.reps} reps`}${c.up ? ' ▲' : ''}`, c.up ? 'gold' : '') : ''}${pill(m.fits ? '✓ Fits before bed' : '⚠ No gap', m.fits ? 'teal' : 'warn')}${pill('Bat weight ×2', 'gold')}</div>`, 'pb-live-gym')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="gym">Open Gym ${ICON.chev}</button>`;
  }
  if (p === 'duty') {
    const live = (ms, f) => (ms ? pbClock(ms) : '—');
    return `${card(`${head}<div class="pb-stats">${statRow('Last night', m.last != null ? `${m.last.toFixed(1)} / ${m.goal} h` : `Waiting · goal ${m.goal} h`, m.last ? m.last / m.goal : 0, m.last && m.last < m.goal - 1 ? 'warn' : '')}</div>
      <div class="pb-grid3">
        <div class="pb-cell"><b class="num${m.debt > 3 ? ' warn' : ''}">${m.debt}h</b><span>7-night debt</span></div>
        <div class="pb-cell"><b class="num${m.projected != null && m.projected < m.goal - 0.5 ? ' warn' : ''}">${m.projected != null ? `${m.projected}h` : '—'}</b><span>tonight</span></div>
        <div class="pb-cell"><b class="num">${live(m.bedMs)}</b><span>lights out</span></div></div>
      ${eq(`${live(m.bedMs)} → ${live(m.wakeMs)} = ${m.projected != null ? `<b>${m.projected}h</b> in bed` : 'set a wake time'}`)}
      <div class="pb-meta">${pill(`☕ ${m.caff}`, m.caffOpen ? 'teal' : 'warn')}${pill(m.windMins > 0 ? `Wind-down in ${fmtMins(m.windMins)}` : `Wind-down since ${pbClock(m.windMs)}`, m.windMins > 0 ? '' : 'gold')}${m.vitals?.hrv ? pill(`HRV ${Math.round(m.vitals.hrv)}`) : ''}${m.vitals?.rhr ? pill(`RHR ${Math.round(m.vitals.rhr)}`) : ''}</div>`, 'pb-live-duty')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="ideal">Sleep & Ideal Day ${ICON.chev}</button>`;
  }
  const ns = String(S.settings.northStar ?? DEFAULT_NORTH_STAR).trim(), t = m.tight, r = m.risk;
  const riskTxt = r ? (r.mins === 0 ? 'Inside your risk window now' : `Risk window in ${fmtMins(r.mins)}`) : '';
  return `${card(`${head}<div class="pb-stats">${statRow('The Floor today', `${m.floorDone} / ${m.floorN}`, m.floorN ? m.floorDone / m.floorN : 0)}${statRow('Bat score', `${m.bat}%`, m.bat / 100)}</div>
    <div class="pb-meta">${pill(`${m.floorLeft} Floor item${m.floorLeft === 1 ? '' : 's'} left`, m.floorLeft ? '' : 'teal')}${t ? pill(`${h(showName(t.hb))} ${t.used}/${t.cap} · ${Math.max(0, t.left)} left`, t.left <= 0 ? 'warn' : '') : ''}${riskTxt ? pill(`⏳ ${riskTxt}`, r.mins === 0 ? 'warn' : 'gold') : ''}</div>
    ${ns ? `<p class="hint" style="margin:10px 0 0">“${h(ns)}”</p>` : ''}`, 'pb-live-life')}
  <button class="btn primary block" style="margin:0 0 14px" data-act="pb-floor">Customize Floor ${ICON.chev}</button>`;
}

/* ---------- the rules ---------- */
const anchorText = r => {
  const o = +r.off || 0, off = o ? ` ${o > 0 ? '+' : '−'}${Math.abs(o)}m` : '';
  return { fixed: 'Fixed', wake: `Wake${off}`, bed: `Bedtime${off}`, duty_start: `Duty start${off}`, duty_end: `Duty end${off}`, free: 'Next free slot' }[r.anchor] || '';
};
function pbRuleRow(p, x, now) {
  const { rule: r, ev } = x, st = ev.status, hasM = !!(r.metric && r.metric !== 'none' && ev.progress != null);
  const when = [ev.resolvedMs != null ? pbClock(ev.resolvedMs) : '', anchorText(r), r.dur ? fmtMins(r.dur) : ''].filter(Boolean).join(' · ');
  const lead = hasM
    ? `<span class="pb-ring${ev.checked ? ' on' : ''}" style="--p:${Math.round(ev.progress * 100)}%" aria-label="${Math.round(ev.progress * 100)}%"></span>`
    : `<button type="button" class="pb-ck${ev.checked ? ' on' : ''}" data-act="pb-chk" data-p="${p}" data-id="${h(r.id)}" aria-label="${ev.checked ? 'Not done' : 'Done'}">${ev.checked ? '✓' : ''}</button>`;
  const acts = [];
  if (st !== 'done' && !(r.anchor === 'free' && ev.resolvedMs == null)) acts.push(`<button type="button" class="pb-pill" data-act="pb-flow" data-p="${p}" data-id="${h(r.id)}">+ Flow</button>`);
  if (p === 'food' && r.macros && !ev.checked) acts.push(`<button type="button" class="pb-pill on" data-act="pb-log" data-p="${p}" data-id="${h(r.id)}">Log</button>`);
  return `<div class="pb-r s-${st}" data-key="pb-r-${h(r.id)}">${lead}
    <button type="button" class="pb-main" data-act="pb-edit" data-p="${p}" data-id="${h(r.id)}"><span class="t">${h(r.t)}</span>
      ${when ? `<span class="pb-when num">${h(when)}</span>` : ''}${ev.badge ? `<span class="pb-bd ${st}">${h(ev.badge)}</span>` : ''}${r.sub ? `<span class="s">${h(r.sub)}</span>` : ''}</button>
    ${acts.length ? `<div class="pb-acts">${acts.join('')}</div>` : ''}</div>`;
}
function pbRulesCard(p, d, now) {
  const P = planFor(p, d, now), hint = EMPTY_HINTS[p] || 'Add a rule or step.';
  const addBtn = `<button class="link" data-act="pb-add" data-p="${p}">+ Add rule / step</button>`;
  let body;
  if (!P.total) body = `<p class="pb-empty">${h(hint)}</p><div class="pb-starter"><button type="button" class="btn sm" data-act="pb-starter" data-p="${p}">Load starter blueprint</button></div>`;
  else body = (P.active.length ? P.active.map(x => pbRuleRow(p, x, now)).join('') : '<p class="pb-empty">Nothing in this plan applies today.</p>')
    + (P.inactive.length ? `<details class="pb-inact"><summary>Inactive today · ${P.inactive.length} rule${P.inactive.length > 1 ? 's' : ''}</summary>${P.inactive.map(x => `<button type="button" class="row" data-act="pb-edit" data-p="${p}" data-id="${h(x.rule.id)}"><span class="grow"><div class="t">${h(x.rule.t)}</div><div class="s">${h([x.rule.mode && x.rule.mode !== 'all' ? MODES.find(m => m[0] === x.rule.mode)?.[1] : '', x.rule.cond && x.rule.cond !== 'always' ? CONDS.find(c => c[0] === x.rule.cond)?.[1] : ''].filter(Boolean).join(' · ') || 'Not today')}</div></span><span class="faint">${ICON.chev}</span></button>`).join('')}</details>` : '');
  return `${sec('Your Plan', 'pb-plan', addBtn)}<div class="card flush pb-rules" data-key="pb-rules-${p}">${body}</div>`;
}

/* ---------- the rule editor ---------- */
let E = null; // { p, id, mode, op }
const val = id => document.getElementById(id)?.value ?? '';
const num = id => { const v = parseFloat(val(id)); return Number.isFinite(v) ? v : null; };
const chips = (act, cur, list) => `<div class="chips flat">${list.map(([k, l]) => `<button type="button" class="chip${cur === k ? ' on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
const macVal = (r, k) => r?.macros?.[k] ?? '';
function macroTotal() { const g = id => parseFloat(val(id)) || 0; return `${g('pb-mp')}g P · ${g('pb-mk')} kcal · ${g('pb-mc')}g C · ${g('pb-mf')}g F · ${g('pb-mw')} mL`; }
function editSheet() {
  if (!E) return '';
  const L = plansOf(E.p), i = E.id ? L.findIndex(x => x.id === E.id) : -1, it = i >= 0 ? L[i] : null;
  const label = (PILLARS.find(x => x[0] === E.p) || [])[1] || 'Playbook';
  const mets = [['none', 'No live tracking'], ...PILLAR_METRICS[E.p].map(k => [k, METRICS[k][0]]), ...(E.p === 'life' ? active('habits').filter(hb => !hb.vault).map(hb => [`habit:${hb.id}`, `${showName(hb)} today`]) : [])];
  const curMetric = it?.metric || 'none', anchor = it?.anchor || 'any';
  const sect = (t, inner, open = false) => `<details class="pb-sx"${open ? ' open' : ''}><summary>${t}</summary>${inner}</details>`;
  return `<div class="shead"><h3>${it ? 'Edit' : 'Add'} · ${label}</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    ${sect('Core', `<label class="flbl">Title</label><input class="in" id="pb-t" maxlength="100" value="${h(it?.t || '')}" placeholder="e.g. Morning Anki before ward">
      <label class="flbl" style="margin-top:10px">Details (optional)</label><textarea class="in" id="pb-sub" rows="3" maxlength="400" placeholder="Short, clear cues you want to follow…">${h(it?.sub || '')}</textarea>`, true)}
    ${sect('When & context', `<label class="flbl">Day type</label>${chips('pb-mode', E.mode, MODES)}
      <label class="flbl" style="margin-top:10px">Only when</label><select class="in" id="pb-cond">${CONDS.map(([k, l]) => `<option value="${k}"${(it?.cond || 'always') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}
    ${sect('Time & flow', `<label class="flbl">Anchor</label><select class="in" id="pb-anchor">${ANCHORS.map(([k, l]) => `<option value="${k}"${anchor === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="pb-g3"><label class="field"><span>Time (fixed)</span><input class="in" type="time" id="pb-at" value="${h(it?.at || '')}"></label>
      <label class="field"><span>Offset (min)</span><input class="in" type="number" inputmode="numeric" step="5" id="pb-off" value="${it?.off ?? ''}" placeholder="−60 / +30"></label>
      <label class="field"><span>Duration (min)</span><input class="in" type="number" inputmode="numeric" min="0" id="pb-dur" value="${it?.dur ?? ''}"></label></div>`, !!(it && (it.anchor || it.dur)))}
    ${sect('Math & live tracking', `<label class="flbl">Track</label><select class="in" id="pb-metric">${mets.map(([k, l]) => `<option value="${h(k)}"${curMetric === k ? ' selected' : ''}>${h(l)}</option>`).join('')}</select>
      <div class="pb-g3"><label class="field"><span>Target</span><input class="in" type="number" inputmode="decimal" id="pb-target" value="${it?.target ?? ''}"></label>
      <div class="field"><span>Goal is</span>${chips('pb-op', E.op, [['>=', '≥ at least'], ['<=', '≤ at most']])}</div></div>
      ${E.p === 'food' ? `<label class="flbl" style="margin-top:10px">Meal blueprint</label><div class="pb-g3 pb-g5">
        ${[['pb-mp', 'Protein g', 'p'], ['pb-mk', 'Kcal', 'kcal'], ['pb-mc', 'Carbs g', 'cb'], ['pb-mf', 'Fat g', 'ft'], ['pb-mw', 'Water mL', 'water']].map(([id, l, k]) => `<label class="field"><span>${l}</span><input class="in" type="number" inputmode="decimal" id="${id}" data-in="pb-mac" value="${macVal(it, k)}"></label>`).join('')}</div>
        <p class="hint num" id="pb-mtot" style="margin:6px 0 0">${it?.macros ? `${it.macros.p || 0}g P · ${it.macros.kcal || 0} kcal · ${it.macros.cb || 0}g C · ${it.macros.ft || 0}g F · ${it.macros.water || 0} mL` : 'Totals show here'}</p>` : ''}`, !!(it && (it.metric || it.macros)) || E.p === 'food')}
    ${sect('Order & actions', `<div class="pb-g3"><button type="button" class="btn sm" data-act="pb-mv" data-d="-1"${i <= 0 ? ' disabled' : ''}>↑ Up</button><button type="button" class="btn sm" data-act="pb-mv" data-d="1"${i < 0 || i >= L.length - 1 ? ' disabled' : ''}>↓ Down</button><button type="button" class="btn sm" data-act="pb-dup"${it ? '' : ' disabled'}>Duplicate</button></div>`)}
    <button class="btn primary block" style="margin-top:14px" data-act="pb-save">${it ? 'Save' : 'Add to playbook'}</button>
    ${it ? `<button class="btn block tm-del" style="margin-top:8px" data-act="pb-del">Delete</button>` : ''}`;
}
// What's typed in the sheet, as a rule. Only what differs from the default is written, so old { id, t, sub } rules stay as they were.
function readRule(base = {}) {
  const t = val('pb-t').trim(); if (!t) return null;
  const r = { ...base, id: base.id || uid(), t }, sub = val('pb-sub').trim();
  const set = (k, v, def) => { if (v == null || v === '' || v === def) delete r[k]; else r[k] = v; };
  if (sub) r.sub = sub; else delete r.sub;
  set('mode', E.mode, 'all'); set('cond', val('pb-cond'), 'always'); set('anchor', val('pb-anchor'), 'any');
  set('at', r.anchor === 'fixed' ? val('pb-at') : '', ''); set('off', r.anchor && !['fixed', 'free'].includes(r.anchor) ? num('pb-off') : null, 0);
  const dr = num('pb-dur'); set('dur', dr > 0 ? Math.round(dr) : null);
  const mt = val('pb-metric'), tg = num('pb-target');
  if (mt && mt !== 'none' && tg > 0) { r.metric = mt; r.target = tg; set('op', E.op, '>='); } else { delete r.metric; delete r.target; delete r.op; }
  if (E.p === 'food') {
    const g = id => num(id) || 0, m = { p: g('pb-mp'), kcal: g('pb-mk'), cb: g('pb-mc'), ft: g('pb-mf'), water: g('pb-mw') };
    if (Object.values(m).some(v => v > 0)) r.macros = m; else delete r.macros;
  }
  return r;
}
const open = (p, id) => { const it = id ? plansOf(p).find(x => x.id === id) : null; E = { p, id, mode: it?.mode || 'all', op: it?.op || '>=' }; haptic(); openSheet(editSheet, { onClose: () => { E = null; } }); };
const saved = () => { touch('settings'); commit(); app.render(); };
const list = p => (S.settings.plans ||= {})[p] = plansOf(p).slice();
ACT['pb-mode'] = el => { if (!E) return; E.mode = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); haptic(); };
ACT['pb-op'] = el => { if (!E) return; E.op = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); haptic(); };
INPUT['pb-mac'] = () => { const e = document.getElementById('pb-mtot'); if (e) e.textContent = macroTotal(); };
ACT['pb-tab'] = el => { S.ui.pbTab = el.dataset.v; haptic(); app.render(); };
ACT['pb-go'] = el => { haptic(); push(el.dataset.id); };
ACT['pb-floor'] = () => { haptic(); import('./editor.js').then(m => m.openEditor('floor')); };
ACT['pb-add'] = el => open(el.dataset.p, null);
ACT['pb-edit'] = el => open(el.dataset.p, el.dataset.id);
ACT['pb-save'] = () => {
  if (!E) return;
  const L = list(E.p), i = E.id ? L.findIndex(x => x.id === E.id) : -1, r = readRule(i >= 0 ? L[i] : {});
  if (!r) { toast('Add a short title first'); return; }
  if (i >= 0) L[i] = r; else L.push(r);
  haptic(); closeSheet(); saved();
};
ACT['pb-del'] = () => {
  if (!E || !E.id) return;
  const p = E.p, id = E.id, L = list(p), i = L.findIndex(x => x.id === id);
  if (i < 0) return;
  const [gone] = L.splice(i, 1);
  haptic(); closeSheet(); saved();
  toast(`Removed · ${gone.t}`, () => { list(p).splice(i, 0, gone); saved(); });
};
// Move and duplicate act on the saved rule (typed changes are saved first).
function keepEdits() { if (!E?.id) return null; const L = list(E.p), i = L.findIndex(x => x.id === E.id); if (i < 0) return null; const r = readRule(L[i]); if (r) L[i] = r; return { L, i }; }
ACT['pb-mv'] = el => {
  const k = keepEdits(); if (!k) return; const j = k.i + +el.dataset.d; if (j < 0 || j >= k.L.length) return;
  [k.L[k.i], k.L[j]] = [k.L[j], k.L[k.i]]; touch('settings'); haptic(); commit(); refreshSheet(); app.render();
};
ACT['pb-dup'] = () => {
  const k = keepEdits(); if (!k) return; const c = { ...k.L[k.i], id: uid(), t: `${k.L[k.i].t} (copy)` };
  k.L.splice(k.i + 1, 0, c); E.id = c.id; touch('settings'); haptic(); commit(); refreshSheet(); app.render(); toast('Duplicated');
};
ACT['pb-starter'] = el => {
  const p = el.dataset.p, L = list(p); if (L.length) return;
  for (const x of STARTERS[p] || []) L.push({ id: uid(), ...x });
  haptic(); saved(); toast('Starter blueprint loaded. Tap any rule to change it.', () => { S.settings.plans[p] = []; saved(); });
};
ACT['pb-chk'] = el => {
  const d = today(), k = `pb:${el.dataset.id}`, r = day(d);
  if (r.c[k]) delete r.c[k]; else r.c[k] = 1;
  stampDay(d); haptic(); commit(); app.render();
};
const hmOf = ms => { const m = Math.round((ms - new Date(ms).setHours(0, 0, 0, 0)) / 6e4); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
ACT['pb-flow'] = el => {
  const d = today(), r = plansOf(el.dataset.p).find(x => x.id === el.dataset.id); if (!r) return;
  const x = planFor(el.dataset.p, d).active.find(y => y.rule.id === r.id), ms = x?.ev.resolvedMs ?? x?.ev.fb.freeWindows[0]?.ms ?? null;
  const t = addTask(d, r.t, r.dur || 30, null, { ...(ms != null ? { at: hmOf(Math.max(ms, Date.now())) } : {}), ...(r.sub ? { note: r.sub } : {}) });
  haptic(); commit(); app.render();
  toast(`Added to Flow${t.at ? ` · ${hm(+t.at.slice(0, 2) * 60 + +t.at.slice(3))}` : ''}`, () => { const R = day(d); R.tasks = (R.tasks || []).filter(y => y.id !== t.id); stampDay(d); commit(); app.render(); });
};
ACT['pb-log'] = el => {
  const d = today(), r = plansOf(el.dataset.p).find(x => x.id === el.dataset.id); if (!r?.macros) return;
  const m = r.macros, ids = [], n = Date.now();
  const e = addEvent('meal', 1, { f: 'pb', name: r.t, p: +m.p || 0, kcal: +m.kcal || 0, cb: +m.cb || 0, ft: +m.ft || 0, meal: (+m.p || 0) >= 20, at: n });
  if (e) ids.push(e.id);
  if (+m.water > 0) { const w = addEvent('water', Math.round(+m.water), { at: n + 1 }); if (w) ids.push(w.id); }
  const R = day(d); R.c[`pb:${r.id}`] = 1; stampDay(d); haptic(2); commit(); app.render();
  toast(`Logged · ${r.t}`, () => { ids.forEach(removeEvent); const Q = day(d); delete Q.c[`pb:${r.id}`]; stampDay(d); commit(); app.render(); });
};

/* ---------- targets ---------- */
const TG = {
  study: [['studyWeek', 'Weekly study goal (hours; PG27\'s weekly minimum replaces it once synced)', 0.5, '']],
  food: [['proteinGoal', 'Protein goal (g)', 5, 140], ['kcalGoal', 'Calorie goal (kcal)', 50, ''], ['waterGoal', 'Water goal (mL)', 250, 3000]],
  gym: [['gymGoal', 'Sessions per week', 1, 4], ['muscleSetGoal', 'Sets per muscle per week', 1, 10], ['gymMins', 'Typical session (min)', 5, 60]],
  duty: [['sleepGoal', 'Sleep goal (hours)', 0.25, 7.5], ['caffHours', 'Caffeine cutoff (hours before bed)', 1, 8], ['windDownMins', 'Wind-down (min before bed)', 5, 45]],
};
let TP = null;
function tgSheet() {
  if (!TP) return '';
  const T = targets();
  return `<div class="shead"><h3>Targets · ${(PILLARS.find(x => x[0] === TP) || [])[1] || ''}</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    ${(TG[TP] || []).map(([k, l, st, def]) => `<label class="field"><span>${l}</span><input class="in" type="number" inputmode="decimal" step="${st}" min="0" id="pbt-${k}" value="${h(String(k === 'kcalGoal' ? (+S.settings.kcalGoal || T.kcalGoal || '') : k === 'studyWeek' ? (+S.settings.studyWeek || '') : T[k] ?? def))}"${k === 'studyWeek' ? ` placeholder="${T.studyWeek}"` : ''}></label>`).join('')}
    <button class="btn primary block" style="margin-top:14px" data-act="pb-tg-save">Save targets</button>`;
}
ACT['pb-tg'] = el => { TP = el.dataset.p; haptic(); openSheet(tgSheet, { onClose: () => { TP = null; } }); };
ACT['pb-tg-save'] = () => {
  if (!TP) return;
  for (const [k] of TG[TP] || []) { const v = parseFloat(document.getElementById(`pbt-${k}`)?.value); if (Number.isFinite(v) && v > 0) S.settings[k] = v; }
  haptic(); closeSheet(); saved(); toast('Targets saved');
};

SECTIONS.playbooks = {
  title: () => 'Life Playbooks',
  render() {
    const d = today(), now = Date.now(), p = PILLARS.some(x => x[0] === S.ui.pbTab) ? S.ui.pbTab : 'study';
    const tabs = `<div class="chips scroll pb-tabs" data-key="pb-tabs">${PILLARS.map(([k, lbl]) => `<button type="button" class="chip${p === k ? ' on' : ''}" data-act="pb-tab" data-v="${k}">${lbl}</button>`).join('')}</div>`;
    return `${tabs}${cockpit(p, d, now)}${pbRulesCard(p, d, now)}`;
  },
};
