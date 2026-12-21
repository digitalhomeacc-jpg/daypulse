// One source of truth for day d's clock: the timed blocks exactly as Flow draws them (flowList), the
// widget rows made from them, and every number said about the rest of the day (time left till sleep,
// study / other / free, the free stretches, when the last block ends, the done count), all worked out
// from that one list. Things with no time are never on it: they are "unscheduled" and only counted apart.
import { S, parseD, nowMin, moment, showName, today } from './core.js';
import { taskIcon, isRoutine, stepsOf } from './tasks.js';
import { sleepOfDay } from './timeline.js';
import { inboxOf } from './replan.js';
import { flowList } from './views/flow.js';
import { dayCount } from './views/today.js';

const PGI = { lectures: '🎬', new: '🎬', revision: '🔁', rev: '🔁', mis: '🎯', anki: '🃏', qbank: '❓', pyq: '📜', notes: '📝', blk: '📚' };
const PGFK = { anki: 'anki', qbank: 'qbank', pyq: 'pyq', notes: 'notes' };
// A PG27 row's play button starts a PG27 focus of the matching kind.
const itemFocus = p => p?.kind === 'mis' ? 'qbank' : p?.kind === 'rev' ? 'notes' : p?.kind === 'blk' ? ({ Anki: 'anki', 'Q-bank': 'qbank', PYQs: 'pyq', Notes: 'notes' }[p.t] || 'other') : 'other';

// Flow's list → the widget's rows: { k, i, n, a, m, ok, ms?, ty, run, ra, st?, pk? } in slot minutes.
export function dayRows(d = today()) {
  const F = flowList(d), lt = F.lt, rows = [];
  for (const x of F.L) {
    const a = Math.round(x.at), m = Math.max(1, Math.round(x.span || x.len || 0));
    if (x.t) {
      const t = x.t, isPg = t.kind === 'pg' || (t.kind === 'plan' && !!t.it?.pg), rt = t.kind === 'repeat' && isRoutine(t.it);
      const run = lt?.key === t.key && lt.d === d;
      rows.push({ k: t.key, i: taskIcon(t), n: t.name, a, m, ok: x.done ? 1 : 0, ...(x.v?.s === 'miss' && !x.done ? { ms: 1 } : {}), ty: rt ? 'r' : isPg ? 'pg' : t.kind === 'floor' ? 'f' : 't', run: run ? 1 : 0, ra: run ? lt.a : 0, ...(rt ? { st: stepsOf(t.it, d).length } : {}), ...(isPg ? { pk: itemFocus(t.pg) } : {}) });
    } else if (x.grp) {
      const g = x.grp, all = g.items.length && g.doneCount === g.items.length;
      rows.push({ k: `grp:${g.g.id}`, i: '🧩', n: g.g.name || 'Set', a, m, ok: all ? 1 : 0, ty: 'm', run: 0, ra: 0 });
    } else if (x.blk) {
      const mo = moment(x.blk.c), live = !!x.live;
      rows.push({ k: `blk:${x.blk.id}`, i: mo?.icon || '⏱️', n: mo ? showName(mo) : (x.blk.note || 'Block'), a, m, ok: live ? 0 : 1, ty: 'm', run: live ? 1 : 0, ra: live ? (x.blk.a || 0) : 0 });
    } else if (x.duty) {
      const off = x.st?.s === 'miss' || x.st?.s === 'leave', live = !!x.live;
      const ra = live ? (S.blocks.find(b => b.c === 'duty' && b.b == null)?.a || 0) : 0;
      rows.push({ k: `duty:${a}`, i: '🏥', n: 'Duty', a, m, ok: x.real && !live ? 1 : 0, ...(off ? { ms: 1 } : {}), ty: 'd', run: live ? 1 : 0, ra });
    } else if (x.pg) {
      const b = x.pg, got = Math.round(+b.got || 0);
      rows.push({ k: `pgb:${b.id || a}`, i: PGI[b.kind] || '📚', n: b.what ? `${b.t || 'Study'} · ${b.what}` : (b.t || 'PG27 study'), a, m, ok: got >= (+b.m || 0) * 0.8 ? 1 : 0, ty: 'pg', run: 0, ra: 0, pk: PGFK[b.kind] || 'other' });
    } else if (x.pgItem) {
      const it = x.pgItem;
      rows.push({ k: `pg:${it.k}`, i: PGI[it.kind || 'new'] || '📚', n: it.t || 'Study', a, m, ok: it.done ? 1 : 0, ty: 'pg', run: 0, ra: 0, pk: itemFocus(it) });
    } else if (x.cal) {
      rows.push({ k: `cal:${x.cal.id}`, i: '📅', n: x.cal.t || 'Event', a, m, ok: 0, ty: 'm', run: 0, ra: 0 });
    }
  }
  return rows.sort((p, q) => p.a - q.a);
}

// Every number about the rest of the day, from the rows alone. study + other + free = left, exactly;
// free is exactly the sum of the free stretches; lastEnd is the end of the last open block ahead.
export function daySum(d, rows, now = nowMin()) {
  const e = sleepOfDay(d), from = Math.min(Math.max(now, -1e4), e);
  const open = rows.filter(r => !r.ok && !r.ms);
  const clip = L => {
    const out = [];
    for (const [a, z] of L.map(([a, z]) => [Math.max(a, from), Math.min(z, e)]).filter(([a, z]) => z > a).sort((p, q) => p[0] - q[0])) {
      const l = out[out.length - 1];
      if (l && a <= l[1]) l[1] = Math.max(l[1], z); else out.push([a, z]);
    }
    return out;
  };
  const busy = clip(open.map(r => [r.a, r.a + r.m])), study = clip(open.filter(r => r.ty === 'pg').map(r => [r.a, r.a + r.m]));
  const span = L => L.reduce((s, [a, z]) => s + z - a, 0);
  const left = Math.max(0, e - from), busyM = span(busy), studyM = span(study);
  const windows = []; let cur = from;
  for (const [a, z] of [...busy, [e, e]]) { if (a > cur) windows.push([cur, a]); cur = Math.max(cur, z); }
  const ahead = open.filter(r => r.a + r.m > now);
  const lastEnd = ahead.length ? Math.max(...ahead.map(r => r.a + r.m)) : null;
  const U = d >= today() ? inboxOf(d) : [];
  return {
    end: e, left, study: studyM, other: busyM - studyM, free: left - busyM, windows, lastEnd,
    pastSleep: lastEnd != null ? Math.max(0, lastEnd - e) : 0,
    ...dayCount(d), unschedM: U.reduce((s, x) => s + (x.len || 0), 0), unschedN: U.length, untimed: U,
  };
}

export function dayBlocks(d = today(), now = nowMin()) {
  const rows = dayRows(d);
  return { rows, sum: daySum(d, rows, now), base: parseD(d).getTime() };
}
