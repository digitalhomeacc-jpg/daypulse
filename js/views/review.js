// The Sunday review: five minutes, Monday to Sunday. Facts first (this week vs last, per tracked
// day, from your own logs), then what worked, then ONE change for next week. Next Sunday shows
// whether you kept it, counted from your logs where it can be.
import { S, P, save, savePriv, h, today, addDays, fmtDay, dur, rupee, hm, active, habit, showName, countOn, spentOn, eventsOn, floorPct, tracked, parseD, DOW, plural } from '../core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast } from '../ui.js';
import { ACT, INPUT, commit } from '../act.js';
import { paint } from '../ledger.js';
import { sleepHours } from '../pg27.js';
import { mondayOf, focusFor, measureFocus, shutdownMin, shutdownEv, onTime, suggestExp, startExp, studyLink, studyLine, studySource } from '../coach.js';

const range7 = mon => [...Array(7)].map((_, i) => addDays(mon, i));
const f1 = x => (Math.round(x * 10) / 10).toString();
// The week a review is open for: this week from Sunday 5 pm, last week all of Monday.
export function reviewWeek(now = new Date()) {
  const t = today(), wd = now.getDay();
  return wd === 0 && now.getHours() >= 17 ? mondayOf(t) : wd === 1 ? addDays(mondayOf(t), -7) : null;
}

function stats(mon) {
  const t = today(), D = range7(mon).filter(d => d <= t && tracked(d)), done = D.filter(d => d < t);
  const st = studySource() ? Object.fromEntries(D.map(d => [d, paint(d).totals.study || 0])) : null;
  const habits = active('habits').map(hb => ({ hb, total: D.reduce((a, d) => a + countOn(d, hb.id), 0), within: done.filter(d => countOn(d, hb.id) <= (+hb.cap || 0)).length }));
  const sl = D.map(d => sleepHours(d)?.h).filter(x => x != null);
  const urges = D.flatMap(d => eventsOn(d, 'urge_resisted'));
  const T = shutdownMin(), nights = T == null ? [] : D.filter(d => d < t || shutdownEv(d));
  const slipsOn = d => active('habits').filter(hb => hb.unit !== 'min').reduce((a, hb) => a + countOn(d, hb.id), 0);
  const bestStudy = st && D.length ? D.reduce((a, d) => (st[d] > st[a] ? d : a), D[0]) : null;
  const fewest = done.length ? done.reduce((a, d) => (slipsOn(d) < slipsOn(a) ? d : a), done[0]) : null;
  return {
    D, n: D.length, done: done.length, st, study: st ? D.reduce((a, d) => a + st[d], 0) : null, habits,
    money: D.reduce((a, d) => a + active('habits').reduce((x, hb) => x + spentOn(d, hb.id), 0), 0),
    sleep: sl.length ? sl.reduce((a, b) => a + b, 0) / sl.length : null, sleepN: sl.length,
    urges: urges.length, gum: urges.filter(e => e.sw === 'nrt').length,
    sd: { nights: nights.length, ok: nights.filter(d => onTime(shutdownEv(d))).length },
    full: done.filter(d => floorPct(d) >= 0.999).length,
    bestStudy: bestStudy && st[bestStudy] > 0 ? { d: bestStudy, m: st[bestStudy] } : null,
    fewest: fewest ? { d: fewest, n: slipsOn(fewest) } : null,
  };
}

// One line of "this week vs last". lower = a smaller number is the better one.
// Equal at the precision shown counts as equal (no colour).
function line(icon, label, a, b, fmt, lower, fa = fmt, fb = fmt) {
  const better = a == null || b == null || fmt(a) === fmt(b) ? '' : (a < b) === lower ? 'good-t' : 'bad-t';
  return `<span class="muted">${icon} ${h(label)}</span><span class="num"><b class="${better}">${a == null ? '—' : fa(a)}</b> <span class="faint">· ${b == null ? '—' : fb(b)}</span></span>`;
}

