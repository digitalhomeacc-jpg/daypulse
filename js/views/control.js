// Control: the watchlist (Stealth names by default), Urge Shield + SOS, the 24-hour slip radar,
// money & hours reclaimed, Screen Time, and offline noise.
import { S, screenOn, P, h, pad, iso, plural, parseD, today, addDays, fmtDay, dur, clock, hm, rupee, active, habit, showName, countOn, sumOn, capStreak, lastSlip, addEvent, removeEvent, eventsOn, vault, touch, dayOf, minOfDay, screenMins, screenModel, screenSessions, DEVICES, pricesOf, spentOn, typicalCost, costOf, paidOf, withOf, qty, shareTxt, tracked, lastLog, chk, floorDone, floorStats, floorOn, builtOn, repsPct } from '../core.js';
import { bar, seg, ICON, ii, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { playSfx } from '../sfx.js';
import { days, avg, f1, pct, go, tile, tiles, row, group, related, note, stats, bars, hours, mini, card, sec } from './kit.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import * as audio from '../audio.js';
import { topBar } from './today.js';
import { openShield, openSOS, unlockVault, openPin } from './flows.js';
import { openEditor } from './editor.js';
import { openStudio } from './settings.js';
import { riskWindow, winLabel, triggerCounts, reclaimed, spent, untagged, calib, baselineOf, windows, windowTrigger, trig, studyCost, mondayOf } from '../coach.js';
import { askTrigger, openTagger } from './tag.js';
import { tagGuess, guessedTags } from '../guess.js';
import { deepRows } from './deep.js';
import { ruleBanner } from './rules.js';
import { ladOf, ladTxt, ladCards, askWho, planCard, eligible } from './ladder.js';
import { effects, drivers, metricOf, strength, factorTone, gaps, habitEvents } from '../analysis.js';
import { cpill, strip as cstrip, collecting, clock24, logLine, startFor, spark, swapChoices, topTrig, openHour, blueprintCard } from './dossier.js';
import { slipEvents } from '../coach.js';
import { ring, smallOf, easyDay } from '../floorx.js';
import { bounceCard } from './habit.js';
import { balanceCard, liftDrain } from './goodbad.js';
import { fx, pastDays } from '../analysis.js';
import { pace, paceTxt, paceBump, paceCard, whyCard, jarCard, winPlansGroup, swTxt, switchCard } from './quit.js';
import { renderHeatmap90 } from '../charts.js';

// "· last 12 min ago" (live), so a second log of the same one is never a guess. Not for a locked vault.
// The Clean Clock: time since the last one, ticking ("14h 22m clean"). Under 10 minutes it says "last
// 3 min ago" instead, so a second tap of the same one is never a guess. Not for a locked vault.
export const cleanTxt = at => { const m = Math.floor((Date.now() - at) / 6e4); return m < 60 ? `${m}m clean` : m < 2880 ? `${Math.floor(m / 60)}h ${m % 60}m clean` : `${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h clean`; };
const lastTxt = hb => {
  if (hb.vault && !vault.open) return ''; const e = lastLog(hb.id); if (!e) return '';
  if (hb.unit === 'min' || Date.now() - e.at < 10 * 6e4) return ` · last <span class="num${Date.now() - e.at < 10 * 6e4 ? ' warn-t' : ''}" data-ago="${e.at}"></span>`;
  return ` · <span class="num good-t" data-clean="${e.at}">${cleanTxt(e.at)}</span>`;
};
// What it's costing you in study (only a clear gap), on the row. Never for the vault while locked or in Stealth.
const costTxt = hb => { if (hb.vault && (!vault.open || S.settings.stealth)) return ''; const sc = studyCost(hb.id); return sc ? ` · <span class="warn-t">−${dur(Math.abs(Math.round(sc.diff)))} study${sc.next ? ' next day' : ''}</span>` : ''; };
// One watchlist row: tap the name for its screen; + and − log without opening anything.
function habitRow(hb, d) {
  const n = countOn(d, hb.id), cap = +hb.cap || 0, over = n > cap, streak = capStreak(hb);
  const isMin = hb.unit === 'min', shown = isMin ? dur(n) : qty(n), capShown = isMin ? dur(cap) : cap;
  const lock = hb.vault && !vault.open ? ` <span class="faint">${ICON.lock.replace('class="ic"', 'class="ic" style="width:13px;height:13px;vertical-align:-1px"')}</span>` : '';
  const plus = pricesOf(hb).length > 1 ? pricesOf(hb).map(pr => `<button class="plus sm" data-act="hb-plus" data-id="${hb.id}" data-p="${pr}" aria-label="${h(showName(hb))} +1 at ₹${pr}">₹${pr}</button>`).join('')
    : `<button class="plus sm" data-act="hb-plus" data-id="${hb.id}" aria-label="${h(showName(hb))} +1">${ICON.plus}</button>`;
  return `<div class="wrow" data-key="hb-${hb.id}" style="--c:${hb.color}">
    <button class="grow wmain" ${go('watch', { id: hb.id })}><span class="em">${h(hb.icon)}</span><span class="grow"><b>${h(showName(hb))}${lock}</b>
      <small><span class="num ${over ? 'bad-t' : ''}">${shown} / ${capShown}</span>${(ladOf(hb) ? ladTxt(hb) : swTxt(hb)) + lastTxt(hb) + paceTxt(hb) + costTxt(hb) || (streak ? ` · ${streak}d under cap` : '')}</small>
      <span class="wbar">${bar(cap ? n / cap : n ? 1 : 0, over ? 'bad' : n >= cap && cap ? 'warn' : '')}</span></span></button>
    <span class="wbtns"><button class="minus sm" data-act="hb-minus" data-id="${hb.id}" aria-label="${h(showName(hb))} −1 (undo last)">${ICON.minus}</button>${plus}</span></div>`;
}
// When slips happen: 24 wedges over the last 30 days.
function radar(ids = null) {
  const w = riskWindow(ids, 30), hours = w.hours;
  const max = Math.max(1, ...hours), C = 150, R0 = 34, R1 = 132;
  const wedge = (i, v) => {
    const a0 = (i / 24) * 2 * Math.PI - Math.PI / 2 + 0.02, a1 = ((i + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.02, r = R0 + (R1 - R0) * (v / max);
    const p = (a, rr) => `${(C + rr * Math.cos(a)).toFixed(1)},${(C + rr * Math.sin(a)).toFixed(1)}`;
    return `<path ${v ? go('hour', { h: i }) : ''} d="M${p(a0, R0)}L${p(a0, r)}A${r},${r} 0 0 1 ${p(a1, r)}L${p(a1, R0)}A${R0},${R0} 0 0 0 ${p(a0, R0)}Z" fill="${v ? `rgba(240,115,115,${(0.25 + 0.75 * v / max).toFixed(2)})` : 'rgba(148,170,190,.12)'}"/>`;
  };
  const lab = i => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`;
  return { svg: `<svg class="radar" viewBox="-14 -14 328 328">${hours.map((v, i) => wedge(i, v)).join('')}
    ${[0, 6, 12, 18].map(i => { const a = (i / 24) * 2 * Math.PI - Math.PI / 2; return `<text x="${(C + 146 * Math.cos(a)).toFixed(0)}" y="${(C + 146 * Math.sin(a) + 4).toFixed(0)}" fill="rgba(214,226,236,.4)" font-size="11" text-anchor="middle">${lab(i)}</text>`; }).join('')}
    <circle cx="${C}" cy="${C}" r="${R0 - 6}" fill="#121820"/><text x="${C}" y="${C + 5}" fill="#eef3f7" font-size="13" font-weight="600" text-anchor="middle">30 days</text></svg>`,
    line: !w.total ? 'No slips logged in 30 days.'
      : w.from != null ? `<b>${w.n} of your ${w.total}</b> logs in 30 days landed <b>${winLabel(w)}</b>. Today's NOW card brings it up 45 minutes before, with your plan.`
      : w.need ? `${w.total} ${w.total === 1 ? 'log' : 'logs'} in 30 days. A danger window needs at least 5 to be real.`
      : `${w.total} logs, spread across the day: no single danger window yet.` };
}
// Never miss twice: the Floor items missed yesterday, and the caps broken yesterday that today can
// make a blip instead of a trend. Never the private habit.
function bounceCtl(d) {
  const y = addDays(d, -1), H = tracked(y) ? active('habits').filter(hb => !hb.vault && hb.unit !== 'min' && countOn(y, hb.id) > (+hb.cap || 0)) : [];
  return `${bounceCard(d, 'c-bb')}${H.length ? card(`<div class="bb-h">↩️ <b>Bounce back</b></div><p class="small" style="margin:4px 0 10px">Over the cap yesterday. Within it today, and yesterday stays a blip, not a trend.</p>
    <div class="chips flat">${H.map(hb => { const n = countOn(d, hb.id), cap = +hb.cap || 0; return `<button class="chip big${n > cap ? '' : ' on'}" ${go('watch', { id: hb.id })}>${h(hb.icon || '•')} ${h(showName(hb))} · <b class="num">${n}/${cap}</b> today</button>`; }).join('')}</div>`, 'c-bbh', 'bb') : ''}`;
}
function ctlBuild(d) {
  const floor = floorOn(d), built = builtOn(d), reps = active('reps'), ed = easyDay(d);
  const flRows = floor.length ? floor.map(f => {
    const st = floorStats(f, d), done = floorDone(d, f), sm = smallOf(f, d) || f.minVer || '';
    const sub = [st.cur ? `${ii('flame')} ${st.cur}d streak` : done ? 'Done today' : 'Not yet', sm ? `🔋 ${h(sm)}` : ''].filter(Boolean).join(' · ');
    return `<div class="frow ct-fl${done ? ' is-done' : ''}" data-key="cfl-${h(f.id)}">
      <button type="button" class="row grow" ${go('fitem', { id: f.id })}>
        ${ring(st.strength, `<b class="num">${Math.round(st.strength * 100)}</b>`, 38)}
        <span class="em">${h(f.icon || '•')}</span>
        <span class="grow"><div class="t">${h(f.name)}</div><div class="s">${sub}</div></span>
      </button>
      <button type="button" class="btn sm${done ? ' on' : ' primary'}" data-act="floor" data-id="${h(f.id)}" aria-label="${done ? 'Undo ' : 'Done '}${h(f.name)}">${done ? '✓' : 'Done'}</button>
    </div>`;
  }).join('') : '<button type="button" class="row" data-act="edit-floor"><span class="em faint">＋</span><span class="link">Add habits to The Floor</span></button>';
  const rpRows = reps.length ? `${sec('Personality reps', 'c-reps', `<button class="link" ${go('reps')}>${Math.round(repsPct(d) * 100)}% ›</button>`)}
    <div class="card flush" data-key="c-reps">${reps.map(r => {
      const on = chk(d, `reps:${r.id}`);
      return `<button type="button" class="row${on ? ' on done' : ''}" data-act="rep" data-id="${h(r.id)}"><span class="em">${h(r.icon || '🎸')}</span><span class="grow"><div class="t">${h(r.name)}</div>${r.sub ? `<div class="s">${h(r.sub)}</div>` : ''}</span><span class="btn sm${on ? '' : ' primary'}">${on ? '✓' : 'Done'}</span></button>`;
    }).join('')}</div>` : '';
  return `${sec('The Floor · strength', 'c-fl', '<button class="link" data-act="edit-floor">Edit</button>')}
    <div class="card flush" data-key="c-floor">${flRows}</div>
    ${built.length ? `<div class="card built" data-key="c-built"><div class="hstack"><button class="grow sec-l sm" ${go('floor')}><b>Built habits</b><span class="faint">${ICON.chev}</span></button>${built.some(f => !floorDone(d, f)) ? '<button class="btn sm" data-act="built-all">All done</button>' : '<span class="pill good">✓ Today</span>'}</div>
      <div class="chips flat" style="margin-top:10px">${built.map(f => `<button class="chip${floorDone(d, f) ? ' on' : ''}" data-act="floor" data-id="${h(f.id)}">${h(f.icon || '•')} ${h(f.name)}</button>`).join('')}</div></div>` : ''}
    ${rpRows}
    ${group('', [row({ id: 'floor', icon: '🧱', title: 'Full Floor 30-day grid & streaks', sub: ed ? `${h(ed)} · low-battery version active` : 'Strength rings, streaks & 12-week history' })], 'c-fll')}`;
}
function ctlBalance(d) {
  return `${bounceCtl(d)}
    ${renderHeatmap90(null, S.ui.hmDay || d, 'ctl-hm')}
    ${balanceCard()}
    ${liftDrain()}
    ${blueprintCard('c-bp')}
    ${group('', [row({ id: 'gb', icon: '⚖️', title: 'Good & bad allowances & rules', sub: 'Pick which timers build you and which have a daily allowance' })], 'c-gb')}`;
}
export function render() {
  const d = today(), R = riskWindow(null, 30), urges = sumOn(d, 'urge_resisted'), sc = screenMins(d), np = audio.playing(), cap = +S.settings.screenCap || 90;
  const tc = triggerCounts(null, 30), sp = spent(30), money = sp.reduce((a, x) => a + x.money, 0), ws = windows();
  const L7 = days(7), segKey = ['break', 'build', 'balance'].includes(S.ui.ctlSeg) ? S.ui.ctlSeg : 'break';
  const breakBody = () => `${ladCards()}
    ${sec('Watchlist · today', 'wl', '<span class="hstack" style="gap:12px"><button class="link" data-act="hb-late">🕐 Log earlier</button><button class="link" data-act="c-edit">Edit</button></span>')}
    <div class="card flush" data-key="wl">${active('habits').map(hb => habitRow(hb, d)).join('')}</div>
    ${keptLine()}
    ${weekVs()}
    ${tiles('c-tiles', [
      screenOn() && tile({ id: 'screen', icon: ICON.phone, title: 'Screen Time', value: sc.total ? `${sc.est ? '~' : ''}${dur(sc.total)}` : '–', c: 'var(--violet)', sub: sc.total ? `of ${dur(cap)}` : 'Not set up', viz: mini(L7.map(x => screenMins(x).total), 'var(--violet)'), tone: sc.total > cap ? 'over' : '' }),
      tile({ id: 'danger', icon: '⏰', title: 'Danger hours', value: ws[0] ? winLabel(ws[0]) : R.from != null ? winLabel(R) : R.total ? peakHr(R.hours) : '0', c: 'var(--bad)', sub: ws[0] ? showName(ws[0].hb) : R.from != null ? 'all habits' : R.total ? `peak · ${R.total} logs` : 'No slips in 30 days', viz: hours24(R.hours) }),
      tile({ id: 'triggers', icon: '🎯', title: 'Triggers', value: tc.list[0] ? `${tc.list[0].t.icon}` : tc.total, c: 'var(--warn)', sub: tc.list[0] ? `${h(tc.list[0].t.name)} · ${tc.list[0].n}` : `${tc.tagged} of ${tc.total} tagged`, viz: '' }),
      tile({ id: 'money', icon: '₹', title: 'Money · 30d', value: rupee(money), c: 'var(--accent-2)', sub: sp.length ? sp.map(x => showName(x.hb)).slice(0, 2).join(' · ') : 'Nothing spent', viz: mini(days(14).map(x => active('habits').reduce((a, hb) => a + spentOn(x, hb.id), 0)), 'var(--accent-2)') })])}
    ${group('Go deeper', [row({ id: 'quitinfo', key: 'c-qi', icon: '📖', title: 'What works for quitting', sub: 'Cutting down vs a quit day, gum, withdrawal, J\'s' }),
      row({ id: 'sound', icon: '🎧', title: 'Focus & sleep sound', value: np ? (np === 'brown' ? 'Brown' : 'Rain') : 'Off' })], 'snd')}`;
  return `${topBar('Control', S.settings.stealth ? 'Stealth on · private names hidden' : 'Stealth off')}
  <div class="pair" data-key="pair"><button class="sosbtn" data-act="c-shield"><span class="em">${ICON.shield}</span><span class="grow"><b>Beat an urge</b><small>${urges ? `${urges} beaten today` : '90 seconds'}</small></span></button>
    <button class="sosbtn sos2" data-act="c-sos"><span class="em">${ICON.sos}</span><span class="grow"><b>Hard moment</b><small>Talk it down</small></span></button></div>
  <div data-key="c-seg" style="margin-bottom:14px">${seg('c-seg', segKey, [['break', 'Break & Taper'], ['build', 'Build'], ['balance', 'Balance']])}</div>
  ${segKey === 'build' ? ctlBuild(d) : segKey === 'balance' ? ctlBalance(d) : breakBody()}`;
}
ACT['c-seg'] = el => { S.ui.ctlSeg = el.dataset.v; haptic(); app.render(); };
// Money and hours back against your own first week, 30 days, under the watchlist. The vault counts
// only while it's open and Stealth is off.
function keptLine() {
  const rc = reclaimed(30, hb => !hb.vault || (vault.open && !S.settings.stealth));
  if (rc.calibrating || !rc.days || (Math.abs(rc.money) < 1 && Math.abs(rc.mins) < 1)) return '';
  const up = rc.money >= 0 && rc.mins >= 0;
  return `<button class="kept${up ? '' : ' down'}" data-key="wl-kept" ${go('money')}><span>${up ? '🌱' : '↗'}</span><span class="grow">${up ? 'Reclaimed' : 'Against your first week'} · ${rc.days} days</span>${rc.money ? `<b class="num">${rc.money >= 0 ? '' : '−'}${rupee(Math.abs(Math.round(rc.money)))}</b>` : ''}${rc.mins ? `<b class="num">${rc.mins >= 0 ? '+' : '−'}${dur(Math.abs(Math.round(rc.mins)))}</b>` : ''}</button>`;
}
// This week so far against last week up to the same weekday: the honest "am I better?".
function weekVs() {
  const d = today(), mon = mondayOf(d), k = Math.round((parseD(d) - parseD(mon)) / 864e5), lmon = addDays(mon, -7);
  const sum = (id, a, n) => { let t = 0; for (let i = 0; i <= n; i++) t += countOn(addDays(a, i), id); return t; };
  // Last week only counts if it was tracked; a habit with no logs before this Monday is new, not "0 last week".
  const lastTracked = Array.from({ length: k + 1 }, (_, i) => addDays(lmon, i)).some(x => tracked(x));
  const before = id => S.events.some(e => e.k === id && e.at < parseD(mon).getTime());
  const L = active('habits').filter(hb => !(hb.vault && !vault.open)).map(hb => ({ hb, a: sum(hb.id, mon, k), b: sum(hb.id, lmon, k), fresh: !lastTracked || !before(hb.id) })).filter(x => x.a || x.b);
  if (!L.length) return '';
  const f = (hb, n) => hb.unit === 'min' ? dur(n) : qty(n);
  return `${sec('This week vs last', 'wvs', `Mon–${DOWS[(parseD(d).getDay() + 6) % 7]}`)}<div class="card flush" data-key="wvs">${L.map(({ hb, a, b, fresh }) => { if (fresh) return `<button class="row wv" data-key="wv-${hb.id}" ${go('watch', { id: hb.id })}><span class="em">${h(hb.icon)}</span><span class="grow"><div class="t">${h(showName(hb))}</div><div class="s num">${f(hb, a)} this week · ${lastTracked ? 'new this week' : 'last week wasn\'t tracked'}</div></span><span class="num muted">new</span></button>`; const ch = b ? (a - b) / b : null, up = a > b;
    return `<button class="row wv" data-key="wv-${hb.id}" ${go('watch', { id: hb.id })}><span class="em">${h(hb.icon)}</span><span class="grow"><div class="t">${h(showName(hb))}</div><div class="s num">${f(hb, a)} this week · ${f(hb, b)} last week by now</div></span><span class="num ${a === b ? 'muted' : up ? 'bad-t' : 'good-t'}">${a === b ? 'same' : `${up ? '▲' : '▼'} ${ch == null ? f(hb, a - b) : `${Math.abs(Math.round(ch * 100))}%`}`}</span></button>`; }).join('')}</div>`;
}
// The busiest hour when no two-hour window stands out: "10p".
const peakHr = hs => { const i = hs.indexOf(Math.max(...hs)); return `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`; };
const DOWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// 24 thin bars: when slips land.
const hours24 = hs => { const m = Math.max(1, ...hs); return `<span class="mini h24">${hs.map(v => `<i style="height:${v ? Math.max(14, v / m * 100) : 5}%;${v ? 'background:var(--bad)' : ''}"></i>`).join('')}</span>`; };

/* ---------- screens ---------- */
const capOf = hb => +hb.cap || 0, fmtN = (hb, n) => hb.unit === 'min' ? dur(n) : qty(n);
// One habit on the watchlist, all on one page: the hero (today, the clean clock, pace, the buttons),
// what it really costs you, a 24-hour clock where every hour is a tap, what sets it off and which good
// habits crowd it out, and the trend with the latest logs (each a bottom sheet: tag it, delete it).
const deepChips = hb => `<div class="tabsx dchips" data-key="w-more">${[['hwhen', 'When'], ['htrig', 'Why'], ['ctx', 'Context'], ['heff', 'Costs'], ['hgaps', 'Gaps'], ['hprog', 'Progress'], ['hcal', 'Calendar'], ['hreduce', 'Reduce']].map(([s, l]) => `<button class="chip" ${go(s, s === 'ctx' ? { m: `h:${hb.id}` } : { id: hb.id })}>${l}</button>`).join('')}</div>`;
function hero(hb, d) {
  const n = countOn(d, hb.id), cap = capOf(hb), over = n > cap, e = lastLog(hb.id), p = pace(hb), st = capStreak(hb), isMin = hb.unit === 'min';
  const clean = !isMin && e ? `<span class="num good-t" data-clean="${e.at}">${cleanTxt(e.at)}</span>` : !isMin ? '<span class="good-t">Nothing logged yet</span>' : e ? `last <span class="num" data-ago="${e.at}"></span>` : '';
  return card(`<div class="wh-top"><div class="grow"><div class="wh-n num ${over ? 'bad-t' : ''}">${fmtN(hb, n)}<small> / ${fmtN(hb, cap)} today</small></div>
      <div class="wh-clean">${clean ? `🕊 ${clean}` : ''}</div></div>
      <div class="wh-st"><b class="num">${st}</b><small>day${st === 1 ? '' : 's'} under cap</small></div></div>
    <div class="wh-bar">${bar(cap ? n / cap : n ? 1 : 0, over ? 'bad' : n >= cap && cap ? 'warn' : '')}</div>
    ${p?.early ? `<p class="wh-pace">⏳ Next allowed <b class="num" data-until="${p.next}" data-done="now">in ${dur(p.early)}</b> · ${p.left} left today</p>` : p?.over ? '<p class="wh-pace warn-t">Cap reached. The one you skip now counts the most.</p>' : ''}
    <div class="wh-btns"><button class="btn primary" data-act="c-shield-id" data-id="${hb.id}">${ii('shield')} Beat an urge</button><button class="minus" data-act="hb-minus" data-id="${hb.id}" aria-label="${h(showName(hb))} −1 (undo last)">${ICON.minus}</button><button class="plus" data-act="hb-plus" data-id="${hb.id}" aria-label="${h(showName(hb))} +1">${ICON.plus}</button></div>
    <button class="link small" style="margin-top:8px" data-act="hb-late" data-id="${hb.id}">🕐 Forgot to log one earlier?</button>`, 'w-hero', 'whero');
}
// What it costs, from your own days: study, the day score, sleep or battery, and money.
function costStrip(hb) {
  const E = effects(hb.id), R = k => E?.rows.find(r => r.k === k), L = days(30), money = L.reduce((a, x) => a + spentOn(x, hb.id), 0);
  const tone = r => !r?.ok || strength(r.eff) === 'none' || r.fmt(r.a) === r.fmt(r.b) ? '' : r.eff < 0 ? 'bad' : 'good';
  const one = (r, i, l, key) => !r ? null : cpill({ key, i, l, a: r.ok ? r.fmt(r.a) : '', b: r.ok ? r.fmt(r.b) : '', la: E.label[0], lb: E.label[1].toLowerCase(), tone: tone(r), go: go('heff', { id: hb.id }), wait: r.ok ? null : collecting(Math.min(r.A.length, r.B.length)) });
  const st = R('studyS')?.ok ? R('studyS') : R('study');
  const slp = R('sleep')?.ok || !R('mood')?.ok ? R('sleep') : R('mood');
  const rc = reclaimed(30, x => x.id === hb.id);
  const mp = hb.unit === 'min' ? null : cpill({ key: 'wc-m', i: '₹', l: 'Money, 30 days', a: rupee(money), b: rc.calibrating ? '–' : `${rc.money >= 0 ? '+' : '−'}${rupee(Math.abs(Math.round(rc.money)))}`, la: 'spent', lb: rc.calibrating ? `baseline day ${rc.have}/7` : 'vs your first week', tone: rc.calibrating ? '' : rc.money >= 0 ? 'good' : 'bad', go: go('money') });
  return cstrip('What this actually costs you', 'w-cost', [one(st, '📚', st?.k === 'study' ? 'NEET PG study, next day' : 'NEET PG study', 'wc-s'), one(R('score'), '⭐', 'Day score, next day', 'wc-d'), one(slp, slp?.k === 'mood' ? '🔋' : '😴', slp?.name || 'Sleep', 'wc-z'), mp]);
}
// What sets it off (your tags) and when (contexts from your days), against the good habits that crowd it out.
function driversCard(hb) {
  const tc = triggerCounts([hb.id], 30), D = drivers(metricOf(`h:${hb.id}`)), sig = x => strength(x.eff) !== 'none';
  const M = D?.M, fmt = v => M.fmt(v);
  const ctx = (D?.ok || []).filter(x => sig(x) && x.eff < 0 && factorTone(x.F) !== 'good').slice(0, 3);
  const prot = (D?.ok || []).filter(x => sig(x) && x.eff > 0 && factorTone(x.F) === 'good').slice(0, 3);
  const days0 = D?.days || 0;
  const trig = tc.list.length ? `<div class="chips flat">${tc.list.slice(0, 4).map(x => `<button class="chip" ${go('trigger', { t: x.t.id })}>${h(x.t.icon)} ${h(x.t.name)} <b class="num">${x.n}</b></button>`).join('')}</div>` : `<p class="hint" style="margin:0">${tc.total ? `${tc.total} logs, none tagged yet: tag them below.` : 'No logs in 30 days.'}</p>`;
  const crow = x => `<button class="dr-row" ${go('factor', { m: M.id, f: x.F.id })}><span class="em">${h(x.F.i)}</span><span class="grow"><b>${h(x.F.yes)}</b><small>${fmt(x.a)} a day vs ${fmt(x.b)} ${h(x.F.no.toLowerCase())}</small></span><span class="bad-t">▲</span></button>`;
  const prow = x => { const sf = startFor(x.F); return `<div class="dr-row"><span class="em">${h(x.F.i)}</span><button class="grow lnk" ${go('factor', { m: M.id, f: x.F.id })}><b>${h(x.F.yes)}</b><small>${fmt(x.a)} a day vs ${fmt(x.b)} ${h(x.F.no.toLowerCase())}</small></button>${sf ? `<button class="btn sm primary" data-act="ds-start" data-v="${sf[1]}">${h(sf[0])}</button>` : '<span class="good-t">▼</span>'}</div>`; };
  return `${sec('What triggers it vs what crowds it out', 'w-drv')}${card(`<div class="dr-h">🎯 What sets it off · 30 days</div>${trig}
    <div class="dr-h">🧩 When it runs higher</div>${ctx.length ? ctx.map(crow).join('') : days0 < 6 ? collecting(days0, 6) : '<p class="hint" style="margin:0">No context stands out yet.</p>'}
    <div class="dr-h">${ii('shield')} Good habits that crowd it out</div>${prot.length ? prot.map(prow).join('') : days0 < 6 ? collecting(days0, 6) : '<p class="hint" style="margin:0">None of your good habits shows a clear effect yet.</p>'}`, 'w-drc')}`;
}
SCREENS.watch = { title: p => { const hb = habit(p.id); return hb ? h(showName(hb)) : 'Habit'; }, render(p) {
  const hb = habit(p.id); if (!hb) return '<div class="empty">This habit is gone.</div>';
  if (hb.vault && !vault.open) return `${card(`<p class="hint" style="margin:0">Locked. Unlock to see the details.</p><button class="btn" style="margin-top:10px" data-act="hb-unlock" data-id="${hb.id}">${ICON.lock} Unlock</button>`, 'w-lock')}`;
  const d = today(), cap = capOf(hb), L = days(30), v = L.map(x => countOn(x, hb.id)), done = L.slice(0, -1).filter(tracked);
  const w = riskWindow([hb.id], 30), all = S.events.filter(e => e.k === hb.id), recent = all.slice(-5).reverse(), G = gaps(hb.id);
  const under = done.filter(x => countOn(x, hb.id) <= cap).length, plan = hb.hourPlan || {};
  const short = m => m >= 600 ? `${Math.round(m / 60)}h` : dur(m);
  return `${hero(hb, d)}
    ${costStrip(hb)}
    ${sec('24-hour slip radar', 'w-rad', w.from != null ? `mostly ${winLabel(w)}` : 'tap an hour')}${card(`${w.total ? clock24(w.hours, { id: hb.id, plan }) : `<div class="empty-sm">${collecting(w.total, 5, 'logs')}<p class="hint">The radar fills in as you log. Each hour becomes a tap: what happens then, and an If–Then swap for it.</p></div>`}
      ${Object.keys(plan).length ? `<div class="chips flat" style="margin-top:8px">${Object.entries(plan).map(([hr, sw]) => `<button class="chip on" data-act="ds-hour" data-h="${hr}" data-id="${hb.id}">🛡️ ${hm(hr * 60)} · ${h(String(sw).slice(0, 28))}</button>`).join('')}</div>` : w.total ? '<p class="hint" style="margin:8px 0 0;text-align:center">Tap an hour: its slips, the usual trigger, and an If–Then swap.</p>' : ''}`, 'w-radc')}
    ${driversCard(hb)}
    ${ladOf(hb) ? planCard(hb) : eligible(hb) && !hb.swFor ? `<button class="card tap lad-start" data-key="w-ladnew" data-act="lad-pick" data-id="${hb.id}"><b>📉 Start a quit plan</b><small>Not with people, taper alone, gum, quit: stages you can change.</small></button>` : ''}
    ${paceCard(hb)}
    ${ladOf(hb) ? '' : switchCard(hb)}
    ${sec('Trajectory', 'w30', `cap ${fmtN(hb, cap)}`)}${card(`${done.length >= 3 ? bars(v, { goal: cap || null, over: true, dayList: L, color: hb.color, tip: x => `${fmtN(hb, x)} / ${fmtN(hb, cap)}`, open: i => ['hday', { id: hb.id, d: L[i] }] }) : collecting(done.length)}
      <div class="kv small" style="margin-top:10px"><span class="muted">Under cap, 30 days</span><span class="num">${done.length ? `${under}/${done.length}` : '–'}</span>${hb.unit === 'min' ? '' : `<span class="muted">Average gap between them</span><span class="num">${G.med != null ? short(G.med) : '–'}</span><span class="muted">Longest stretch without</span><span class="num good-t">${G.longest ? short(G.longest.m) : '–'}</span>`}</div>`, 'w-b')}
    ${hb.share ? shareCard(hb) : ''}
    ${group('Recent logs', recent.length ? [...recent.map(e => logLine(hb, e)), all.length > recent.length ? row({ id: 'logs', p: { id: hb.id }, title: `All ${all.length} logs`, key: `all-${hb.id}` }) : ''] : ['<div class="empty">Nothing logged. Good.</div>'], `rec-${hb.id}`)}
    ${whyCard(hb)}
    ${sec('Look deeper', 'w-ld')}${deepChips(hb)}
    <div class="btns" data-key="w-act"><button class="btn" data-act="hb-taper" data-id="${hb.id}">−1 cap (taper)</button><button class="btn" data-act="hb-edit">Edit</button></div>
    ${related([['danger', null, '⏰', 'Danger hours'], ['triggers', null, '🎯', 'Triggers'], ['studylink', null, '📚', 'Habits vs NEET PG study'], ['gb', null, '⚖️', 'Good vs bad balance']])}`;
} };
ACT['c-shield-id'] = el => openShield(el.dataset.id);
// Alone or with people, 30 days: sessions each way, the usual group, and the alone trend.
export function shareCard(hb) {
  const from = Date.now() - 30 * 864e5, ev = S.events.filter(e => e.k === hb.id && e.at >= from);
  if (!ev.length) return '';
  const al = ev.filter(e => withOf(e) === 1), sh = ev.filter(e => withOf(e) > 1), un = ev.length - al.length - sh.length;
  const wk = t => al.filter(e => e.at >= Date.now() - t * 864e5 && e.at < Date.now() - (t - 7) * 864e5).length;
  const a7 = wk(7), a14 = wk(14), grp = sh.length ? sh.reduce((a, e) => a + withOf(e), 0) / sh.length : 0;
  const tot = al.length + sh.length, pa = tot ? al.length / tot : 0;
  const hr = es => { if (es.length < 3) return ''; const hs = es.map(e => new Date(e.at).getHours()).sort((a, b) => a - b), m = hs[Math.floor(hs.length / 2)]; return `${m % 12 || 12}${m < 12 ? 'a' : 'p'}`; };
  const w = tot ? `<div class="sh-bar"><i style="flex:${al.length || 0.0001};background:var(--bad)"></i><i style="flex:${sh.length || 0.0001};background:var(--warn)"></i></div>` : '';
  const line = !tot ? 'Pick alone or who with when you log, and the split shows here.'
    : a7 > a14 && a7 >= 2 ? `<b>${plural(a7, 'alone session')}</b> this week, up from ${a14}. Alone is the one that grows on its own: when the urge comes with no one around, that's the moment for 🛡️ Beat an urge.`
    : al.length ? `${Math.round(pa * 100)}% alone. Using alone is the pattern to watch; with people it stays tied to company.`
    : 'All with people this month: none alone.';
  return `${sec('Alone or with people', 'wsh', '30 days')}${card(`<div class="kv small"><span class="muted">🧍 Alone</span><span class="num">${plural(al.length, 'time')}${hr(al) ? ` · usually ~${hr(al)}` : ''}</span>
    <span class="muted">👥 With people</span><span class="num">${plural(sh.length, 'time')}${sh.length ? ` · usually ${f1(grp)} of you` : ''}${hr(sh) ? ` · ~${hr(sh)}` : ''}</span>
    ${un ? `<span class="muted">Not said</span><span class="num">${plural(un, 'time')}</span>` : ''}</div>${w}<p class="hint" style="margin:10px 0 0">${line}</p>`, 'w-sh')}`;
}
// One log: when, what it cost, why; delete with ×. Notes stay masked under Stealth or a locked vault.
const logRow = (hb, e, named = false) => { const nt = P[e.id] || e.n, hide = (hb.vault && !vault.open) || S.settings.stealth;
  return `<div class="row lrow" data-key="e-${e.id}"><button class="grow lnk" ${go('hday', { id: hb.id, d: dayOf(e.at) })}><div class="t num">${named ? `${h(hb.icon || '•')} ${h(showName(hb))} · ` : ''}${fmtDay(dayOf(e.at))} · ${clock(e.at)}${withOf(e) ? ` · ${withOf(e) === 1 ? '🧍 alone' : `👥 ${shareTxt(withOf(e))}`}` : ''}${paidOf(e) ? ` · ${rupee(paidOf(e))}` : ''}${e.tr && trig(e.tr) ? ` · ${h(trig(e.tr).icon)}` : ''}</div>${nt ? `<div class="s">${hide ? '•••••• (hidden)' : h(nt)}</div>` : ''}</button><button class="minus" data-act="hb-del" data-id="${e.id}" aria-label="Delete">${ICON.x}</button></div>`; };
// Every log of one habit, newest first, a group per day.
SCREENS.logs = { title: () => 'All logs', render(p) {
  // No habit named (the Log widget): every habit's logs together, newest first (a locked one stays out).
  if (!p.id) {
    const HB = active('habits').filter(x => !(x.vault && !vault.open)), ids = new Set(HB.map(x => x.id)), by = new Map();
    S.events.filter(e => ids.has(e.k)).slice(-300).reverse().forEach(e => { const d = dayOf(e.at); by.set(d, [...(by.get(d) || []), e]); });
    return by.size ? [...by].map(([d, es]) => group(`${fmtDay(d)} · ${es.length}`, es.map(e => logRow(habit(e.k), e, true)), `ld-${d}`)).join('') : '<div class="empty">Nothing logged yet.</div>';
  }
  const hb = habit(p.id); if (!hb) return '<div class="empty">This habit is gone.</div>';
  if (hb.vault && !vault.open) return card(`<p class="hint" style="margin:0">Locked. Unlock to see the details.</p><button class="btn" style="margin-top:10px" data-act="hb-unlock" data-id="${hb.id}">${ICON.lock} Unlock</button>`, 'l-lock');
  const by = new Map(); S.events.filter(e => e.k === hb.id).slice(-300).reverse().forEach(e => { const d = dayOf(e.at); by.set(d, [...(by.get(d) || []), e]); });
  return by.size ? [...by].map(([d, es]) => group(`${fmtDay(d)} · ${es.length}`, es.map(e => logRow(hb, e)), `ld-${d}`)).join('') : '<div class="empty">Nothing logged. Good.</div>';
} };

// The App Opened automation can't send which app it was, so every open is "App". Then the honest
// numbers are how often the phone gets opened and when, and back-to-back opens as one stretch.
const unnamed = ss => ss.every(x => !x.app || x.app === 'App');
const opensOn = d => eventsOn(d).filter(e => e.k === 'app_open').length;
function stretches(ss) { // newest first in, newest first out; a gap under 3 min joins two sessions
  const out = [];
  for (const x of ss.slice().sort((a, b) => a.a - b.a)) {
    const l = out[out.length - 1];
    if (l && l.dev === x.dev && x.a - l.b < 18e4) { l.b = Math.max(l.b, x.b); l.n++; l.m += (x.b - x.a) / 6e4; l.est = l.est || x.est; }
    else out.push({ a: x.a, b: x.b, dev: x.dev, n: 1, m: (x.b - x.a) / 6e4, est: x.est });
  }
  return out.reverse();
}
function opensBlock(d) {
  const n = opensOn(d); if (!n && !opensOn(addDays(d, -1))) return '';
  const hs = Array(24).fill(0); for (const e of eventsOn(d)) if (e.k === 'app_open') hs[new Date(e.at).getHours()]++;
  const L = days(8).slice(0, -1), a7 = avg(L.map(x => opensOn(x) || null)), top = hs.indexOf(Math.max(...hs));
  return `${sec('App opens', 's-op', d === today() ? 'today' : fmtDay(d))}${stats([[n, d === today() ? 'today' : 'that day'], [opensOn(addDays(d, -1)), 'the day before'], [a7 == null ? '–' : Math.round(a7), 'a day, last 7']])}
    ${card(`${hours(hs, { color: 'var(--violet)', tip: v => plural(v, 'open') })}${n ? `<p class="hint" style="margin:10px 0 0">Most opens: <b>${clock(new Date(d + 'T00:00').getTime() + top * 36e5)}–${clock(new Date(d + 'T00:00').getTime() + (top + 1) * 36e5)}</b> (${hs[top]}). Each open is a small decision; fewer opens is the habit, the minutes follow.</p>` : ''}`, 's-oph')}`;
}
// What Screen Time costs the study: days over the limit against days within it (60 finished days).
function studyImpact(cap) {
  const D = pastDays(60).filter(d => screenMins(d).total > 0), A = D.filter(d => screenMins(d).total > cap), B = D.filter(d => screenMins(d).total <= cap);
  const m = X => X.reduce((a, d) => a + (fx(d).study || 0), 0) / X.length;
  if (A.length < 3 || B.length < 3) return card(`<div class="impact"><span>📚</span><div><b>Screen Time vs NEET PG study</b><div style="margin-top:6px">${collecting(Math.min(A.length, B.length), 3, 'days each side')}</div><small>Needs days over and under your limit.</small></div></div>`, 's-imp');
  const a = m(A), b = m(B), diff = b - a;
  return card(`<div class="impact ${diff >= 15 ? 'bad' : diff <= -15 ? 'good' : ''}"><span>📚</span><div><b>${Math.abs(diff) < 15 ? 'Study holds either way' : diff > 0 ? `${dur(diff)} less study on days over the limit` : `${dur(-diff)} more study on days over the limit`}</b><small>${dur(a)} a day over ${dur(cap)} (${A.length} days) vs ${dur(b)} within it (${B.length} days)</small></div></div>`, 's-imp', 'tap');
}
SCREENS.screen = { title: () => 'Screen Time', action: () => '<button class="link" data-act="c-screen">Set up</button>', render(p = {}) {
  const d = p.d && p.d <= today() ? p.d : today(), sc = screenMins(d), cap = +S.settings.screenCap || 90, L = days(14), v = L.map(x => screenMins(x).total || null), ss = screenSessions(d).slice().reverse();
  const a7 = avg(days(8).slice(0, -1).map(x => screenMins(x).total || null)), over = L.slice(0, -1).filter(x => screenMins(x).total > cap).length;
  const over1 = sc.total > cap, left = cap - sc.total;
  return `${card(`<div class="scr-h">${ring(Math.min(1, sc.total / cap), `<b class="num">${sc.est ? '~' : ''}${dur(sc.total)}</b><small>of ${dur(cap)}</small>`, 124, over1 ? 'var(--bad, #f07373)' : 'var(--violet)')}
      <div class="grow"><div class="scr-k ${over1 ? 'bad-t' : 'good-t'}">${over1 ? `${dur(-left)} over` : `${dur(left)} left`}</div><div class="small muted num" style="margin-top:4px">${ii('phone')} ${dur(sc.iphone)} · iPad ${dur(sc.ipad)}</div>
      <div class="small muted" style="margin-top:4px">${a7 == null ? 'No week yet' : `${dur(a7)} a day, last 7`} · ${over}/13 over</div></div></div>`, 's-now')}
    ${studyImpact(cap)}
    ${sec('14 days', 's14', `limit ${dur(cap)}`)}${card(bars(v, { goal: cap, over: true, dayList: L, color: 'var(--violet)', fmt: dur }), 's-b')}
    ${opensBlock(d)}
    ${group(d === today() ? 'Today\'s sessions' : `Sessions · ${fmtDay(d)}`, ss.length ? (unnamed(ss) ? stretches(ss).slice(0, 30).map(x => row({ key: `st-${x.a}`, icon: x.dev === 2 ? '💻' : '📱', title: `${x.dev === 2 ? 'iPad' : 'Phone'} · ${plural(x.n, 'open')}`, sub: `${clock(x.a)}–${clock(x.b)}${x.est ? ' · estimated' : ''}`, value: dur(x.m), chev: false })) : ss.slice(0, 30).map(x => row({ key: `ss-${x.a}`, icon: x.dev === 2 ? '💻' : '📱', title: `${h(x.app || 'App')}`, sub: `${clock(x.a)}–${clock(x.b)}${x.est ? ' · estimated' : ''}`, value: dur((x.b - x.a) / 6e4), chev: false }))) : [`<div class="empty">No sessions ${d === today() ? 'today' : 'that day'}.</div>`], 'sess')}
    <div class="btns" data-key="s-typed"><button class="btn sm" data-act="c-screen-total" data-v="1">Type iPhone total</button><button class="btn sm" data-act="c-screen-total" data-v="2">Type iPad total</button></div>
    ${note(scrNote(sc) + (ss.length && unnamed(ss) ? ' iOS doesn\'t tell a Shortcut which app was opened, so opens show as Phone; back-to-back opens are one stretch.' : ''))}
    ${related([['ctx', { m: 'screen' }, '🧩', 'What drives your Screen Time'], ['pattern', { k: 'screen' }, '📚', 'Screen Time vs study'], ['watch', { id: 'drift' }, '⏳', 'Idle / Drift'], ['day', { d }, '🗺️', 'Today on the Map']])}`;
} };

/* ---------- Danger hours: every hour of the clock is a tap ---------- */
const seen = hb => hb && (!hb.vault || vault.open);
const dangerEv = () => slipEvents(30).filter(e => seen(habit(e.k)));
const plansAt = () => { const o = {}; for (const hb of active('habits')) if (seen(hb) && !hb.vault) for (const k of Object.keys(hb.hourPlan || {})) o[k] = hb.hourPlan[k]; return o; };
SCREENS.danger = { title: () => 'Danger hours', render() {
  const ev = dangerEv(), hrs = new Array(24).fill(0); for (const e of ev) hrs[new Date(e.at).getHours()] += +e.v || 1;
  const R = radar(active('habits').filter(seen).map(x => x.id)), ws = windows().filter(w => seen(w.hb)), plan = plansAt(), tot = hrs.reduce((a, b) => a + b, 0);
  return `${card(`${tot ? clock24(hrs, { act: 'dg-hour', id: '*', plan }) : `<div class="empty-sm">${collecting(tot, 5, 'logs')}<p class="hint">Each log lands on its hour. Then every hour is a tap: which habit, what set it off, and a shield 30 minutes before.</p></div>`}
      ${Object.keys(plan).length ? `<div class="chips flat" style="margin-top:8px">${Object.keys(plan).sort((x, y) => x - y).map(hr => `<button class="chip on" data-act="dg-hour" data-h="${hr}" data-id="*">🛡️ ${hm(hr * 60)}</button>`).join('')}</div>` : tot ? '<p class="hint" style="margin:8px 0 0;text-align:center">Tap an hour: what happens then, and a 30-minute Pre-Warning Shield.</p>' : ''}`, 'radar')}${note(R.line)}
    ${group('Your windows', ws.map(w => { const wt = windowTrigger(w, [w.hb.id]); return row({ id: 'watch', p: { id: w.hb.id }, icon: h(w.hb.icon), title: `${h(showName(w.hb))} · ${winLabel(w)}`, sub: `${w.n} of ${w.total} logs${wt?.t ? ` · mostly ${h(wt.t.name.toLowerCase())}` : ''}` }); }), 'wins')}
    ${winPlansGroup()}
    ${note('NOW brings each window up 45 minutes before it opens, and a shield you set on an hour 30 minutes before, with the phone reminding you.')}
    ${related([['triggers', null, '🎯', 'Triggers'], ['pattern', { k: 'weekday' }, '📅', 'Hardest day of the week']])}`;
} };
let DG = null;
function dangerHourView() {
  if (DG == null) return ''; const H = DG, from = hm(H * 60), to = hm(((H + 1) % 24) * 60);
  const ev = dangerEv().filter(e => new Date(e.at).getHours() === H), by = {};
  for (const e of ev) (by[e.k] ||= []).push(e);
  const L = Object.entries(by).map(([k, es]) => ({ hb: habit(k), es, n: es.reduce((a, e) => a + (+e.v || 1), 0), tt: topTrig(es) })).sort((a, b) => b.n - a.n);
  const top = L.find(x => !x.hb.vault), on = top && top.hb.hourPlan?.[H];
  return `<h3>${from}–${to}</h3><p class="lead">${ev.length ? `<b>${plural(ev.length, 'log')}</b> in this hour, last 30 days.` : 'A quiet hour: nothing logged here in 30 days.'}</p>
    ${L.length ? `<div class="card flush">${L.map(x => `<button class="row" data-act="dg-open" data-id="${h(x.hb.id)}"><span class="em">${h(x.hb.icon || '•')}</span><span class="grow"><div class="t">${h(showName(x.hb))}</div><div class="s">${x.tt ? `Mostly ${h(x.tt.t.icon)} ${h(x.tt.t.name.toLowerCase())}` : 'No trigger tagged yet'}${x.hb.hourPlan?.[H] ? ` · 🛡️ ${h(x.hb.hourPlan[H])}` : ''}</div></span><b class="num">${x.n}</b></button>`).join('')}</div>` : ''}
    ${top ? on ? `<div class="card glow" style="margin-top:12px"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">SHIELD ON</div><div style="margin-top:4px">At ${hm(((H * 60 - 30) + 1440) % 1440)} every day: <b>${h(String(on).replace(/\.+$/, ''))}</b>.</div></div><button class="btn block" style="margin-top:10px" data-act="dg-swap">Change the swap</button>`
      : `<button class="btn primary block" style="margin-top:12px" data-act="dg-shield">${ii('shield')} Activate 30m Pre-Warning Shield</button><p class="hint" style="margin-top:6px">At ${hm(((H * 60 - 30) + 1440) % 1440)} Now shows your swap${top.tt?.t?.plan ? ` (${h(top.tt.t.plan)})` : ''} and the phone reminds you.</p>` : ''}`;
}
ACT['dg-hour'] = el => { haptic(); DG = +el.dataset.h; openSheet(dangerHourView, { onClose: () => { DG = null; } }); };
const dgTop = () => { const by = {}; for (const e of dangerEv()) if (new Date(e.at).getHours() === DG) by[e.k] = (by[e.k] || 0) + (+e.v || 1); const k = Object.keys(by).filter(x => !habit(x)?.vault).sort((a, b) => by[b] - by[a])[0]; return k && habit(k); };
ACT['dg-shield'] = () => {
  const hb = dgTop(); if (!hb) return; const tt = topTrig(dangerEv().filter(e => e.k === hb.id && new Date(e.at).getHours() === DG));
  hb.hourPlan = { ...(hb.hourPlan || {}), [DG]: tt?.t?.plan || swapChoices()[0] }; touch('lists'); haptic(2); commit(); refreshSheet();
  toast(`Shield on: ${hm(((DG * 60 - 30) + 1440) % 1440)} every day`);
};
ACT['dg-swap'] = () => { const hb = dgTop(), hr = DG; closeSheet(); if (hb) setTimeout(() => openHour(hb.id, hr), 350); };
ACT['dg-open'] = el => { closeSheet(); push('watch', { id: el.dataset.id }); };

/* ---------- Triggers: Trigger → Habit → 2-minute swap ---------- */
SCREENS.triggers = { title: () => 'Triggers', action: () => '<button class="link" data-act="c-trig-edit">Edit</button>', render() {
  const tc = triggerCounts(null, 30), ut = untagged(7).length, gt = guessedTags(30).length, ev = slipEvents(30).filter(e => seen(habit(e.k)));
  const flow = t => { const by = {}; for (const e of ev) if (e.tr === t.id) by[e.k] = (by[e.k] || 0) + (+e.v || 1); const hs = Object.entries(by).sort((a, b) => b[1] - a[1]), n = hs.reduce((a, x) => a + x[1], 0);
    return `<div class="card flowc" data-key="tf-${t.id}"><button class="tf-a" ${go('trigger', { t: t.id })}><span class="tf-i">${h(t.icon)}</span><span class="grow"><b>${h(t.name)}</b><small>${n ? `${plural(n, 'log')}, 30 days` : 'Nothing tagged, 30 days'}</small></span><span class="faint">›</span></button>
      <div class="tf-b"><span class="tf-lab">leads to</span>${hs.length ? hs.slice(0, 3).map(([k, c]) => `<button class="chip" ${go('watch', { id: k })}>${h(habit(k).icon || '•')} ${h(showName(habit(k)))} <b class="num">${c}</b></button>`).join('') : '<span class="faint small">no habit yet</span>'}</div>
      <button class="tf-c${t.plan ? '' : ' empty'}" data-act="tg-swap" data-t="${h(t.id)}"><small>Instead · 2-min swap</small><b>${t.plan ? h(t.plan) : '＋ Add a swap'}</b></button></div>`; };
  const L = active('triggers').slice().sort((a, b) => (tc.list.find(x => x.t.id === b.id)?.n || 0) - (tc.list.find(x => x.t.id === a.id)?.n || 0));
  return `${stats([[tc.total, 'logs, 30 days'], [tc.total ? pct(tc.tagged / tc.total) : '–', 'tagged'], [gt, 'from context']])}
    ${ut ? `<button class="btn primary block" data-key="tg" data-act="tg-open" style="margin-bottom:12px">Tag ${ut} recent ${ut === 1 ? 'log' : 'logs'}</button>` : guessedTags(7).length ? `<button class="btn block" data-key="tg" data-act="tg-open" style="margin-bottom:12px">Check ${guessedTags(7).length} guessed</button>` : ''}
    ${sec('What sets it off, and your swap', 'tf', '30 days')}${L.map(flow).join('')}
    <button class="btn block" data-key="tf-add" data-act="c-trig-edit">＋ Add a trigger</button>
    ${tc.tagged < 3 ? `<div style="margin-top:10px">${collecting(tc.tagged, 3, 'tagged logs')}</div>` : ''}
    ${note('A swap is what you do instead, for two minutes, the moment the trigger shows up. It appears in the Shield and on the hour you set it for.')}
    ${related([['exp', null, '🧪', 'Experiments', 'Test one plan for 7 days'], ['danger', null, '⏰', 'Danger hours']])}`;
} };
let TS = null, TOWN = '';
function trigSwapView() {
  const t = trig(TS); if (!t) return '';
  const choices = [...new Set([...(t.plan ? [t.plan] : []), ...swapChoices()])];
  return `<h3>${h(t.icon)} ${h(t.name)}</h3><p class="lead">When this shows up, what do you do for two minutes instead?</p>
    <div class="vstack">${choices.map((c, i) => `<button class="btn block swapb${t.plan === c ? ' primary' : ''}" data-act="tg-set" data-i="${i}">${h(c)}</button>`).join('')}</div>
    <div class="sec">Your own</div><div class="hstack"><input class="grow" data-in="tg-own" placeholder="e.g. 10 squats, then one MCQ" maxlength="80" value="${h(TOWN)}" style="min-height:44px"><button class="btn primary" data-act="tg-own">Save</button></div>
    ${t.plan ? '<button class="link small" style="margin-top:12px" data-act="tg-clear">Remove the swap</button>' : ''}`;
}
ACT['tg-swap'] = el => { haptic(); TS = el.dataset.t; TOWN = ''; openSheet(trigSwapView, { onClose: () => { TS = null; } }); };
const setPlan = v => { const t = trig(TS); if (!t) return; if (v) t.plan = v; else delete t.plan; touch('lists'); haptic(2); commit(); closeSheet(); toast(v ? `Swap saved for ${t.name.toLowerCase()}` : 'Swap removed'); };
ACT['tg-set'] = el => { const t = trig(TS); if (!t) return; const choices = [...new Set([...(t.plan ? [t.plan] : []), ...swapChoices()])]; setPlan(choices[+el.dataset.i]); };
INPUT['tg-own'] = el => { TOWN = el.value; };
ACT['tg-own'] = () => { const v = TOWN.trim().slice(0, 80); if (!v) return toast('Type the swap first'); setPlan(v); };
ACT['tg-clear'] = () => setPlan('');

/* ---------- Money: spent against reclaimed ---------- */
SCREENS.money = { title: () => 'Money & time', render() {
  const sp = spent(30), rc = reclaimed(30), c = calib(), total = sp.reduce((a, x) => a + x.money, 0), L = days(30);
  const v = L.map(x => active('habits').reduce((a, hb) => a + spentOn(x, hb.id), 0));
  const urges = L.reduce((a, x) => a + sumOn(x, 'urge_resisted'), 0), base = rc.calibrating ? null : Object.values(rc.baseSpend || {}).reduce((a, b) => a + b, 0);
  const year = !rc.calibrating && rc.days >= 7 ? rc.money / rc.days * 365 : null, pace = L.slice(0, -1).filter(tracked).length >= 7 ? total / Math.max(1, L.filter(tracked).length) * 365 : null;
  const rcOf = hb => reclaimed(30, x => x.id === hb.id);
  return `${card(`<div class="ledger"><div><small>Spent · 30 days</small><b class="num bad-t">${rupee(total)}</b></div><div><small>Reclaimed vs week 1</small><b class="num ${rc.calibrating ? '' : rc.money < 0 ? 'bad-t' : 'good-t'}">${rc.calibrating ? '–' : `${rc.money < 0 ? '−' : '+'}${rupee(Math.abs(Math.round(rc.money)))}`}</b></div></div>
      ${rc.calibrating ? `<div style="margin-top:10px">${collecting(rc.have, 7, 'baseline days')}</div>` : ''}
      ${v.some(Boolean) ? `<div style="margin-top:12px">${spark(v, { base, color: 'var(--bad, #f07373)' })}</div><div class="ticks"><span>30 days ago</span><span>${base != null ? `dashed: week 1, ${rupee(Math.round(base))}/day` : 'today'}</span></div>` : ''}`, 'mo-led')}
    ${year != null ? card(`<div class="proj"><span>📈</span><div><b class="num ${year < 0 ? 'bad-t' : 'good-t'}">${year < 0 ? '−' : '+'}${rupee(Math.abs(Math.round(year / 100) * 100))} a year</b><small>${year < 0 ? 'more than week 1, if this month repeats all year' : 'kept, if this month repeats all year'}${pace != null ? ` · spending pace ${rupee(Math.round(pace / 100) * 100)}/yr` : ''}</small></div></div>`, 'mo-proj') : card(`<div class="proj"><span>📈</span><div><b>Yearly projection</b><small>${rc.calibrating ? `Starts once week 1 is in (${rc.have}/7 days).` : 'Needs 7 days after week 1.'}${pace != null ? ` Spending pace today: ${rupee(Math.round(pace / 100) * 100)} a year.` : ''}</small></div></div>`, 'mo-proj')}
    ${stats([[urges, 'urges beaten'], [rc.calibrating ? '–' : `${rc.mins < 0 ? '−' : ''}${dur(Math.abs(Math.round(rc.mins)))}`, rc.mins < 0 ? 'time lost vs week 1' : 'time reclaimed', rc.calibrating ? '' : rc.mins < 0 ? 'bad-t' : 'good-t']])}
    ${jarCard()}
    ${group('Ledger by habit', sp.map(x => { const r = rcOf(x.hb); return row({ id: 'watch', p: { id: x.hb.id }, icon: h(x.hb.icon), title: h(showName(x.hb)), sub: `${x.n} logged${x.mins ? ` · ~${dur(x.mins)}` : ''}${r.calibrating ? '' : ` · <span class="${r.money < 0 ? 'bad-t' : 'good-t'}">${r.money < 0 ? '−' : '+'}${rupee(Math.abs(Math.round(r.money)))} vs week 1</span>`}`, value: rupee(x.money) }); }), 'mo-h')}
    ${!rc.calibrating ? note(`Against your first 7 tracked days: ${active('habits').filter(hb => !hb.vault || vault.open).map(hb => `${h(showName(hb))} ${hb.unit === 'min' ? dur(baselineOf(hb, c)) : f1(baselineOf(hb, c))}/day`).join(' · ')}.`) : note('Your first 7 tracked days become the baseline. Nothing is estimated.')}`;
} };

/* ---------- Sound: two cards and a fade timer ---------- */
const FADES = [[0, 'Off'], [15, '15m'], [30, '30m'], [60, '1h'], [90, '1h 30m']];
let fadeT = null;
SCREENS.sound = { title: () => 'Sound', render() {
  const np = audio.playing(), fade = +S.settings.noiseFade || 0;
  const one = ([v, ic, t, s2]) => `<button class="sndc${np === v ? ' on' : ''}" data-key="snd-${v}" data-act="noise" data-v="${v}"><span class="sn-i">${ic}</span><b>${t}</b><small>${s2}</small><span class="sn-s">${np === v ? '<span class="eq"><i></i><i></i><i></i></span> Playing · tap to stop' : '▶︎ Play'}</span></button>`;
  return `<div class="sndg" data-key="snd-g">${[['brown', '🟤', 'Brown noise', 'Deep and steady, for study and sleep'], ['rain', '🌧️', 'Rain', 'Softer, with texture']].map(one).join('')}</div>
    ${sec('Fade out after', 'snd-f', fade ? dur(fade) : 'off')}<div class="chips flat" data-key="snd-fc">${FADES.map(([m, l]) => `<button class="chip big${fade === m ? ' on' : ''}" data-act="snd-fade" data-v="${m}">${l}</button>`).join('')}</div>
    ${card(`<label class="small muted">Volume</label><input type="range" min="0" max="1" step="0.05" value="${S.settings.noiseVol}" data-in="c-vol" aria-label="Volume" style="margin-top:10px">`, 'snd-v')}
    ${note('Works offline and keeps playing with the screen locked. The fade timer also applies when sleep noise starts by itself at bedtime.')}`;
} };
ACT['snd-fade'] = el => {
  const m = +el.dataset.v; S.settings.noiseFade = m; touch('settings'); haptic(); commit();
  const k = audio.playing(); clearTimeout(fadeT);
  if (k) { if (window.webkit?.messageHandlers?.dm) audio.play(k, +S.settings.noiseVol || 0.5, m); else if (m) fadeT = setTimeout(() => { audio.stop(); app.render(); }, m * 6e4); }
  toast(m ? `Fades out after ${dur(m)}` : 'Fade timer off');
};

/* ---------- actions ---------- */
ACT['c-trig-edit'] = () => openEditor('triggers');
ACT['c-shield'] = () => openShield();
ACT['c-sos'] = () => openSOS();
ACT['c-edit'] = () => openEditor('habits');
// How sure the number is, in one sentence.
function scrNote(sc) {
  const M = screenModel(), both = sc.typed[1] && (sc.typed[2] || !sc.ipad);
  if (both) return "Today is Apple's own number.";
  const fit = M.fitted ? `Fitted to Apple's number on ${M.fitted} days: one visit to an app counts at most ${M.L} min.` : '';
  if (!sc.est) return fit;
  return `~ means estimated. Locking the phone inside an app doesn't tell iOS you left, so a session with no close counts as your usual ${M.U} min. ${fit || "Type Apple's number in the Night Debrief on two nights and DayPulse fits itself to it."}`;
}
ACT['c-screen'] = () => openStudio('screen');
// A second tap within 3 minutes of the last log asks first: tap + again within 6 seconds to log it.
let dupe = null;
ACT['hb-plus'] = el => {
  const hb = habit(el.dataset.id);
  // Sometimes shared (a J): ask who with. The sheet is the confirmation, so no second-tap guard.
  if ((hb.share || askWho(hb)) && hb.unit !== 'min') return openShare(hb.id, el.dataset.p ? +el.dataset.p : null);
  const last = lastLog(hb.id), ago = last ? Date.now() - last.at : Infinity, sure = dupe?.id === hb.id && Date.now() - dupe.at < 6000;
  if (hb.unit !== 'min' && ago < 3 * 6e4 && !sure) {
    dupe = { id: hb.id, at: Date.now() }; haptic();
    return toast(`${showName(hb)}: you logged one ${ago < 60000 ? `${Math.max(1, Math.round(ago / 1000))} s` : `${Math.round(ago / 6e4)} min`} ago. Another one? Tap + again.`, null, 6000);
  }
  dupe = null;
  // Already confirmed once (a second one within 3 minutes): pace doesn't ask again.
  if (!sure && paceBump(hb, openShield)) return;
  logHabit(hb, el.dataset.p ? +el.dataset.p : null);
};
// One log. w = who with (1 alone, N = N of you): a session counts as one either way; the group
// size is what it's mapped with (and a shared one's price is split, quietly).
function logHabit(hb, price, w = null, opts = {}) {
  const { at = null, tr = null } = opts || {};
  const validAt = at != null && Number.isFinite(+at) && +at <= Date.now() ? +at : null;
  const isNow = !validAt || Date.now() - validAt < 5 * 6e4;
  const isMin = hb.unit === 'min', v = isMin ? +hb.step || 15 : 1;
  const p = price != null ? price : isMin ? null : pricesOf(hb).length ? +hb.cost || pricesOf(hb)[0] : w > 1 && +hb.cost ? +hb.cost : null;
  const cost = p == null ? null : w > 1 && hb.share ? Math.round(p / w * 100) / 100 : p;
  // With pace on, each log keeps how many minutes early it came (0 = on pace). Only when logging "now".
  const pc = isMin || !isNow ? null : pace(hb);
  const e = addEvent(hb.id, v, { ...(validAt != null ? { at: validAt } : {}), ...(tr ? { tr } : {}), ...(cost != null ? { cost } : {}), ...(w ? { w } : {}), ...(pc?.left ? { pe: pc.early } : {}), ...(hb.swFor ? { sw: hb.swFor } : {}) });
  if (e && !isMin && !tr) tagGuess(e);
  // Passing the cap gets its own buzz (Settings → Haptics → Cap passed).
  const ld = dayOf(e ? e.at : Date.now()), n = countOn(ld, hb.id), n0 = n - v, cap = +hb.cap || 0;
  haptic(1, ld === today() && cap && n0 <= cap && n0 + v > cap ? 'cap' : 'log'); commit();
  const msg = validAt != null && e
    ? `${showName(hb)} · ${clock(e.at)}${ld !== today() ? ` (${fmtDay(ld)})` : ''} · ${isMin ? dur(n) : qty(n)} that day${w ? ` · ${w === 1 ? 'alone' : shareTxt(w)}` : ''}`
    : `${showName(hb)} · ${isMin ? dur(n) : qty(n)} today${w ? ` · ${w === 1 ? 'alone' : shareTxt(w)}` : ''}${n > cap ? ' (over cap)' : ''}`;
  toast(msg, () => { if (e) removeEvent(e.id); commit(); });
  if (e && !isMin && !tr) askTrigger(e, `${showName(hb)}: what set it off?`);
  return e;
}
/* ---------- log earlier (backdated slip) ---------- */
const toHMInput = ms => { const t = new Date(ms); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const combineDT = (d, hmStr) => {
  const [H, M] = String(hmStr || '').split(':').map(Number);
  if (!Number.isFinite(H) || !Number.isFinite(M)) return NaN;
  const dt = parseD(d); dt.setHours(H, M, 0, 0); return dt.getTime();
};
let lateFor = null;
export function openLateLog(id = null) {
  const H = active('habits').filter(x => !(x.vault && !vault.open));
  const pick = id && habit(id) && !(habit(id).vault && !vault.open) ? id : (H[0]?.id || null);
  const t0 = new Date(Date.now() - 30 * 6e4), td = today(), d0 = iso(t0);
  lateFor = { id: pick, fixed: !!id, d: d0 <= td ? d0 : td, hm: d0 <= td ? toHMInput(t0) : '22:00', p: null, w: null, tr: null };
  openSheet(lateView, { onClose: () => { lateFor = null; } });
}
function lateView() {
  if (!lateFor) return '';
  const H = active('habits').filter(x => !(x.vault && !vault.open));
  const hb = lateFor.id ? habit(lateFor.id) : H[0];
  if (!hb) return '<div class="empty">No active habits.</div>';
  const td = today(), yest = addDays(td, -1), prs = pricesOf(hb), curP = lateFor.p ?? (prs.length ? (+hb.cost || prs[0]) : null);
  const needW = (hb.share || askWho(hb)) && hb.unit !== 'min', curW = lateFor.w || 1;
  const ts = combineDT(lateFor.d, lateFor.hm), dispT = Number.isFinite(ts) ? clock(ts) : lateFor.hm;
  const trigs = active('triggers');
  return `<h3>🕐 Log earlier</h3>
    ${!lateFor.fixed && H.length > 1 ? `<div class="sec">Habit</div><div class="chips flat">${H.map(x => `<button class="chip${x.id === hb.id ? ' on' : ''}" data-act="hb-late-id" data-id="${h(x.id)}">${h(x.icon || '•')} ${h(showName(x))}</button>`).join('')}</div>` : `<p class="lead">${h(hb.icon || '•')} ${h(showName(hb))}</p>`}
    <div class="sec">Day</div>
    <div class="chips flat" style="align-items:center;gap:8px">
      <button class="chip${lateFor.d === td ? ' on' : ''}" data-act="hb-late-d" data-v="${td}">Today</button>
      <button class="chip${lateFor.d === yest ? ' on' : ''}" data-act="hb-late-d" data-v="${yest}">Yesterday</button>
      <input class="in sm" type="date" max="${td}" value="${h(lateFor.d)}" data-ch="hb-late-d" aria-label="Date" style="width:auto;flex:0 0 auto">
    </div>
    <div class="sec">When</div>
    <div class="chips flat" style="align-items:center;gap:8px">
      ${lateFor.d === td ? [[15, '15m ago'], [30, '30m ago'], [60, '1h ago'], [120, '2h ago'], [180, '3h ago']].map(([m, l]) => `<button class="chip" data-act="hb-late-ago" data-m="${m}">${l}</button>`).join('') : ''}
      <input class="in sm" type="time" value="${h(lateFor.hm)}" data-ch="hb-late-t" aria-label="Time" style="width:auto;flex:0 0 auto">
    </div>
    ${prs.length > 1 ? `<div class="sec">Price</div><div class="chips flat">${prs.map(pr => `<button class="chip${curP === pr ? ' on' : ''}" data-act="hb-late-p" data-v="${pr}">₹${pr}</button>`).join('')}</div>` : ''}
    ${needW ? `<div class="sec">Who with</div><div class="chips flat">${SHARE_N.map(k => `<button class="chip${curW === k ? ' on' : ''}" data-act="hb-late-w" data-v="${k}">${k === 1 ? 'Alone' : k === 5 ? '5+' : k}</button>`).join('')}</div>` : ''}
    ${trigs.length ? `<div class="sec">What set it off? <span class="faint">(optional)</span></div><div class="chips flat">${trigs.map(t => `<button class="chip${lateFor.tr === t.id ? ' on' : ''}" data-act="hb-late-tr" data-v="${h(t.id)}">${h(t.icon)} ${h(t.name)}</button>`).join('')}</div>` : ''}
    <div class="btns" style="margin-top:16px"><button class="btn primary block" data-act="hb-late-go">Log ${h(showName(hb))} · ${dispT}${lateFor.d !== td ? ` (${fmtDay(lateFor.d)})` : ''}</button></div>`;
}
ACT['hb-late'] = el => { haptic(); openLateLog(el.dataset.id || null); };
ACT['hb-late-id'] = el => { if (!lateFor) return; lateFor.id = el.dataset.id; lateFor.p = null; lateFor.w = null; haptic(); refreshSheet(); };
ACT['hb-late-d'] = el => {
  if (!lateFor) return;
  const v = el.dataset.v, td = today(), yest = addDays(td, -1);
  if (v !== lateFor.d) {
    lateFor.d = v;
    if (v === yest) lateFor.hm = '22:00';
    else if (v === td && combineDT(td, lateFor.hm) > Date.now()) lateFor.hm = toHMInput(Date.now() - 30 * 6e4);
  }
  haptic(); refreshSheet();
};
CHANGE['hb-late-d'] = el => { if (!lateFor || !el.value) return; lateFor.d = el.value; refreshSheet(); };
ACT['hb-late-ago'] = el => {
  if (!lateFor) return;
  const t = new Date(Date.now() - (+el.dataset.m || 30) * 6e4);
  lateFor.d = iso(t); lateFor.hm = toHMInput(t);
  haptic(); refreshSheet();
};
CHANGE['hb-late-t'] = el => { if (!lateFor || !el.value) return; lateFor.hm = el.value; refreshSheet(); };
ACT['hb-late-p'] = el => { if (!lateFor) return; lateFor.p = +el.dataset.v; haptic(); refreshSheet(); };
ACT['hb-late-w'] = el => { if (!lateFor) return; lateFor.w = +el.dataset.v; haptic(); refreshSheet(); };
ACT['hb-late-tr'] = el => { if (!lateFor) return; lateFor.tr = lateFor.tr === el.dataset.v ? null : el.dataset.v; haptic(); refreshSheet(); };
ACT['hb-late-go'] = () => {
  if (!lateFor) return closeSheet();
  const hb = habit(lateFor.id); if (!hb) return closeSheet();
  const ts = combineDT(lateFor.d, lateFor.hm);
  if (!Number.isFinite(ts)) return toast('Pick a valid time');
  if (ts > Date.now()) return toast("Can't log a future time");
  const prs = pricesOf(hb), price = prs.length > 1 ? (lateFor.p ?? (+hb.cost || prs[0])) : null;
  const needW = (hb.share || askWho(hb)) && hb.unit !== 'min', w = needW ? (lateFor.w || 1) : null;
  const tr = lateFor.tr || null;
  closeSheet();
  logHabit(hb, price, w, { at: ts, tr });
};
/* ---------- who with: alone, or with people ---------- */
let shareFor = null;
export function openShare(id, price = null) { shareFor = { id, price }; openSheet(shareView, { onClose: () => { shareFor = null; } }); }
const SHARE_N = [1, 2, 3, 4, 5];
function shareView() {
  const hb = shareFor && habit(shareFor.id); if (!hb) return '';
  const last = lastLog(hb.id), ago = last ? Date.now() - last.at : Infinity, n = countOn(today(), hb.id), cap = +hb.cap || 0;
  const from = Date.now() - 30 * 864e5, ev = S.events.filter(e => e.k === hb.id && e.at >= from), lastW = withOf(ev.filter(e => withOf(e)).pop() || {});
  const cnt = k => ev.filter(e => k === 5 ? withOf(e) >= 5 : withOf(e) === k).length;
  const opt = k => `<button class="sh-o${lastW === k ? ' last' : ''}" data-act="hb-share" data-n="${k}" data-key="sh-${k}" aria-label="${h(showName(hb))} +1 · ${k === 1 ? 'alone' : k === 5 ? '5 or more of us' : `${k} of us`}"><span class="sh-e">${k === 1 ? '🧍' : '👥'}</span><b>${k === 1 ? 'Alone' : k === 5 ? '5 or more of us' : `${k} of us`}</b><small class="num">${cnt(k) ? `${plural(cnt(k), 'time')} in 30 days` : k === 1 ? 'just you' : 'with people'}</small></button>`;
  return `<div class="tk-h"><span class="em" style="font-size:26px">${h(hb.icon)}</span><span class="grow"><b>${h(showName(hb))}</b><small>Who with? <span class="num">${qty(n)} / ${qty(cap)} today</span>${ago < 15 * 6e4 ? ` · <span class="warn-t">last one ${ago < 6e4 ? 'just now' : `${Math.round(ago / 6e4)} min ago`}</span>` : ''}</small></span></div>
    ${ruleBanner(hb.id)}
    <div class="sh-g">${SHARE_N.map(opt).join('')}</div>
    <p class="hint">${hb.share ? 'Each one counts once, alone or shared. Who with is mapped with it: the habit\'s page shows alone against with people, and a shared one is tagged 👥 With friends.' : 'Your plan\'s stage is alone only, so each one asks who with. Alone is inside the plan; with people breaks it.'}</p>
    <button class="link small" style="margin-top:8px" data-act="hb-late" data-id="${hb.id}">🕐 Happened earlier? Pick time</button>`;
}
ACT['hb-share'] = el => { const f = shareFor, hb = f && habit(f.id); if (!hb) return closeSheet(); closeSheet(); logHabit(hb, f.price, +el.dataset.n); };
ACT['hb-minus'] = el => {
  const last = eventsOn(today(), el.dataset.id).pop(); if (!last) return toast('Nothing logged today');
  const hb = habit(el.dataset.id); removeEvent(last.id); haptic(); commit();
  // Say what went, and what's left: the Undo on this toast puts it back.
  if (hb) { const n = countOn(today(), hb.id); toast(`Removed the ${clock(last.at)} one · ${showName(hb)} · ${hb.unit === 'min' ? dur(n) : qty(n)} today`); }
};
INPUT['c-vol'] = el => { S.settings.noiseVol = +el.value; audio.setVol(+el.value); touch('settings'); clearTimeout(INPUT._vt); INPUT._vt = setTimeout(() => commit(), 500); };
ACT['c-noise-off'] = () => { audio.stop(); haptic(); app.render(); };
ACT['c-screen-total'] = el => {
  const dev = +el.dataset.v, m = prompt(`${DEVICES[dev]} Screen Time today, in minutes (Settings → Screen Time)`);
  const v = parseInt(m, 10); if (!(v >= 0 && v < 1440)) return;
  for (const e of eventsOn(today(), 'screen_total').filter(e => (+e.dev || 1) === dev)) removeEvent(e.id);
  addEvent('screen_total', v, { dev }); commit(); toast(`${DEVICES[dev]} ${dur(v)} saved`);
};

/* ---------- one habit ---------- */
ACT['hb-open'] = el => push('watch', { id: el.dataset.id });
ACT['hb-unlock'] = el => unlockVault(() => app.render());
ACT['hb-taper'] = el => { const hb = habit(el.dataset.id); if ((+hb.cap || 0) <= 0) return toast('Already at zero'); hb.cap = Math.max(0, (+hb.cap || 0) - (hb.unit === 'min' ? 15 : 1)); touch('lists'); haptic(); commit(); toast(`New cap ${hb.unit === 'min' ? dur(hb.cap) : hb.cap}. One step down.`); };
ACT['hb-edit'] = () => openEditor('habits');
ACT['hb-del'] = el => { removeEvent(el.dataset.id); haptic(); commit(); };
export const _u = { closeSheet, refreshSheet, seg, minOfDay, openPin };

// A soft tick under the quick actions here (the sound respects Settings › UI sounds).
document.addEventListener('click', e => { const el = e.target.closest?.('[data-act]'); if (el && S.ui.tab === 'control' && el.closest('#view, .sheet') && (el.dataset.act !== 'floor' || el.classList.contains('chip') || e.target.closest('.chk')) && /^(c-shield|c-shield-id|hb-plus|hb-minus|dg-shield|rep|floor)$/.test(el.dataset.act)) playSfx('tick'); }, true);
