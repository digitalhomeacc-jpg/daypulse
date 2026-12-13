// Control: the watchlist (Stealth names by default), Urge Shield + SOS, the 24-hour slip radar,
// money & hours reclaimed, Screen Time, and offline noise.
import { S, P, h, today, addDays, fmtDay, dur, clock, rupee, active, habit, showName, countOn, sumOn, capStreak, lastSlip, addEvent, removeEvent, eventsOn, vault, touch, dayOf, minOfDay, screenMins, screenModel, DEVICES, pricesOf, spentOn, typicalCost, costOf } from '../core.js';
import { bar, seg, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import * as audio from '../audio.js';
import { topBar } from './today.js';
import { openShield, openSOS, unlockVault, openPin } from './flows.js';
import { openEditor } from './editor.js';
import { openStudio } from './settings.js';
import { riskWindow, winLabel, triggerCounts, reclaimed, spent, untagged, calib, baselineOf } from '../coach.js';
import { askTrigger, openTagger } from './tag.js';
import { tagGuess, guessedTags } from '../guess.js';

function habitCard(hb, d) {
  const n = countOn(d, hb.id), cap = +hb.cap || 0, over = n > cap, streak = capStreak(hb), last = lastSlip(hb.id);
  const isMin = hb.unit === 'min', shown = isMin ? dur(n) : n, capShown = isMin ? dur(cap) : cap;
  const sc = hb.id === 'drift' && S.settings.screenAsDrift ? screenMins(d).total : 0;
  return `<div class="card flush" data-key="hb-${hb.id}" style="--c:${hb.color}"><div class="habit">
    <span class="em">${h(hb.icon)}</span>
    <button class="grow" style="text-align:left" data-act="hb-open" data-id="${hb.id}">
      <div style="font-weight:620">${h(showName(hb))}${hb.vault ? ` <span class="faint">${vault.open ? '' : ICON.lock.replace('class="ic"', 'class="ic" style="width:14px;height:14px;vertical-align:-2px"')}</span>` : ''}</div>
      <div class="hstack" style="gap:6px;margin-top:2px"><span class="cnt ${over ? 'bad-t' : ''}">${shown}<small> / ${capShown}</small></span></div>
      <div class="small muted">${spentOn(d, hb.id) ? `${rupee(spentOn(d, hb.id))} today · ` : ''}${streak ? `${streak}d at or under cap` : 'Fresh start today'}${last ? ` · last <span data-ago="${last}"></span>` : ''}${sc ? ` · ${dur(sc)} Screen Time` : ''}</div></button>
    ${pricesOf(hb).length > 1 ? `<div class="vstack" style="align-items:center;gap:6px"><div class="hstack" style="gap:6px">${pricesOf(hb).map(p => `<button class="plus" style="width:50px;font:700 15px var(--round)" data-act="hb-plus" data-id="${hb.id}" data-p="${p}" aria-label="Log one at ₹${p}">₹${p}</button>`).join('')}</div>
      <button class="minus" data-act="hb-minus" data-id="${hb.id}" aria-label="Undo last">${ICON.minus}</button></div>`
    : `<div class="vstack" style="align-items:center;gap:6px"><button class="plus" data-act="hb-plus" data-id="${hb.id}" aria-label="Log one">${ICON.plus}</button>
      <button class="minus" data-act="hb-minus" data-id="${hb.id}" aria-label="Undo last">${ICON.minus}</button></div>`}
  </div><div style="padding:0 14px 12px">${bar(cap ? n / cap : n ? 1 : 0, over ? 'bad' : n >= cap && cap ? 'warn' : '')}</div></div>`;
}
// When slips happen: 24 wedges over the last 30 days.
function radar() {
  const w = riskWindow(null, 30), hours = w.hours;
  const max = Math.max(1, ...hours), C = 150, R0 = 34, R1 = 132;
  const wedge = (i, v) => {
    const a0 = (i / 24) * 2 * Math.PI - Math.PI / 2 + 0.02, a1 = ((i + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.02, r = R0 + (R1 - R0) * (v / max);
    const p = (a, rr) => `${(C + rr * Math.cos(a)).toFixed(1)},${(C + rr * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(a0, R0)}L${p(a0, r)}A${r},${r} 0 0 1 ${p(a1, r)}L${p(a1, R0)}A${R0},${R0} 0 0 0 ${p(a0, R0)}Z" fill="${v ? `rgba(240,115,115,${(0.25 + 0.75 * v / max).toFixed(2)})` : 'rgba(148,170,190,.12)'}"/>`;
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
export function render() {
  const d = today(), R = radar(), urges = sumOn(d, 'urge_resisted'), sc = screenMins(d), np = audio.playing();
  return `${topBar('Control', S.settings.stealth ? 'Stealth on · private names hidden' : 'Stealth off')}
  <button class="sosbtn" data-key="sos" data-act="c-shield"><span class="em">🛡️</span><span class="grow"><b>Beat an urge · 90 s</b><small>${urges ? `${urges} beaten today. ` : ''}Breathe, play the tape forward, swap it.</small></span>${ICON.chev}</button>
  <button class="sosbtn" data-key="sos2" style="background:linear-gradient(135deg,rgba(240,115,115,.14),rgba(167,139,250,.10));border-color:rgba(240,115,115,.3)" data-act="c-sos"><span class="em">🆘</span><span class="grow"><b>Hard moment</b><small>Heavy evening, want to send that text, can't stop scrolling</small></span>${ICON.chev}</button>
  <div class="sec" data-key="wl-h">Watchlist · today <span class="end"><button class="link" data-act="c-edit">Customize</button></span></div>
  ${active('habits').map(hb => habitCard(hb, d)).join('')}
  <div class="card" data-key="screen"><h2>Screen Time · iPhone + iPad <span class="end"><button class="link" data-act="c-screen">Set up</button></span></h2>
    ${sc.total ? `<div class="hstack"><span class="big num">${sc.est ? '~' : ''}${dur(sc.total)}</span><span class="grow"></span><span class="small muted num">📱 ${dur(sc.iphone)} · iPad ${dur(sc.ipad)}</span></div>
      <div style="margin:10px 0">${bar(sc.total / (+S.settings.screenCap || 90), sc.total > (+S.settings.screenCap || 90) ? 'bad' : '')}</div>
      <div class="small muted">${Object.entries(sc.apps).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a, m]) => `${h(a)} ${dur(m)}`).join(' · ')}</div>
      <p class="hint">${scrNote(sc)} ${S.settings.screenAsDrift ? 'Counted as time wasted under Idle / Drift, and painted on your 24h map.' : 'Shown on your 24h map.'}</p>`
    : `<p class="hint" style="margin:0">Apple doesn't let any web app read Screen Time, but an iPhone/iPad automation can tell DayPulse each time you open and close Instagram, YouTube and the rest. Sessions then count here and as time wasted automatically.</p>`}
    <div class="hstack" style="margin-top:10px"><button class="btn sm" data-act="c-screen-total" data-v="1">Type iPhone total</button><button class="btn sm" data-act="c-screen-total" data-v="2">Type iPad total</button></div></div>
  <div class="card" data-key="radar"><h2>Vulnerability radar</h2>${R.svg}<p class="hint">${R.line}</p></div>
  ${triggersCard()}
  ${moneyCard()}
  <div class="card" data-key="noise"><h2>Focus & sleep sound · offline</h2>
    <div class="noise"><button class="btn${np === 'brown' ? ' primary' : ''}" data-act="noise" data-v="brown">Brown</button><button class="btn${np === 'rain' ? ' primary' : ''}" data-act="noise" data-v="rain">Rain</button><button class="btn" data-act="c-noise-off">Off</button></div>
    <input type="range" min="0" max="1" step="0.05" value="${S.settings.noiseVol}" data-in="c-vol" aria-label="Volume" style="margin-top:14px"></div>`;
}

// What sets it off: tagged logs only, with how many are tagged so the bars can be trusted.
function triggersCard() {
  const tc = triggerCounts(null, 30), max = Math.max(1, ...tc.list.map(x => x.n)), ut = untagged(7).length, gt = guessedTags(30).length;
  return `<div class="card" data-key="trig"><h2>What sets it off · 30 days <span class="end"><button class="link" data-act="c-trig-edit">Plans</button></span></h2>
    ${tc.list.length ? `<div class="bars">${tc.list.slice(0, 6).map(x => `<div class="r"><span>${h(x.t.icon)} ${h(x.t.name)}</span><div class="pbar"><i style="transform:scaleX(${(x.n / max).toFixed(3)});background:var(--bad)"></i></div><span class="num">${x.n}</span></div>`).join('')}</div>
      <p class="hint">${tc.tagged} of ${tc.total} logs tagged${gt ? ` (${gt} from context)` : ''}.${tc.list[0]?.t?.plan ? ` Your plan for the top one: <b>${h(tc.list[0].t.plan)}</b>` : ''}</p>`
      : `<p class="hint" style="margin:0">${tc.total ? `${tc.total} logs, none tagged yet.` : 'Nothing logged yet.'} After each log, tap what set it off. A week of that shows which situations to plan for.</p>`}
    ${ut ? `<button class="btn sm" style="margin-top:10px" data-act="tg-open">Tag ${ut} recent ${ut === 1 ? 'log' : 'logs'}</button>` : guessedTags(7).length ? `<button class="btn sm" style="margin-top:10px" data-act="tg-open">Check ${guessedTags(7).length} guessed</button>` : ''}</div>`;
}
// Money and time: what was actually spent (a fact), and vs. your own measured first week.
function moneyCard() {
  const sp = spent(30), rc = reclaimed(30), c = calib();
  const total = sp.reduce((a, x) => a + x.money, 0);
  return `<div class="card" data-key="money"><h2>Money & time · 30 days</h2>
    ${sp.length ? `<div class="hstack" style="gap:18px;align-items:flex-end"><div><div class="big num">${rupee(total)}</div><div class="small muted">spent</div></div><div class="grow small muted">${sp.map(x => `${h(x.hb.icon)} ${h(showName(x.hb))}: ${x.n} · ${rupee(x.money)}${x.mins ? ` · ~${dur(x.mins)}` : ''}`).join('<br>')}</div></div>` : '<p class="hint" style="margin:0">Nothing spent on logged habits in 30 days.</p>'}
    <div class="divider"></div>
    ${rc.calibrating ? `<div class="small"><b>Calibration week: day ${rc.have} of 7.</b> <span class="muted">Your first 7 tracked days become your baseline. From then on, every rupee and hour below your own average is counted here. Nothing is estimated.</span></div>${bar(rc.have / 7)}`
      : `<div class="hstack" style="gap:22px"><div><div class="big num ${rc.money < 0 ? 'bad-t' : 'good-t'}">${rupee(Math.abs(Math.round(rc.money)))}</div><div class="small muted">${rc.money < 0 ? 'spent above' : 'saved vs.'} your week 1</div></div><div><div class="big num ${rc.mins < 0 ? 'bad-t' : 'good-t'}">${dur(Math.abs(rc.mins))}</div><div class="small muted">${rc.mins < 0 ? 'more time on habits' : 'time freed'}</div></div></div>
        <p class="hint">${rc.days} complete days since your calibration week (${active('habits').map(hb => `${h(showName(hb))} ${hb.unit === 'min' ? dur(baselineOf(hb, c)) : (Math.round(baselineOf(hb, c) * 10) / 10)}/day`).join(' · ')}). Minutes per log are set per habit in Customize.</p>`}</div>`;
}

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
ACT['hb-plus'] = el => {
  const hb = habit(el.dataset.id), v = hb.unit === 'min' ? +hb.step || 15 : 1;
  const cost = el.dataset.p ? +el.dataset.p : pricesOf(hb).length ? +hb.cost || pricesOf(hb)[0] : null;
  const e = addEvent(hb.id, v, cost != null ? { cost } : {});
  if (e && hb.unit !== 'min') tagGuess(e);
  haptic(); commit();
  const n = countOn(today(), hb.id);
  toast(`${showName(hb)} · ${hb.unit === 'min' ? dur(n) : n}${cost != null ? ` · ₹${cost}` : ''}${n > (+hb.cap || 0) ? ' (over cap)' : ''}`, () => { removeEvent(e.id); commit(); });
  if (hb.unit !== 'min') askTrigger(e, `${showName(hb)}: what set it off?`);
};
ACT['hb-minus'] = el => { const last = eventsOn(today(), el.dataset.id).pop(); if (!last) return toast('Nothing logged today'); removeEvent(last.id); haptic(); commit(); };
INPUT['c-vol'] = el => { S.settings.noiseVol = +el.value; audio.setVol(+el.value); touch('settings'); clearTimeout(INPUT._vt); INPUT._vt = setTimeout(() => commit(), 500); };
ACT['c-noise-off'] = () => { audio.stop(); haptic(); app.render(); };
ACT['c-screen-total'] = el => {
  const dev = +el.dataset.v, m = prompt(`${DEVICES[dev]} Screen Time today, in minutes (Settings → Screen Time)`);
  const v = parseInt(m, 10); if (!(v >= 0 && v < 1440)) return;
  for (const e of eventsOn(today(), 'screen_total').filter(e => (+e.dev || 1) === dev)) removeEvent(e.id);
  addEvent('screen_total', v, { dev }); commit(); toast(`${DEVICES[dev]} ${dur(v)} saved`);
};

/* ---------- one habit, in detail ---------- */
let open = null;
function detail() {
  const hb = habit(open); if (!hb) return '';
  const days = [...Array(14)].map((_, i) => addDays(today(), -13 + i)), vals = days.map(d => countOn(d, hb.id)), max = Math.max(1, +hb.cap || 0, ...vals);
  const recent = S.events.filter(e => e.k === hb.id).slice(-12).reverse();
  const notesHidden = (hb.vault && !vault.open) || S.settings.stealth;
  return `<div class="shead"><h3>${h(hb.icon)} ${h(showName(hb))}</h3>${hb.vault && !vault.open ? `<button class="btn sm" data-act="hb-unlock">${ICON.lock} Unlock</button>` : ''}</div>
    <p class="lead">Cap ${hb.unit === 'min' ? dur(+hb.cap || 0) : +hb.cap || 0} a day · ${capStreak(hb)} days at or under</p>
    <div class="card"><div style="display:grid;grid-template-columns:repeat(14,1fr);gap:4px;align-items:end;height:90px">${vals.map((v, i) => `<i style="display:block;border-radius:5px;height:${Math.max(4, v / max * 86)}px;background:${v > (+hb.cap || 0) ? 'var(--bad)' : v ? hb.color : 'var(--surface-3)'}" title="${days[i]}"></i>`).join('')}</div>
      <div class="ticks"><span>${fmtDay(days[0])}</span><span>Today</span></div></div>
    <div class="btns" style="margin-bottom:12px"><button class="btn" data-act="hb-taper">−1 cap (taper)</button><button class="btn" data-act="hb-edit">Edit</button></div>
    <div class="card flush">${recent.length ? recent.map(e => { const note = P[e.id] || e.n; return `<div class="row" data-key="e-${e.id}"><span class="grow"><div class="t num">${fmtDay(dayOf(e.at))} · ${clock(e.at)}${costOf(e) ? ` · ₹${costOf(e)}` : ''}${e.src !== 'app' ? ` <span class="pill">${e.src === 'shortcut' ? 'Back Tap / Action' : e.src}</span>` : ''}</div>${note ? `<div class="s">${notesHidden ? '•••••• (unlock to read)' : h(note)}</div>` : ''}</span><button class="minus" data-act="hb-del" data-id="${e.id}" aria-label="Delete">${ICON.x}</button></div>`; }).join('') : '<div class="empty">Nothing logged. Good.</div>'}</div>
    ${!notesHidden ? `<label class="field" style="margin-top:12px"><span>Note on the last log (stays ${S.settings.privLocal ? 'on this phone' : 'in sync'})</span><input class="in" data-in="hb-note" placeholder="Trigger, place, feeling"></label>` : ''}`;
}
ACT['hb-open'] = el => { open = el.dataset.id; openSheet(detail, { onClose: () => { open = null; } }); };
ACT['hb-unlock'] = () => unlockVault(() => openSheet(detail, { onClose: () => { open = null; } }));
ACT['hb-taper'] = () => { const hb = habit(open); if ((+hb.cap || 0) <= 0) return toast('Already at zero'); hb.cap = Math.max(0, (+hb.cap || 0) - (hb.unit === 'min' ? 15 : 1)); touch('lists'); haptic(); commit(); toast(`New cap ${hb.unit === 'min' ? dur(hb.cap) : hb.cap}. One step down.`); };
ACT['hb-edit'] = () => openEditor('habits');
ACT['hb-del'] = el => { removeEvent(el.dataset.id); haptic(); commit(); };
INPUT['hb-note'] = el => {
  const last = S.events.filter(e => e.k === open).pop(); if (!last) return;
  if (S.settings.privLocal) { P[last.id] = el.value.slice(0, 280); import('../core.js').then(m => m.savePriv()); } else { last.n = el.value.slice(0, 280); last.u = Date.now(); clearTimeout(INPUT._nt); INPUT._nt = setTimeout(() => commit(), 600); }
};
export const _u = { closeSheet, refreshSheet, seg, minOfDay, openPin };
