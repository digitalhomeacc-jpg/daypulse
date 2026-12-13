// One Floor item in depth: today's steps, its streaks and Strength, and 12 weeks at a glance.
// Today stays a short list of rows; everything about one habit lives here.
import { S, h, today, addDays, active, chk, floorDone, floorStats, tracked, parseD, fmtDay, touch } from '../core.js';
import { openSheet, refreshSheet, haptic, toast } from '../ui.js';
import { ACT, commit } from '../act.js';
import { graduate } from '../guess.js';

let fid = null;
export function openHabit(id) { fid = id; openSheet(view); }
const item = () => active('floor').find(f => f.id === fid);

function grid(f, d) {
  const mon = addDays(d, -((parseD(d).getDay() + 6) % 7)), from = addDays(mon, -77), cells = [];
  for (let i = 0; i < 84; i++) {
    const x = addDays(from, i);
    const c = x > d ? 'fut' : x < S.settings.start ? 'pre' : floorDone(x, f) ? 'on' : tracked(x) && x < d ? 'miss' : x < d ? 'gap' : '';
    cells.push(`<i class="${c}${x === d ? ' t' : ''}" title="${fmtDay(x)}"></i>`);
  }
  return `<div class="hgrid">${cells.join('')}</div>`;
}

function view() {
  const f = item(); if (!f) return '<h3>Not on the Floor any more</h3>';
  const d = today(), st = floorStats(f, d), done = floorDone(d, f), subs = f.sub ? active(f.sub) : [];
  const line = f.grad ? `A built habit since ${fmtDay(f.grad)}. Miss it 3 times in a week and it comes back to the Floor.`
    : st.missed && !done ? "Missed yesterday. One miss is nothing; two in a row is how habits fade. Do the smallest version today."
    : st.cur >= 21 ? '21 days straight. It can leave the Floor whenever you like.'
    : st.cur ? `${st.cur} ${st.cur === 1 ? 'day' : 'days'} in a row. ${21 - st.cur} more and it can leave the Floor.`
    : 'Start a streak today. 21 days in a row and it leaves the Floor.';
  const ready = !f.grad && st.cur >= 21;
  return `<h3><span style="margin-right:8px">${h(f.icon || '•')}</span>${h(f.name)}</h3>
    <p class="lead">${line}</p>
    <button class="btn ${done ? '' : 'primary '}block" data-act="hs-tick">${done ? '✓ Done today · undo' : 'Done today'}</button>
    ${subs.length ? `<div class="sec" style="margin-top:16px">Steps today</div><div class="chips flat">${subs.map(s => `<button class="chip${chk(d, `${f.sub}:${s.id}`) ? ' on' : ''}" data-act="hs-sub" data-l="${f.sub}" data-id="${s.id}">${h(s.name)}</button>`).join('')}</div>` : ''}
    <div class="stats4">
      <div><b class="num">${st.cur}</b><small>day streak</small></div>
      <div><b class="num">${st.best}</b><small>best streak</small></div>
      <div><b class="num">${st.pct30 == null ? '–' : Math.round(st.pct30 * 100) + '%'}</b><small>last 30 days</small></div>
      <div><b class="num">${Math.round(st.strength * 100)}%</b><small>strength</small></div>
    </div>
    <div class="sec">Last 12 weeks</div>
    ${grid(f, d)}
    <div class="hlegend"><span><i class="on"></i>Done</span><span><i class="miss"></i>Missed</span><span><i class="gap"></i>App not opened</span></div>
    <p class="hint">Strength rises every day you do it and slips a little when you don't, so one missed day never wipes out a month. Missing twice in a row is what breaks a habit.</p>
    ${ready ? '<button class="btn block" data-act="hs-grad">Make it a built habit</button>' : ''}`;
}

ACT['hs-tick'] = () => { ACT.floor({ dataset: { id: fid } }); refreshSheet(); };
ACT['hs-sub'] = el => { ACT.sub(el); refreshSheet(); };
ACT['hs-grad'] = () => {
  const f = item(); if (!f) return;
  graduate(f); commit(); haptic(2); refreshSheet();
  toast(`${f.name} is a built habit now`, () => { delete f.grad; touch('lists'); commit(); refreshSheet(); });
};
ACT.habit = el => openHabit(el.dataset.id);
