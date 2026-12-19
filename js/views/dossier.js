// The habit dossiers' shared parts: cost/payback pills, the tappable 24-hour clock, and the bottom
// sheets that keep you on the page (an hour of the clock, one log, one day of a Floor item).
// Names go through showName (Stealth), and a vault habit never reaches here while it's locked.
import { S, P, h, pad, iso, parseD, today, addDays, dayOf, fmtDay, clock, hm, dur, plural, active, habit, showName, removeEvent, eventsChanged, touch, vault, floorDone, chk, peekDay, startMoment, running, moment, tracked } from '../core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast } from '../ui.js';
import { ACT, CHANGE, app, commit } from '../act.js';
import { push } from '../nav.js';
import { habitEvents, blueprint } from '../analysis.js';
import { card, go, pct } from './kit.js';
import { trig } from '../coach.js';

/* ---------- small pieces ---------- */
// "Collecting data (2/3 days)": never an empty chart or a NaN.
export const collecting = (have, need = 3, what = 'days') => `<span class="pill-c">Collecting data (${Math.max(0, Math.min(have, need))}/${need} ${what})</span>`;
// One comparison pill: what it is, the two sides, which way is better. tone: good | bad | '' (same).
export function cpill({ i, l, a, b, la, lb, tone = '', go = '', wait = null, key }) {
  const tag = go ? 'button' : 'div';
  return `<${tag} class="cpill ${tone}" data-key="${key}" ${go}><span class="cp-h"><span class="cp-i">${i}</span><span class="cp-l">${l}</span></span>${wait != null ? wait
    : `<span class="cp-v"><b class="num">${a}</b><span class="faint"> vs </span><span class="num">${b}</span></span><small class="cp-s">${la} · ${lb}</small>`}</${tag}>`;
}
export const strip = (title, key, pills) => pills.filter(Boolean).length ? `<div class="gh" data-key="gh-${key}">${title}</div><div class="cstrip" data-key="${key}">${pills.filter(Boolean).join('')}</div>` : '';

