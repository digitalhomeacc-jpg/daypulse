// 9.8: search across the app, achievements, your year (score heatmap, trends), journal stats and
// export, one-time tips, the app badge, accent colour and "what's new". Stealth rules hold
// everywhere: names come from showName (the vault habit stays an alias), journal words stay blurred
// in lists while Stealth is on.
import { S, P, h, today, addDays, fmtDay, parseD, peekDay, dur, plural, showName, active, floorPct, touch, DOW, save } from '../core.js';
import { openSheet, closeSheet, haptic, toast, sheetOpen, toastBusy } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, INPUT, commit, app } from '../act.js';
import { go, row, group, card, sec, stats, note, related, bars, line, hours, days, pct } from './kit.js';
import { fx, score, scoreTone } from '../analysis.js';
import { pageOf, textOf, written, words, story, streak as jStreak } from '../journal.js';
import { norm } from '../pva.js';
import { tasksOn, isDone } from '../tasks.js';
import { pgDay } from '../pg27.js';
import { blocksOf } from './blocks.js';
import { confetti } from '../motion.js';
import { APP_VERSION } from '../version.js';

const veil = s => S.settings.stealth ? `<span class="jblur">${s}</span>` : s;
const since = () => { const out = []; for (let d = today(); d >= S.settings.start && out.length < 400; d = addDays(d, -1)) out.push(d); return out; };
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/* ---------- search ---------- */
// Screens by name, every task you've planned (90 days), repeats, Floor items, habits and timers by
// the name you see, templates, and your journal pages.
const PLACES = [['journal', '📖', 'Journal'], ['flow', '🌊', 'Flow'], ['plan', '⏱', 'Plan vs actual'], ['repeats', '🔁', 'Repeats & chores'], ['self', '🪞', 'Self-analysis'], ['sa-duty', '🩺', 'Duty attendance'], ['ifs', '🔀', 'If-then plans'], ['rules', '📌', 'Rules for tomorrow'], ['fscore', '🎯', 'Focus score'], ['helped', '🌱', 'What helped'], ['people', '🤝', 'People'], ['home', '🧺', 'Room, laundry & nights'], ['floor', '🧱', 'The Floor'], ['study', '📚', 'NEET PG study'], ['ach', '🏆', 'Achievements'], ['year', '📅', 'Your year'], ['jstats', '✍️', 'Writing & mood']];
let Q = '';
function results(q) {
  q = norm(q); if (q.length < 2) return '';
  const hit = s => norm(s).includes(q), out = [];
  const pl = PLACES.filter(x => SCREENS[x[0]] && hit(x[2])).map(([id, i, t]) => row({ id, icon: i, title: h(t), key: `sq-p-${id}` }));
  const seen = new Map();
  for (let i = 0; i < 90; i++) { const d = addDays(today(), -i); for (const t of peekDay(d)?.tasks || []) if (hit(t.name) && !seen.has(norm(t.name))) seen.set(norm(t.name), { t, d }); }
  for (let i = 1; i <= 14; i++) { const d = addDays(today(), i); for (const t of peekDay(d)?.tasks || []) if (hit(t.name) && !seen.has(norm(t.name))) seen.set(norm(t.name), { t, d }); }
  const tk = [...seen.values()].slice(0, 12).map(({ t, d }) => row({ id: 'task', p: { id: `n:${norm(t.name)}` }, icon: h(t.icon || '🗒️'), title: h(t.name), sub: `${d === today() ? 'Today' : d > today() ? fmtDay(d) : `Last: ${fmtDay(d)}`}${t.est ? ` · ${dur(t.est)}` : ''}${t.note ? ` · ${h(clip(t.note, 40))}` : ''}`, key: `sq-t-${norm(t.name)}` }));
  const rp = (S.lists.repeats || []).filter(r => !r.archived && hit(r.name)).map(r => row({ act: 'rp-edit', data: `data-id="${r.id}"`, icon: h(r.icon || '🔁'), title: h(r.name), sub: 'Repeat', key: `sq-r-${r.id}` }));
  const fl = active('floor').filter(f => hit(f.name)).map(f => row({ id: 'fitem', p: { id: f.id }, icon: h(f.icon || '🧱'), title: h(f.name), sub: 'The Floor', key: `sq-f-${f.id}` }));
  // habits and timers: matched and shown only by the name you see
  const hb = [...active('habits'), ...active('moments')].filter(x => hit(showName(x))).map(x => row({ act: 'sq-tab', data: `data-tab="${x.c != null || S.lists.moments.includes(x) ? 'map' : 'control'}"`, icon: h(x.icon || '•'), title: h(showName(x)), sub: S.lists.moments.includes(x) ? 'Timer' : 'Habit', key: `sq-h-${x.id}` }));
  const tp = (S.lists.tpl || []).filter(x => hit(x.name)).map(x => row({ act: 'tpl-open', data: `data-d="${today()}"`, icon: h(x.icon || '📋'), title: h(x.name), sub: `Template · ${plural(x.tasks.length, 'task')}`, key: `sq-tp-${x.id}` }));
  const jp = []; for (let i = 0; i < 400 && jp.length < 15; i++) { const d = addDays(today(), -i); if (d < S.settings.start) break; if (!written(d)) continue; const tx = textOf(d), k = norm(tx).indexOf(q); if (k < 0) continue; const raw = tx.replace(/\s+/g, ' '), j = Math.max(0, raw.toLowerCase().indexOf(Q.trim().toLowerCase().split(/\s+/)[0]) - 30); jp.push(row({ id: 'jday', p: { d }, icon: '📖', title: fmtDay(d), sub: veil(h(`${j > 0 ? '…' : ''}${clip(raw.slice(j), 90)}`)), key: `sq-j-${d}` })); }
  out.push(group('Screens', pl, 'sq-pl'), group('Tasks', tk, 'sq-tk'), group('Repeats', rp, 'sq-rp'), group('The Floor', fl, 'sq-fl'), group('Habits & timers', hb, 'sq-hb'), group('Templates', tp, 'sq-tp'), group('Journal', jp, 'sq-jp'));
  const r = out.filter(Boolean).join('');
  return r || `<p class="hint sq-none">Nothing for “${h(Q.trim())}”.</p>`;
}
SCREENS.search = {
  title: () => 'Search',
  render() {
    setTimeout(() => { const i = document.querySelector('#view [data-in="sq"]'); if (i && document.activeElement !== i && !Q) i.focus(); }, 120);
    const recent = (S.ui.sq || []).slice(0, 6);
    return `<div class="sq-box" data-key="sq-box"><input class="in" type="search" data-in="sq" value="${h(Q)}" placeholder="Tasks, pages, habits, screens" autocomplete="off" enterkeyhint="search"></div>
      ${!Q && recent.length ? `<div class="chips flat" data-key="sq-rec" style="margin:0 0 12px">${recent.map(x => `<button class="chip" data-act="sq-q" data-v="${h(x)}">${h(x)}</button>`).join('')}</div>` : ''}
      <div data-key="sq-res" class="sq-res">${results(Q) || group('Go to', PLACES.filter(x => SCREENS[x[0]]).map(([id, i, t]) => row({ id, icon: i, title: h(t), key: `sq-g-${id}` })), 'sq-go')}</div>
      ${note(S.settings.stealth ? 'Stealth is on: journal lines stay blurred here, and private names show only as their alias.' : '')}`;
  },
};
let sqT = 0;
// Cleared: the Go to list and recent searches come back (a full redraw, as on open).
INPUT.sq = el => { Q = el.value; clearTimeout(sqT); sqT = setTimeout(() => { const r = document.querySelector('#view [data-key="sq-res"]'), hit = results(Q); if (!hit) { app.render(); return; } if (r) r.innerHTML = hit; }, 120); };
ACT['sq-q'] = el => { Q = el.dataset.v; app.render(); };
ACT['sq-tab'] = el => app.go(el.dataset.tab);
document.addEventListener('click', e => { if (Q.trim().length >= 2 && e.target.closest?.('#view [data-key="sq-res"] [data-act]')) { S.ui.sq = [Q.trim(), ...(S.ui.sq || []).filter(x => x !== Q.trim())].slice(0, 8); save({ quiet: true }); } }, true);

