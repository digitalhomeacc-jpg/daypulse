// The Journal (a page a night, written with you by your own numbers) and Plan vs actual in depth:
// one task across every day it was planned, one timer's tasks, and one day's plan against the
// timers that ran. Under Stealth your words are blurred in lists; they show once you open the page.
import { S, h, today, addDays, fmtDay, dur, hm, plural, peekDay, day, stampDay, showName, moment, parseD, DOW, touch, minOfDay } from '../core.js';
import { promptOf } from './extra.js';
import { haptic, toast, closeSheet } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { SCREENS, push } from '../nav.js';
import { go, row, group, related, note, stats, bars, card, sec, pct, days } from './kit.js';
import { dayName } from './day.js';
import { MOODS, COACH } from './today.js';
import { qaBlock } from './self.js';
import { score, scoreTone, questions, openQs } from '../analysis.js';
import { debriefDrafts } from '../guess.js';
import { taskIcon } from '../tasks.js';
import { pageOf, setPage, dbOf, written, words, streak, pages, story, themes, themeStats, themeOf, themeLine, lookBack, medianWords, textOf } from '../journal.js';
import { taskStats, dayPlan, history, tid } from '../pva.js';

const say = (t, key) => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, key);
const longDate = d => parseD(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const wdName = d => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][parseD(d).getDay()];
function dayNav(s, d, key, extra = {}) {
  const prev = addDays(d, -1), next = addDays(d, 1), t = today();
  const b = (x, lab) => `<button class="btn sm" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify({ ...extra, d: x }))}">${lab}</button>`;
  return `<div class="btns" data-key="${key}">${prev >= S.settings.start ? b(prev, `‹ ${dayName(prev)}`) : ''}${next <= t ? b(next, `${next === t ? 'Today' : dayName(next)} ›`) : ''}</div>`;
}