/* ---------- the 24-hour clock, every wedge a tap ---------- */
// hours: 24 counts. act: what a tap on an hour does (data-h, data-id ride along).
export function clock24(hours, { act = 'ds-hour', id = '', sel = null, color = '240,115,115', label = '30 days', plan = {} } = {}) {
  const max = Math.max(1, ...hours), C = 150, R0 = 40, R1 = 134;
  const wedge = (i, v) => {
    const a0 = (i / 24) * 2 * Math.PI - Math.PI / 2 + 0.025, a1 = ((i + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.025, r = R0 + (R1 - R0) * Math.max(0.08, v / max);
    const p = (a, rr) => `${(C + rr * Math.cos(a)).toFixed(1)},${(C + rr * Math.sin(a)).toFixed(1)}`;
    const fill = v ? `rgba(${color},${(0.28 + 0.72 * v / max).toFixed(2)})` : 'rgba(148,170,190,.10)';
    return `<path class="wg${sel === i ? ' sel' : ''}${plan[i] ? ' pl' : ''}" data-act="${act}" data-h="${i}" data-id="${h(id)}" d="M${p(a0, R0)}L${p(a0, r)}A${r},${r} 0 0 1 ${p(a1, r)}L${p(a1, R0)}A${R0},${R0} 0 0 0 ${p(a0, R0)}Z" fill="${fill}"><title>${hm(i * 60)}: ${v}</title></path>`;
  };
  const lab = i => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`;
  const total = hours.reduce((a, b) => a + b, 0);
  return `<svg class="radar r24" viewBox="-14 -14 328 328" role="img" aria-label="When, by hour">${hours.map((v, i) => wedge(i, v)).join('')}
    ${[0, 6, 12, 18].map(i => { const a = (i / 24) * 2 * Math.PI - Math.PI / 2; return `<text x="${(C + 148 * Math.cos(a)).toFixed(0)}" y="${(C + 148 * Math.sin(a) + 4).toFixed(0)}" fill="rgba(214,226,236,.45)" font-size="11" text-anchor="middle">${lab(i)}</text>`; }).join('')}
    <circle cx="${C}" cy="${C}" r="${R0 - 6}" fill="#0b0f14"/><text x="${C}" y="${C - 2}" fill="#eef3f7" font-size="18" font-weight="700" text-anchor="middle">${total}</text><text x="${C}" y="${C + 14}" fill="rgba(214,226,236,.55)" font-size="10" text-anchor="middle">${label}</text></svg>`;
}

/* ---------- an hour of one habit: what happens then, and an If–Then swap for it ---------- */
// hb.hourPlan = { [hour]: 'swap' }: Now shows it as the If–Then Shield 30 minutes before that hour,
// and the phone reminds you then (never naming the habit).
let HS = null;
export const hourEvents = (id, hr, n = 30) => habitEvents(id, n).filter(e => new Date(e.at).getHours() === hr);
export function topTrig(evs) {
  const by = {}; for (const e of evs) if (e.tr && trig(e.tr)) by[e.tr] = (by[e.tr] || 0) + 1;
  const t = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; return t ? { t: trig(t[0]), n: t[1] } : null;
}
export const swapChoices = () => ['💧 A full glass of water + 📇 5 Anki cards', ...active('swaps').filter(x => x.id !== 'nrt').map(x => x.name)].slice(0, 8);
function hourView() {
  const hb = habit(HS?.id); if (!hb || (hb.vault && !vault.open)) return '';
  const ev = hourEvents(hb.id, HS.h), tt = topTrig(ev), cur = hb.hourPlan?.[HS.h], from = hm(HS.h * 60), to = hm(((HS.h + 1) % 24) * 60);
  const choices = [...new Set([...(tt?.t?.plan ? [tt.t.plan] : []), ...swapChoices()])];
  return `<h3>${from}–${to}</h3><p class="lead">${ev.length ? `<b>${plural(ev.length, 'log')}</b> of ${h(showName(hb))} in this hour, last 30 days${tt ? `; mostly <b>${h(tt.t.icon)} ${h(tt.t.name.toLowerCase())}</b>` : ''}.` : `Nothing in this hour in 30 days.`}</p>
    ${cur ? `<div class="card glow"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">YOUR IF–THEN</div><div style="margin-top:4px"><b>If</b> it's ${from} and the urge comes, <b>then</b> ${h(String(cur).replace(/\.+$/, ''))}.</div><p class="hint" style="margin:6px 0 0">Now shows this 30 minutes before ${from}, and the phone reminds you.</p></div>` : ''}
    <div class="sec">${cur ? 'Change the swap' : 'Set an If–Then swap for this hour'}</div>
    <div class="vstack">${choices.map((c, i) => `<button class="btn block swapb${cur === c ? ' primary' : ''}" data-act="ds-plan" data-i="${i}">${h(c)}</button>`).join('')}</div>
    <div class="btns" style="margin-top:12px">${cur ? '<button class="btn" data-act="ds-plan-off">Remove</button>' : ''}<button class="btn" data-act="ds-wave">🛡️ Ride the wave now</button></div>`;
}
export function openHour(id, hr) { HS = { id, h: +hr }; openSheet(hourView, { onClose: () => { HS = null; } }); }
ACT['ds-hour'] = el => { haptic(); openHour(el.dataset.id, el.dataset.h); };
ACT['ds-plan'] = el => {
  const hb = habit(HS?.id); if (!hb) return;
  const tt = topTrig(hourEvents(hb.id, HS.h)), choices = [...new Set([...(tt?.t?.plan ? [tt.t.plan] : []), ...swapChoices()])], c = choices[+el.dataset.i]; if (!c) return;
  hb.hourPlan = { ...(hb.hourPlan || {}), [HS.h]: c }; touch('lists'); haptic(2); commit(); refreshSheet();
  toast(`Shield set for ${hm(HS.h * 60)}: 30 minutes ahead, every day`);
};
ACT['ds-trig-new'] = () => { closeSheet(); import('./control.js').then(() => ACT['c-trig-edit']?.()); };
ACT['ds-plan-off'] = () => { const hb = habit(HS?.id); if (!hb?.hourPlan) return; delete hb.hourPlan[HS.h]; if (!Object.keys(hb.hourPlan).length) delete hb.hourPlan; touch('lists'); haptic(); commit(); refreshSheet(); };
ACT['ds-wave'] = () => { const id = HS?.id; closeSheet(); import('./flows.js').then(m => m.openShield(id)); };

/* ---------- one log: tag what set it off, or delete it, without leaving the page ---------- */
let LS = null;
function logView() {
  const e = S.events.find(x => x.id === LS), hb = e && habit(e.k); if (!e || !hb) return '<div class="empty">That log is gone.</div>';
  const hide = (hb.vault && !vault.open) || S.settings.stealth, nt = P[e.id] || e.n;
  const td = today(), yest = addDays(td, -1), dt = new Date(e.at), ed = iso(dt), ehm = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  return `<h3>${h(hb.icon || '•')} ${h(showName(hb))} · ${clock(e.at)}</h3><p class="lead">${fmtDay(dayOf(e.at))}${nt ? ` · ${hide ? '•••••• (hidden)' : h(nt)}` : ''}</p>
    <div class="sec">When did it happen?</div>
    <div class="chips flat" style="align-items:center;gap:8px;margin-bottom:8px">
      <button class="chip${ed === td ? ' on' : ''}" data-act="ds-log-day" data-v="${td}">Today</button>
      <button class="chip${ed === yest ? ' on' : ''}" data-act="ds-log-day" data-v="${yest}">Yesterday</button>
      <input class="in sm" type="time" data-ch="ds-log-time" value="${ehm}" aria-label="Time" style="width:auto;flex:0 0 auto">
    </div>
    <div class="sec">What set it off?</div>
    <div class="chips flat">${active('triggers').map(t => `<button class="chip big${e.tr === t.id ? ' on' : ''}" data-act="ds-tag" data-v="${h(t.id)}">${h(t.icon)} ${h(t.name)}</button>`).join('')}<button class="chip big" data-act="ds-trig-new">＋ Add a trigger</button></div>
    ${e.tg ? '<p class="hint" style="margin-top:6px">The highlighted one was guessed from context. Tap to confirm or change it.</p>' : ''}
    <div class="btns" style="margin-top:16px"><button class="btn danger" data-act="ds-del">${LS === LS_ARM ? 'Tap again to delete' : 'Delete this log'}</button><button class="btn" data-act="sheet-close">Done</button></div>`;
}
function moveLogAt(e, dStr, hmStr) {
  const [H, M] = String(hmStr || '').split(':').map(Number);
  if (!Number.isFinite(H) || !Number.isFinite(M)) return;
  const dt = parseD(dStr); dt.setHours(H, M, 0, 0);
  const ts = dt.getTime();
  if (ts > Date.now()) { refreshSheet(); return toast("Can't log a future time"); }
  e.at = ts; e.u = Date.now();
  eventsChanged(); haptic(); commit(); refreshSheet();
  toast(`Moved to ${fmtDay(dayOf(ts))} · ${clock(ts)}`);
}
let LS_ARM = null;
export function openLog(id) { LS = id; LS_ARM = null; openSheet(logView, { onClose: () => { LS = null; } }); }
ACT['ds-log'] = el => openLog(el.dataset.id);
ACT['ds-log-day'] = el => { const e = S.events.find(x => x.id === LS); if (!e) return; const dt = new Date(e.at); moveLogAt(e, el.dataset.v, `${pad(dt.getHours())}:${pad(dt.getMinutes())}`); };
CHANGE['ds-log-time'] = el => { const e = S.events.find(x => x.id === LS); if (!e || !el.value) return; moveLogAt(e, iso(new Date(e.at)), el.value); };
ACT['ds-tag'] = el => { const e = S.events.find(x => x.id === LS); if (!e) return; e.tr = el.dataset.v; delete e.tg; e.u = Date.now(); haptic(); commit(); refreshSheet(); };
ACT['ds-del'] = () => { if (LS_ARM !== LS) { LS_ARM = LS; refreshSheet(); return; } removeEvent(LS); haptic(2); commit(); closeSheet(); toast('Deleted'); };
// A recent-log row that opens the sheet.
export function logLine(hb, e) {
  const t = e.tr && trig(e.tr);
  return `<button class="row lrow" data-key="dl-${e.id}" data-act="ds-log" data-id="${e.id}"><span class="em">${t ? h(t.icon) : '🏷️'}</span><span class="grow"><div class="t num">${fmtDay(dayOf(e.at))} · ${clock(e.at)}</div><div class="s">${t ? `${h(t.name)}${e.tg ? ' (guessed)' : ''}` : '<span class="warn-t">Tag what set it off</span>'}</div></span><span class="faint">›</span></button>`;
}

/* ---------- one day of a Floor item ---------- */
let DS = null;
function dayView() {
  const f = active('floor').find(x => x.id === DS?.id); if (!f) return '';
  const d = DS.d, ok = floorDone(d, f), r = peekDay(d), tm = r?.tm?.[`f:${f.id}`], at = +r?.c?.[`dt:f:${f.id}`] || 0;
  const st = d > today() ? 'Still to come' : ok ? 'Done' : !tracked(d) && d < today() ? 'App not opened that day' : d === today() ? 'Not yet today' : 'Missed';
  return `<h3>${h(f.icon || '•')} ${h(f.name)}</h3><p class="lead">${fmtDay(d)} · <b class="${ok ? 'good-t' : d < today() && tracked(d) ? 'bad-t' : ''}">${st}</b>${at ? ` at ${clock(at)}` : ''}${tm ? ` · took ${dur(+tm)}` : ''}</p>
    ${d <= today() ? `<button class="btn block${ok ? '' : ' primary'}" data-act="ds-fday">${ok ? 'Undo: mark not done' : d === today() ? 'Done today' : 'I did it that day'}</button>` : ''}
    <button class="link small" style="margin-top:10px" data-act="ds-fday-open">The whole day in detail</button>`;
}
export function openDay(id, d) { DS = { id, d }; openSheet(dayView, { onClose: () => { DS = null; } }); }
ACT['ds-day'] = el => { haptic(); openDay(el.dataset.id, el.dataset.d); };
ACT['ds-fday'] = () => { if (!DS) return; ACT.floor({ dataset: { id: DS.id, d: DS.d } }); refreshSheet(); };
ACT['ds-fday-open'] = () => { const x = DS; closeSheet(); if (x) push('fday', { id: x.id, d: x.d }); };

/* ---------- starting a good habit from a dossier ---------- */
// A factor (gym, study, the Floor, a good timer) → the one tap that starts it.
export function startFor(F) {
  if (!F) return null;
  if (F.id === 'gym') return ['Start gym', 'm:gym'];
  if (F.id === 'study') return ['Start study', 'm:study'];
  if (F.mom && moment(F.mom) && !moment(F.mom).vault) return [`Start ${showName(moment(F.mom))}`, `m:${F.mom}`];
  if (F.id === 'floor') return ['Open the Floor', 'go:floor'];
  if (F.id === 'fed') return ['Log food', 'go:fuel'];
  if (F.id === 'pshut') return ['Shutdown', 'go:shut'];
  return null;
}
ACT['ds-start'] = el => {
  const v = el.dataset.v || '';
  if (v.startsWith('m:')) { const id = v.slice(2); if (running()?.c === id) return toast(`${showName(moment(id))} is already running`); startMoment(id); haptic(2); commit(); toast(`${showName(moment(id))} started`); return; }
  if (v === 'go:shut') return import('./flows.js').then(m => m.openShutdown());
  if (v.startsWith('go:')) push(v.slice(3));
};
export const _ds = { app, chk, addDays };

/* ---------- a 30-day sparkline with an optional baseline ---------- */
export function spark(vals, { base = null, color = 'var(--accent)', h: H = 64 } = {}) {
  const v = vals.map(x => +x || 0), n = v.length; if (n < 2) return '';
  const mx = Math.max(1, ...v, base || 0), W = 320, y = x => (H - 4 - (x / mx) * (H - 10)).toFixed(1), xs = i => (i / (n - 1) * W).toFixed(1);
  const pts = v.map((x, i) => `${xs(i)},${y(x)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="30 days">
    <polygon points="0,${H} ${pts} ${W},${H}" fill="${color}" opacity=".14"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${base != null ? `<line x1="0" x2="${W}" y1="${y(base)}" y2="${y(base)}" stroke="rgba(214,226,236,.45)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>`;
}

/* ---------- the Good-Day Blueprint: what your 80+ days had in common ---------- */
export function blueprintCard(key = 'bp', cut = 80) {
  const B = blueprint(60, cut), head = `<div class="bp-h">🏆 <b>Your Best Days</b> <span class="faint">${cut}+ score</span></div>`;
  if (!B.items.length) return card(`${head}${B.n < 3 ? `<div style="margin-top:8px">${collecting(B.n, 3, `${cut}+ days`)}</div><p class="hint" style="margin:8px 0 0">${B.top != null ? `Your best so far: <b>${Math.round(B.top)}</b>. ` : ''}After three days at 80 or more, this shows what they had in common, as a checklist for today.</p>`
    : `<p class="hint" style="margin:8px 0 0">${B.n} days at ${cut}+, and nothing you do stands out on them yet. It sharpens as the days add up.</p>`}`, key, 'bp');
  const met = B.items.filter(x => x.now === true).length;
  return card(`${head}<p class="small muted" style="margin:4px 0 8px">${B.n} of ${B.of} days scored ${cut}+. Nearly all of them had:</p>
    ${B.items.map(x => { const s = x.now !== true && startFor(x.F); return `<div class="bp-r"><span class="bp-s ${x.now === true ? 'ok' : x.now === false ? 'no' : ''}">${x.now === true ? '✓' : x.now === false ? '✕' : '○'}</span><span class="grow"><div class="t">${h(x.F.i)} ${h(x.label)}</div><div class="s">${x.k} of ${x.of} best days${x.pb != null ? ` · ${pct(x.pb)} of the others` : ''}</div></span>${s ? `<button class="btn sm" data-act="ds-start" data-v="${s[1]}">${h(s[0])}</button>` : ''}</div>`; }).join('')}
    <div class="bp-f">Today so far: <b>${met} of ${B.items.length}</b>${met === B.items.length ? ' · a best-day shape' : ''}</div>`, key, 'bp');
}