/* ---------- achievements ---------- */
// Earned from what really happened. Each has a goal; the first time it's met: confetti, once.
function counts() {
  const D = since(); let tasks = 0, gym = 0, study = 0, onTime = 0, pages = 0, wordsN = 0;
  const run = { floor: [0, 0], sleep: [0, 0], protein: [0, 0], duty: [0, 0], score: [0, 0], journal: [0, 0] };
  const bump = (k, ok) => { const r = run[k]; r[0] = ok ? r[0] + 1 : 0; r[1] = Math.max(r[1], r[0]); };
  for (const d of [...D].reverse()) {
    const x = fx(d), r = peekDay(d);
    tasks += (r?.tasks || []).filter(t => r.c?.[`t:${t.id}`]).length;
    if (x.gym) gym++; study += x.study || 0;
    if (d < today()) { bump('floor', floorPct(d) >= 1); bump('sleep', x.sleep != null && x.sleep >= 7); bump('protein', x.protein >= (+S.settings.proteinGoal || 140)); bump('score', (score(d)?.v || 0) >= 75); }
    if (x.att === 'in' || x.att === 'missed') bump('duty', x.att === 'in');
    bump('journal', written(d)); if (written(d)) { pages++; wordsN += words(d); }
    if (r?.c) onTime += Object.values(r.c).filter(v => v === 'ok').length;
  }
  return { tasks, gym, study: Math.round(study / 60), onTime, pages, words: wordsN, run };
}
const ACH = [
  ['t1', '✅', 'First one down', 'Tick a planned task', c => [c.tasks, 1]],
  ['t50', '🗂', 'Fifty done', '50 planned tasks ticked', c => [c.tasks, 50]],
  ['t250', '🏗', 'The builder', '250 planned tasks ticked', c => [c.tasks, 250]],
  ['ot10', '⏰', 'On the clock', '10 blocks started on time', c => [c.onTime, 10]],
  ['fl7', '🧱', 'Floor week', 'The whole Floor, 7 days in a row', c => [c.run.floor[1], 7]],
  ['fl30', '🏛', 'Foundation', 'The whole Floor, 30 days in a row', c => [c.run.floor[1], 30]],
  ['sl7', '😴', 'Slept like a doctor', '7 h or more, 7 nights in a row', c => [c.run.sleep[1], 7]],
  ['pr7', '🥩', 'Protein week', 'Protein goal 7 days in a row', c => [c.run.protein[1], 7]],
  ['gy10', '🏋️', 'Gym regular', '10 gym sessions', c => [c.gym, 10]],
  ['gy50', '🦍', 'Gym rat', '50 gym sessions', c => [c.gym, 50]],
  ['du20', '🩺', 'Showing up', '20 duty days in a row, none missed', c => [c.run.duty[1], 20]],
  ['st50', '📚', 'Fifty hours', '50 hours of NEET PG study', c => [c.study, 50]],
  ['st300', '🎯', 'Three hundred', '300 hours of NEET PG study', c => [c.study, 300]],
  ['jn7', '✍️', 'Seven pages', 'Write 7 nights in a row', c => [c.run.journal[1], 7]],
  ['jw10k', '📖', 'Ten thousand words', '10,000 words in your journal', c => [c.words, 10000]],
  ['sc5', '🔥', 'High-functioning', 'Day score 75+ five days in a row', c => [c.run.score[1], 5]],
];
let achMemo = { at: 0, v: null };
export function achievements(force) {
  if (!force && achMemo.v && Date.now() - achMemo.at < 6e4) return achMemo.v;
  const c = counts(), got = S.ui.ach || {};
  const v = ACH.map(([id, icon, name, desc, f]) => { const [n, goal] = f(c); return { id, icon, name, desc, n: Math.min(n, goal), goal, done: n >= goal, at: got[id] || null }; });
  achMemo = { at: Date.now(), v }; return v;
}
// Called after renders (throttled): a newly met one is stored, celebrated once.
let lastChk = 0;
export function checkAch() {
  if (Date.now() - lastChk < 9e4) return; lastChk = Date.now();
  setTimeout(() => {
    if (sheetOpen() || toastBusy()) { lastChk = Date.now() - 8e4; return; } // celebrate after, never over a sheet or another message
    const L = achievements(true), got = S.ui.ach ||= {}, first = !Object.keys(got).length, fresh = L.filter(a => a.done && !got[a.id]);
    if (!fresh.length) return;
    for (const a of fresh) got[a.id] = today(); commit();
    if (first && fresh.length > 2) return; // earned before this version: recorded quietly
    confetti(); haptic(2); toast(`🏆 ${fresh[0].name}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`);
  }, 1500);
}
SCREENS.ach = {
  title: () => 'Achievements',
  render() {
    const L = achievements(), n = L.filter(a => a.done).length;
    return `${stats([[`${n}/${L.length}`, 'earned'], [L.filter(a => !a.done && a.n / a.goal >= 0.5).length, 'over halfway']])}
      <div class="ach-g" data-key="ach-g">${L.map(a => `<div class="ach${a.done ? ' on' : ''}" data-key="ach-${a.id}"><span class="ach-i">${a.icon}</span><b>${h(a.name)}</b><small>${h(a.desc)}</small>${a.done ? `<em>${a.at ? fmtDay(a.at) : 'Earned'}</em>` : `<i class="ach-bar"><i style="width:${(a.n / a.goal * 100).toFixed(1)}%"></i></i><em class="num">${a.n.toLocaleString('en-IN')}/${a.goal.toLocaleString('en-IN')}</em>`}</div>`).join('')}</div>
      ${note('Counted from your own days since you started: ticks, timers, PG27 duty and study, sleep, meals, the Floor and your pages.')}
      ${related([['year', null, '📅', 'Your year'], ['self', null, '🪞', 'Self-analysis']])}`;
  },
};

