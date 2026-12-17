// NEET PG, from what PG27 shares each save: questions against your daily goal (Q-bank and PYQ
// sessions ask for the count when they end), 50/10 sprints, the mock-test trend with where the
// marks go, and revisions due today. Studying stays in PG27; this shows the day and starts it.
import { S, h, today, addDays, fmtDay, plural, dur } from '../core.js';
import { SCREENS } from '../nav.js';
import { card, sec, note, bars, line, stats, group, row, pct } from './kit.js';
import { pgToday, pgUrl, pgLinked, pgLive } from '../pg27.js';

export const neet = (d = today()) => { const g = pgToday(d); return g && (g.q || g.tests || g.due) ? g : null; };
const link = (k, t, cls = '') => `<a class="btn sm${cls ? ` ${cls}` : ''}" href="${pgUrl(k)}">${t}</a>`;
// The last test against the average of the three before it, in points of percentage.
export function testTrend(T = neet()?.tests || []) {
  if (!T.length) return null;
  const last = T[T.length - 1], prev = T.slice(-4, -1), avg = prev.length ? prev.reduce((a, x) => a + x.f, 0) / prev.length : null;
  return { last, avg, delta: avg == null ? null : Math.round((last.f - avg) * 100), n: T.length };
}
export function neetCards() {
  const g = neet(); if (!g) return '';
  const Q = g.q || {}, goal = Q.goal || 0, T = g.tests || [], tr = testTrend(T), W = g.weak || [], D = g.due || {};
  const qCard = goal || Q.n ? `${sec('Questions today', 'nq', goal ? `goal ${goal}` : '')}${card(`<div class="hstack"><b class="num" style="font-size:28px">${Q.n || 0}</b><span class="muted">${goal ? `of ${goal}` : 'questions'}</span><span class="grow"></span>${Q.c != null ? `<b class="num ${Q.c >= 0.7 ? 'good-t' : Q.c < 0.5 ? 'bad-t' : 'warn-t'}">${pct(Q.c)}</b><small class="muted">&nbsp;right</small>` : ''}</div>
      ${goal ? `<div class="ic-bar"><i style="width:${Math.min(100, (Q.n || 0) / goal * 100).toFixed(1)}%"></i></div>` : ''}
      ${Q.week?.some(Boolean) ? bars(Q.week, { goal: goal || null, dayList: [...Array(7)].map((_, i) => addDays(today(), i - 6)), color: 'var(--blue)', ht: 90, tip: v => `${v} questions` }) : ''}
      <p class="small muted" style="margin:6px 0 10px">${g.sp ? `${plural(g.sp, 'sprint')} of 50 minutes today. ` : ''}A Q-bank or PYQ session in PG27 asks for the count when it ends.</p>
      <div class="hstack">${link('focus:qbank-sp', '▶︎ 50/10 sprints', 'primary')}${link('focus:qbank', 'Q-bank')}${link('focus:pyq', 'PYQs')}</div>`, 'nq-c')}` : '';
  const tCard = T.length ? `${sec('Tests', 'nt', `last ${T.length}`)}${card(`<div class="hstack"><span class="grow"><b>${pct(tr.last.f)}</b> <span class="muted small">last, ${fmtDay(tr.last.d)}</span></span>${tr.delta != null ? `<b class="num ${tr.delta >= 0 ? 'good-t' : 'bad-t'}">${tr.delta >= 0 ? '↑' : '↓'}${Math.abs(tr.delta)}</b><small class="muted">&nbsp;vs the 3 before</small>` : ''}</div>
      ${T.length >= 2 ? line(T.map(x => Math.round(x.f * 100)), { ht: 110, color: 'var(--blue)', fmt: v => `${v}%`, tip: v => `${v}% of max`, label: i => fmtDay(T[i].d) }) : ''}`, 'nt-c')}
    ${W.length ? group('Where the marks go', W.map((x, i) => row({ key: `nw-${i}`, icon: i ? '•' : '🎯', title: h(x.sj), sub: `${x.lost} marks lost to wrong answers${x.acc != null ? ` · ${pct(x.acc)} right` : ''}`, value: '' })), 'nw') : ''}` : '';
  const dCard = D.n ? card(`<div class="hstack"><span class="em">🔁</span><span class="grow"><b>${plural(D.n, 'revision')} due today</b><small class="muted" style="display:block">${D.over ? `${D.over} overdue · ` : ''}about ${dur(D.m)}</small></span>${link('revs', 'Open')}</div>`, 'nd') : '';
  return `${dCard}${qCard}${tCard}`;
}
// NOW: revisions piling up, the question goal in the evening, and the weakest subject after a test.
export function neetMoves(add, d, H, M, busy) {
  const g = neet(d); if (!g || busy || pgLive()) return;
  const D = g.due || {}, Q = g.q || {}, W = g.weak || [];
  if (D.over >= 3 && H >= 7 && H < 22) add({ k: `revs-${d}`, pri: 49, icon: '🔁', tag: `${D.over} overdue`, title: `Clear ${plural(D.n, 'revision')} · about ${dur(D.m)}`,
    why: 'Revisions are what turn watched into remembered; each day late makes the next one longer. The oldest first.', go: ['Open in PG27', () => { location.href = pgUrl('revs'); }] });
  if (Q.goal && H >= 18 && H < 23 && (Q.n || 0) < Q.goal) {
    const left = Q.goal - (Q.n || 0), w = W[0];
    add({ k: `qgoal-${d}`, pri: 47, icon: '❓', tag: `${Q.n || 0} of ${Q.goal}`, title: `${left} questions to today's goal`, why: `About ${dur(Math.round(left * 1.2))} at a minute and a bit each.${w ? ` Make them ${w.sj}: it cost you ${w.lost} marks in your last tests.` : ''}`,
      go: ['Start a sprint', () => { location.href = pgUrl('focus:qbank-sp'); }] });
  }
}
