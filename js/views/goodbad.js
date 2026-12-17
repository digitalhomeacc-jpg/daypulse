// Good and bad habits (9.20): every timer is good, neutral or a time sink, your choice. Time sinks get
// a daily allowance; past it, the day score drops and "What makes a good day" marks them. Counted
// habits (cigarettes, J's…) are bad habits with caps; the Floor and reps are the good ones.
import { S, h, today, active, habit, moment, showName, kindOf, allowOf, ownCap, countOn, dur, plural, touch } from '../core.js';
import { SCREENS } from '../nav.js';
import { ACT, commit } from '../act.js';
import { openSheet, refreshSheet, toast, haptic } from '../ui.js';
import { fx, pastDays, metricOf, factorOf, splitBy } from '../analysis.js';
import { stats, group, row, note, related, card } from './kit.js';

const say = t => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, 'gb-say');

const KIND = { good: ['🌱', 'Good', 'builds you'], neutral: ['◌', 'Neutral', 'neither'], bad: ['⏳', 'Time sink', 'costs you'] };
const ALLOW = [0, 15, 30, 45, 60, 90, 120, 180];
let openId = null;
// Minutes on one timer, today and over the last 14 finished days.
function mins(id) {
  const D = pastDays(14), v = D.map(d => fx(d).tm?.[id] || 0), t = fx(today()).tm?.[id] || 0;
  return { t, avg: D.length ? v.reduce((a, b) => a + b, 0) / D.length : 0, n: D.length, any: v.filter(x => x > 0).length, max: Math.max(0, ...v), v, D };
}
const factorFor = m => m.id === 'gang' ? factorOf('gang') : ['duty', 'study', 'gym', 'screen', 'sleep'].includes(m.id) ? factorOf(m.id) : factorOf(`m:${m.id}`);

SCREENS.gb = {
  title: () => 'Good and bad habits',
  render() {
    const x = fx(today()), D = pastDays(14), F = D.map(fx), M = active('moments');
    const sinkAvg = D.length ? F.reduce((a, y) => a + (y.sink || 0), 0) / D.length : 0, over = F.filter(y => y.sinkOver > 0).length;
    const s = splitBy(metricOf('score'), factorOf('sink'));
    const line = s.ok ? ` On days past an allowance your day score averaged <b class="bad-t">${Math.round(s.a)}</b>, against <b>${Math.round(s.b)}</b> on days with none.` : '';
    const tm = m => { const r = mins(m.id), al = allowOf(m), isBad = kindOf(m) === 'bad' && !ownCap(m.id);
      return row({ act: 'gb-open', data: `data-v="${h(m.id)}"`, key: `gb-${m.id}`, icon: h(m.icon || '⏺'), title: h(showName(m)),
        sub: `Today ${dur(r.t)}${isBad ? ` of ${al ? dur(al) : 'none'} allowed` : m.id === 'screen' && kindOf(m) === 'bad' ? ` · cap ${dur(+S.settings.screenCap || 90)}` : m.id === 'idle' && kindOf(m) === 'bad' ? ` · in Idle / Drift's cap` : ''} · ${dur(r.avg)} a day, 2 weeks`,
        value: isBad && r.t > al ? `<b class="bad-t">+${dur(r.t - al)}</b>` : '', chev: true }); };
    const by = k => M.filter(m => kindOf(m) === k);
    const hb = active('habits');
    return `${stats([[dur(x.good || 0), 'good time today', 'good-t'], [dur(x.sink || 0), 'time sinks today', x.sinkOver > 0 ? 'bad-t' : ''], [dur(sinkAvg), 'sinks a day, 2 wks'], [D.length ? `${over}/${D.length}` : '–', 'days over']])}
      ${say(x.sinkN ? `Time sinks took <b>${dur(sinkAvg)}</b> a day over the last ${plural(D.length, 'finished day')}${D.length ? `, and ${plural(over, 'day')} went past an allowance` : ''}.${line}` : 'No timer is marked as a time sink. Tap one below (the gang, poker, scrolling…) and give it an allowance.')}
      ${group('🌱 Good · what builds you', [...by('good').map(tm), row({ id: 'floor', key: 'gb-floor', icon: '🧼', title: 'The Floor', sub: `${active('floor').length} basics a day` }), row({ id: 'reps', key: 'gb-reps', icon: '⭐', title: 'Personality reps', sub: `${active('reps').length} reps` })], 'gb-good')}
      ${group('⏳ Time sinks · where the time goes', by('bad').map(tm), 'gb-bad')}
      ${group('🚫 Bad habits · counted against a cap', hb.map(b => { const n = countOn(today(), b.id), cap = +b.cap || 0; return row({ id: 'watch', p: { id: b.id }, key: `gb-h-${b.id}`, icon: h(b.icon), title: h(showName(b)), sub: `Today ${b.unit === 'min' ? dur(n) : n} of ${b.unit === 'min' ? dur(cap) : cap} allowed`, value: n > cap ? '<b class="bad-t">over</b>' : '' }); }), 'gb-hb')}
      ${group('◌ Neutral', by('neutral').map(tm), 'gb-neu')}
      ${note('Tap a timer to make it good, neutral or a time sink, and to set how much a day is fine. Time past an allowance lowers the day score, and time sinks are marked in What makes a good day. Screen Time keeps its own cap (Settings), so it is not counted twice.')}
      ${related([['ctx', { m: 'score' }, '⭐', 'What makes a good day'], x.sinkN ? ['ctx', { m: 'sink' }, '🧩', 'What leads to time sinks'] : null, ['self', null, '🪞', 'Self-analysis']])}`;
  },
};