/* ---------- your year ---------- */
// Every day's score as a square (Monday rows down, weeks across), then the trends behind it.
SCREENS.year = {
  title: () => 'Your year',
  render() {
    const T = today(), start = addDays(T, -363 - ((parseD(T).getDay() + 6) % 7)), cells = [];
    setTimeout(() => { const y = document.querySelector('#view .yr'); if (y) y.scrollLeft = y.scrollWidth; }, 30); // newest weeks in view
    const sc = []; for (let d = start; d <= T; d = addDays(d, 1)) { const v = d >= S.settings.start ? score(d)?.v ?? null : null; sc.push(v); cells.push(`<i class="y${v == null ? 'n' : v >= 85 ? 4 : v >= 70 ? 3 : v >= 50 ? 2 : 1}"${v != null ? ` ${go('sa-day', { d })} title="${fmtDay(d)}: ${v}"` : ''}></i>`); }
    const got = sc.filter(v => v != null), avgV = got.length ? Math.round(got.reduce((a, b) => a + b, 0) / got.length) : null;
    const months = []; for (let i = 0; i < cells.length; i += 7) { const d = addDays(start, i); if (parseD(d).getDate() <= 7) months.push(`<span style="grid-column:${i / 7 + 1}">${parseD(d).toLocaleString('en', { month: 'short' })}</span>`); }
    // weekly Doctor-score trend, 12 weeks
    const W = [...Array(12)].map((_, i) => { const L = days(7, addDays(T, -7 * (11 - i))).map(d => score(d)?.v).filter(v => v != null); return L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : null; });
    // protein streak, best study hours
    let pr = 0, prBest = 0, run = 0; const PG = +S.settings.proteinGoal || 140;
    for (const d of [...since()].reverse()) { if (d === T) break; run = fx(d).protein >= PG ? run + 1 : 0; prBest = Math.max(prBest, run); } pr = run;
    const hs = Array(24).fill(0);
    for (const d of days(42)) { for (const [a, b] of pgDay(d)?.study?.blocks || []) for (let m = a; m < b; m += 15) hs[Math.floor(m / 60) % 24] += Math.min(15, b - m); } // the last piece only as long as it is
    const best = hs.indexOf(Math.max(...hs));
    return `${stats([[avgV ?? '–', 'average score', scoreTone(avgV)], [got.filter(v => v >= 75).length, 'days 75+', 'good-t'], [pr, `protein days in a row · best ${prBest}`], [Math.max(...hs) ? `${best % 12 || 12}${best < 12 ? 'a' : 'p'}` : '–', 'best study hour']])}
      ${card(`<div class="yr" data-key="yr"><div class="yr-m">${months.join('')}</div><div class="yr-g">${cells.join('')}</div></div><div class="yr-k"><span>Less</span><i class="y1"></i><i class="y2"></i><i class="y3"></i><i class="y4"></i><span>More</span></div>`, 'yr-c')}
      ${sec('Day score, week by week', 'yr-w', '12 weeks')}${card(line(W, { color: 'var(--accent)', fmt: v => v, label: i => i === 11 ? 'This week' : `Week to ${fmtDay(addDays(T, -7 * (11 - i)))}` }), 'yr-wl')}
      ${Math.max(...hs) ? `${sec('When you study', 'yr-h', 'PG27, 6 weeks')}${card(hours(hs, { color: 'var(--blue)', tip: v => dur(v) }), 'yr-hh')}` : ''}
      ${note(`Each square is a day's score (sleep, duty, study, gym, food, the Floor, habits, screens). Tap one for the day. ${Math.max(...hs) ? `Your most-studied hour is ${best % 12 || 12}${best < 12 ? ' am' : ' pm'}: guard it.` : ''}`)}
      ${related([['ach', null, '🏆', 'Achievements'], ['self', null, '🪞', 'Self-analysis']])}`;
  },
};

/* ---------- journal: writing, mood, export ---------- */
SCREENS.jstats = {
  title: () => 'Writing & mood',
  render() {
    const D = days(30), mood = D.map(d => peekDay(d)?.mood ?? null), W = D.map(d => written(d) ? words(d) : null);
    const all = since().filter(written), total = all.reduce((a, d) => a + words(d), 0), longest = all.reduce((b, d) => words(d) > (b ? words(b) : 0) ? d : b, null);
    const byMood = [1, 2, 3, 4, 5].map(m => { const L = since().filter(d => peekDay(d)?.mood === m).map(d => score(d)?.v).filter(v => v != null); return L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : null; });
    return `${stats([[jStreak(), 'nights in a row'], [all.length, 'pages'], [total.toLocaleString('en-IN'), 'words'], [all.length ? Math.round(total / all.length) : '–', 'words a page']])}
      ${sec('Mood', 'js-m', '30 days · 1 drained to 5 locked in')}${card(line(mood, { dayList: D, color: 'var(--violet)', fmt: v => ['', '😩', '😔', '😐', '🙂', '🔥'][v] || v }), 'js-ml')}
      ${byMood.some(v => v != null) ? card(`<p class="small" style="margin:0 0 8px">Your day score by the mood you logged:</p><div class="js-bm">${byMood.map((v, i) => `<span><b class="num ${scoreTone(v)}">${v ?? '–'}</b><small>${['😩', '😔', '😐', '🙂', '🔥'][i]}</small></span>`).join('')}</div>`, 'js-bm') : ''}
      ${sec('Words a night', 'js-w', '30 days')}${card(bars(W, { dayList: D, color: 'var(--accent)', tip: v => `${v} words` }), 'js-wb')}
      ${longest ? group('', [row({ id: 'jday', p: { d: longest }, icon: '🏔', title: 'Your longest page', sub: `${fmtDay(longest)} · ${words(longest)} words`, key: 'js-long' })], 'js-l') : ''}
      <button class="btn block" data-act="j-export" data-key="js-x">⬇︎ Export your journal (text file)</button>
      ${note(`The export stays on this phone until you share it: every page, with the day's own lines and your answers.${S.settings.privLocal ? ' Private notes are local, so they are included from this phone only.' : ''}`)}`;
  },
};
ACT['j-export'] = async () => {
  const L = since().filter(written).reverse();
  if (!L.length) { toast('Nothing written yet'); return; }
  const txt = `DayPulse journal · exported ${fmtDay(today())}\n\n` + L.map(d => `${DOW[parseD(d).getDay()]} ${fmtDay(d)}${peekDay(d)?.mood ? ` · mood ${peekDay(d).mood}/5` : ''}\n${'-'.repeat(30)}\n${story(d) ? `${story(d)}\n\n` : ''}${textOf(d)}\n`).join('\n');
  const name = `journal-${today()}.txt`, file = new File([txt], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Journal' }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${plural(L.length, 'page')} exported`);
};
// Tonight's question: rotates by date, aimed at the person you're building.
export const PROMPTS = ['What did you do today that the doctor you want to be would also have done?', 'Where did the day slip, and what was the minute before it?', 'What are you avoiding, and what is the smallest first step?', 'What did your body need today, and did it get it?', 'Who did you show up for today?', 'What will make tomorrow\'s first hour easy?', 'What did you learn on the ward today that you\'ll want in the exam?', 'When did you feel most like yourself today?', 'What drained you, and what refilled you?', 'If tomorrow goes perfectly, what happens at 7 am?', 'What are you proud of that nobody saw?', 'What would you tell a friend who had your day?'];
export const promptOf = d => PROMPTS[Math.floor(parseD(d).getTime() / 864e5) % PROMPTS.length];

