// Rules for tomorrow (9.21): something decided the night before ("from tomorrow, no J's with
// people, only darts") is written down, shown first thing the next day, checked against what
// you actually log, and counted. The private habit can never be picked or named here.
import { S, h, today, addDays, fmtDay, parseD, plural, dur, clock, uid, touch, day, peekDay, stampDay, dayStart, running, active, showName, habit, moment, eventsOn, withOf, shareTxt, tracked, lateNight } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet, sheetOpen, sheetBack } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { card, note, group, row, go, pct } from './kit.js';
import { hideBar } from './tag.js';
import { ladRules } from './ladder.js';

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
ACT['rl-del'] = el => { const r = rules().find(x => x.id === el.dataset.id); if (!r || !confirm('Delete this rule and its record?')) return; S.lists.rules = rules().filter(x => x.id !== r.id); touch('lists'); const back = viaBack; R = null; if (back) sheetBack(); else closeSheet(); commit(); toast(`Deleted: ${r.text}`); };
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
SCREENS.rules = {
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
