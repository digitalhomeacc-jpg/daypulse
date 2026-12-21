// Structured Pro engine: 1-tap Replan (timed items only), Inbox → tap a gap to give it a time, the Energy budget and the Day draft.
// Everything here is worked out from what's real (duty, calendar, PG27, your own times) and is
// shown in a preview first; nothing changes until you tap Apply, and one Undo puts it all back.
// Private things (the vault, private names) never enter a plan, a preview or the AI prompt.
import { S, h, today, addDays, peekDay, day, stampDay, nowMin, hm, dur, slot, plural, modeOf, fmtDay } from './core.js';
import { openSheet, closeSheet, refreshSheet, toast, haptic } from './ui.js';
import { ACT, CHANGE, commit } from './act.js';
import { tasksOn, isDone, timerOf, usualOf, guessMin, taskIcon, autoOf, addTask, moveTask, liveTask, tookOf, repeats, dueOn, isRoutine, routineStepCounts, setDaySlotsHtml } from './tasks.js';
import { pgDay, pgFlow, pgToday, pgLive, dutyPlanned, dutyAttend, pgLinked, sleepHours } from './pg27.js';
import { ideal, dutyOf, lightsOutFor, wakeFor } from './ideal.js';
import { calEvents, calKind } from './cal.js';
import { isPriv, aiState, ask } from './ai.js';
import { wakeOfDay, bedOfDay, mergedFree } from './timeline.js';

const toMin = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
export const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const up5 = m => Math.ceil(m / 5) * 5;
const PAD = 5, SPRINT = 50, BREAK = 10, PRE = 30, POST = 45;
const MEAL = /breakfast|nashta|lunch|snack|dinner|supper|\bmeal\b/i, NIGHT = /night routine|shutdown|bed ?time|wind ?down|night/i;
const dayLab = d => d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : fmtDay(d);

/* ---------- the day's frame ---------- */
export const bedOf = d => bedOfDay(d);
const wakeOf = d => wakeOfDay(d);
// Where a plan for d starts: 5 minutes from now today, after waking (and getting going) on another day.
const startOf = d => d === today() ? up5(nowMin() + 5) : up5(wakeOf(d) + 30);
// The shift: PG27's (unless missed or on leave), else the written week.
export function dutySegs(d) {
  const a = dutyAttend(d)?.s; if (a === 'missed' || a === 'leave') return [];
  const p = pgDay(d), segs = (p?.planned?.segs || p?.duty?.segs || []).filter(([x, y]) => y > x);
  if (segs.length) return segs;
  const D = ideal() ? dutyOf(d, dutyPlanned(d), pgLinked()) : null; return D ? [D] : [];
}
const nightShift = d => dutySegs(d).some(([a, b]) => b > 1440 || a >= 18 * 60);