// The one change for next week: picked from what your data shows, or your own words.
function options(st) {
  const out = [], T = shutdownMin();
  const sx = suggestExp();
  if (sx && !S.exp) out.push({ kind: 'exp', hb: sx.hb.id, tr: sx.t.id, text: `7-day experiment: when it's "${sx.t.name.toLowerCase()}", ${sx.t.plan.charAt(0).toLowerCase()}${sx.t.plan.slice(1).replace(/[.\s]+$/, '')}` });
  if (T != null && st.sd.nights >= 3 && st.sd.ok < 5) out.push({ kind: 'shutdown', target: 5, text: `Shutdown by ${hm(T)} on 5 of 7 nights` });
  const cost = studyLink().rows.filter(r => r.ok && r.diff <= -20).sort((a, b) => a.diff - b.diff)[0];
  if (cost) out.push(cost.mode === 'any'
    ? { kind: 'none', hb: cost.hb.id, target: 5, text: `No ${showName(cost.hb)} on 5 of 7 days (it costs you ${dur(-cost.diff)} of next-day study)` }
    : { kind: 'cap', hb: cost.hb.id, target: 5, text: `${showName(cost.hb)} within cap on 5 of 7 days (over cap costs you ${dur(-cost.diff)} of study)` });
  const worst = st.habits.filter(x => st.done && x.within < st.done && !out.some(o => o.hb === x.hb.id)).sort((a, b) => a.within - b.within)[0];
  if (worst) out.push({ kind: 'cap', hb: worst.hb.id, target: 5, text: `${showName(worst.hb)} within cap on 5 of 7 days` });
  if (st.done && st.full < 5) out.push({ kind: 'floor', target: 5, text: 'Win The Floor on 5 of 7 days' });
  if (st.study != null) out.push({ kind: 'study', text: 'One 25-minute study block before 11 am, every day' });
  return out.slice(0, 4);
}

