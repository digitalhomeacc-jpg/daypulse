// The Journal: one page a night. The day writes its own first lines from the numbers; you add
// the win, what was hard, tomorrow's first move and anything else. Over time the pages are read
// back against the numbers: what you keep writing about, and what those days really looked like.
import { S, P, today, addDays, peekDay, day, stampDay, savePriv, active, showName, dur, hm, plural, qty, countOn, tracked } from './core.js';
import { fx, score, metricOf, showVal, qaText, answerOf, questions, visible, median } from './analysis.js';

// Your own words for the night: on this phone only while private notes are local.
export const pageOf = d => S.settings.privLocal ? P.jp?.[d] || '' : peekDay(d)?.debrief?.page || '';
export function setPage(d, v) {
  v = String(v || '').slice(0, 4000);
  if (S.settings.privLocal) { P.jp = { ...(P.jp || {}), [d]: v }; if (!v) delete P.jp[d]; savePriv(); }
  else { const r = day(d); r.debrief = { ...(r.debrief || {}), page: v }; }
  const r = day(d); r.debrief = { ...(r.debrief || {}), ed: Date.now() }; stampDay(d);
}
export const dbOf = d => peekDay(d)?.debrief || {};
// Everything written about a day: the debrief, the page and the answers to its questions.
export function textOf(d) {
  const x = dbOf(d), qa = questions(d).map(q => qaText(d, q.id)).filter(Boolean);
  return [x.win, x.hard, x.first, pageOf(d), ...qa].filter(Boolean).join(' \n ');
}
export const written = d => { const x = dbOf(d); return !!(x.at || x.win || x.hard || pageOf(d)); };
export const words = d => (textOf(d).match(/[\p{L}\p{N}']+/gu) || []).length;

// Nights written in a row, up to last night (tonight counts once it's written).
export function streak(d = today()) {
  let n = 0, x = written(d) ? d : addDays(d, -1);
  while (x >= S.settings.start && written(x)) { n++; x = addDays(x, -1); }
  return n;
}
export function pages(n = 120) {
  const out = []; for (let i = 0; i < n; i++) { const d = addDays(today(), -i); if (d < S.settings.start) break; if (written(d) || tracked(d)) out.push(d); }
  return out;
}

/* ---------- the day, in its own words ---------- */
const missed = a => !!a && a !== 'in' && a !== 'leave';
// Two or three plain sentences from the numbers. The private habit only while it's unlocked.
export function story(d) {
  if (d > today()) return '';
  const f = fx(d), s1 = [], s2 = [], s3 = [];
  if (f.sleep) s1.push(`Slept ${dur(f.sleep * 60)}`);
  if (f.wake != null) s1.push(`${s1.length ? 'up' : 'Up'} at ${hm(f.wake)}${f.late >= 30 ? ` (${dur(f.late)} later than usual)` : f.late <= -30 ? ` (${dur(-f.late)} earlier than usual)` : ''}`);
  if (f.att === 'in') s2.push(`on duty${f.duty ? ` ${dur(f.duty)}` : ''}`);
  else if (missed(f.att)) s2.push('missed duty');
  else if (f.att === 'leave') s2.push('on leave');
  if (f.study) s2.push(`studied ${dur(f.study)}`); else if (d < today()) s2.push('no study');
  if (f.gym) s2.push(f.sets ? `gym, ${plural(f.sets, 'set')}` : `gym ${dur(f.gymMin)}`);
  if (f.meals) s2.push(`${Math.round(f.protein)} g protein`);
  for (const hb of active('habits')) {
    if (!visible(hb)) continue;
    const n = countOn(d, hb.id); if (!n) continue;
    s3.push(`${hb.unit === 'min' ? dur(n) : qty(n)} ${showName(hb)}${+hb.cap && n > +hb.cap ? ' (over cap)' : ''}`);
  }
  if (f.screen >= 60) s3.push(`${dur(f.screen)} on screens`);
  if (f.urges) s3.push(`beat ${plural(f.urges, 'urge')}`);
  const cap = a => a.length ? a.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : '';
  return [cap(s1), cap(s2), cap(s3)].filter(Boolean).join(' ');
}

/* ---------- what you keep writing about ---------- */
// [id, icon, name, words, the number it's checked against]
export const THEMES = [
  ['tired', '😴', 'Tired', /\b(tired|exhaust\w*|sleepy|drained|no energy|fatigue\w*|overslept|slept late)\b/i, 'sleep'],
  ['duty', '🩺', 'Duty', /\b(duty|ward|posting|opd|casualty|hospital|rounds|hod|resident)\b/i, 'duty'],
  ['study', '📚', 'Study', /\b(stud(y|ied|ying)|neet|mcqs?|q-?bank|revis\w*|lectures?|marrow|prepladder|pyqs?|anki)\b/i, 'study'],
  ['missing', '💔', 'Missing someone', /\b(miss(ed|ing)? (her|him|someone|you)|lonely|loneliness|breakup|break-up|heartbreak|\bex\b)\b/i, 'mood'],
  ['stress', '🌪️', 'Stress', /\b(stress\w*|anxious|anxiety|panic\w*|worr(y|ied|ying)|overthink\w*|pressure|scared)\b/i, 'mood'],
  ['body', '🏋️', 'Gym & food', /\b(gym|lift\w*|workout|bench|squat\w*|deadlift\w*|protein|meals?|mess|diet|bulk\w*)\b/i, 'gym'],
  ['people', '👥', 'People', /\b(friends?|gang|party|poker|batch|roommates?|people)\b/i, 'score'],
  ['home', '🏠', 'Home & family', /\b(home|family|mom|mum|mummy|maa|dad|papa|shop|dukaan|brother|sister)\b/i, 'score'],
  ['phone', '📱', 'Phone', /\b(phone|insta\w*|reels?|youtube|scroll\w*|screens?)\b/i, 'screen'],
  ['proud', '🔥', 'Proud', /\b(proud|productive|good day|great day|finally|nailed|did it)\b/i, 'score'],
];
export const themeOf = id => THEMES.find(t => t[0] === id) || null;
// What you write about a day is about the night before it, so sleep here is that night's.
const SLEPT = { id: 'slept', n: 'Sleep the night before', i: '😴', good: 1, fmt: v => dur(v * 60), val: d => fx(d).sleep };
// The days you wrote about it, and those days against your other written days.
export function themeStats(id, n = 90) {
  const T = themeOf(id); if (!T) return null;
  const yes = [], no = [];
  for (let i = 0; i < n; i++) { const d = addDays(today(), -i); if (d < S.settings.start) break; const t = textOf(d); if (!t) continue; (T[3].test(t) ? yes : no).push(d); }
  const cmp = ['sleep', 'mood', 'score', 'slips', 'study', 'screen', 'duty', 'gym'].map(m => {
    const M = m === 'sleep' ? SLEPT : metricOf(m); if (!M) return null; const a = yes.map(M.val).filter(v => v != null), b = no.map(M.val).filter(v => v != null);
    if (a.length < 2 || b.length < 2) return null;
    const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
    const all = [...a, ...b], mu = all.reduce((x, y) => x + y, 0) / all.length, sd = Math.sqrt(all.reduce((x, y) => x + (y - mu) ** 2, 0) / all.length) || 1;
    return { m, M, a: ma, b: mb, na: a.length, nb: b.length, eff: (ma - mb) / sd * M.good };
  }).filter(c => c && Math.abs(c.eff) >= 0.1).sort((x, y) => Math.abs(y.eff) - Math.abs(x.eff));
  return { T, yes, no, cmp, lead: cmp.find(c => c.m === T[4]) || cmp[0] || null };
}
export function themes(n = 90) {
  return THEMES.map(T => ({ T, s: themeStats(T[0], n) })).filter(x => x.s.yes.length).sort((a, b) => b.s.yes.length - a.s.yes.length);
}
export const themeLine = c => !c ? '' : `${c.M.n}: ${showVal(c.M, c.a)} on those days vs ${showVal(c.M, c.b)} on the rest`;

// The page from a week, a month and three months back: what you were carrying then.
export function lookBack(d = today()) {
  return [[7, 'A week ago'], [30, 'A month ago'], [90, 'Three months ago']].map(([n, lab]) => ({ d: addDays(d, -n), lab })).filter(x => x.d >= S.settings.start && written(x.d));
}
export const medianWords = (n = 30) => median(pages(n).filter(written).map(words));
export { answerOf };
