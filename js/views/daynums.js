// "Your day in numbers": the waking day (wake after the main sleep to the planned sleep) as a
// labelled bar, so far (wake to now) by group, the rest (now to sleep) by planned thing plus the
// free time, and the study check. The same numbers PG27's "Your day" shows (they come from here).
import { h, dur, hm, today } from '../core.js';
import { toast } from '../ui.js';
import { ACT } from '../act.js';
import { pgUrl } from '../pg27.js';
import { dayNumbers, DN_LABEL } from '../playbooks.js';

const ORDER = ['duty', 'study', 'gym', 'routine', 'nap', 'other', 'unlogged'];
const span = (a, b) => `${hm(a)}–${hm(b)}`;
export function dayNumsHtml(d) {
  if (d > today()) return '';
  let N; try { N = dayNumbers(d); } catch (e) { console.warn(e); return ''; }
  if (!N || N.bed - N.wake < 60) return '';
  const L = N.bed - N.wake, pct = m => ((m - N.wake) / L * 100).toFixed(2), isT = d === today();
  const bar = N.segs.map(([a, b, k]) => `<button class="dnum-s dnum-${k}" style="left:${pct(a)}%;width:${((b - a) / L * 100).toFixed(2)}%" data-act="dnum-seg" data-v="${h(`${DN_LABEL[k] || k} · ${span(a, b)} · ${dur(b - a)}`)}" aria-label="${h(`${DN_LABEL[k] || k} ${span(a, b)}`)}"></button>`).join('');
  const used = new Set(N.segs.map(x => x[2]));
  const legend = [...ORDER, 'task', 'free'].filter(k => used.has(k)).map(k => `<span><i class="dnum-${k}"></i>${DN_LABEL[k]}</span>`).join('');
  const P = N.past, R = N.rest, S2 = N.study;
  const row = (n, v, sub = '', cls = '') => `<div class="dnum-r ${cls}"><span>${n}${sub ? ` <small>${sub}</small>` : ''}</span><b class="num">${dur(v)}</b></div>`;
  const past = ORDER.filter(k => P.g[k] > 0).map(k => row(`<i class="dnum-${k}"></i>${DN_LABEL[k]}`, P.g[k]) + (k === 'other' && P.other?.length > 1 ? P.other.map(o => row(`<span class="dnum-sub">${h(o.n)}</span>`, o.m, '', 'dnum-in')).join('') : k === 'other' && P.other?.length === 1 ? '' : '')).join('').replace(`${DN_LABEL.other}</span>`, `${DN_LABEL.other}${P.other?.length === 1 ? ` <small>${h(P.other[0].n)}</small>` : ''}</span>`);
  const rest = R.items.map(x => row(`<i class="dnum-${x.k}"></i>${h(x.n)}`, x.m, span(x.a, x.b))).join('') + row('<i class="dnum-free"></i>Free', R.free, 'nothing planned');
  let chk = '';
  if (S2) {
    chk = `<div class="dnum-h">Study check <small>${S2.src === 'pg' ? "PG27's goal for today" : 'week target ÷ 7'}</small></div>
      <div class="dnum-r"><span>Target · done · left</span><b class="num">${dur(S2.target)} · ${dur(S2.done)} · ${dur(S2.left)}</b></div>
      <div class="dnum-r"><span>Fits before sleep <small>study blocks ahead + free time</small></span><b class="num">${dur(S2.fits)}</b></div>
      ${S2.short > 0 ? `<p class="dnum-warn"><b>${dur(S2.short)} won't fit before ${hm(N.bed)}.</b> Move it to tomorrow or lower today's target in PG27.</p><div class="dnum-bt"><a class="btn sm" href="${pgUrl('blk')}">Open Your day in PG27</a></div>` : S2.left ? '<p class="dnum-ok">✓ What\'s left fits before sleep.</p>' : '<p class="dnum-ok">✓ Today\'s study target is done.</p>'}`;
  }
  return `<details class="card dnum" data-key="dnum" open><summary><b>Your day in numbers</b><small>${isT ? `woke ${hm(N.wake)} · sleep ${hm(N.bed)}` : `${hm(N.wake)}–${hm(N.bed)}`}</small></summary>
    <div class="dnum-bar">${bar}${isT && N.now < N.bed ? `<b class="dnum-now" style="left:${pct(N.now)}%"></b>` : ''}</div>
    <div class="dnum-tk"><span>${hm(N.wake)}</span>${isT ? `<span>now ${hm(N.now)}</span>` : ''}<span>${hm(N.bed)}</span></div>
    <div class="dnum-leg">${legend}</div>
    <div class="dnum-h">So far today <small>${hm(N.wake)}–${isT ? `now ${hm(N.now)}` : hm(N.bed)}</small><b class="num">${dur(P.total)} awake</b></div>${past}
    ${isT && R.total > 0 ? `<div class="dnum-h">Rest of today <small>now till sleep at ${hm(N.bed)}</small><b class="num">${dur(R.total)}</b></div>${rest}` : ''}
    ${chk}</details>`;
}
ACT['dnum-seg'] = el => toast(el.dataset.v);
