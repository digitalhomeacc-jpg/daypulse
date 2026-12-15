// The Floor in depth: the whole Floor over 30 days, one screen per Floor item (today's steps,
// streaks, Strength, 12 weeks), the Full-Build reps, and this week's NEET PG study.
import { S, h, today, addDays, active, chk, floorDone, floorStats, floorOn, builtOn, floorPct, repsPct, modeOf, tracked, parseD, fmtDay, touch, dur, DOW, peekDay, showName } from '../core.js';
import { timerOf, usualOf, liveTask, openLink } from '../tasks.js';
import { haptic, toast, CHECK } from '../ui.js';
import { ACT, commit } from '../act.js';
import { SCREENS, push } from '../nav.js';
import { days, avg, pct, go, row, group, related, note, stats, bars, hours, card, sec } from './kit.js';
import { graduate } from '../guess.js';
import { studyWeek, studyMovers, mondayOf } from '../coach.js';
import { paint } from '../ledger.js';
import { pgLinked, pgLive } from '../pg27.js';
import { neetCards } from './neet.js';

const item = id => active('floor').find(f => f.id === id);
function grid(f, d) {
  const mon = addDays(d, -((parseD(d).getDay() + 6) % 7)), from = addDays(mon, -77), cells = [];
  for (let i = 0; i < 84; i++) {
    const x = addDays(from, i);
    const c = x > d ? 'fut' : x < S.settings.start ? 'pre' : floorDone(x, f) ? 'on' : tracked(x) && x < d ? 'miss' : x < d ? 'gap' : '';
    cells.push(`<i class="${c}${x === d ? ' t' : ''}" title="${fmtDay(x)}"${x <= d ? ` ${go('fday', { id: f.id, d: x })}` : ''}></i>`);
  }
  return `<div class="hgrid">${cells.join('')}</div>`;
}
const WDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const weekdayLabels = () => `<div class="ch-x" style="--n:7">${DOW.map(x => `<span>${x[0]}</span>`).join('')}</div>`;

// One Floor item.
SCREENS.fitem = { title: p => { const f = item(p.id); return f ? h(f.name) : 'Habit'; }, render(p) {
  const f = item(p.id); if (!f) return '<div class="empty">Not on the Floor any more.</div>';
  const d = today(), st = floorStats(f, d), done = floorDone(d, f), subs = f.sub ? active(f.sub) : [];
  const line = f.grad ? `A built habit since ${fmtDay(f.grad)}. Miss it 3 times in a week and it comes back to the Floor.`
    : st.missed && !done ? 'Missed yesterday. Do the smallest version today: two in a row is how habits fade.'
    : st.cur >= 21 ? '21 days straight. It can leave the Floor whenever you like.'
    : st.cur ? `${21 - st.cur} more days in a row and it can leave the Floor.` : '21 days in a row and it leaves the Floor.';
  // Which weekdays it gets missed on (8 weeks).
  const L = days(56).filter(x => x < d && x >= S.settings.start && tracked(x));
  const wk = [0, 1, 2, 3, 4, 5, 6].map(i => { const ds = L.filter(x => parseD(x).getDay() === i); return ds.length ? Math.round(ds.filter(x => floorDone(x, f)).length / ds.length * 100) : null; });
  const key = `f:${f.id}`, tm = timerOf(f), u = usualOf(key, d), lt = liveTask(), on = lt?.key === key;
  const T = days(30).map(x => +peekDay(x)?.tm?.[key] || null);
  return `<div class="tk-2" data-key="hs-t"><button class="btn ${done ? '' : 'primary '}" data-act="hs-tick" data-id="${h(f.id)}">${done ? '✓ Done today · undo' : 'Done today'}</button>${tm ? `<button class="btn${on ? ' primary' : ''}" data-act="tk-play" data-k="${key}">${on ? '■ Stop timer' : `▶ Start ${h(tm.icon || '')}`}</button>` : ''}</div>
    ${group('', [row({ act: 'fl-tmr', data: `data-id="${h(f.id)}"`, key: 'hs-tm', icon: '⏱', title: 'Timer', sub: tm ? 'Ticking it can put its time on your map; this timer ticks it when it ran long enough' : 'Pick the Map timer this belongs to', value: tm ? h(`${tm.icon || ''} ${showName(tm)}`) : 'None' }),
      u ? row({ key: 'hs-u', icon: '⌛', title: 'It usually takes you', value: dur(u), chev: false }) : ''], 'hs-tmr')}
    ${T.filter(Boolean).length >= 2 ? `${sec('Time it took', 'hstt', '30 days')}${card(bars(T, { dayList: days(30), color: tm?.color || 'var(--accent)', tip: v => dur(v) }), 'hs-tt')}` : ''}
    ${subs.length ? `${sec('Steps today')}<div class="chips flat" data-key="hs-s">${subs.map(s => `<button class="chip${chk(d, `${f.sub}:${s.id}`) ? ' on' : ''}" data-act="sub" data-l="${f.sub}" data-id="${s.id}">${h(s.name)}</button>`).join('')}</div>` : ''}
    ${stats([[st.cur, 'day streak'], [st.best, 'best streak'], [st.pct30 == null ? '–' : pct(st.pct30), 'last 30 days'], [pct(st.strength), 'strength']])}
    ${card(`<p class="small" style="margin:0;line-height:1.45">${line}</p>`, 'hs-l')}
    ${sec('Last 12 weeks')}${card(`${grid(f, d)}<div class="hlegend"><span><i class="on"></i>Done</span><span><i class="miss"></i>Missed</span><span><i class="gap"></i>App not opened</span></div>`, 'hs-g')}
    ${L.length >= 14 ? `${sec('By weekday', 'hswk', '% done, 8 weeks')}${card(bars(wk, { color: 'var(--accent)', hi: wk.indexOf(Math.min(...wk.filter(v => v != null))), max: 100, label: i => WDAYS[i], tip: v => `${v}% done` }) + weekdayLabels(), 'hs-w')}` : ''}
    ${!f.grad && st.cur >= 21 ? `<button class="btn block" data-key="hs-gr" data-act="hs-grad" data-id="${h(f.id)}">Make it a built habit</button>` : ''}
    ${note('Strength rises every day you do it and slips a little when you don\'t, so one missed day never wipes out a month.')}
    ${related([['fday', { id: f.id, d }, '📅', 'Today, in detail'], ['ctx', { m: `f:${f.id}` }, '🧩', 'What makes you do it, or skip it'], ['floor', null, '🧱', 'The whole Floor'], ['consistency', null, '🗓️', 'Consistency']])}`;
} };

