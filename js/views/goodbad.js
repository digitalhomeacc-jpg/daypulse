// Good and bad habits (9.20): every timer is good, neutral or a time sink, your choice. Time sinks get
// a daily allowance; past it, the day score drops and "What makes a good day" marks them. Counted
// habits (cigarettes, J's…) are bad habits with caps; the Floor and reps are the good ones.
import { S, h, today, active, habit, moment, showName, kindOf, allowOf, ownCap, countOn, dur, plural, touch } from '../core.js';
import { SCREENS } from '../nav.js';
import { ACT, commit } from '../act.js';
import { openSheet, refreshSheet, toast, haptic } from '../ui.js';
import { fx, pastDays, metricOf, factorOf, splitBy, balance, goodBadMins } from '../analysis.js';
import { blueprintCard, startFor, collecting } from './dossier.js';
import { go, days, sec } from './kit.js';
import { stats, group, row, note, related, card } from './kit.js';

// Good minutes up, bad minutes down, 14 days: the balance that compounds.
export function balanceCard() {
  const L = days(14), V = L.map(goodBadMins), mx = Math.max(30, ...V.map(v => Math.max(v.good, v.bad))), W = 320, H = 120, mid = H / 2, bw = W / L.length;
  const net = V.reduce((a, v) => a + v.good - v.bad, 0), t = V[V.length - 1], tot = t.good + t.bad;
  const svg = `<svg class="gbal" viewBox="0 0 ${W} ${H}" role="img" aria-label="Good against bad, 14 days"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="rgba(214,226,236,.2)"/>
    ${V.map((v, i) => { const g = v.good / mx * (mid - 4), b = v.bad / mx * (mid - 4), x = (i * bw + 3).toFixed(1), w = (bw - 6).toFixed(1); return `<rect x="${x}" y="${(mid - g).toFixed(1)}" width="${w}" height="${g.toFixed(1)}" rx="2" fill="var(--good, #4ade80)" opacity="${i === V.length - 1 ? 1 : .75}"/><rect x="${x}" y="${mid}" width="${w}" height="${b.toFixed(1)}" rx="2" fill="var(--bad, #f07373)" opacity="${i === V.length - 1 ? 1 : .75}"><title>${dur(v.good)} good · ${dur(v.bad)} bad</title></rect>`; }).join('')}</svg>`;
  return card(`<div class="hstack"><span class="grow"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">COMPOUNDING BALANCE · 14 DAYS</div><div class="gb-net ${net >= 0 ? 'good-t' : 'bad-t'}">${net >= 0 ? '+' : '−'}${dur(Math.abs(net))}</div><small class="muted">good time minus what the bad habits and time sinks took</small></span></div>
    <div style="margin-top:10px">${svg}</div><div class="ticks"><span>2 weeks ago</span><span>today</span></div>
    ${tot ? `<div class="gb-split"><i style="flex:${t.good}" class="g"></i><i style="flex:${t.bad}" class="b"></i></div><div class="tiny muted" style="margin-top:4px">Today: <b class="good-t">${dur(t.good)}</b> good · <b class="bad-t">${dur(t.bad)}</b> bad</div>` : ''}`, 'gb-bal');
}
// One tap against each drain.
const topSink = () => active('moments').filter(m => kindOf(m) === 'bad').map(m => [m, fx(today()).tm?.[m.id] || 0]).sort((a, b) => b[1] - a[1])[0]?.[0];
function drainAct(F) {
  const id = F.id, btn = (l, v) => `<button class="btn sm" data-act="ds-start" data-v="${v}">${l}</button>`, sheetB = (l, m) => m ? `<button class="btn sm" data-act="gb-open" data-v="${h(m)}">${l}</button>` : '';
  if (id === 'sleep') return btn('Wind down', 'go:shut');
  if (id === 'late') return btn('Sleep', 'go:sleep');
  if (id === 'screen' || id === 'pscreen') return btn('Screen Time', 'go:screen');
  if (id === 'pover') return btn('Danger hours', 'go:danger');
  if (id === 'sink' || id === 'psink') return sheetB('Allowance', topSink()?.id);
  if (id === 'gang' || id === 'pgang') return sheetB('Allowance', 'gang');
  if (F.mom) return sheetB('Allowance', F.mom);
  return `<button class="btn sm" ${go('ctx', { m: 'score' })}>Why</button>`;
}
export function liftDrain() {
  const B = balance(), r = (x, act) => `<div class="row lrow bl-r"><span class="em">${h(x.F.i)}</span><span class="grow"><div class="t">${h(x.F.yes)}</div><div class="s">Day score <b class="${x.eff > 0 ? 'good-t' : 'bad-t'}">${Math.round(x.a)}</b> vs ${Math.round(x.b)} (${h(x.F.no.toLowerCase())})</div></span>${act}</div>`;
  const liftAct = x => { const s = startFor(x.F); return s ? `<button class="btn sm primary" data-act="ds-start" data-v="${s[1]}">${h(s[0])}</button>` : `<button class="btn sm" ${go('ctx', { m: 'score' })}>Why</button>`; };
  if (!B.lift.length && !B.drain.length) return `${sec('What lifts and drains your days', 'gb-ld')}${card(`<div class="empty-sm">${collecting(B.days, 14)}<p class="hint">Needs a couple of weeks of days with and without each thing before it can say which ones move your score.</p></div>`, 'gb-ldc')}`;
  return `${B.lift.length ? `<div class="gh" data-key="gh-gb-lift">⬆️ Top lifting</div><div class="card flush lst" data-key="gb-lift">${B.lift.map(x => r(x, liftAct(x))).join('')}</div>` : ''}
    ${B.drain.length ? `<div class="gh" data-key="gh-gb-drain">⬇️ Top draining</div><div class="card flush lst" data-key="gb-drain">${B.drain.map(x => r(x, drainAct(x.F))).join('')}</div>` : ''}`;
}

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
    return `${balanceCard()}${liftDrain()}${blueprintCard('gb-bp')}
      ${stats([[dur(x.good || 0), 'good time today', 'good-t'], [dur(x.sink || 0), 'time sinks today', x.sinkOver > 0 ? 'bad-t' : ''], [dur(sinkAvg), 'sinks a day, 2 wks'], [D.length ? `${over}/${D.length}` : '–', 'days over']])}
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
