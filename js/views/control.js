// Control: the watchlist (Stealth names by default), Urge Shield + SOS, the 24-hour slip radar,
// money & hours reclaimed, Screen Time, and offline noise.

// "· last 12 min ago" (live), so a second log of the same one is never a guess. Not for a locked vault.
// The Clean Clock: time since the last one, ticking ("14h 22m clean"). Under 10 minutes it says "last
// 3 min ago" instead, so a second tap of the same one is never a guess. Not for a locked vault.
import { S, screenOn, P, h, pad, iso, plural, parseD, today, addDays, fmtDay, dur, clock, hm, rupee, active, habit, showName, countOn, sumOn, capStreak, lastSlip, addEvent, removeEvent, eventsOn, vault, touch, dayOf, minOfDay, screenMins, screenModel, screenSessions, DEVICES, pricesOf, spentOn, typicalCost, costOf, paidOf, withOf, qty, shareTxt, tracked, lastLog, chk, floorDone, floorStats, floorOn, builtOn, repsPct, moment, kindOf, allowOf, ownCap, floorPct, modeOf, DOW, peekDay } from '../core.js';
import { bar, seg, ICON, ii, haptic, toast, openSheet, closeSheet, refreshSheet, pushSheet, CHECK, askInput } from '../ui.js';
import { SECTIONS, push, SCREENS } from '../nav.js';
import { dd } from '../dd.js';
import { playSfx } from '../sfx.js';
import { days, spanLabel, avg, f1, pct, go, tile, tiles, row, group, related, note, stats, bars, hours, mini, card, sec, line } from './kit.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import * as audio from '../audio.js';
import { topBar } from './today.js';
import { openShield, openSOS, unlockVault, openPin } from './flows.js';
import { openEditor } from './editor.js';
import { openStudio } from './settings.js';
import { riskWindow, winLabel, triggerCounts, reclaimed, spent, untagged, calib, baselineOf, windows, windowTrigger, trig, studyCost, mondayOf, slipEvents, studyWeek, studyMovers, weekTargetLabel, todayLabel } from '../coach.js';
import { askTrigger, openTagger, deepRows, ladOf, ladTxt, ladCards, askWho, planCard, eligible, pace, paceTxt, paceBump, paceCard, whyCard, jarCard, winPlansGroup, swTxt, switchCard } from './deep.js';
import { tagGuess, guessedTags, graduate } from '../guess.js';
import { ruleBanner } from './rules.js';
import { effects, drivers, metricOf, strength, factorTone, gaps, habitEvents, fx, pastDays, factorOf, splitBy, balance, goodBadMins, payback, weakDay, timing } from '../analysis.js';
import { cpill, strip as cstrip, collecting, clock24, logLine, startFor, spark, swapChoices, topTrig, openHour, blueprintCard } from './dossier.js';
import { ring, smallOf, easyDay, strip, anchorOf, anchorLine, ANCHORS } from '../floorx.js';
import { renderHeatmap90 } from '../charts.js';
import { timerOf, usualOf, liveTask, openLink, studyGoalDay } from '../tasks.js';
import { paint } from '../ledger.js';
import { pgLinked, pgLive, pgToday, pgUrl } from '../pg27.js';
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
    ${ctlDD('floor', '🧱', 'Full Floor · 30-day grid & streaks', ed ? 'low-battery' : '')}
    ${reps.length ? ctlDD('reps', '🎸', 'Personality reps · 2 weeks') : ''}`;
}
// The Floor grid, reps, good & bad and money live on Control's first page as collapsible sections
// (old links to those screens open them here, through SCREEN_ALIAS).
const ctlDD = (k, icon, title, sub) => dd(`ctl:${k}`, `<span class="em">${icon}</span> ${title}`, () => `${SECTIONS[k].action ? `<div class="ctl-act">${SECTIONS[k].action({})}</div>` : ''}${SECTIONS[k].render({})}`, { cls: 'card flush ctl-dd', sub });
function ctlBalance(d) {
  return `${bounceCtl(d)}
    ${renderHeatmap90(null, S.ui.hmDay || d, 'ctl-hm')}
    ${balanceCard()}
    ${liftDrain()}
    ${ctlDD('gb', '⚖️', 'Good & bad allowances & rules')}`;
}
export function render() {
  const d = today(), R = riskWindow(null, 30), urges = sumOn(d, 'urge_resisted'), sc = screenMins(d), cap = +S.settings.screenCap || 90;
  const tc = triggerCounts(null, 30), sp = spent(30), money = sp.reduce((a, x) => a + x.money, 0), ws = windows();
  const L7 = days(7), segKey = ['break', 'build', 'balance'].includes(S.ui.ctlSeg) ? S.ui.ctlSeg : 'break';
  const breakBody = () => `${ladCards()}
    ${sec('Watchlist · today', 'wl', '<span class="hstack" style="gap:12px"><button class="link" data-act="hb-late">🕐 Log earlier</button><button class="link" data-act="c-edit">Edit</button></span>')}
    <div class="card flush" data-key="wl">${active('habits').map(hb => habitRow(hb, d)).join('')}</div>
    ${keptLine()}
    ${tiles('c-tiles', [
      screenOn() && tile({ id: 'screen', icon: ICON.phone, title: 'Screen Time', value: sc.total ? `${sc.est ? '~' : ''}${dur(sc.total)}` : '–', c: 'var(--violet)', sub: sc.total ? `of ${dur(cap)}` : 'Not set up', viz: mini(L7.map(x => screenMins(x).total), 'var(--violet)'), tone: sc.total > cap ? 'over' : '' }),
      tile({ id: 'danger', icon: '⏰', title: 'Danger hours', value: ws[0] ? winLabel(ws[0]) : R.from != null ? winLabel(R) : R.total ? peakHr(R.hours) : '0', c: 'var(--bad)', sub: ws[0] ? showName(ws[0].hb) : R.from != null ? 'all habits' : R.total ? `peak · ${R.total} logs` : 'No slips in 30 days', viz: hours24(R.hours) }),
      tile({ id: 'triggers', icon: '🎯', title: 'Triggers', value: tc.list[0] ? `${tc.list[0].t.icon}` : tc.total, c: 'var(--warn)', sub: tc.list[0] ? `${h(tc.list[0].t.name)} · ${tc.list[0].n}` : `${tc.tagged} of ${tc.total} tagged`, viz: '' }),
      tile({ id: 'money', icon: '₹', title: `Money · ${spanLabel(30)}`, value: rupee(money), c: 'var(--accent-2)', sub: sp.length ? sp.map(x => showName(x.hb)).slice(0, 2).join(' · ') : 'Nothing spent', viz: mini(days(14).map(x => active('habits').reduce((a, hb) => a + spentOn(x, hb.id), 0)), 'var(--accent-2)') })])}
    ${ctlDD('money', '₹', 'Money & time', rupee(money))}`;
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
  return `<div class="kept${up ? '' : ' down'}" data-key="wl-kept"><span>${up ? '🌱' : '↗'}</span><span class="grow">${up ? 'Reclaimed' : 'Against your first week'} · ${rc.days} days</span>${rc.money ? `<b class="num">${rc.money >= 0 ? '' : '−'}${rupee(Math.abs(Math.round(rc.money)))}</b>` : ''}${rc.mins ? `<b class="num">${rc.mins >= 0 ? '+' : '−'}${dur(Math.abs(Math.round(rc.mins)))}</b>` : ''}</div>`;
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
SECTIONS.watch = { title: p => { const hb = habit(p.id); return hb ? h(showName(hb)) : 'Habit'; }, render(p) {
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
    ${group('', [row({ id: 'hwhen', p: { id: hb.id }, icon: '🔍', title: 'Full deep dive', sub: 'When, why, costs, gaps, progress & calendar' })], 'w-ld')}
    <div class="btns" data-key="w-act"><button class="btn" data-act="hb-taper" data-id="${hb.id}">−1 cap (taper)</button><button class="btn" data-act="hb-edit">Edit</button></div>
    ${related([['danger', null, '⏰', 'Danger hours'], ['triggers', null, '🎯', 'Triggers'], ['gb', null, '⚖️', 'Good vs bad balance']])}`;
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
SECTIONS.logs = { title: () => 'All logs', render(p) {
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
  return card(`<div class="impact ${diff >= 15 ? 'bad' : diff <= -15 ? 'good' : ''}"><span>📚</span><div><b>${Math.abs(diff) < 15 ? 'Study holds either way' : diff > 0 ? `${dur(diff)} less study on days over the limit` : `${dur(-diff)} more study on days over the limit`}</b><small>${dur(a)} a day over ${dur(cap)} (${A.length} days) vs ${dur(b)} within it (${B.length} days)</small></div></div>`, 's-imp');
}
SECTIONS.screen = { title: () => 'Screen Time', action: () => '<button class="link" data-act="c-screen">Set up</button>', render(p = {}) {
  const d = p.d && p.d <= today() ? p.d : today(), sc = screenMins(d), cap = +S.settings.screenCap || 90, L = days(14), v = L.map(x => screenMins(x).total || null), ss = screenSessions(d).slice().reverse();
  const a7 = avg(days(8).slice(0, -1).map(x => screenMins(x).total || null)), over = L.slice(0, -1).filter(x => screenMins(x).total > cap).length;
  const over1 = sc.total > cap, left = cap - sc.total;
  return `${card(`<div class="scr-h">${ring(Math.min(1, sc.total / cap), `<b class="num">${sc.est ? '~' : ''}${dur(sc.total)}</b><small>of ${dur(cap)}</small>`, 124, over1 ? 'var(--bad, #f07373)' : 'var(--violet)')}
      <div class="grow"><div class="scr-k ${over1 ? 'bad-t' : 'good-t'}">${over1 ? `${dur(-left)} over` : `${dur(left)} left`}</div><div class="small muted num" style="margin-top:4px">${ii('phone')} ${dur(sc.iphone)} · iPad ${dur(sc.ipad)}</div>
      <div class="small muted" style="margin-top:4px">${a7 == null ? 'No week yet' : `${dur(a7)} a day, last 7`} · ${over}/13 over</div></div></div>`, 's-now')}
    ${studyImpact(cap)}
    ${sec(spanLabel(14) === '14d' ? '14 days' : spanLabel(14), 's14', `limit ${dur(cap)}`)}${card(bars(v, { goal: cap, over: true, dayList: L, color: 'var(--violet)', fmt: dur }), 's-b')}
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
SECTIONS.danger = { title: () => 'Danger hours', render() {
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
ACT['dg-swap'] = () => { const hb = dgTop(), hr = DG; if (hb) pushSheet(() => openHour(hb.id, hr), { opener: true, back: 'Danger hour' }); };
ACT['dg-open'] = el => { closeSheet(); push('watch', { id: el.dataset.id }); };

/* ---------- Triggers: Trigger → Habit → 2-minute swap ---------- */
SECTIONS.triggers = { title: () => 'Triggers', action: () => '<button class="link" data-act="c-trig-edit">Edit</button>', render() {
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
    ${related([['danger', null, '⏰', 'Danger hours']])}`;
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
SECTIONS.money = { title: () => 'Money & time', render() {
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
  // Its Undo puts the same log back (same time, amount, price and note).
  const back = () => { const { id, ...rest } = last; addEvent(last.k, last.v, rest); commit(); };
  if (hb) { const n = countOn(today(), hb.id); toast(`Removed the ${clock(last.at)} one · ${showName(hb)} · ${hb.unit === 'min' ? dur(n) : qty(n)} today`, back); }
  else toast(`Removed the ${clock(last.at)} one`, back);
};
ACT['c-screen-total'] = async el => {
  const dev = +el.dataset.v, m = (await askInput({ title: `${DEVICES[dev]} Screen Time today, in minutes (Settings → Screen Time)` }));
  const v = parseInt(m, 10); if (!(v >= 0 && v < 1440)) return;
  for (const e of eventsOn(today(), 'screen_total').filter(e => (+e.dev || 1) === dev)) removeEvent(e.id);
  addEvent('screen_total', v, { dev }); commit(); toast(`${DEVICES[dev]} ${dur(v)} saved`);
};

/* ---------- one habit ---------- */
ACT['hb-unlock'] = el => unlockVault(() => app.render());
ACT['hb-taper'] = el => { const hb = habit(el.dataset.id); if ((+hb.cap || 0) <= 0) return toast('Already at zero'); hb.cap = Math.max(0, (+hb.cap || 0) - (hb.unit === 'min' ? 15 : 1)); touch('lists'); haptic(); commit(); toast(`New cap ${hb.unit === 'min' ? dur(hb.cap) : hb.cap}. One step down.`); };
ACT['hb-edit'] = () => openEditor('habits');
ACT['hb-del'] = el => { removeEvent(el.dataset.id); haptic(); commit(); };
export const _u = { closeSheet, refreshSheet, seg, minOfDay, openPin };

// A soft tick under the quick actions here (the sound respects Settings › UI sounds).
document.addEventListener('click', e => { const el = e.target.closest?.('[data-act]'); if (el && S.ui.tab === 'control' && el.closest('#view, .sheet') && (el.dataset.act !== 'floor' || el.classList.contains('chip') || e.target.closest('.chk')) && /^(c-shield|c-shield-id|hb-plus|hb-minus|dg-shield|rep|floor)$/.test(el.dataset.act)) playSfx('tick'); }, true);

// ── Merged from views/goodbad.js (9.80) ──
// Good and bad habits (9.20): every timer is good, neutral or a time sink, your choice. Time sinks get
// a daily allowance; past it, the day score drops and "What makes a good day" marks them. Counted
// habits (cigarettes, J's…) are bad habits with caps; the Floor and reps are the good ones.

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

SECTIONS.gb = {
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

// ── Merged from views/habit.js (9.80) ──
// The Floor in depth: the whole Floor over 30 days, one screen per Floor item (today's steps,
// streaks, Strength, 12 weeks), the Full-Build reps, and this week's NEET PG study.

const item = id => active('floor').find(f => f.id === id);
function grid(f, d) {
  const mon = addDays(d, -((parseD(d).getDay() + 6) % 7)), from = addDays(mon, -77), cells = [];
  for (let i = 0; i < 84; i++) {
    const x = addDays(from, i);
    const c = x > d ? 'fut' : x < S.settings.start ? 'pre' : floorDone(x, f) ? 'on' : tracked(x) && x < d ? 'miss' : x < d ? 'gap' : '';
    cells.push(`<i class="${c}${x === d ? ' t' : ''}" title="${fmtDay(x)}"${x <= d && x >= S.settings.start ? ` data-act="ds-day" data-id="${h(f.id)}" data-d="${x}"` : ''}></i>`);
  }
  return `<div class="hgrid">${cells.join('')}</div>`;
}
const WDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const weekdayLabels = () => `<div class="ch-x" style="--n:7">${DOW.map(x => `<span>${x[0]}</span>`).join('')}</div>`;

// The top of a Floor item: Strength as a ring, the streak inside it, the last 21 days beside it,
// the hard-day version and the anchor, and the two buttons that matter.
function fHero(f, d, st, done) {
  const sm = !done && smallOf(f, d), left = Math.max(0, 21 - st.cur), key = `f:${f.id}`, tm = timerOf(f), on = liveTask()?.key === key, anc = anchorOf(f);
  return card(`<div class="fhero">${ring(st.strength, `<b class="num">${pct(st.strength)}</b><small>strength</small>`, 112)}
    <div class="grow"><div class="fhero-k">${st.cur ? `🔥 ${st.cur} day${st.cur === 1 ? '' : 's'} in a row` : done ? '✓ Done today' : 'Start the streak today'}</div>
      ${strip(f, d, 21)}<div class="tiny faint" style="margin-top:4px">${f.grad ? 'Built habit' : left ? `${left} more to leave the Floor` : 'Ready to leave the Floor'} · best ${st.best} · ${st.pct30 == null || st.t30 < 3 ? 'new' : `${pct(st.pct30)} of 30 days`}</div>
      ${sm ? `<div class="fhero-min">🔋 ${h(easyDay(d))}: <b>${h(sm)}</b> counts today</div>` : f.minVer ? `<div class="tiny faint" style="margin-top:4px">🔋 Hard day: ${h(f.minVer)} counts</div>` : ''}
      ${anc ? `<div class="tiny" style="margin-top:4px">${anc[1]} ${anchorLine(f, d)}</div>` : ''}</div></div>
    <div class="tk-2" style="margin-top:12px"><button class="btn ${done ? '' : 'primary '}" data-act="hs-tick" data-id="${h(f.id)}">${done ? '✓ Done · undo' : 'Done today'}</button>${tm ? `<button class="btn${on ? ' primary' : ''}" data-act="tk-play" data-k="${key}">${on ? '■ Stop timer' : `▶ Start ${h(tm.icon || '')}`}</button>` : `<button class="btn" data-act="fl-tmr" data-id="${h(f.id)}">⏱ Time it</button>`}</div>`, 'hs-hero');
}
// What doing it buys you: the same day, done against skipped.
function paybackStrip(f) {
  const P = payback(f), tone = r => !r.ok || strength(r.eff) === 'none' || r.fmt(r.a) === r.fmt(r.b) ? '' : r.eff > 0 ? 'good' : 'bad';
  const lbl = { score: 'Day score', study: 'NEET PG study', mood: 'Battery', slips: 'Slips that day' };
  return cstrip('What it pays back', 'hs-pay', P.rows.map(r => cpill({ key: `hp-${r.k}`, i: r.i, l: lbl[r.k], a: r.ok ? r.fmt(r.a) : '', b: r.ok ? r.fmt(r.b) : '', la: 'done days', lb: 'skipped', tone: tone(r), go: r.go ? go(...r.go) : '', wait: r.ok ? null : collecting(Math.min(r.nA, r.nB)) })));
}
// When in the day it gets done, and how long it takes against the plan.
function timingCard(f) {
  const T = timing(f), mx = Math.max(...T.b), names = ['Morning', 'Afternoon', 'Evening'], icons = ['🌅', '☀️', '🌙'];
  const when = T.n >= 3 ? `<div class="tseg">${T.b.map((v, i) => `<div class="${v === mx && v ? 'on' : ''}"><span>${icons[i]}</span><b class="num">${v}</b><small>${names[i]}</small></div>`).join('')}</div>
    <p class="small" style="margin:8px 0 0">Usually around <b>${hm(T.med)}</b>${T.b[0] === mx ? '. Mornings are when it sticks: keep it there.' : T.b[2] === mx ? '. Late in the day it competes with being tired; an earlier anchor makes it safer.' : '.'}</p>`
    : `<div class="empty-sm">${collecting(T.n, 3, 'ticks')}<p class="hint">Each tick keeps its time. After three, this shows when in the day it really happens.</p></div>`;
  const plan = +f.mins || 0, L = days(30), V = L.map(x => +peekDay(x)?.tm?.[`f:${f.id}`] || null);
  const over = plan ? T.tm.filter(m => m > plan * 1.25).length : 0;
  const len = T.tm.length >= 2 ? `${bars(V, { dayList: L, goal: plan || null, color: timerOf(f)?.color || 'var(--accent)', tip: v => dur(v) })}
    <p class="small" style="margin:8px 0 0">Averages <b>${dur(T.avgTm)}</b>${plan ? ` against a plan of <b>${dur(plan)}</b>${over ? `; over by a quarter or more on ${over} of ${T.tm.length} days` : ', on plan'}` : ''}.</p>`
    : `<div class="empty-sm">${collecting(T.tm.length, 2, 'timed days')}<p class="hint">Start the timer when you do it and the length lands here, against your plan.</p></div>`;
  return `${sec('Timing', 'hs-tmg', T.n ? `${T.n} ticks, 60 days` : '')}${card(when, 'hs-when')}
    ${sec('How long it takes', 'hs-len', plan ? `plan ${dur(plan)}` : '30 days')}${card(`${len}<button class="link small" style="margin-top:8px" data-act="fl-plan" data-id="${h(f.id)}">${plan ? 'Change the plan' : 'Set a planned length'}</button>`, 'hs-lenc')}`;
}
ACT['fl-plan'] = async el => {
  const f = item(el.dataset.id); if (!f) return;
  const v = (await askInput({ title: 'Planned length in minutes (empty to remove).', value: f.mins || '' })); if (v == null) return;
  const n = Math.round(+v); if (n > 0 && n <= 240) f.mins = n; else delete f.mins; touch('lists'); haptic(); commit();
};
// Never miss twice: whatever was missed yesterday and isn't done yet today.
export function bounceCard(d = today(), key = 'f-bb') {
  const L = floorOn(d).filter(f => !floorDone(d, f) && floorStats(f, d).missed); if (!L.length) return '';
  return card(`<div class="bb-h">↩️ <b>Never miss twice</b></div><p class="small" style="margin:4px 0 10px">Missed yesterday. Doing ${L.length === 1 ? 'it' : 'them'} today keeps ${L.length === 1 ? 'the habit' : 'each habit'} alive: one miss is noise, two is a new pattern.${easyDay(d) ? ` The ${h(easyDay(d))} version counts.` : ''}</p>
    <div class="chips flat">${L.map(f => `<button class="chip big" data-act="hs-tick" data-id="${h(f.id)}">✓ ${h(f.icon || '•')} ${h(smallOf(f, d) || f.name)}</button>`).join('')}</div>`, key, 'bb');
}
// The Low-Battery version and the anchor, set from the item's screen.
ACT['fl-min'] = async el => {
  const f = item(el.dataset.id); if (!f) return;
  const v = (await askInput({ title: 'The smallest version that still counts on a hard day (e.g. 10m stretch, 15 Anki cards). Empty to remove.', value: f.minVer || '' }));
  if (v == null) return; const t = v.trim().slice(0, 60);
  if (t) f.minVer = t; else delete f.minVer; touch('lists'); haptic(); commit();
};
let ancFor = null;
const ancView = () => { const f = item(ancFor); if (!f) return '';
  return `<h3>Anchor: ${h(f.name)}</h3><p class="lead">Hang it off something that already happens every day. Now brings it up the moment the anchor's done, and Flow shows it.</p>
    <div class="vstack">${[...ANCHORS, [null, '✕', 'No anchor']].map(([k, i, l]) => `<button class="btn block${(f.anchor || null) === k ? ' primary' : ''}" data-act="fl-anc-set" data-v="${k || ''}">${i} ${k ? `After ${h(l)}` : h(l)}</button>`).join('')}</div>`; };
ACT['fl-anc'] = el => { ancFor = el.dataset.id; openSheet(ancView, { onClose: () => { ancFor = null; } }); };
ACT['fl-anc-set'] = el => {
  const f = item(ancFor); if (!f) return closeSheet();
  if (el.dataset.v) f.anchor = el.dataset.v; else delete f.anchor;
  touch('lists'); haptic(); commit(); closeSheet();
};

// One Floor item.
SECTIONS.fitem = { title: p => { const f = item(p.id); return f ? h(f.name) : 'Habit'; }, render(p) {
  const f = item(p.id); if (!f) return '<div class="empty">Not on the Floor any more.</div>';
  const d = today(), st = floorStats(f, d), done = floorDone(d, f), subs = f.sub ? active(f.sub) : [];
  const line = f.grad ? `A built habit since ${fmtDay(f.grad)}. Miss it 3 times in a week and it comes back to the Floor.`
    : st.missed && !done ? 'Missed yesterday. Do the smallest version today: two in a row is how habits fade.'
    : st.cur >= 21 ? '21 days straight. It can leave the Floor whenever you like.'
    : st.cur ? `${21 - st.cur} more days in a row and it can leave the Floor.` : '21 days in a row and it leaves the Floor.';
  // Which weekdays it gets missed on (8 weeks).
  const L = days(56).filter(x => x < d && x >= S.settings.start && tracked(x));
  const wk = [0, 1, 2, 3, 4, 5, 6].map(i => { const ds = L.filter(x => parseD(x).getDay() === i); return ds.length ? Math.round(ds.filter(x => floorDone(x, f)).length / ds.length * 100) : null; });
  const wd = weakDay(f), key = `f:${f.id}`, tm = timerOf(f), u = usualOf(key, d);
  const weak = wd ? `<div class="wk-l" data-key="hs-wk"><b>Weakest: ${WDAYS[wd.w]}</b>, done ${pct(wd.r)} against ${pct(wd.rr)} on other days${wd.why ? `. On ${WDAYS[wd.w]} ${wd.why}.` : '.'}
      ${!f.minVer ? `<button class="link small" data-act="fl-min" data-id="${h(f.id)}">Give ${WDAYS[wd.w]} a Low-Battery version</button>` : !anchorOf(f) ? `<button class="link small" data-act="fl-anc" data-id="${h(f.id)}">Anchor it to something ${WDAYS[wd.w]} always have</button>` : ''}</div>`
    : `<div style="margin-top:8px">${collecting(L.length, 14)}</div>`;
  return `${fHero(f, d, st, done)}
    ${paybackStrip(f)}
    ${subs.length ? `${sec('Steps today')}<div class="chips flat" data-key="hs-s">${subs.map(s => `<button class="chip big${chk(d, `${f.sub}:${s.id}`) ? ' on' : ''}" data-act="sub" data-l="${f.sub}" data-id="${s.id}">${h(s.name)}</button>`).join('')}</div>` : ''}
    ${sec('Last 12 weeks', 'hs-12', 'tap a day')}${card(`${grid(f, d)}<div class="hlegend"><span><i class="on"></i>Done</span><span><i class="miss"></i>Missed</span><span><i class="gap"></i>App not opened</span></div>${weak}`, 'hs-g')}
    ${L.length >= 14 ? `${sec('By weekday', 'hswk', '% done, 8 weeks')}${card(bars(wk, { color: 'var(--accent)', hi: wk.indexOf(Math.min(...wk.filter(v => v != null))), max: 100, label: i => WDAYS[i], tip: v => `${v}% done` }) + weekdayLabels(), 'hs-w')}` : ''}
    ${timingCard(f)}
    ${group('Make it easy', [row({ act: 'fl-min', data: `data-id="${h(f.id)}"`, key: 'hs-min', icon: '🔋', title: 'Low-Battery version', sub: f.minVer ? `Counts instead on a Low-Battery or post-duty day${easyDay(d) ? ` · <b class="good-t">today (${h(easyDay(d))})</b>` : ''}` : 'The smallest version that still counts, e.g. 10m stretch', value: f.minVer ? h(f.minVer) : 'Add' }),
      row({ act: 'fl-anc', data: `data-id="${h(f.id)}"`, key: 'hs-anc', icon: '🔗', title: 'Anchor', sub: anchorOf(f) ? anchorLine(f, d) : 'Hang it off something you already do', value: anchorOf(f) ? h(anchorOf(f)[2]) : 'None' }),
      row({ act: 'fl-tmr', data: `data-id="${h(f.id)}"`, key: 'hs-tm', icon: '⏱', title: 'Category', sub: tm ? 'Ticking it counts toward this Category' : 'Pick the Category this belongs to', value: tm ? h(`${tm.icon || ''} ${showName(tm)}`) : 'None' }),
      u ? row({ key: 'hs-u', icon: '⌛', title: 'It usually takes you', value: dur(u), chev: false }) : ''], 'hs-ez')}
    ${!f.grad && st.cur >= 21 ? `<button class="btn block" data-key="hs-gr" data-act="hs-grad" data-id="${h(f.id)}">Make it a built habit</button>` : ''}
    ${note('Strength builds daily; one miss never resets it.')}
    ${related([['fday', { id: f.id, d }, '📅', 'Today, in detail'], ['ctx', { m: `f:${f.id}` }, '🧩', 'What makes you do it, or skip it'], ['floor', null, '🧱', 'The whole Floor'], ['consistency', null, '🗓️', 'Consistency']])}`;
} };

// The whole Floor.
SECTIONS.floor = { title: () => 'The Floor', action: () => '<button class="link" data-act="edit-floor">Edit</button>', render() {
  const d = today(), L = days(30), v = L.map(x => tracked(x) || x === d ? Math.round(floorPct(x) * 100) : null), fl = floorOn(d), bl = builtOn(d);
  const done = L.filter(x => x < d && tracked(x)), won = done.filter(x => floorPct(x) >= 1).length;
  const r = f => { const st = floorStats(f, d); return row({ id: 'fitem', p: { id: f.id }, title: h(f.name), sub: `${strip(f, d, 14)} ${st.pct30 == null ? 'New' : `${pct(st.pct30)} of 30 days`}${anchorOf(f) ? ` · ${anchorOf(f)[1]} after ${h(anchorOf(f)[2].toLowerCase())}` : ''}`, icon: ring(st.strength, h(f.icon || '•'), 40), value: st.cur >= 2 ? `🔥 ${st.cur}` : floorDone(d, f) ? '✓' : '' }); };
  return `${bounceCard(d)}${stats([[`${fl.filter(f => floorDone(d, f)).length}/${fl.length}`, 'done today'], [done.length ? `${won}/${done.length}` : '–', 'days won, 30d'], [pct(avg(done.map(floorPct))), 'average day']])}
    ${sec('30 days', 'f30', '% of the Floor')}${card(bars(v, { goal: 100, dayList: L, color: 'var(--accent)', max: 100, tip: x => `${x}% of the Floor` }), 'f-b')}
    ${group('On the Floor', fl.map(r), 'f-on')}
    ${blueprintCard('f-bp')}
    ${bl.length ? group('Built habits', bl.map(r), 'f-bl') : ''}
    ${note('Do an item 21 days straight and it can leave the Floor as a built habit. Miss a built one 3 times in a week and it comes back.')}
    ${related([['ctx', { m: 'floor' }, '🧩', 'What moves the Floor'], ['consistency', null, '🗓️', 'Consistency'], ['pattern', { k: 'floor' }, '🧹', 'The Floor vs mood']])}`;
} };

// Full-Build days: the personality reps.
SECTIONS.reps = { title: () => 'Personality reps', action: () => '<button class="link" data-act="edit-reps">Edit</button>', render() {
  const d = today(), L = days(14), v = L.map(x => modeOf(x) === 'full' && tracked(x) ? Math.round(repsPct(x) * 100) : null);
  return `<div class="card flush" data-key="reps">${active('reps').map(r => `<button class="row${chk(d, `reps:${r.id}`) ? ' on done' : ''}" data-key="r-${r.id}" data-act="rep" data-id="${r.id}"><span class="chk">${CHECK}</span><span class="em">${h(r.icon || '•')}</span><span class="grow t">${h(r.name)}</span><span class="faint small num">+${+r.xp || 0}</span></button>`).join('')}</div>
    ${sec('Full-Build days, 2 weeks')}${card(bars(v, { dayList: L, color: 'var(--violet)', max: 100, tip: x => `${x}% of the reps` }), 'rp-b')}
    ${note('On a Full-Build day the Floor is 60% and the reps 40% of the day.')}`;
} };

// NEET PG: this week against the target, 8 weeks, when in the day, and what moves it.
SECTIONS.study = { title: () => 'NEET PG study', render() {
  const d = today(), W = studyWeek(d), mv = studyMovers(), lv = pgLive();
  const weeks = [...Array(8)].map((_, i) => i === 7 ? W.done : studyWeek(addDays(mondayOf(d), -7 * (7 - i) + 6)).done);
  const L = days(30), v = L.map(x => tracked(x) || x === d ? paint(x).totals.study || 0 : null), a = avg(v.slice(0, -1));
  const goalDay = studyGoalDay(), hit = v.slice(0, -1).filter(x => x != null && x >= goalDay).length;
  const hrs = new Array(24).fill(0);
  for (const x of L) for (const r of paint(x).runs) if (r.cat?.id === 'study') for (let m = r.a; m < r.b; m += 60) hrs[Math.floor(m / 60) % 24] += Math.min(60, r.b - m);
  const hm = Math.max(1, ...hrs), behind = W.pace - W.done;
  return `${lv ? card(`<div class="hstack"><span style="font-size:24px">📗</span><span class="grow"><b>Studying in PG27 · ${h(lv.label)}</b><div class="small muted">Counts here by itself</div></span><span class="clock" data-since="${lv.from}">0:00</span></div>`, 'st-live', 'glow') : ''}
    ${stats([[dur(W.done), `of ${weekTargetLabel(W)}`], [`${dur(W.dayDone)} / ${dur(W.dayGoal)}`, W.daySrc === 'pg' ? "today of PG27's goal" : 'today of goal', W.dayDone >= W.dayGoal ? 'good-t' : behind > 30 ? 'warn-t' : ''], [a == null ? '–' : dur(a), 'a day, 30d'], [hit, `days ≥ ${dur(goalDay)}`]])}
    ${neetCards()}
    ${sec('This week', 'stwk', `${dur(goalDay)} a day`)}${card(bars(W.days.map(x => x.m), { goal: goalDay, dayList: W.days.map(x => x.d), color: 'var(--blue)', fmt: dur, hi: W.days.findIndex(x => x.d === d) }), 'st-w')}
    ${sec('8 weeks', 'st8', weekTargetLabel(W))}${card(bars(weeks, { goal: W.goal, color: 'var(--blue)', fmt: dur, label: i => i === 7 ? 'This week' : `Week of ${fmtDay(addDays(mondayOf(d), -7 * (7 - i)))}`, open: i => ['week', { w: addDays(mondayOf(d), -7 * (7 - i)) }] }) + '<div class="ticks"><span>8 weeks ago</span><span>This week</span></div>', 'st-8')}
    ${sec('When you study', 'stw', '30 days')}${card(hours(hrs.map(Math.round), { color: 'var(--blue)', tip: v => `${dur(v)} in 30 days` }), 'st-h')}
    ${mv.length ? group('What moves it', mv.map(m => row({ id: m.k === 'sleep' ? 'sleep' : 'watch', p: m.k === 'sleep' ? null : { id: m.k }, icon: m.k === 'sleep' ? '😴' : '⚠️', title: h(m.line) })), 'st-mv') : ''}
    ${note(`${pgLinked() ? 'PG27 Focus sessions and videos count here by themselves, plus' : 'Counts'} Study moments on the Map. Weekly target in Settings → Goals.`)}
    ${related([['ctx', { m: 'study' }, '🧩', 'What moves your study'], ['sleep', null, '🌙', 'Sleep']])}`;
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

// ── Merged from views/neet.js (9.80) ──
// NEET PG, from what PG27 shares each save: questions against your daily goal (Q-bank and PYQ
// sessions ask for the count when they end), 50/10 sprints, the mock-test trend with where the
// marks go, and revisions due today. Studying stays in PG27; this shows the day and starts it.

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