/* ---------- one-time tips ---------- */
const TIPS = { swipe: 'Swipe a task right to tick it, left for later. Hold it (or tap ⋯) for everything else: focus, checklist, move, duplicate.', type: 'Type it in one line: “Gym 6:30pm 75m tomorrow” fills the time, length and day for you.', blocks: 'The 🗓 button shows today as time blocks: tap any block to mark it on time, late or missed.' };
export const tipCard = id => TIPS[id] && !S.ui.tips?.[id] ? `<div class="card tip" data-key="tip-${id}"><span class="em">💡</span><p class="small">${TIPS[id]}</p><button class="link small" data-act="tip-ok" data-id="${id}">Got it</button></div>` : '';
export const nextTip = () => Object.keys(TIPS).find(k => !S.ui.tips?.[k]) || null;
ACT['tip-ok'] = el => { S.ui.tips = { ...(S.ui.tips || {}), [el.dataset.id]: 1 }; haptic(); commit(); };

/* ---------- app badge: what's left today ---------- */
let badgeN = -1;
export function badge() {
  if (!('setAppBadge' in navigator)) return;
  const d = today(), n = tasksOn(d).filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !isDone(d, t.key) && !peekDay(d)?.c?.[`x:${t.key}`]).length;
  const v = S.settings.badge === false ? 0 : n; if (v === badgeN) return; badgeN = v;
  (v ? navigator.setAppBadge(v) : navigator.clearAppBadge?.())?.catch?.(() => {});
}

