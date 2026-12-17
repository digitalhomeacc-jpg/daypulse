// The hourly check-in: "What were you doing?" for each past hour that had time on no timer.
// Screen Time isn't counted as drift any more (the phone's open/close signals miss too much): what
// you were doing comes from your timers, and the gaps from your own answer, once an hour.
// An answer that's one of your timers fills the gap with that timer. Anything else is a kind of
// Idle / Drift: one you've used before gets the minutes, a new one becomes a new kind to pick next
// time. "Just idle" is plain Idle / Drift. Asleep, lights out and the night aren't asked about.
import { S, today, day, peekDay, stampDay, dayStart, minOfDay, minIn, addDays, eventsOn, addEvent, active, showName, uid, hm, dur } from './core.js';
import { ideal, wakeFor, lightsOutFor } from './ideal.js';
import { dutyPlanned } from './pg27.js';
import { sensedOn } from './sensed.js';

const H = 60, MIN_GAP = 15;
// Up from: the wake you logged today, else the ideal day's wake, else 7a.
function upFrom(d) {
  const w = eventsOn(d, 'wake')[0]; if (w) return minOfDay(w.at);
  const sl = S.blocks.filter(b => b.c === 'sleep' && b.b && minOfDay(b.b) < 14 * 60 && dayStart(d) <= b.b && b.b < dayStart(d) + 864e5).pop();
  if (sl) return minOfDay(sl.b);
  return wakeFor(d) ?? 7 * 60;
}
// Lights out tonight (minutes after today's midnight), else 1a.
const outAt = d => { const o = ideal() ? lightsOutFor(d) : null; return o ?? 25 * 60; };
// Minutes in [a, b) (minutes of day d) covered by any timer (running ones up to now).
function covered(d, a, b) {
  const d0 = dayStart(d), now = Date.now(), iv = [];
  for (const x of S.blocks) { const s = (x.a - d0) / 6e4, e = ((x.b ?? now) - d0) / 6e4; if (e > a && s < b) iv.push([Math.max(a, s), Math.min(b, e)]); }
  // What the Watch or the iPhone sensed (a workout, a walk, a ride) answers that time already.
  for (const [x, y] of sensedOn(d)) { const s = (x - d0) / 6e4, e = (y - d0) / 6e4; if (e > a && s < b) iv.push([Math.max(a, s), Math.min(b, e)]); }
  iv.sort((p, q) => p[0] - q[0]); const out = [];
  for (const x of iv) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push([...x]); }
  return out;
}
// The untimed stretches (5 min+) of one hour, in minutes of the day.
function gapsIn(d, h) {
  const a = h, b = h + H, cv = covered(d, a, b), out = []; let at = a;
  for (const [s, e] of cv) { if (s - at >= 5) out.push([at, s]); at = Math.max(at, e); }
  if (b - at >= 5) out.push([at, b]);
  return out;
}
const mins = G => Math.round(G.reduce((m, [a, b]) => m + b - a, 0));
// Each past hour of today (since you got up, up to the last full hour) with 15 min+ on no timer,
// that you haven't answered. Oldest first.
export function openHours(d = today(), now = Date.now()) {
  if (d !== today()) return [];
  const M = minOfDay(now), up = upFrom(d), out = [], ck = peekDay(d)?.ck || {}, end = Math.min(Math.floor(M / H) * H, outAt(d));
  for (let h = Math.floor(up / H) * H; h + H <= end; h += H) {
    if (ck[h]) continue;
    const G = gapsIn(d, h).map(([a, b]) => [Math.max(a, up), b]).filter(([a, b]) => b - a >= 5), m = mins(G);
    if (m >= MIN_GAP) out.push({ h, gaps: G, m, duty: onDuty(d, h) });
  }
  return out;
}
const onDuty = (d, h) => (dutyPlanned(d)?.segs || []).some(([a, b]) => a < h + H && b > h);