// The whole Floor.
SCREENS.floor = { title: () => 'The Floor', action: () => '<button class="link" data-act="edit-floor">Edit</button>', render() {
  const d = today(), L = days(30), v = L.map(x => tracked(x) || x === d ? Math.round(floorPct(x) * 100) : null), fl = floorOn(d), bl = builtOn(d);
  const done = L.filter(x => x < d && tracked(x)), won = done.filter(x => floorPct(x) >= 1).length;
  const r = f => { const st = floorStats(f, d); return row({ id: 'fitem', p: { id: f.id }, icon: h(f.icon || '•'), title: h(f.name), sub: `${st.pct30 == null ? 'New' : `${pct(st.pct30)} of 30 days`} · strength ${pct(st.strength)}`, value: st.cur >= 2 ? `🔥 ${st.cur}` : floorDone(d, f) ? '✓' : '' }); };
  return `${stats([[`${fl.filter(f => floorDone(d, f)).length}/${fl.length}`, 'done today'], [done.length ? `${won}/${done.length}` : '–', 'days won, 30d'], [pct(avg(done.map(floorPct))), 'average day']])}
    ${sec('30 days', 'f30', '% of the Floor')}${card(bars(v, { goal: 100, dayList: L, color: 'var(--accent)', max: 100, tip: x => `${x}% of the Floor` }), 'f-b')}
    ${group('On the Floor', fl.map(r), 'f-on')}
    ${bl.length ? group('Built habits', bl.map(r), 'f-bl') : ''}
    ${note('Do an item 21 days straight and it can leave the Floor as a built habit. Miss a built one 3 times in a week and it comes back.')}
    ${related([['ctx', { m: 'floor' }, '🧩', 'What moves the Floor'], ['consistency', null, '🗓️', 'Consistency'], ['pattern', { k: 'floor' }, '🧹', 'The Floor vs mood']])}`;
} };

// Full-Build days: the personality reps.
SCREENS.reps = { title: () => 'Personality reps', action: () => '<button class="link" data-act="edit-reps">Edit</button>', render() {
  const d = today(), L = days(14), v = L.map(x => modeOf(x) === 'full' && tracked(x) ? Math.round(repsPct(x) * 100) : null);
  return `<div class="card flush" data-key="reps">${active('reps').map(r => `<button class="row${chk(d, `reps:${r.id}`) ? ' on done' : ''}" data-key="r-${r.id}" data-act="rep" data-id="${r.id}"><span class="chk">${CHECK}</span><span class="em">${h(r.icon || '•')}</span><span class="grow t">${h(r.name)}</span><span class="faint small num">+${+r.xp || 0}</span></button>`).join('')}</div>
    ${sec('Full-Build days, 2 weeks')}${card(bars(v, { dayList: L, color: 'var(--violet)', max: 100, tip: x => `${x}% of the reps` }), 'rp-b')}
    ${note('On a Full-Build day the Floor is 60% and the reps 40% of the day.')}`;
} };