function sheet() {
  const m = moment(openId); if (!m) return '<div class="empty">This timer is gone.</div>';
  const k = kindOf(m), al = allowOf(m), r = mins(m.id), F = factorFor(m), s = F ? splitBy(metricOf('score'), F) : null;
  const eff = !F ? '' : s.ok ? `Day score <b class="${s.a < s.b ? 'bad-t' : 'good-t'}">${Math.round(s.a)}</b> on days with ${h(F.yes.toLowerCase())}, vs <b>${Math.round(s.b)}</b> on days with none (${s.A.length} vs ${s.B.length} days).` : `What it does to your day score shows after 3 days with it and 3 without (${s.A.length} and ${s.B.length} so far).`;
  return `<div class="shead"><h3>${h(m.icon || '')} ${h(showName(m))}</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
    <p class="lead">Today ${dur(r.t)} · ${dur(r.avg)} a day over ${plural(r.n, 'day')} · on ${r.any} of them · longest ${dur(r.max)}</p>
    <div class="lbl">This timer is…</div>
    <div class="seg" data-key="gb-seg">${['good', 'neutral', 'bad'].map(v => `<button data-act="gb-kind" data-v="${v}" aria-pressed="${k === v}" aria-label="${h(showName(m))}: ${KIND[v][1].toLowerCase()}" class="${k === v ? 'on' : ''}">${KIND[v][0]} ${KIND[v][1]}</button>`).join('')}</div>
    ${k === 'bad' && !ownCap(m.id) ? `<div class="lbl" style="margin-top:14px">Fine up to, a day</div><div class="chips flat" data-key="gb-al">${ALLOW.map(v => `<button class="chip${al === v ? ' on' : ''}" data-act="gb-allow" data-v="${v}" aria-pressed="${al === v}" aria-label="${h(showName(m))}: ${v ? `${dur(v)} a day is fine` : 'no allowance'}">${v ? dur(v) : 'None'}</button>`).join('')}</div>
      <p class="hint">Past this, the day score drops, more the further past you go.${r.n ? ` Over the last 2 weeks: past ${al ? dur(al) : 'zero'} on ${r.v.filter(v => v > al).length} of ${r.n} days.` : ''}</p>` : ''}
    ${k === 'bad' && m.id === 'idle' ? `<p class="hint">Idle time already counts in Idle / Drift (cap ${dur(+habit('drift')?.cap || 0)} a day), so the time-sink part of the score leaves it out.</p>` : ''}
    ${k === 'bad' && m.id === 'screen' ? '<p class="hint">Screen Time already counts against its own cap (Settings → Screen Time cap), so the time-sink part of the score leaves it out.</p>' : ''}
    ${eff ? `<p class="hint" style="margin-top:12px">${eff}</p>` : ''}`;
}
const save = (msg) => { touch('lists'); commit(); refreshSheet(); haptic(); toast(msg); };
ACT['gb-open'] = el => { openId = el.dataset.v; openSheet(sheet); };
ACT['gb-kind'] = el => {
  const m = moment(openId); if (!m || kindOf(m) === el.dataset.v) return;
  m.kind = el.dataset.v; if (m.kind === 'bad' && m.allow == null && !ownCap(m.id)) m.allow = 60;
  save(`${showName(m)}: ${KIND[m.kind][1].toLowerCase()}${m.kind === 'bad' && !ownCap(m.id) ? ` · ${allowOf(m) ? `${dur(allowOf(m))} a day is fine` : 'none is fine'}` : ''}`);
};
ACT['gb-allow'] = el => { const m = moment(openId); if (!m || allowOf(m) === +el.dataset.v) return; m.allow = +el.dataset.v; save(`${showName(m)}: ${m.allow ? `${dur(m.allow)} a day is fine` : 'no allowance'}`); };
ACT['gb'] = () => import('../nav.js').then(n => n.push('gb'));