// The kinds of drift you've named (Scrolling, YouTube, Chatting…).
export const driftKinds = () => (S.lists.driftKinds || (S.lists.driftKinds = [])).filter(x => !x.archived);
// Words of the private habit: never a chip, never a kind's name.
const vaultWords = () => active('habits').filter(x => x.vault).flatMap(x => [x.name, x.alias]).map(norm).filter(w => w.length >= 3);
// What to offer: Duty first when the hour is in your shift, then your timers (good ones first, most
// used lately), then your drift kinds.
export function choices(o) {
  const used = {}; for (const b of S.blocks.slice(-300)) used[b.c] = (used[b.c] || 0) + 1;
  const ms = active('moments').filter(m => !m.vault && m.id !== 'screen' && m.id !== 'sleep')
    .sort((a, b) => (o?.duty && b.id === 'duty') - (o?.duty && a.id === 'duty') || (a.kind === 'good' ? 0 : 1) - (b.kind === 'good' ? 0 : 1) || (used[b.id] || 0) - (used[a.id] || 0)).slice(0, 6);
  return { ms, dk: driftKinds().slice(0, 8) };
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
const like = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || (b.length >= 3 && a.includes(b)) || (a.length >= 3 && b.includes(a))); };
// A typed answer: one of your timers, a drift kind you've used, or a new kind.
export function matchAnswer(text) {
  const t = norm(text); if (!t) return null;
  const tz = t.replace(/ /g, '');
  if (vaultWords().map(w => w.replace(/ /g, '')).some(w => tz.includes(w) || (tz.length >= 5 && w.includes(tz)))) return { k: 'idle' };
  const m = active('moments').find(x => !x.vault && x.id !== 'screen' && (like(x.name, t) || like(x.alias, t)));
  if (m) return { k: 'm', id: m.id };
  const dk = driftKinds().find(x => like(x.name, t));
  if (dk) return { k: 'd', id: dk.id };
  return { k: 'new', name: String(text).trim().slice(0, 30) };
}
// Fill one hour with an answer.
export function answer(h, a, d = today()) {
  const o = openHours(d).find(x => x.h === h) || { h, gaps: gapsIn(d, h), m: mins(gapsIn(d, h)) }; if (!o.m) return null;
  const r = day(d), d0 = dayStart(d), end = d0 + (h + H) * 6e4;
  if (a.k === 'new') {
    const ex = driftKinds().find(x => norm(x.name) === norm(a.name));
    a = ex ? { k: 'd', id: ex.id } : (() => { const x = { id: uid(), name: a.name }; S.lists.driftKinds.push(x); return { k: 'd', id: x.id, made: 1 }; })();
  }
  let msg;
  if (a.k === 'm') {
    for (const [s, e] of o.gaps) S.blocks.push({ id: uid(), c: a.id, a: d0 + s * 6e4, b: d0 + e * 6e4, src: 'ck', u: Date.now() });
    msg = `${dur(o.m)} on ${showName(active('moments').find(x => x.id === a.id) || { name: a.id })}`;
  } else {
    const dk = a.k === 'd' ? driftKinds().find(x => x.id === a.id) : null;
    addEvent('drift', o.m, { at: end - 6e4, src: 'ck', ...(dk ? { note: dk.name, dk: dk.id } : {}) });
    msg = `${dur(o.m)} of Idle / Drift${dk ? ` · ${dk.name}${a.made ? ' (new)' : ''}` : ''}`;
  }
  (r.ck || (r.ck = {}))[h] = { k: a.k, id: a.id || null, m: o.m };
  stampDay(d);
  return msg;
}
// Several things in one hour, from the on-device model reading what you typed ("anatomy till 2:20
// then nap"): each piece takes its own minutes of the hour's untimed gaps. [{ what, start, mins }]
export function answerSplit(h, list, d = today()) {
  const o = openHours(d).find(x => x.h === h); if (!o?.m || !list?.length) return null;
  const r = day(d), d0 = dayStart(d), end = d0 + (h + H) * 6e4, said = [];
  let used = 0, free = o.gaps.map(g => [...g]); // what's still untimed: each piece takes its own part
  for (const it of list) {
    // The model may write 2:00 for 14:00, or 00:30 for past midnight: take the reading nearest the hour.
    const [hh, mm] = String(it.start).split(':').map(Number), s0 = (hh % 24) * 60 + (mm || 0);
    const s = [s0, s0 + 720, s0 + 1440, s0 - 720].reduce((x, y) => Math.abs(y - h - 30) < Math.abs(x - h - 30) ? y : x);
    const e = s + Math.max(1, Math.round(+it.mins || 0));
    const parts = free.map(([a, b]) => [Math.max(a, s), Math.min(b, e)]).filter(([a, b]) => b > a);
    const m = mins(parts); if (!m) continue;
    let a = matchAnswer(it.what); if (!a) continue;
    free = free.flatMap(([a, b]) => b <= s || a >= e ? [[a, b]] : [[a, Math.max(a, s)], [Math.min(b, e), b]].filter(([x, y]) => y > x));
    if (a.k === 'new') { const ex = driftKinds().find(x => norm(x.name) === norm(a.name)); a = ex ? { k: 'd', id: ex.id } : (() => { const x = { id: uid(), name: a.name }; S.lists.driftKinds.push(x); return { k: 'd', id: x.id }; })(); }
    if (a.k === 'm') { for (const [x, y] of parts) S.blocks.push({ id: uid(), c: a.id, a: d0 + x * 6e4, b: d0 + y * 6e4, src: 'ck', u: Date.now() }); said.push(`${dur(m)} ${showName(active('moments').find(x => x.id === a.id) || { name: a.id })}`); }
    else { const dk = a.k === 'd' ? driftKinds().find(x => x.id === a.id) : null; addEvent('drift', m, { at: Math.min(end, d0 + parts[parts.length - 1][1] * 6e4) - 6e4, src: 'ck', ...(dk ? { note: dk.name, dk: dk.id } : {}) }); said.push(`${dur(m)} ${dk ? dk.name : 'idle'}`); }
    used += m;
  }
  if (!used) return null;
  (r.ck || (r.ck = {}))[h] = { k: 'ai', m: used };
  stampDay(d);
  return said.join(' · ');
}
// An answer from the notification: "m:study", "d:<kind id>", "idle" or "t:<typed text>".
export function answerFrom(d, h, v) {
  v = String(v || ''); if (!v) return null;
  const [k, ...rest] = v.split(':'), id = rest.join(':');
  const a = k === 't' ? matchAnswer(id) : k === 'm' || k === 'd' ? { k, id } : k === 'idle' ? { k: 'idle' } : null;
  if (!a || (peekDay(d)?.ck || {})[h]) return null;
  return answer(h, a, d);
}
// Skip an hour: you'd rather not say. It isn't asked again and counts as nothing.
export function skipHour(h, d = today()) { const r = day(d); (r.ck || (r.ck = {}))[h] = { k: 'skip', m: 0 }; stampDay(d); }