// NEET PG: this week against the target, 8 weeks, when in the day, and what moves it.
SCREENS.study = { title: () => 'NEET PG study', render() {
  const d = today(), W = studyWeek(d), mv = studyMovers(), lv = pgLive();
  const weeks = [...Array(8)].map((_, i) => i === 7 ? W.done : studyWeek(addDays(mondayOf(d), -7 * (7 - i) + 6)).done);
  const L = days(30), v = L.map(x => tracked(x) || x === d ? paint(x).totals.study || 0 : null), a = avg(v.slice(0, -1));
  const goalDay = W.goal / 7, hit = v.slice(0, -1).filter(x => x != null && x >= goalDay).length;
  const hrs = new Array(24).fill(0);
  for (const x of L) for (const r of paint(x).runs) if (r.cat?.id === 'study') for (let m = r.a; m < r.b; m += 60) hrs[Math.floor(m / 60) % 24] += Math.min(60, r.b - m);
  const hm = Math.max(1, ...hrs), behind = W.pace - W.done;
  return `${lv ? card(`<div class="hstack"><span style="font-size:24px">📗</span><span class="grow"><b>Studying in PG27 · ${h(lv.label)}</b><div class="small muted">Counts here by itself</div></span><span class="clock" data-since="${lv.from}">0:00</span></div>`, 'st-live', 'glow') : ''}
    ${stats([[dur(W.done), `of ${dur(W.goal)} this week`], [behind > 30 ? dur(behind) : 'On pace', behind > 30 ? 'behind pace' : 'so far', behind > 30 ? 'warn-t' : 'good-t'], [a == null ? '–' : dur(a), 'a day, 30d'], [hit, `days ≥ ${dur(goalDay)}`]])}
    ${neetCards()}
    ${sec('This week', 'stwk', `${dur(goalDay)} a day`)}${card(bars(W.days.map(x => x.m), { goal: goalDay, dayList: W.days.map(x => x.d), color: 'var(--blue)', fmt: dur, hi: W.days.findIndex(x => x.d === d) }), 'st-w')}
    ${sec('8 weeks', 'st8', `target ${dur(W.goal)}`)}${card(bars(weeks, { goal: W.goal, color: 'var(--blue)', fmt: dur, label: i => i === 7 ? 'This week' : `Week of ${fmtDay(addDays(mondayOf(d), -7 * (7 - i)))}`, open: i => ['week', { w: addDays(mondayOf(d), -7 * (7 - i)) }] }) + '<div class="ticks"><span>8 weeks ago</span><span>This week</span></div>', 'st-8')}
    ${sec('When you study', 'stw', '30 days')}${card(hours(hrs.map(Math.round), { color: 'var(--blue)', tip: v => `${dur(v)} in 30 days` }), 'st-h')}
    ${mv.length ? group('What moves it', mv.map(m => row({ id: m.k === 'sleep' ? 'sleep' : 'watch', p: m.k === 'sleep' ? null : { id: m.k }, icon: m.k === 'sleep' ? '😴' : '⚠️', title: h(m.line) })), 'st-mv') : ''}
    ${note(`${pgLinked() ? 'PG27 Focus sessions and videos count here by themselves, plus' : 'Counts'} Study moments on the Map. Weekly target in Settings → Goals.`)}
    ${related([['ctx', { m: 'study' }, '🧩', 'What moves your study'], ['studylink', null, '📚', 'Habits vs study'], ['pattern', { k: 'screen' }, '📱', 'Screen Time vs study'], ['sleep', null, '🌙', 'Sleep']])}`;
} };

ACT['fl-tmr'] = el => openLink(today(), `f:${el.dataset.id}`);
ACT['hs-tick'] = el => ACT.floor({ dataset: { id: el.dataset.id } });
ACT['hs-grad'] = el => {
  const f = item(el.dataset.id); if (!f) return;
  graduate(f); commit(); haptic(2);
  toast(`${f.name} is a built habit now`, () => { delete f.grad; touch('lists'); commit(); });
};
ACT.habit = el => push('fitem', { id: el.dataset.id });
export const openHabit = id => push('fitem', { id });