/* ---------- accent colour ---------- */
export const ACCENTS = [['teal', '#4fd1c5'], ['blue', '#4c9aff'], ['violet', '#a78bfa'], ['pink', '#ff6fa8'], ['orange', '#ff9f43'], ['green', '#34d399']];
export function applyAccent() {
  const c = ACCENTS.find(x => x[0] === S.settings.accent)?.[1], st = document.documentElement.style;
  if (!c || S.settings.accent === 'teal') { st.removeProperty('--accent'); st.removeProperty('--accent-2'); st.removeProperty('--accent-soft'); return; }
  st.setProperty('--accent', c); st.setProperty('--accent-2', c); st.setProperty('--accent-soft', `color-mix(in srgb, ${c} 18%, transparent)`);
}
ACT['accent'] = el => { S.settings.accent = el.dataset.v; touch('settings'); applyAccent(); haptic(2); commit(); };
export const accentRow = () => `<div class="acc-row" data-key="acc">${ACCENTS.map(([k, c]) => `<button class="acc${(S.settings.accent || 'teal') === k ? ' on' : ''}" data-act="accent" data-v="${k}" style="--c:${c}" aria-label="${k}"></button>`).join('')}</div>`;

/* ---------- what's new ---------- */
const NEW = [['🔍', 'Zoom the Flow, planned vs took', 'Flow has − and ＋ (or pinch): Compact, Normal, Detailed, Hour by hour; from Detailed up everything is drawn to scale. Each pill is the time you planned; the colour fills to how long it really took, and a red tail hangs below for minutes over. Took on plan is green, a little over amber, well over red.'],
  ['🛵', 'Order dinner on time', 'Give Dinner (or any meal) a time and turn on "I order it in": an alarm and a NOW card say "Order dinner now" that many minutes early, and Ordered stops the asking. The Dinner preset in Repeats sets it up in one tap.'],
  ['🔗', 'One day in both apps', 'PG27\'s Flow now shows your DayPulse day (routines, brush, shower, gym, dinner) with their colours, and its study blocks show here in Flow, with what\'s in them and how much got done. Tick or order in either app; the other catches up on its next sync. Plan it for me in PG27 keeps clear of your dinner and gym.'],
  ['📉', 'Quit plans, your way', 'Control → a quit plan for cigarettes or J\'s. Stages you can change, skip, reorder or add: not with people → taper alone → gum + cigarettes → gum only → gum down → quit; for J\'s, alone only → darts instead → taper → quit. Each stage has its weeks, its allowance stepping down, gum pieces a day and "alone only".'],
  ['🫧', 'Nicotine gum, logged', 'A Gum button on the plan card logs a piece (2 or 4 mg; the plan screen works out which suits your mornings) against the stage\'s allowance.'],
  ['🤫', 'Quiet', 'Told people you\'ve quit while you taper on your own? Quiet keeps that habit off the widget, the Watch and the weekly image, and NOW says "your plan" without naming it.'],
  ['📖', 'What works, in plain words', 'Control → What works for quitting: cutting down vs a quit day, gum strength and timing, withdrawal, weight, J\'s, medicines, slips. Information, not a prescription.'],
  ['📊', 'A deeper Control', 'Plan cards on top, This week vs last week by the same day for every habit, and Go deeper links to triggers, danger hours and money.'],
  ['📌', 'Rules for tomorrow', 'Decided something at night ("from tomorrow, no J\'s with people, only darts")? Write it in Shutdown or on Today after 8 pm. Next morning it opens Today and NOW, sits on the "who with?" sheet, and a log that breaks it asks you first, with Undo. Insights → Rules keeps the record.'],
  ['↩️', 'Back goes one step', 'A screen opened from Settings (Change history, Good and bad habits, Data check, What\'s new) now opens on top, and Back returns you to Settings, not all the way to Today.'],
  ['🕘', 'The whole change history', 'Settings → Change history keeps every change, not just the last few: taps, Shortcut logs, health data, timers that started themselves and syncs from your iPad, each with when and exactly what changed (before → after). Undo any change you made, even days later and after closing the app; undo the undo to put it back. Kept on this phone, up to the last 1,500.'],
  ['⚡', 'Undo that answers at once', 'The toast\'s Undo now goes the moment you tap it, and saving no longer copies all your data twice on every tap.'],
  ['⚖️', 'Good and bad habits', 'Insights → Good and bad habits. Every timer is good, neutral or a time sink, your choice: the gang and poker start as time sinks (1h and 30 min a day are fine). Past the allowance, the day score drops; What makes a good day tags each line good habit, bad habit or time sink, and the Map shows good time against time sinks.'],
  ['📊', 'A widget that tells you something', 'The large widget now shows you against your own usual by this time of day (▲ more / ▼ fewer than your normal by now), when the next one fits your pace with a countdown, screens and study today, and your main habit\'s last 7 days with the money. Copy the widget script once more (Settings → Widgets & Shortcuts → 6): from then on it updates itself.'],
  ['🔁', 'Shortcut taps and the widget agree', 'A log you delete or move here no longer stays counted on the widget. If this phone is signed out or can\'t sync, a banner at the top says so, since Shortcut taps can\'t reach it until then.'],
  ['⌚', 'Apple Watch: one-tap timers', 'Add DP Watch to your watch face (Settings → Widgets & Shortcuts). One tap shows today\'s list; pick one and its timer starts in DayPulse from that moment, with an Apple countdown on the Watch for its planned minutes. Done and Stop on the Watch stop it here too.'],
  ['↩️', 'Every action can be undone', 'Start, Done, Tomorrow, Focus and the rest from a task\'s menu are in Undo now, and "Tomorrow" / "Skipped" keep their Undo button.'],
  ['🕑', 'Later · in 30 min fixed', 'It saved the new time in a way that read as 2 am. Now it comes back when you said.'],
  ['🚀', 'Starts cleanly, updates on your tap', 'A start screen until the page is ready, so no more black screen. A new version now waits and shows "New version ready · Update" at the top (or Settings → Check for updates); it also updates itself while the app is in the background. If a start ever fails, DayPulse repairs itself; your data stays put.'], ['🎙️', 'Siri: start a routine', 'Settings → Widgets & Shortcuts → Siri: "Hey Siri, start morning routine" opens DayPulse with the player running. "Start wind-down" at night. The live widget shows the step you\'re on and its countdown.'], ['🌱', 'What helped', 'Insights → What helped: of what you do on purpose (a top 3, a call, the shutdown, the gym, study), which your better days had. Your own days only.'], ['💾', 'Backups', 'Settings → Data: save everything to Files in one tap. Now reminds you when the last copy is a week old.'], ['🔠', 'Text size', 'Settings → Large or Larger, for every page and sheet.'], ['🤝', 'People', 'Who you want to hear from, and how often (Mom every 2 days, a friend weekly). When it has been too long, NOW says Call Mom; one tap logs it. Insights → People: who is due, talked, texted or met, today or yesterday, and a one-tap call.'], ['🧺', 'Room & laundry', 'Insights → Room, laundry & nights: laundry every 4 days, sheets weekly and a 10-minute room reset at night, each with when it was last done and how often it really happens. Your room Floor items over 14 days.'], ['🌙', 'Wind-down', 'Half an hour before your shutdown: night Floor items, brush, phone on the charger, lights down. The player runs it step by step and logs your shutdown at the end. Shows whether nights with it end on time more often.'], ['🥇', 'Top 3', 'Each morning NOW asks for today\'s three that matter, in 60 seconds. They sit at the top of To do with a 2-minute Start, and NOW keeps the next one in front of you all afternoon.'], ['🔀', 'If-then plans', '"If duty ends, then shower, eat, one sprint." Write it once; when the moment comes NOW shows it, and Insights › If-then plans counts how often it holds.'], ['🛟', 'Two-minute rescue', 'A repeat missed twice in a row comes back as "just 2 minutes of it". Stopping after two minutes is fine.'], ['🎯', 'Focus score', 'The day\'s follow-through out of 100: done, the top 3, on time and the phone. On To do from noon, with 14 days in Insights.'], ['🗓️', 'Sunday plan', 'Three goals and your gym days for next week; a gym day with no gym by 4 pm gets a reminder.'], ['🖼', 'Your week as an image', 'A week\'s screen › Share as an image: one picture of the week to keep or send. Habits only by their alias; the private one never.']];