// The phone's reminders: at the top of each hour you're up (not lights out, not a whole hour of
// duty), "What were you doing?". The app only asks if some of that hour wasn't on a timer.
export function checkAlarms(now = Date.now()) {
  if (S.settings.checkin === false) return [];
  const d = today(), out = [], M = minIn(d, now), up = upFrom(d), lo = outAt(d); // M: minutes into today's day (past 1440 while a night shift carries it)
  for (let h = Math.ceil((M + 1) / H) * H; h <= Math.min(lo, M + 12 * H); h += H) {
    if (h - H < up) continue;
    if ((dutyPlanned(d)?.segs || []).some(([a, b]) => a <= h - H && b >= h)) continue;
    const ms = dayStart(d) + h * 6e4, C = choices({ duty: onDuty(d, h - H) });
    // Answered right on the notification: two of your timers, Just idle, or type it.
    const c = [...C.ms.slice(0, 2).map(m => ({ l: `${m.icon || '⏱'} ${showName(m)}`, v: `m:${m.id}` })), { l: '⏳ Just idle', v: 'idle' }];
    // An hour after midnight is asked about on the day it belongs to (where its gaps are worked out).
    const nx = h - H >= 1440, cd = nx ? addDays(d, 1) : d, ch = nx ? h - H - 1440 : h - H;
    out.push({ id: `${cd}|dp|ck|${ch + H}`, ms, title: 'What were you doing?', body: `${hm((h - H) % 1440)}–${hm(h % 1440)}: hold to answer, or tap to fill in any time that wasn't on a timer`, ck: { d: cd, h: ch, c } });
  }
  return out;
}