let R = null; // { mon, pick, own }
export function openReview(mon = reviewWeek() || mondayOf(today())) {
  const saved = S.weeks?.[mon];
  R = { mon, pick: null, own: saved?.focus?.kind === 'own' ? saved.focus.text : '', kept: saved?.kept ?? null };
  openSheet(view, { onClose: () => { R = null; } });
}
function view() {
  if (!R) return '';
  const { mon } = R, prev = addDays(mon, -7), a = stats(mon), b = stats(prev), open = reviewWeek() === mon, saved = S.weeks?.[mon];
  const per = (x, n) => (n ? x / n : null);
  const last = focusFor(mon), meas = measureFocus(last, mon), notes = (S.settings.privLocal ? P.weeks?.[mon] : saved?.notes) || {};
  const opts = options(a);
  const rows = [
    a.study != null ? line('📚', 'Study / day', per(a.study, a.n), per(b.study, b.n), dur, false) : '',
    ...a.habits.map((x, i) => line(x.hb.icon, `${showName(x.hb)} / day`, per(x.total, a.n), per(b.habits[i]?.total ?? 0, b.n), x.hb.unit === 'min' ? dur : f1, true)),
    line('₹', 'Spent', a.n ? a.money : null, b.n ? b.money : null, rupee, true),
    a.sleepN ? line('😴', 'Sleep', a.sleep, b.sleep, x => `${f1(x)} h`, false) : '',
    shutdownMin() != null ? line('🌙', 'Shutdown on time', a.sd.nights ? a.sd.ok / a.sd.nights : null, b.sd.nights ? b.sd.ok / b.sd.nights : null, x => x.toFixed(2), false, () => `${a.sd.ok}/${a.sd.nights}`, () => `${b.sd.ok}/${b.sd.nights}`) : '',
    line('🧹', 'Floor 100% days', a.done ? a.full / a.done : null, b.done ? b.full / b.done : null, x => x.toFixed(2), false, () => `${a.full}/${a.done}`, () => `${b.full}/${b.done}`),
    line('🛡️', 'Urges beaten', a.n ? a.urges : null, b.n ? b.urges : null, x => `${x}`, false),
  ].filter(Boolean).join('');
  const best = [a.bestStudy ? `Most study: <b>${DOW[parseD(a.bestStudy.d).getDay()]}</b> (${dur(a.bestStudy.m)})` : '', a.fewest ? `fewest slips: <b>${DOW[parseD(a.fewest.d).getDay()]}</b> (${a.fewest.n})` : ''].filter(Boolean).join(' · ');
  const sl = studyLink().rows.filter(r => r.ok && Math.abs(r.diff) >= 20);
  return `<h3>Week review</h3><p class="lead">${fmtDay(mon)} – ${fmtDay(addDays(mon, 6))}. ${open ? 'Five minutes: the facts, one thing that worked, one change.' : 'The week so far. The full review opens Sunday at 5 pm.'}</p>
    ${last ? `<div class="card glow"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">THIS WEEK'S CHANGE</div><div style="font-weight:600;margin-top:4px">${h(last.text)}</div>
      ${meas ? `<p class="hint" style="margin-bottom:0">${meas.got} of ${meas.of} finished ${meas.of === 1 ? 'day' : 'days'} so far, target ${meas.need}. ${meas.ok ? '<b class="good-t">Kept.</b>' : open ? '<b>Not this time.</b> Smaller target next week?' : ''}</p>`
        : open ? `<div class="chips" style="padding:10px 0 0">${[['yes', 'Did it'], ['partly', 'Partly'], ['no', 'Didn\'t']].map(([v, l]) => `<button class="chip${R.kept === v ? ' on' : ''}" data-act="rv-kept" data-v="${v}">${l}</button>`).join('')}</div>` : ''}</div>` : ''}
    <div class="card"><h2>The numbers <span class="end small muted">this week · last</span></h2>
      ${a.n ? `<div class="kv small">${rows}</div>` : '<p class="hint" style="margin:0">No tracked days this week yet.</p>'}
      <p class="hint">${plural(a.n, 'tracked day')} this week, ${b.n} last week. Per-day numbers divide by tracked days only.${best ? ` ${best}.` : ''}${a.gum ? ` ${plural(a.gum, 'urge')} beaten with gum.` : ''}</p></div>
    ${sl.length ? `<div class="card"><h2>Habits vs study</h2>${sl.map(r => `<p class="small" style="margin:0 0 6px">${h(r.hb.icon)} ${h(studyLine(r))}</p>`).join('')}</div>` : ''}
    ${open ? `<label class="field"><span>What worked this week?</span><textarea class="in" rows="2" data-in="rv" data-f="worked" placeholder="Gym on duty days. Brushing after dinner.">${h(notes.worked || '')}</textarea></label>
    <label class="field"><span>What got in the way?</span><textarea class="in" rows="2" data-in="rv" data-f="hard" placeholder="Late nights after poker.">${h(notes.hard || '')}</textarea></label>
    <div class="sec">One change for next week</div>
    <div class="vstack" style="gap:8px">${opts.map((o, i) => `<button class="chip${R.pick === i ? ' on' : ''}" style="width:100%;text-align:left;white-space:normal;line-height:1.4;padding:10px 14px" data-act="rv-pick" data-i="${i}">${h(o.text)}</button>`).join('')}
      <input class="in" data-in="rv-own" placeholder="Or your own, in a few words" value="${h(R.own)}"></div>
    <button class="btn primary block" style="margin-top:14px" data-act="rv-save">${saved?.done ? 'Update the review' : 'Lock it in'}</button>`
    : `<button class="btn block" data-act="sheet-close">Close</button>`}`;
}
INPUT.rv = el => {
  if (!R) return;
  const k = el.dataset.f, v = el.value.slice(0, 600);
  if (S.settings.privLocal) { P.weeks = { ...(P.weeks || {}) }; P.weeks[R.mon] = { ...(P.weeks[R.mon] || {}), [k]: v }; savePriv(); }
  else { S.weeks[R.mon] = { ...(S.weeks[R.mon] || {}), notes: { ...(S.weeks[R.mon]?.notes || {}), [k]: v }, t: Date.now() }; }
  // Saved as you type (a moment after you stop), so closing the sheet keeps what you wrote.
  clearTimeout(rvT); rvT = setTimeout(() => save(), 600);
};
let rvT = 0;
INPUT['rv-own'] = el => { if (!R) return; R.own = el.value.slice(0, 120); if (R.own.trim()) R.pick = null; };
ACT['rv-pick'] = el => { if (!R) return; R.pick = +el.dataset.i; R.own = ''; haptic(); refreshSheet(); };
ACT['rv-kept'] = el => { if (!R) return; R.kept = el.dataset.v; haptic(); refreshSheet(); };
ACT['rv-save'] = () => {
  if (!R) return;
  const opts = options(stats(R.mon)), own = R.own.trim();
  const focus = own ? { kind: 'own', text: own } : R.pick != null ? opts[R.pick] : null;
  if (!focus) return toast('Pick one change for next week (or write your own)');
  const meas = measureFocus(focusFor(R.mon), R.mon);
  S.weeks = { ...(S.weeks || {}), [R.mon]: { ...(S.weeks?.[R.mon] || {}), t: Date.now(), done: Date.now(), focus, kept: meas ? (meas.ok ? 'yes' : 'no') : R.kept } };
  if (focus.kind === 'exp' && !S.exp) startExp(focus.hb, focus.tr);
  const now = R.mon !== mondayOf(today()); // a Monday review sets this week's change; Sunday's, next week's
  commit(); haptic(2); closeSheet();
  toast(focus.kind === 'exp' ? 'Locked in. The experiment starts today.' : now ? 'Locked in. It shows on Today all week.' : 'Locked in for next week. It shows on Today from Monday.');
};
export const _r = { habit };