/* ---------- your words, blurred under Stealth (open the page to read it) ---------- */
const veil = html => S.settings.stealth ? `<span class="jblur" aria-label="Hidden by Stealth: open the page to read">${html}</span>` : html;
const clip = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/* ---------- the Journal ---------- */
function pageCard(d) {
  const x = dbOf(d), mood = peekDay(d)?.mood, sc = score(d), st = story(d), w = written(d), pg = pageOf(d);
  const mine = [x.win && `🏆 ${h(clip(x.win, 90))}`, x.hard && `🪨 ${h(clip(x.hard, 90))}`, pg && `✍️ ${h(clip(pg, 160))}`].filter(Boolean);
  return `<button class="card jcard${w ? '' : ' jempty'}" data-key="jc-${d}" ${go('jday', { d })}>
    <div class="jc-h"><span class="jc-d"><b>${dayName(d)}</b><small>${d === today() || d === addDays(today(), -1) ? fmtDay(d) : wdName(d)}</small></span>${mood ? `<span class="jc-m">${MOODS[mood - 1][1]}</span>` : ''}${sc ? `<span class="pill ${scoreTone(sc.v)}">${sc.v}</span>` : ''}</div>
    ${st ? `<p class="jstory">${h(st)}</p>` : ''}
    ${mine.length ? `<div class="jmine">${veil(mine.join('<br>'))}</div>` : `<p class="jc-e">${d === today() ? 'Tonight\'s page is still empty · tap to write' : 'Not written · tap to write it now'}</p>`}
  </button>`;
}
SCREENS.journal = {
  title: () => 'Journal',
  render() {
    const t = today(), y = addDays(t, -1), H = new Date().getHours(), n = streak(), P = pages(120), W = P.filter(written), mw = medianWords(30);
    const due = H >= 18 && !written(t) ? ['Write tonight\'s page', t] : !written(y) && y >= S.settings.start ? ['Yesterday\'s page is empty', y] : null;
    const back = lookBack(), th = themes(90).slice(0, 6), list = P.slice(0, 30);
    return `<div class="card jhero" data-key="jh">
        <div class="jh-n"><b class="num">${n}</b><span>${n === 1 ? 'night' : 'nights'} in a row</span></div>
        <div class="jh-s">${plural(W.length, 'page')} written${mw ? ` · about ${mw} words a night` : ''}</div>
        ${due ? `<button class="btn primary block" style="margin-top:14px" ${go('jday', { d: due[1] })}>✍️ ${due[0]}</button>` : `<p class="hint" style="margin:12px 0 0">${written(t) ? 'Tonight\'s page is written.' : 'Tonight\'s page opens after 6 pm.'} One honest page a night is how the pattern shows.</p>`}
      </div>
      ${back.map(b => `<button class="card jback" data-key="jb-${b.d}" ${go('jday', { d: b.d })}><small class="muted">${b.lab} · ${fmtDay(b.d)}</small>${veil(`<p>${h(clip(textOf(b.d), 200))}</p>`)}</button>`).join('')}
      ${th.length ? group('What your pages keep coming back to', th.map(({ T, s }) => row({ id: 'jtheme', p: { k: T[0] }, key: `jt-${T[0]}`, icon: T[1], title: T[2], sub: s.lead ? h(themeLine(s.lead)) : `${s.yes.length} of ${s.yes.length + s.no.length} pages`, value: `${s.yes.length}` })), 'jthemes') : ''}
      ${sec('Pages', 'jpages', `${W.length} written`)}
      ${list.map(pageCard).join('')}
      ${note(`The first lines of each page come from the day's own numbers. Your words${S.settings.privLocal ? ' stay on this phone (private notes are local)' : ' sync with your account'}${S.settings.stealth ? ', and Stealth blurs them in this list: open a page to read it' : ''}.`)}
      ${related([['jstats', null, '✍️', 'Writing & mood', 'Mood chart, words a night, export'], ['self', null, '🪞', 'Self-analysis'], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

/* ---------- one page ---------- */
SCREENS.jday = {
  title: p => { const d = p.d || today(); return d === today() ? 'Tonight\'s page' : `${dayName(d)}'s page`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), x = dbOf(d), mood = peekDay(d)?.mood, sc = score(d), st = story(d), DR = debriefDrafts(d), qs = questions(d), dp = dayPlan(d);
    const has = (f, t) => String(x[f] || '').split(/;\s*/).includes(t);
    const drafts = f => DR[f]?.length ? `<div class="chips draft flat" style="margin:8px 0 2px">${DR[f].map((t, i) => `<button class="chip${has(f, t) ? ' on' : ''}" data-act="jd-draft" data-d="${d}" data-f="${f}" data-i="${i}">${h(t)}</button>`).join('')}</div>` : '';
    return `${dayNav('jday', d, 'jd-nav')}
      <div class="jhead" data-key="jd-h"><div class="jh-wd">${wdName(d)}</div><div class="jh-dt">${longDate(d)}</div>
        <div class="mood jmood">${MOODS.map(([v, e]) => `<button data-act="jd-mood" data-d="${d}" data-v="${v}" aria-pressed="${mood === v}" aria-label="Battery ${v}">${e}</button>`).join('')}</div>
        ${mood ? `<p class="hint" style="margin:6px 0 0;text-align:center">${COACH[mood][0]}</p>` : ''}</div>
      ${st ? card(`<div class="kick"><span>THE DAY, IN NUMBERS</span>${sc ? `<button class="pill ${scoreTone(sc.v)}" ${go('sa-day', { d })}>${sc.v} / 100 ›</button>` : ''}</div><p class="jstory big">${h(st)}</p>`, 'jd-st') : ''}
      <div class="card jpage" data-key="jd-pg">
        <label class="field"><span>🏆 One win (even a small one)</span><textarea class="in" data-in="jd" data-d="${d}" data-f="win" rows="2" placeholder="Showered after duty. Didn't text.">${h(x.win || '')}</textarea></label>${drafts('win')}
        <label class="field"><span>🪨 What was hard</span><textarea class="in" data-in="jd" data-d="${d}" data-f="hard" rows="2" placeholder="The evening after duty felt heavy.">${h(x.hard || '')}</textarea></label>${drafts('hard')}
        <label class="field"><span>➡️ ${d === today() ? 'Tomorrow\'s' : 'The next morning\'s'} first 10-minute move</span><input class="in" data-in="jd" data-d="${d}" data-f="first" value="${h(x.first || '')}" placeholder="Feet on the floor, cold water, the Reset"></label>
        <p class="jq" data-key="jq">💭 ${h(promptOf(d))}</p>
        <label class="field" style="margin-bottom:0"><span>✍️ Anything else. Just for you</span><textarea class="in jtext" data-in="jp" data-d="${d}" rows="7" placeholder="What happened, what you felt, what you'd do differently. Nobody reads this but you.">${h(pageOf(d))}</textarea></label>
        <p class="hint" style="margin:8px 0 0">${S.settings.privLocal ? 'This page stays on this phone.' : 'This page syncs with your account.'} ${words(d) ? `${plural(words(d), 'word')}.` : ''}</p>
      </div>
      ${qs.length ? `${sec('Questions this day raised', 'jd-q', `${qs.length - openQs(d).length}/${qs.length} answered`)}${qs.map(q => qaBlock(d, q)).join('')}` : ''}
      ${dp.n || dp.took ? group('Plan vs actual', [row({ id: 'pday', p: { d }, key: 'jd-pv', icon: '⏱', title: dp.n ? `${dp.done} of ${plural(dp.n, 'planned task')} done` : 'Timed tasks', sub: `${dp.est ? `${dur(dp.est)} planned · ` : ''}${dur(dp.took)} on tasks` })], 'jd-pv') : ''}
      ${related([['sa-day', { d }, '🪞', `${dayName(d)} vs your usual`], ['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['journal', null, '📖', 'All pages']])}`;
  },
};
const jdDay = el => { const d = el.dataset.d; return d && d <= today() ? d : null; };
let jdT = null; const soon = () => { clearTimeout(jdT); jdT = setTimeout(() => commit(), 700); };
const mark = d => { const r = day(d); if (!r.debrief?.at) r.debrief = { ...(r.debrief || {}), at: Date.now() }; };
INPUT.jd = el => { const d = jdDay(el); if (!d) return; const r = day(d); r.debrief = { ...(r.debrief || {}), [el.dataset.f]: el.value.slice(0, 400) }; mark(d); stampDay(d); soon(); };
INPUT.jp = el => { const d = jdDay(el); if (!d) return; setPage(d, el.value); mark(d); soon(); };
ACT['jd-draft'] = el => {
  const d = jdDay(el); if (!d) return; const f = el.dataset.f, t = debriefDrafts(d)[f]?.[+el.dataset.i]; if (!t) return;
  const r = day(d), parts = String(r.debrief?.[f] || '').split(/;\s*/).map(s => s.trim()).filter(Boolean), i = parts.indexOf(t);
  if (i >= 0) parts.splice(i, 1); else parts.push(t);
  r.debrief = { ...(r.debrief || {}), [f]: parts.join('; ').slice(0, 400) }; mark(d); stampDay(d); haptic(); commit();
};
ACT['jd-mood'] = el => { const d = jdDay(el); if (!d) return; const r = day(d), v = +el.dataset.v; r.mood = r.mood === v ? undefined : v; stampDay(d); haptic(); commit(); };
// From the Night Debrief sheet: the whole page.
ACT['j-open'] = el => { const d = el.dataset.d || today(); closeSheet(); setTimeout(() => push('jday', { d }), 300); };

/* ---------- one theme ---------- */
SCREENS.jtheme = {
  title: p => { const T = themeOf(p.k); return T ? `${T[1]} ${T[2]}` : 'Theme'; },
  render(p) {
    const s = themeStats(p.k, 90); if (!s) return say('Nothing here.', 'jt-x');
    const T = s.T, wk = [...Array(12)].map((_, i) => { const end = addDays(today(), -7 * (11 - i)); let n = 0; for (let j = 0; j < 7; j++) if (s.yes.includes(addDays(end, -j))) n++; return n; });
    const line = d => { const t = textOf(d), m = t.split(/(?<=[.!?\n;])\s+/).find(x => T[3].test(x)) || t; return clip(m, 150); };
    return `${stats([[s.yes.length, 'pages'], [s.yes.length + s.no.length ? pct(s.yes.length / (s.yes.length + s.no.length)) : '–', 'of your pages'], [s.yes[0] ? dayName(s.yes[0]) : '–', 'last time']])}
      ${s.cmp.length ? group('Those days, against your other written days', s.cmp.map(c => row({ key: `jtc-${c.m}`, icon: c.M.i, title: c.M.n, sub: `${c.na} vs ${c.nb} days`, value: `<span class="${Math.abs(c.eff) < 0.25 ? '' : c.eff > 0 ? 'good-t' : 'bad-t'}">${themeLine(c).split(': ')[1].replace(' on those days vs ', ' vs ').replace(' on the rest', '')}</span>`, chev: false })), 'jt-c') : say('Two pages on each side and the numbers on those days show up here.', 'jt-w')}
      ${sec('Weeks you wrote about it', 'jt-w12', '12 weeks')}${card(bars(wk, { color: 'var(--violet)', tip: v => plural(v, 'page'), label: i => i === 11 ? 'This week' : `Week to ${fmtDay(addDays(today(), -7 * (11 - i)))}` }), 'jt-b')}
      ${group('The pages', s.yes.slice(0, 30).map(d => row({ id: 'jday', p: { d }, key: `jtd-${d}`, icon: MOODS[(peekDay(d)?.mood || 3) - 1][1], title: dayName(d), sub: veil(h(line(d))) })), 'jt-d')}
      ${note('Read from your own words: the win, what was hard, the page and your answers. Each number is the average on days you wrote about it against the days you wrote about something else.')}`;
  },
};

/* ---------- Plan vs actual: one task ---------- */
const late = m => m == null ? '' : Math.abs(m) <= 10 ? '<span class="good-t">on time</span>' : m > 0 ? `<span class="${m > 30 ? 'bad-t' : 'warn-t'}">${dur(m)} late</span>` : `<span class="good-t">${dur(-m)} early</span>`;
const hhm = s => { const [a, b] = String(s || '0:0').split(':').map(Number); return hm(a * 60 + (b || 0)); };
SCREENS.task = {
  title: p => h(taskStats(p.id)?.name || 'Task'),
  render(p) {
    const s = taskStats(p.id, 60); if (!s) return say('No days with this task yet.', 'tk-x');
    const R = s.rows.slice(0, 14).reverse(), m = s.m;
    const verdict = [
      s.rate != null ? `Done on <b>${s.done} of ${s.n}</b> days it was on${s.rate < 0.5 ? ': it gets planned more than it gets done.' : '.'}` : '',
      s.ratio != null && s.both >= 2 ? (s.ratio > 1.15 ? `It takes you <b>${s.ratio.toFixed(1)}×</b> what you plan.` : s.ratio < 0.85 ? `You finish it in <b>${Math.round(s.ratio * 100)}%</b> of the time you plan.` : 'Your plan for it is honest.') : '',
      s.suggest ? `Plan it as <b>${dur(s.suggest)}</b> (it usually takes ${dur(s.real)}).` : '',
      s.late != null && s.lates >= 2 ? (s.late > 15 ? `You usually start it about <b>${dur(s.late)} after</b> the time you set. Set its alarm ${dur(Math.round(s.late / 5) * 5)} earlier, or plan it later and keep it.` : `You start it on time ${pct(s.onTime)} of the time${s.nLate >= 2 ? `; the other days you're <b>${dur(s.lateBy)} late</b>. That's the gap an alarm ${dur(Math.round(s.lateBy / 5) * 5)} earlier closes` : ''}.`) : '',
      s.moved >= 2 ? `Moved to another day ${plural(s.moved, 'time')}. Do 10 minutes of it first thing, or drop it.` : '',
    ].filter(Boolean).join(' ');
    const canFix = s.suggest && (s.kind === 'repeat' || s.kind === 'floor' || s.kind === 'rep');
    const wdV = [1, 2, 3, 4, 5, 6, 0].map(i => s.wd[i] ? Math.round(s.wd[i].done / s.wd[i].n * 100) : null);
    return `${stats([[s.rate == null ? '–' : pct(s.rate), 'done'], [s.est ? dur(s.est) : '–', 'planned'], [s.real ? dur(s.real) : '–', 'it takes'], [s.late == null ? '–' : s.late > 10 ? `+${dur(s.late)}` : 'on time', 'usual start', s.late > 15 ? 'bad-t' : s.late != null ? 'good-t' : '']])}
      ${verdict ? say(verdict, 'tk-v') : ''}
      ${canFix ? `<button class="btn block" data-key="tk-fix" data-act="tk-fix" data-id="${h(p.id)}" data-v="${s.suggest}">Plan it as ${dur(s.suggest)} from now on</button>` : ''}
      ${R.some(x => x.took) ? `${sec('Planned vs how long it took', 'tk-b', `last ${R.length}`)}${card(bars(R.map(x => x.took || null), { dayList: R.map(x => x.d), goal: s.est || null, fmt: dur, color: 'var(--violet)', tip: v => dur(v), open: i => ['pday', { d: R[i].d }] }), 'tk-bb')}` : ''}
      ${s.n >= 7 ? `${sec('Done, by weekday', 'tk-wd')}${card(`<div class="tk-wd">${wdV.map((v, i) => `<div style="--a:${v == null ? 0 : (0.15 + v / 100 * 0.85).toFixed(2)}"><b class="num">${v == null ? '–' : `${v}%`}</b><small>${'MTWTFSS'[i]}</small></div>`).join('')}</div>`, 'tk-wdb')}` : ''}
      ${group('Every day it was on', s.rows.slice(0, 30).map(x => row({ id: 'pday', p: { d: x.d }, key: `tkd-${x.d}`, icon: x.done ? '✅' : x.moved ? '↪︎' : x.d === today() ? '⏳' : '✖️', title: dayName(x.d),
        sub: [x.at ? `planned ${hhm(x.at)}` : x.wake ? 'first thing' : '', x.st ? `started ${hm(minOfDay(x.st))}` : '', late(x.late), x.est ? `${dur(x.est)} planned` : '', x.moved ? `moved to ${fmtDay(x.moved)}` : ''].filter(Boolean).join(' · '),
        value: x.took ? dur(x.took) : '' })), 'tk-days')}
      ${related([m ? ['ptimer', { m: m.id }, m.icon || '⏱', `${showName(m)}: every task`] : null, ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};
ACT['tk-fix'] = el => {
  const id = el.dataset.id, v = +el.dataset.v, s = taskStats(id); if (!s || !v) return;
  const L = s.kind === 'repeat' ? S.lists.repeats : s.kind === 'floor' ? S.lists.floor : s.kind === 'rep' ? S.lists.reps : null;
  const it = L?.find(x => x.id === s.it?.id); if (!it) return;
  it.est = v; touch('lists'); haptic(); commit(); toast(`${s.name}: planned as ${dur(v)} from now on`);
};

/* ---------- one timer's tasks ---------- */
SCREENS.ptimer = {
  title: p => { const m = moment(p.m); return m ? `${h(showName(m))} tasks` : 'Tasks'; },
  render(p) {
    const m = moment(p.m), H = history(60).filter(x => (x.m?.id || '') === p.m); if (!m || !H.length) return say('No tasks on this timer yet.', 'pt-x');
    const ids = [...new Set(H.map(x => x.id))].map(id => taskStats(id)).filter(Boolean).sort((a, b) => b.n - a.n);
    const both = H.filter(x => x.done && x.est && x.took), ratio = both.length ? both.reduce((a, x) => a + x.took, 0) / both.reduce((a, x) => a + x.est, 0) : null;
    const D = days(14), mins = D.map(d => { const v = H.filter(x => x.d === d).reduce((a, x) => a + (x.took || 0), 0); return v || null; });
    return `${stats([[ids.length, 'tasks'], [H.filter(x => x.done).length, 'done'], [ratio == null ? '–' : `${ratio.toFixed(1)}×`, 'plan → real', ratio > 1.3 ? 'bad-t' : ratio && ratio <= 1.1 ? 'good-t' : '']])}
      ${sec('Minutes on these tasks', 'pt-b', '2 weeks')}${card(bars(mins, { dayList: D, color: m.color || 'var(--accent)', tip: v => dur(v), open: i => ['pday', { d: D[i] }] }), 'pt-bb')}
      ${group('Tasks', ids.map(s => row({ id: 'task', p: { id: s.id }, key: `pt-${s.id.replace(/\W/g, '')}`, icon: h(taskIcon({ it: s.it, kind: s.kind })), title: h(s.name), sub: `${s.done} of ${plural(s.n, 'day')}${s.ratio != null ? ` · ${s.ratio.toFixed(1)}× the plan` : ''}${s.late != null ? ` · starts ${s.late > 10 ? `${dur(s.late)} late` : 'on time'}` : ''}`, value: s.real ? dur(s.real) : '' })), 'pt-t')}
      ${related([['moment', { id: m.id }, m.icon || '⏱', `${showName(m)} on the Map`], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

/* ---------- one day: the plan against the timers ---------- */
function lanes(dp) {
  const P = dp.items.filter(x => x.at != null && x.est), A = dp.blocks;
  if (!P.length && !A.length) return '';
  const lo = Math.max(0, Math.floor((Math.min(...P.map(x => x.at), ...A.map(x => x.a)) - 30) / 60) * 60), hi = Math.min(1440, Math.ceil((Math.max(...P.map(x => x.at + x.est), ...A.map(x => x.b)) + 30) / 60) * 60), span = Math.max(60, hi - lo);
  const pos = (a, b) => `left:${((a - lo) / span * 100).toFixed(2)}%;width:${Math.max(1.2, (b - a) / span * 100).toFixed(2)}%`;
  const ticks = []; for (let m = lo; m <= hi; m += span > 600 ? 180 : span > 300 ? 120 : 60) ticks.push(`<span style="left:${((m - lo) / span * 100).toFixed(2)}%">${hm(m % 1440)}</span>`);
  return card(`<div class="pv-l"><span class="muted">Plan</span><div class="pv-lane">${P.map(x => `<i class="pv-p${x.done ? ' done' : ''}" style="${pos(x.at, x.at + x.est)}" title="${h(x.t.name)}"></i>`).join('')}</div></div>
    <div class="pv-l"><span class="muted">Real</span><div class="pv-lane">${A.map(b => `<i class="pv-a" style="${pos(b.a, b.b)}"></i>`).join('')}</div></div>
    <div class="pv-ticks">${ticks.join('')}</div>`, 'pd-lanes');
}
SCREENS.pday = {
  title: p => { const d = p.d || today(); return `Plan vs actual · ${dayName(d)}`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), dp = dayPlan(d), L = dp.items.filter(x => x.late != null);
    const onT = L.length ? L.filter(x => x.late <= 10).length / L.length : null;
    const rows = dp.items.map(x => row({ id: 'task', p: { id: tid(x.t) }, key: `pd-${x.t.key}`, icon: h(taskIcon(x.t)), title: h(x.t.name),
      sub: [x.at != null ? `planned ${hm(x.at)}` : x.t.wake ? 'first thing' : '', x.st != null ? `started ${hm(x.st)}` : '', late(x.late), x.est ? `${dur(x.est)} planned` : '', x.t.it?.moved ? `moved to ${fmtDay(x.t.it.moved)}` : ''].filter(Boolean).join(' · ') || (x.t.kind === 'floor' ? 'The Floor' : x.t.kind === 'rep' ? 'Personality rep' : 'No time set'),
      value: x.done ? `<span class="good-t">${x.took ? dur(x.took) : '✓'}</span>` : x.took ? dur(x.took) : d < today() ? '<span class="bad-t">✖︎</span>' : '' }));
    return `${dayNav('pday', d, 'pd-nav')}
      ${stats([[dp.n ? `${dp.done}/${dp.n}` : '–', 'planned done'], [dp.est ? dur(dp.est) : '–', 'planned'], [dur(dp.took), 'on tasks'], [onT == null ? '–' : pct(onT), 'on time']])}
      ${lanes(dp)}
      ${rows.length ? group('Tasks', rows, 'pd-t') : say(d === today() ? 'Nothing planned yet today. Add what today needs, with how long each should take.' : 'Nothing was planned this day.', 'pd-e')}
      ${d === today() ? '<button class="btn block" data-act="tk-new" data-key="pd-add">Add a task</button>' : `<button class="btn block" data-act="tk-new" data-d="${d}" data-key="pd-add">Add what you did</button>`}
      ${note('Plan = the time and length you set. Real = the timers that ran for each task (or the minutes you told it when you ticked it).')}
      ${related([['jday', { d }, '📖', `${dayName(d)}'s page`], ['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