// A quiet card on Today until opened or dismissed; never a pop-up over what you're tapping.
const NEWK = '9.24';
const isNewUser = () => !S.settings.start || S.settings.start >= today(); // brand-new: nothing is "new" yet
export const newCard = () => S.ui.seenNew === NEWK || isNewUser() ? '' : `<div class="card tip wn-card" data-key="wn-card"><span class="em">✨</span><p class="small"><b>New in ${h(APP_VERSION.v)}</b> · one day shared by DayPulse's and PG27's Flow, zoom, planned vs took in colour, and a reminder to order dinner on time.</p><button class="link small" data-act="wn-open">See what's new</button><button class="link small dim" data-act="wn-x" aria-label="Dismiss">✕</button></div>`;
ACT['wn-x'] = () => { S.ui.seenNew = NEWK; commit(); };
export function whatsNew(force, o = {}) {
  if (!force && (S.ui.seenNew === NEWK || isNewUser())) return;
  S.ui.seenNew = NEWK; commit();
  openSheet(() => `<h3>New in ${h(APP_VERSION.v)}</h3><div class="wn" data-key="wn">${NEW.map(([i, t, s]) => `<div class="wn-r"><span>${i}</span><div><b>${t}</b><p>${s}</p></div></div>`).join('')}</div><button class="btn primary block" data-act="wn-ok">Let's go</button>`, o);
}
ACT['wn-ok'] = () => closeSheet();
ACT['wn-open'] = () => whatsNew(true);