// Your to-dos that a plan may touch: not the Floor, reps, auto-tracked ones, the vault or anything
// private; not done, not skipped. Wake-up ones stay with the morning.
export function pool(d) {
  const r = peekDay(d), lt = liveTask(), out = [], gKeys = new Set((r?.groups || []).flatMap(g => g?.keys || []));
  for (const t of tasksOn(d)) {
    if (!['plan', 'repeat', 'pg'].includes(t.kind) || t.wake) continue;
    if (t.kind !== 'pg' && (autoOf(t.it) || timerOf(t.it)?.vault)) continue;
    if (t.kind === 'pg' && (!t.pg || t.pg.kind === 'blk' || t.pg.done)) continue;
    if (isPriv(t.name) || isDone(d, t.key) || (r?.c?.[`x:${t.key}`] && !r?.c?.[`ib:${t.key}`]) || routineStepCounts(d, t)?.settled) continue;
    const inInbox = !!r?.c?.[`ib:${t.key}`];
    const raw = inInbox ? null : (r?.c?.[`l:${t.key}`] || t.at), at = slot(toMin(raw));
    const est = Math.max(5, Math.min(600, Math.round(+t.est || usualOf(t.key, d) || guessMin(t.name) || 30)));
    const run = lt?.key === t.key && lt.d === d;
    const len = Math.max(5, est - Math.round(tookOf(d, t.key) || 0));
    const pg = t.kind === 'pg' || !!t.it.pg;
    // In a focus set: it moves only with its set, so Replan and the Day draft keep it where the set has it.
    const fixed = inInbox ? '' : gKeys.has(t.key) ? 'group' : (MEAL.test(t.name) ? 'meal' : NIGHT.test(t.name) ? 'night' : t.kind === 'repeat' && isRoutine(t.it) ? 'routine' : '');
    out.push({ t, key: t.key, name: t.name, icon: taskIcon(t), at, len, run, pg, pgk: t.kind === 'pg' ? t.pg.k : null, inInbox, star: !!(t.it.star || t.it.pin), fixed, tier: t.it.star || t.it.pin ? 0 : pg ? 1 : 2 });
  }
  return out;
}
// Fixed blocks from `from` on: duty with its buffers, calendar events, PG27's own study blocks,
// meals, the night routine and what's running now.
function anchorsOf(d, from, P) {
  const A = [], add = (a, b, x) => { if (b > from && b > a) A.push({ ...x, a: Math.max(a, from), b, a0: a }); };
  const segs = dutySegs(d);
  for (const [a, b] of segs) add(a - PRE, b + POST, { kind: 'duty', icon: '🩺', name: 'Duty', sub: `${hm(a)}–${hm(b)} + buffers` });
  const hasIndivLecs = (pgToday(d)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
  for (const b of pgFlow(d)) {
    if (hasIndivLecs && b.kind === 'lectures') continue;
    if ((+b.got || 0) >= (+b.m || 0) * 0.8) continue;
    const a = slot(toMin(b.from)); if (a == null) continue;
    add(a, a + Math.round(+b.m), { kind: 'pg', icon: '📚', name: b.t || 'PG27 study' });
  }
  for (const e of calEvents(d)) if (!e.all && !(segs.length && calKind(e) === 'duty')) add(e.at, e.at + e.len, { kind: 'cal', icon: '📅', name: e.t || 'Event' });
  const M = d === today() ? nowMin() : -1;
  for (const x of P) {
    if (x.run) add(M, M + x.len, { kind: 'run', icon: x.icon, name: x.name, sub: 'running now', key: x.key });
    else if (x.fixed && x.at != null) add(x.at, x.at + x.len, { kind: x.fixed, icon: x.icon, name: x.name, key: x.key });
  }
  if (d === today()) {
    for (const b of S.blocks || []) {
      if (b.b == null && !b.task && b.c !== 'duty' && b.c !== 'sleep' && b.c !== 'screen') {
        add(M, M + 15, { kind: 'run', icon: '⏱️', name: 'Running timer', sub: 'live now' });
      }
    }
    const lv = pgLive();
    if (lv?.from) add(M, M + Math.max(15, (+lv.goal || 30)), { kind: 'pg', icon: '📚', name: lv.label || 'PG27 live', sub: 'live now' });
  }
  return A.sort((p, q) => p.a - q.a);
}
// Free stretches between `from` and `to` around the busy ones (5 minutes kept between things).
function gapsOf(busy, from, to) {
  const { busy: B } = mergedFree(busy, from, to), G = []; let c = from;
  for (const [a, b] of B) { if (a - PAD > c) G.push([c, Math.min(a - PAD, to)]); c = Math.max(c, b + PAD); }
  if (c < to) G.push([c, to]);
  return G.filter(([a, b]) => b - a >= 5);
}
// The room a thing takes: PG27 study in 50-minute sprints with a 10-minute break after each.
const need = x => x.pg ? x.len + BREAK * Math.ceil(x.len / SPRINT) : x.len;
const sprints = len => { const n = Math.ceil(len / SPRINT); return n > 1 ? `${n}×${dur(Math.min(SPRINT, Math.round(len / n)))} sprints` : ''; };
function take(G, len, lo = -Infinity, hi = Infinity) {
  for (let i = 0; i < G.length; i++) {
    const [a, b] = G[i], s = up5(Math.max(a, lo)); if (Math.min(b, hi + len) - s < len) continue;
    G.splice(i, 1, ...[[a, s - PAD], [s + len + PAD, b]].filter(([p, q]) => q - p >= 5));
    return s;
  }
  return null;
}
function takeAt(G, at, len) {
  const i = G.findIndex(([a, b]) => a <= at && at + len <= b); if (i < 0) return false;
  const [a, b] = G[i]; G.splice(i, 1, ...[[a, at - PAD], [at + len + PAD, b]].filter(([p, q]) => q - p >= 5)); return true;
}

/* ---------- free gaps (Flow's Inbox and gap sheets) ---------- */
export function freeGaps(d, min = 10) {
  const from = d === today() ? nowMin() : startOf(d), to = bedOf(d), P = pool(d);
  const busy = [...anchorsOf(d, from, P), ...P.filter(x => !x.fixed && !x.run && x.at != null && x.at + x.len > from).map(x => ({ a: x.at, b: x.at + x.len }))];
  return mergedFree(busy, from, to).windows.filter(([a, b]) => b - a >= min);
}
export function inboxOf(d) {
  const rD = peekDay(d), gKeys = new Set((rD?.groups || []).flatMap(g => g?.keys || []));
  const out = pool(d).filter(x => !gKeys.has(x.key) && ((x.at == null && !x.fixed && !x.run) || x.inInbox));
  const T = today();
  if (d > T) {
    const seen = new Set(out.map(x => x.key));
    for (const x of pool(T)) {
      if (!x.inInbox || seen.has(x.key) || gKeys.has(x.key)) continue;
      if (isDone(d, x.key) || rD?.c?.[`x:${x.key}`] || rD?.c?.[`l:${x.key}`]) continue;
      seen.add(x.key);
      out.push({ ...x, fromDay: T });
    }
  }
  return out.sort((p, q) => p.tier - q.tier);
}

// Reusable compact Free Windows + Aligned Schedule context strip for every scheduling sheet.
export function daySlotsHtml(d, needMins = 30, pickAct = 'tk-slot', excludeKey = null) {
  const gaps = freeGaps(d, 10).slice(0, 6);
  const clip = s => { s = String(s || '').trim(); return s.length > 18 ? `${s.slice(0, 17)}…` : s; };
  const wins = gaps.map(([a, b]) => {
    const len = b - a, fits = len >= Math.max(5, +needMins || 15);
    return `<button type="button" class="chip slot-win${fits ? ' fit' : ''}" data-act="${h(pickAct)}" data-v="${toHM(a % 1440)}" data-at="${a}">${hm(a % 1440)}–${hm(b % 1440)} · ${dur(len)}</button>`;
  }).join('');
  const r = peekDay(d), al = [];
  const gs = (r?.groups || []).filter(g => g?.keys?.length && `grp:${g.id}` !== excludeKey);
  const gKeys = new Set(gs.flatMap(g => g.keys));
  for (const [a, b] of dutySegs(d)) al.push({ at: a, name: '🩺 Duty' });
  for (const g of gs) {
    const m = toMin(g.at); if (m != null) al.push({ at: slot(m), name: `📦 ${clip(g.name)}` });
  }
  const hasIndivLecs = (pgToday(d)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
  for (const b of pgFlow(d)) {
    if (hasIndivLecs && b.kind === 'lectures') continue;
    const m = toMin(b.from); if (m != null) al.push({ at: slot(m), name: `📚 ${clip(b.t || 'Study')}` });
  }
  for (const t of tasksOn(d)) {
    if (t.key === excludeKey || gKeys.has(t.key) || !['plan', 'repeat', 'pg'].includes(t.kind)) continue;
    if (r?.c?.[`x:${t.key}`] || r?.c?.[`ib:${t.key}`] || isPriv(t.name)) continue;
    if (t.kind !== 'pg' && (autoOf(t.it) || timerOf(t.it)?.vault)) continue;
    const raw = r?.c?.[`l:${t.key}`] || t.at, m = toMin(raw);
    if (m != null) al.push({ at: slot(m), name: `${taskIcon(t)} ${clip(t.name)}` });
  }
  for (const e of calEvents(d)) if (!e.all) al.push({ at: e.at, name: `📅 ${clip(e.t || 'Event')}` });
  al.sort((p, q) => p.at - q.at);
  const aligned = al.slice(0, 14).map(x => `<span class="slot-pill num"><b>${hm(x.at % 1440)}</b> ${h(x.name)}</span>`).join('');
  return `<div class="slot-ctx" data-key="slot-ctx">
    <div class="slot-h"><span>Free windows</span>${needMins ? `<small class="faint">fits ${dur(needMins)} highlighted</small>` : ''}</div>
    ${wins ? `<div class="chips scroll slot-wins">${wins}</div>` : '<p class="slot-none">No 10m+ free windows left before lights out.</p>'}
    ${aligned ? `<div class="slot-h" style="margin-top:6px"><span>Aligned on ${h(dayLab(d))}</span></div><div class="slot-al">${aligned}</div>` : ''}
  </div>`;
}
setDaySlotsHtml(daySlotsHtml);

/* ---------- 1. Replan ---------- */
export function buildReplan(d = today()) {
  const M = startOf(d), bed = bedOf(d), P = pool(d), A = anchorsOf(d, M, P), G = gapsOf(A, M, bed);
  // Only what already has a time is re-slotted: something with no time stays unscheduled (in the Inbox).
  const mov = P.filter(x => !x.fixed && !x.run && x.at != null), rows = [], over = [];
  const keep = mov.filter(x => x.at != null && x.at >= M).sort((p, q) => p.tier - q.tier || p.at - q.at);
  const flow = mov.filter(x => !(x.at != null && x.at >= M));
  // Ahead and still free: it stays where you put it.
  for (const x of keep) { if (takeAt(G, x.at, need(x))) rows.push({ ...x, from: x.at, to: x.at }); else flow.push(x); }
  // The rest, most important first: starred, PG27 sprints, then the to-dos (late ones before untimed).
  flow.sort((p, q) => p.tier - q.tier || (q.at != null) - (p.at != null) || (p.at ?? 0) - (q.at ?? 0));
  for (const x of flow) {
    const s = take(G, need(x));
    if (s == null) over.push({ ...x, chk: !x.star });
    else rows.push({ ...x, from: x.at, to: s });
  }
  rows.sort((p, q) => p.to - q.to);
  return { type: 'replan', d, M, bed, rows, moved: rows.filter(x => x.from !== x.to), over, A, E: energyBudget(d) };
}
// Show the Replan pill: something timed has slipped by, or what's left won't fit before lights out.
export function replanNeed(d = today()) {
  if (d !== today()) return null;
  const M = nowMin(), P = pool(d);
  const late = P.filter(x => !x.fixed && !x.run && x.at != null && x.at + Math.min(15, x.len) <= M && x.at + x.len <= M + 12 * 60).length;
  const R = buildReplan(d), over = R.over.length;
  return late || over ? { late, over, R } : null;
}

/* ---------- 3. Energy budget ---------- */
export function energyBudget(d = today()) {
  let pct = 100; const why = [];
  const sl = sleepHours(d)?.h;
  if (sl != null && sl < 7) { const cut = sl < 5 ? 30 : sl < 6 ? 20 : 10; pct -= cut; why.push(['sleep', `${sl.toFixed(1)}h sleep`, cut]); }
  const segs = dutySegs(d), dMin = segs.reduce((s, [a, b]) => s + (b - a), 0);
  const night = nightShift(d) || nightShift(addDays(d, -1)) && dutySegs(addDays(d, -1)).some(([, b]) => b > 1440 + 6 * 60);
  if (night || dMin >= 8 * 60) { pct -= 25; why.push(['duty', night ? 'night shift' : `${dur(dMin)} duty`, 25]); } else if (dMin >= 5 * 60) { pct -= 10; why.push(['duty', `${dur(dMin)} duty`, 10]); }
  const mood = peekDay(d)?.mood; if (mood && mood <= 2) { pct -= 15; why.push(['mood', 'low battery', 15]); }
  pct = Math.max(40, Math.min(100, pct));
  const top = why.slice().sort((p, q) => q[2] - p[2])[0]?.[0];
  const label = pct >= 90 ? 'Full-Build' : top === 'duty' ? 'Post-Duty' : top === 'sleep' ? 'Short sleep' : top === 'mood' ? 'Low battery' : 'Steady';
  // Capacity: 70% of the free time left (people need breaks), scaled by the battery.
  const from = d === today() ? nowMin() : startOf(d), bed = bedOf(d), P = pool(d), A = anchorsOf(d, from, P);
  const free = mergedFree(A.filter(x => x.kind !== 'pg'), from, bed).freeMins;
  const capMins = Math.round(free * 0.7 * pct / 100 / 5) * 5;
  const hasIndivLecs = (pgToday(d)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
  const pgLeft = pgFlow(d).filter(b => !(hasIndivLecs && b.kind === 'lectures')).reduce((s, b) => s + Math.max(0, Math.round((+b.m || 0) - (+b.got || 0))), 0);
  const loadMins = P.filter(x => !x.fixed && x.at != null && !(x.at + x.len < from)).reduce((s, x) => s + x.len, 0) + (d >= today() ? pgLeft : 0);
  return { pct, label, capMins, loadMins, why: why.map(x => x[1]), suggestLow: pct <= 70 };
}
export const energyText = E => `${E.pct}% · ${E.label}`;

/* ---------- 4. Day draft ---------- */
export function buildDayDraft(d = today()) {
  const M = startOf(d), bed = bedOf(d), P = pool(d), E = energyBudget(d);
  const A = anchorsOf(d, M, P);
  // Timed to-dos ahead are part of the frame here; meals and the night routine get kept free.
  for (const x of P) if (!x.fixed && !x.run && x.at != null && x.at >= M) A.push({ kind: 'task', icon: x.icon, name: x.name, a: x.at, b: x.at + need(x), key: x.key });
  const clash = (a, b) => A.some(x => x.a < b && a < x.b);
  if (!P.some(x => x.fixed === 'meal')) for (const [a, n] of [[13 * 60, 'Lunch'], [20 * 60 + 30, 'Dinner']]) if (a >= M && a + 30 <= bed && !clash(a, a + 30)) A.push({ kind: 'meal', icon: '🍽', name: n, sub: 'kept free', a, b: a + 30, soft: 1 });
  if (!P.some(x => x.fixed === 'night') && bed - 30 >= M && !clash(bed - 30, bed)) A.push({ kind: 'night', icon: '🌙', name: 'Night routine', sub: 'kept free', a: bed - 30, b: bed, soft: 1 });
  A.sort((p, q) => p.a - q.a);
  const G = gapsOf(A, M, bed), rows = [], over = [];
  let used = A.filter(x => x.kind === 'task' || x.kind === 'pg').reduce((s, x) => s + (x.b - x.a), 0);
  // Gym first when it's due and not done: 75 minutes with the shower, in the evening if it can.
  const gym = repeats().find(rp => autoOf(rp)?.k === 'gym' && !timerOf(rp)?.vault);
  if (gym && dueOn(gym, d) && !isDone(d, `r:${gym.id}`) && !peekDay(d)?.c?.[`x:r:${gym.id}`]) {
    const at0 = slot(toMin(peekDay(d)?.c?.[`l:r:${gym.id}`] || gym.at));
    if (at0 == null || at0 < M) {
      const s = take(G, 75, 16 * 60, 21 * 60) ?? take(G, 75);
      const x = { key: `r:${gym.id}`, name: 'Gym + shower', icon: gym.icon || '🏋️', len: 75, gym: 1, tier: -1 };
      if (s != null) { rows.push({ ...x, from: at0, to: s }); used += 75; } else over.push({ ...x, chk: false });
    }
  }
  // Only timed ones that slipped behind; unscheduled ones are never placed for you.
  const fill = P.filter(x => !x.fixed && !x.run && x.at != null && x.at < M).sort((p, q) => p.tier - q.tier || (p.at ?? 1e4) - (q.at ?? 1e4));
  for (const x of fill) {
    const s = x.tier === 0 || used + x.len <= E.capMins ? take(G, need(x)) : null;
    if (s == null) over.push({ ...x, chk: false }); else { rows.push({ ...x, from: x.at, to: s }); used += x.len; }
  }
  rows.sort((p, q) => p.to - q.to);
  const R = { type: 'draft', d, M, bed, rows, moved: rows, over, A, E, used };
  R.line = draftLine(R);
  return R;
}
function draftLine(R) {
  const n = k => R.rows.filter(k), pg = n(x => x.pg), td = n(x => !x.pg && !x.gym), gym = n(x => x.gym).length;
  const bits = [pg.length ? `${plural(pg.length, 'study block')} (${dur(pg.reduce((s, x) => s + x.len, 0))})` : '', gym ? 'gym' : '', td.length ? plural(td.length, 'to-do') : ''].filter(Boolean);
  if (!bits.length) return R.over.length ? `Nothing more fits ${dayLab(R.d)} at ${energyText(R.E)}; keep it light.` : `Nothing to place ${dayLab(R.d)}: your Inbox is clear.`;
  const b0 = bits.join(', ');
  return `${b0[0].toUpperCase()}${b0.slice(1)} around your fixed blocks, ${dur(R.used)} · realistic ${dur(R.E.capMins)} at ${energyText(R.E)}.`;
}
// One coaching line from the on-device model: counts and the battery only, never names or times.
function coachLine(R) {
  if (!aiState().ok) return;
  const pg = R.rows.filter(x => x.pg).length, td = R.rows.filter(x => !x.pg && !x.gym).length, duty = R.A.some(x => x.kind === 'duty');
  const prompt = `Facts: ${R.type === 'draft' ? `day plan for ${dayLab(R.d)}` : 'rest of today replanned'}; energy ${R.E.pct}% (${R.E.label}${R.E.why.length ? `: ${R.E.why.join(', ')}` : ''}); ${pg} study sprint blocks; ${td} to-dos; ${R.rows.some(x => x.gym) ? 'gym included; ' : ''}${duty ? 'hospital duty today; ' : ''}${R.over.length} things left out.\n\nQuestion: Give one short coaching sentence (max 22 words) for this plan. No times, no numbers, no lists, no emojis.`;
  ask(prompt, { inst: 'You are a warm, frank coach. One sentence only.', timeout: 20000 }).then(res => {
    const t = res?.ok && String(res.text || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/)[0].slice(0, 160);
    if (t && cur === R) { R.ai = t; refreshSheet(); }
  }).catch(() => {});
}

/* ---------- preview sheet, apply, undo ---------- */
let cur = null;
const tm = m => m == null ? 'Inbox' : hm(m);
function view() {
  const R = cur; if (!R) return '';
  const isD = R.type === 'draft', nx = addDays(R.d, 1);
  const moved = R.moved, kept = R.rows.length - moved.length;
  const fixed = R.A.filter(x => x.kind !== 'task').map(x => `<span class="px-a">${h(x.icon)} ${h(x.name)} <small class="num">${x.kind === 'duty' ? h(x.sub) : `${hm(x.a0 ?? x.a)}–${hm(x.b)}${x.sub ? ` · ${h(x.sub)}` : ''}`}</small></span>`).join('');
  const line = R.ai || (isD ? R.line : moved.length ? `${plural(moved.length, 'thing')} ${moved.length > 1 ? 'move' : 'moves'} into today's real gaps${kept ? `, ${kept} stay${kept > 1 ? '' : 's'} put` : ''}.` : 'Everything still fits where it is.');
  return `<div class="px-sh">
    <h3>${isD ? `✨ Draft ${dayLab(R.d)}` : '↻ Replan the rest of today'}</h3>
    <p class="lead">${h(line)}${R.ai ? ' <span class="faint small">· Apple Intelligence</span>' : ''}</p>
    <div class="px-en num"><b>⚡ ${energyText(R.E)}</b><span>${dur(R.E.loadMins)} planned · ${dur(R.E.capMins)} realistic</span></div>
    ${moved.length ? `<div class="lbl">${isD ? 'Placed' : 'Moves'}</div><div class="px-list">${moved.map(x => `<div class="px-r"><span class="em">${h(x.icon)}</span><span class="grow"><b>${x.star ? '★ ' : ''}${h(x.name)}</b><small>${dur(x.len)}${x.pg && sprints(x.len) ? ` · ${sprints(x.len)}` : ''}${x.gym ? ' · with shower' : ''}</small></span><span class="px-t num">${x.from != null && x.from !== x.to ? `<s>${tm(x.from)}</s> → ` : x.from == null && !x.gym ? '<span class="faint">Inbox →</span> ' : ''}<b>${hm(x.to)}</b></span></div>`).join('')}</div>` : ''}
    ${fixed ? `<div class="lbl">Fixed</div><div class="px-fix">${fixed}</div>` : ''}
    ${R.over.length ? `<div class="lbl">Overflow → ${nx === addDays(today(), 1) ? 'Tomorrow' : fmtDay(nx)}</div><div class="px-list">${R.over.map((x, i) => `<button type="button" class="px-r px-ov${x.chk ? ' on' : ''}" data-act="px-ov" data-i="${i}" role="checkbox" aria-checked="${!!x.chk}"><span class="px-cb">${x.chk ? '✓' : ''}</span><span class="grow"><b>${x.star ? '★ ' : ''}${h(x.icon)} ${h(x.name)}</b><small>${dur(x.len)}${x.star ? ' · important: stays unless you tick it' : x.chk ? ' · moves' : ' · stays'}</small></span></button>`).join('')}</div>` : ''}
    <button class="btn primary block" data-act="px-apply"${moved.length || R.over.some(x => x.chk) ? '' : ' disabled'}>${isD ? 'Apply Draft' : 'Apply Replan'}</button>
    <button class="btn block ghost" data-act="px-cancel">Not now</button>
  </div>`;
}
export function openPlan(R) { cur = R; R.ai = null; openSheet(view, { cls: 'px-sheet', onClose: () => { cur = null; } }); coachLine(R); }
export const openReplan = (d = today()) => openPlan(buildReplan(d));
export const openDraft = (d = today()) => openPlan(buildDayDraft(d));
ACT['px-open'] = el => openReplan(el.dataset.d || today());
ACT['px-draft'] = el => openDraft(el.dataset.d || today());
ACT['px-cancel'] = () => closeSheet();
ACT['px-ov'] = el => { const x = cur?.over[+el.dataset.i]; if (!x) return; x.chk = !x.chk; haptic(); refreshSheet(); };
ACT['px-apply'] = () => {
  const R = cur; if (!R) return;
  const r = applyPlan(R); closeSheet(); haptic(2); commit();
  toast(`${R.type === 'draft' ? 'Draft applied' : 'Replanned'} · ${plural(r.moved, 'move')}${r.later ? ` · ${r.later} to ${dayLab(addDays(R.d, 1))}` : ''}`, r.undo);
};

// The days a change touches, exactly as they were, for one Undo.
function snap(ds) {
  const S0 = ds.map(x => [x, S.days[x] ? JSON.parse(JSON.stringify(S.days[x])) : null]);
  return () => { for (const [x, v] of S0) { S.days[x] = v || { t: 0, mode: S.settings.mode, c: {} }; stampDay(x); } commit(); toast('Put back as it was'); };
}
// Give one thing a time on day d: clears any Inbox flag and sets its time cleanly without duplicating PG27 items.
function place(d, x, at) {
  const r = day(d); r.c ||= {};
  const hmStr = toHM(at % 1440);
  delete r.c[`ib:${x.key}`];
  if (x.fromDay && x.fromDay !== d) {
    const r0 = day(x.fromDay); r0.c ||= {};
    delete r0.c[`ib:${x.key}`];
    stampDay(x.fromDay);
    if (x.key.startsWith('t:')) {
      const mv = moveTask(x.fromDay, x.key.slice(2), d);
      if (mv) { mv.at = hmStr; delete mv.when; delete r.c[`l:${x.key}`]; return; }
    } else if (x.pgk) {
      addTask(d, x.name, x.len, 'study', { at: hmStr, pg: x.pgk });
      return;
    }
  }
  if (x.key.startsWith('t:')) {
    const it = (r.tasks || []).find(y => `t:${y.id}` === x.key);
    if (it) { it.at = hmStr; delete it.when; delete r.c[`l:${x.key}`]; } else r.c[`l:${x.key}`] = hmStr;
  } else {
    r.c[`l:${x.key}`] = hmStr;
  }
}
// Off to the next day: a one-off moves (same id, history and all) and waits for the morning; a
// repeat is skipped today; a PG27 item comes along as a study to-do.
function later(d, x) {
  const r = day(d), nx = addDays(d, 1); r.c ||= {};
  delete r.c[`ib:${x.key}`];
  if (x.key.startsWith('t:')) { const t = moveTask(d, x.key.slice(2), nx); if (t) { delete t.at; t.when = 'wake'; t.moves = (t.moves || 0) + 1; } }
  else if (x.pgk) { r.c[`x:${x.key}`] = 1; addTask(nx, x.name, x.len, 'study', { when: 'wake', pg: x.pgk }); }
  else r.c[`x:${x.key}`] = 1;
}
export function applyPlan(R) {
  const d = R.d, undo = snap([d, addDays(d, 1)]);
  let moved = 0, n = 0;
  for (const x of R.rows) if (x.from !== x.to) { place(d, x, x.to); moved++; }
  for (const x of R.over) if (x.chk) { later(d, x); n++; }
  stampDay(d); if (n) stampDay(addDays(d, 1));
  return { moved, later: n, undo };
}

/* ---------- swipe left on Today ---------- */
// The first free gap after its own slot (or now) that fits it, else tomorrow; one Undo puts it back.
export function snoozeItem(d, key) {
  const P = pool(d), x = P.find(y => y.key === key), undo = snap([d, addDays(d, 1)]);
  if (!x) {
    // Not something a plan may touch (a wake-up to-do, say): a one-off can still wait for tomorrow.
    const t = tasksOn(d).find(y => y.key === key);
    if (!t || isDone(d, key) || t.kind === 'pg' || !key.startsWith('t:') || isPriv(t.name)) return null;
    later(d, { key, name: t.name }); stampDay(d); stampDay(addDays(d, 1)); commit();
    return { name: t.name, to: dayLab(addDays(d, 1)), undo };
  }
  if (x.run) return null;
  const rest = P.filter(y => y !== x), s0 = startOf(d), from = Math.max(s0, x.at != null ? x.at + x.len + PAD : s0);
  const busy = [...anchorsOf(d, s0, rest), ...rest.filter(y => !y.fixed && !y.run && y.at != null && y.at + y.len > s0).map(y => ({ a: y.at, b: y.at + need(y) }))];
  const at = d === today() ? take(gapsOf(busy, from, bedOf(d)), need(x)) : null;
  if (at != null) place(d, x, at); else later(d, x);
  stampDay(d); if (at == null) stampDay(addDays(d, 1));
  commit();
  return { name: x.name, to: at != null ? hm(at % 1440) : dayLab(addDays(d, 1)), undo };
}

/* ---------- 2. Inbox → gap slotting ---------- */
let slotFor = null, gapFor = null;
const gapTxt = ([a, b]) => `${hm(a)}–${hm(b)} · ${dur(b - a)}`;
function slotView() {
  const s = slotFor; if (!s) return '';
  const x = inboxOf(s.d).find(y => y.key === s.key); if (!x) return '<p class="lead">Already placed.</p>';
  const G = freeGaps(s.d, 5), fit = G.filter(([a, b]) => b - a >= need(x)), small = G.filter(([a, b]) => b - a < need(x));
  const best = fit[0] || G[0];
  const defT = toHM((best ? best[0] : startOf(s.d)) % 1440);
  return `<div class="px-sh"><h3>${h(x.icon)} ${h(x.name)}</h3><p class="lead">${dur(x.len)}${x.pg && sprints(x.len) ? ` · ${sprints(x.len)}` : ''}${x.star ? ' · ★ important' : ''}. Place back on Flow ${dayLab(s.d)}.</p>
    <div class="px-btns" style="margin-bottom:10px">
      ${best ? `<button class="btn primary" data-act="px-slotat" data-at="${best[0]}">⚡ Next free gap (${hm(best[0])})</button>` : ''}
      <label class="btn tpick">🕐 Pick exact time<input type="time" data-ch="px-slot-time" value="${defT}" aria-label="Pick exact time"></label>
      <button class="btn" data-act="px-slot-grp">📦 Add to a Focus Set</button>
    </div>
    <div class="lbl">Free gaps</div>
    ${fit.length ? `<div class="px-gaps">${fit.map(g => `<button class="px-g num" data-act="px-slotat" data-at="${g[0]}">${gapTxt(g)}</button>`).join('')}</div>` : `<p class="hint">No gap ${dayLab(s.d)} is ${dur(need(x))} long${small.length ? `; the biggest is ${dur(Math.max(...small.map(([a, b]) => b - a)))}` : ''}.</p>`}
    ${small.length && fit.length ? `<p class="faint small">${plural(small.length, 'smaller gap')} skipped.</p>` : ''}
    <div class="px-btns">${s.d === today() ? `<button class="btn" data-act="px-now">▶ Start now</button>` : ''}<button class="btn" data-act="px-tmr">→ Move to ${dayLab(addDays(s.d, 1))}</button></div>
  </div>`;
}
export function openSlot(d, key) { slotFor = { d, key }; openSheet(slotView, { cls: 'px-sheet', onClose: () => { slotFor = null; } }); }
ACT['px-slot'] = el => openSlot(el.dataset.d || today(), el.dataset.k);
ACT['px-slotat'] = el => {
  const s = slotFor, x = s && inboxOf(s.d).find(y => y.key === s.key); if (!x) return;
  const undo = snap([s.d]); place(s.d, x, +el.dataset.at); stampDay(s.d); closeSheet(); haptic(2); commit();
  toast(`${x.name} · ${hm(+el.dataset.at)}`, undo);
};
CHANGE['px-slot-time'] = el => {
  const s = slotFor, x = s && inboxOf(s.d).find(y => y.key === s.key); if (!x || !el.value) return;
  const at = slot(toMin(el.value)); if (at == null) return;
  const undo = snap([s.d]); place(s.d, x, at); stampDay(s.d); closeSheet(); haptic(2); commit();
  toast(`${x.name} · ${hm(at % 1440)}`, undo);
};
ACT['px-slot-grp'] = () => {
  const s = slotFor; if (!s) return;
  closeSheet();
  setTimeout(() => import('./groups.js').then(m => m.openAddToGroup(s.d, s.key)), 220);
};
ACT['px-now'] = el => { const s = slotFor; if (!s) return; closeSheet(); ACT['tk-go']?.({ dataset: { k: s.key } }, el); };
ACT['px-tmr'] = () => {
  const s = slotFor, x = s && inboxOf(s.d).find(y => y.key === s.key); if (!x) return;
  const undo = snap([s.d, addDays(s.d, 1)]); later(s.d, x); stampDay(s.d); closeSheet(); haptic(); commit();
  toast(`${x.name} → ${dayLab(addDays(s.d, 1))}`, undo);
};
// A free gap tapped: slot something from the Inbox into it, or make a new to-do there.
function gapView() {
  const g = gapFor; if (!g) return '';
  const len = g.b - g.a, I = inboxOf(g.d), fit = I.filter(x => need(x) <= len), rest = I.filter(x => need(x) > len);
  const canLog = g.d < today() || (g.d === today() && g.a < nowMin());
  const it = (x, ok) => `<button class="px-r${ok ? '' : ' dim'}" data-act="px-gapput" data-k="${h(x.key)}"${ok ? '' : ' disabled'}><span class="em">${h(x.icon)}</span><span class="grow"><b>${x.star ? '★ ' : ''}${h(x.name)}</b><small>${dur(x.len)}${ok ? '' : ' · too long for this gap'}</small></span><span class="px-t">${ok ? '＋' : ''}</span></button>`;
  return `<div class="px-sh"><h3>${dur(len)} free</h3><p class="lead num">${hm(g.a)}–${hm(g.b)} ${dayLab(g.d)}</p>
    ${I.length ? `<div class="lbl">Slot from Inbox</div><div class="px-list">${fit.map(x => it(x, 1)).join('')}${rest.slice(0, 4).map(x => it(x, 0)).join('')}</div>` : '<p class="hint">Your Inbox is empty: nothing waiting for a time.</p>'}
    ${canLog ? `<button class="btn block" style="margin-bottom:8px" data-act="px-gaplog">⏱ Log what you did here</button>` : ''}
    <button class="btn primary block" data-act="px-gapnew">＋ New task at ${hm(g.a)}</button>
  </div>`;
}
export function openGap(d, a, b) { gapFor = { d, a: +a, b: +b }; openSheet(gapView, { cls: 'px-sheet', onClose: () => { gapFor = null; } }); }
ACT['fl-gap'] = el => openGap(el.dataset.d || today(), el.dataset.a, el.dataset.b);
ACT['px-gapput'] = el => {
  const g = gapFor, x = g && inboxOf(g.d).find(y => y.key === el.dataset.k); if (!x) return;
  const at = up5(g.a), undo = snap([g.d]); place(g.d, x, at); stampDay(g.d); closeSheet(); haptic(2); commit();
  toast(`${x.name} · ${hm(at)}`, undo);
};
ACT['px-gaplog'] = () => {
  const g = gapFor; if (!g) return; closeSheet();
  setTimeout(() => import('./views/flow.js').then(m => m.openGapLog(g.d, g.a, g.b)), 60);
};
ACT['px-gapnew'] = () => {
  const g = gapFor; if (!g) return; closeSheet();
  setTimeout(() => ACT['fl-add']?.({ dataset: { d: g.d, at: toHM(up5(g.a) % 1440) } }), 60);
};

/* ---------- 3b. Post-Duty mode ---------- */
ACT['px-mode'] = el => {
  const d = el.dataset.d || today(), v = el.dataset.v === 'full' ? 'full' : 'low';
  day(d).mode = v; stampDay(d); haptic(); commit();
  toast(v === 'low' ? 'Post-Duty mode: win the Floor and it counts as 100%.' : 'Full-Build: Floor 60%, personality reps 40%.');
};
// The strip on Flow (and the badge on Today).
export function energyStrip(d, { compact = false } = {}) {
  if (d < today()) return '';
  const E = energyBudget(d), mode = modeOf(d), over = E.loadMins > E.capMins + 10;
  const w = Math.round(Math.min(100, E.capMins ? E.loadMins / E.capMins * 100 : 0));
  const recMode = E.suggestLow ? 'low' : 'full';
  const showSwitch = recMode !== mode;
  const pill = !showSwitch ? ''
    : mode === 'low' ? `<button class="pill px-fb" data-act="px-mode" data-v="full" data-d="${d}" aria-label="Post-Duty mode is on. Switch back to Full-Build">⚡ Switch to Full-Build</button>`
    : `<button class="pill px-pd" data-act="px-mode" data-v="low" data-d="${d}">🔋 Switch to Post-Duty Mode</button>`;
  const headTxt = mode === 'low' ? `🔋 Low-Battery · ${E.pct}% capacity` : `⚡ ${energyText(E)}`;
  if (compact) return `<span class="px-badge${E.pct < 75 || mode === 'low' ? ' low' : ''} num" data-key="px-badge" title="${h(E.why.join(', '))}">${headTxt}</span>`;
  return `<div class="px-energy${over ? ' over' : ''}" data-key="px-en"><div class="px-et"><b class="num">${headTxt}</b><span class="num">${dur(E.loadMins)} scheduled · ${dur(E.capMins)} realistic</span></div>
    <i class="px-eb"><i style="width:${w}%"></i></i>${E.why.length ? `<small class="faint">${h(E.why.join(' · '))}</small>` : ''}${pill ? `<div class="px-ep">${pill}</div>` : ''}</div>`;
}
// Flow's Structured Pro bar: only shown when a replan is actually needed.
export function proBar(d) {
  const T = today(), need0 = d === T ? replanNeed(d) : null;
  if (!need0) return '';
  const why = [need0.late ? `${need0.late} late` : '', need0.over ? `${need0.over} won't fit` : ''].filter(Boolean).join(' · ');
  return `<div class="px-bar" data-key="px-bar"><button class="pill px-pill" data-act="px-open" data-d="${d}">↻ Replan <small>${why}</small></button></div>`;
}
// Today: a banner when the rest of the day needs a replan; a Draft button with 2+ unplaced things.
export function todayPro(d) {
  if (d !== today()) return '';
  const n = replanNeed(d), inbox = inboxOf(d).length;
  const ban = n ? `<button class="px-ban" data-key="px-ban" data-act="px-open" data-d="${d}"><span class="em">↻</span><span class="grow"><b>${n.over ? 'Overplanned' : 'Running behind'}</b><small>${[n.late ? `${plural(n.late, 'thing')} slipped by` : '', n.over ? `${n.over} won't fit before lights out` : ''].filter(Boolean).join(' · ')}</small></span><span class="pill px-pill">Replan</span></button>` : '';
  const dr = inbox >= 2 ? `<button class="pill px-dr" data-act="px-draft" data-d="${d}">✨ Draft day <small>${inbox} unplaced</small></button>` : '';
  return ban || dr ? `<div class="px-today" data-key="px-today">${ban}${dr ? `<div class="px-tb">${dr}</div>` : ''}</div>` : '';
}
