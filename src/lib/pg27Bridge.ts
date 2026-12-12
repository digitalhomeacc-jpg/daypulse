import { PG27_BRIDGE_KEY, PG27_STORAGE_KEY } from '../data/constants';
import type { MomentLog, WatchMetrics } from '../types';
import { offsetDateISO, todayISO, uid } from './dates';

export interface Pg27DayEntry {
  date: string;
  dutyHrs: number;
  studyHrs: number;
  sleepHrs: number;
  hrv?: number;
  rhr?: number;
  steps?: number;
}

interface PgShift {
  from?: string;
  to?: string;
}

function hhmmToMin(s: string): number {
  const [h, m] = String(s || '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function shiftMins(shift: PgShift): number {
  if (!shift.from || !shift.to) return 0;
  let diff = hhmmToMin(shift.to) - hhmmToMin(shift.from);
  if (diff <= 0) diff += 1440;
  return diff;
}

function shiftsOf(x: unknown): PgShift[] {
  if (Array.isArray(x)) return x as PgShift[];
  if (x && typeof x === 'object') return [x as PgShift];
  return [];
}

function computePgDutyMinsOn(dutyMap: Record<string, unknown>, dateISO: string): number {
  const raw: Array<[number, number]> = [];
  let untimed = 0;
  const x = dutyMap?.[dateISO];
  const y = dutyMap?.[offsetDateISO(dateISO, -1)];

  if (typeof x === 'number' && Number.isFinite(x)) {
    untimed = x * 60;
  }
  for (const z of shiftsOf(x)) {
    if (!z.from || !z.to) continue;
    const a = hhmmToMin(z.from);
    raw.push([a, Math.min(1440, a + shiftMins(z))]);
  }
  for (const z of shiftsOf(y)) {
    if (!z.from || !z.to) continue;
    const end = hhmmToMin(z.from) + shiftMins(z) - 1440;
    if (end > 0) raw.push([0, end]);
  }
  raw.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const seg of raw) {
    const last = merged[merged.length - 1];
    if (last && seg[0] <= last[1]) last[1] = Math.max(last[1], seg[1]);
    else merged.push([seg[0], seg[1]]);
  }
  return untimed + merged.reduce((sum, [a, b]) => sum + Math.max(0, b - a), 0);
}

/**
 * Parses the live `neetpg-2027` (`pg27.v1`) state object into DayPulse daily rows (last 14 days).
 */
export function parsePg27StateObject(raw: unknown): Pg27DayEntry[] {
  if (!raw || typeof raw !== 'object') return [];
  const doc = raw as Record<string, unknown>;
  const dutyMap = (doc.duty && typeof doc.duty === 'object' ? doc.duty : {}) as Record<string, unknown>;
  const healthMap = (doc.health && typeof doc.health === 'object' ? doc.health : {}) as Record<
    string,
    { sleep?: number; hrv?: number; rhr?: number; steps?: number }
  >;
  const sessions = Array.isArray(doc.sessions)
    ? (doc.sessions as Array<{ d?: string; m?: number }>)
    : [];
  const progress = (doc.progress && typeof doc.progress === 'object' ? doc.progress : {}) as Record<
    string,
    Record<string, { d?: string; m?: number }>
  >;

  const studyMinsByDay: Record<string, number> = {};
  for (const s of sessions) {
    if (s?.d && typeof s.m === 'number') {
      studyMinsByDay[s.d] = (studyMinsByDay[s.d] || 0) + Math.max(0, s.m);
    }
  }
  for (const passes of Object.values(progress)) {
    if (!passes || typeof passes !== 'object') continue;
    for (const entry of Object.values(passes)) {
      if (entry?.d && typeof entry.m === 'number' && entry.m > 0) {
        studyMinsByDay[entry.d] = (studyMinsByDay[entry.d] || 0) + entry.m;
      }
    }
  }

  const today = todayISO();
  const cutoff = offsetDateISO(today, -13);
  const candidateDates = new Set<string>([
    ...Object.keys(dutyMap),
    ...Object.keys(healthMap),
    ...Object.keys(studyMinsByDay),
  ]);

  const rows: Pg27DayEntry[] = [];
  for (const d of candidateDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < cutoff || d > today) continue;
    const dutyMins = computePgDutyMinsOn(dutyMap, d);
    const studyMins = studyMinsByDay[d] || 0;
    const hl = healthMap[d] || {};
    const sleepHrs = typeof hl.sleep === 'number' && hl.sleep > 0 ? Number(hl.sleep.toFixed(1)) : 0;
    const dutyHrs = Number((dutyMins / 60).toFixed(1));
    const studyHrs = Number((studyMins / 60).toFixed(1));

    if (dutyHrs > 0 || studyHrs > 0 || sleepHrs > 0 || hl.hrv || hl.rhr || hl.steps) {
      rows.push({
        date: d,
        dutyHrs,
        studyHrs,
        sleepHrs,
        hrv: typeof hl.hrv === 'number' ? Math.round(hl.hrv) : undefined,
        rhr: typeof hl.rhr === 'number' ? Math.round(hl.rhr) : undefined,
        steps: typeof hl.steps === 'number' ? Math.round(hl.steps) : undefined,
      });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

function normalizeGenericRow(obj: Record<string, unknown>): Pg27DayEntry | null {
  const rawDate = typeof obj.date === 'string' ? obj.date : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
  const duty = Number(obj.dutyHours ?? obj.duty_hours ?? obj.dutyHrs ?? obj.duty ?? (obj.dutyMins ? Number(obj.dutyMins) / 60 : 0)) || 0;
  const study = Number(obj.studyHours ?? obj.study_hours ?? obj.studyHrs ?? obj.study ?? (obj.studyMins ? Number(obj.studyMins) / 60 : 0)) || 0;
  const sleep = Number(obj.sleepHours ?? obj.sleep_hours ?? obj.sleepHrs ?? obj.sleep ?? (obj.sleepMins ? Number(obj.sleepMins) / 60 : 0)) || 0;
  if (duty <= 0 && study <= 0 && sleep <= 0) return null;
  return {
    date,
    dutyHrs: Number(Math.max(0, Math.min(24, duty)).toFixed(1)),
    studyHrs: Number(Math.max(0, Math.min(24, study)).toFixed(1)),
    sleepHrs: Number(Math.max(0, Math.min(20, sleep)).toFixed(1)),
  };
}

/**
 * Safely scans shared GitHub Pages localStorage (`pg27.v1` and `daypulse_pg_bridge`) without mutating PG27 keys.
 */
export function scanSameOriginPg27(): Pg27DayEntry[] {
  const merged = new Map<string, Pg27DayEntry>();
  try {
    const rawPg = localStorage.getItem(PG27_STORAGE_KEY);
    if (rawPg) {
      const parsed = JSON.parse(rawPg);
      for (const row of parsePg27StateObject(parsed)) {
        merged.set(row.date, row);
      }
    }
  } catch {
    // ignore malformed storage
  }

  try {
    const rawBridge = localStorage.getItem(PG27_BRIDGE_KEY);
    if (rawBridge) {
      const parsed = JSON.parse(rawBridge);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        if (item && typeof item === 'object') {
          const row = normalizeGenericRow(item as Record<string, unknown>);
          if (row) merged.set(row.date, { ...(merged.get(row.date) || {}), ...row });
        }
      }
    }
  } catch {
    // ignore malformed bridge
  }

  return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function parsePg27TextPayload(rawText: string): Pg27DayEntry[] {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (obj.duty || obj.progress || obj.sessions || obj.health) {
          const pgRows = parsePg27StateObject(obj);
          if (pgRows.length > 0) return pgRows;
        }
      }
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const out: Pg27DayEntry[] = [];
      for (const item of list) {
        if (item && typeof item === 'object') {
          const row = normalizeGenericRow(item as Record<string, unknown>);
          if (row) out.push(row);
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  if (trimmed.includes(',') && trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.replace(/"/g, '').trim().toLowerCase());
    const out: Pg27DayEntry[] = [];
    for (let r = 1; r < lines.length; r++) {
      const vals = lines[r].split(',').map((v) => v.replace(/"/g, '').trim());
      let date = todayISO();
      let duty = 0;
      let study = 0;
      let sleep = 0;
      headers.forEach((h, idx) => {
        const v = vals[idx] || '';
        if (h.includes('date') && /^\d{4}-\d{2}-\d{2}$/.test(v)) date = v;
        else if (h.includes('duty')) duty = Number(v) || 0;
        else if (h.includes('study')) study = Number(v) || 0;
        else if (h.includes('sleep')) sleep = Number(v) || 0;
      });
      if (duty > 0 || study > 0 || sleep > 0) {
        out.push({
          date,
          dutyHrs: Number(duty.toFixed(1)),
          studyHrs: Number(study.toFixed(1)),
          sleepHrs: Number(sleep.toFixed(1)),
        });
      }
    }
    return out;
  }

  return [];
}

/**
 * Parses URL deep-link handoff: ?pg_date=YYYY-MM-DD&duty=6&study=3.5&sleep=7
 */
export function parsePg27UrlParams(search: string): Pg27DayEntry | null {
  const q = new URLSearchParams(search);
  if (!q.has('pg_date') && !q.has('duty') && !q.has('study') && !q.has('dutyHours') && !q.has('studyHours')) {
    return null;
  }
  const rawDate = q.get('pg_date') || q.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
  const dutyHrs = Number(q.get('duty') ?? q.get('dutyHours') ?? 0) || 0;
  const studyHrs = Number(q.get('study') ?? q.get('studyHours') ?? 0) || 0;
  const sleepHrs = Number(q.get('sleep') ?? q.get('sleepHours') ?? 0) || 0;
  if (dutyHrs <= 0 && studyHrs <= 0 && sleepHrs <= 0) return null;
  return {
    date,
    dutyHrs: Number(Math.max(0, Math.min(24, dutyHrs)).toFixed(1)),
    studyHrs: Number(Math.max(0, Math.min(24, studyHrs)).toFixed(1)),
    sleepHrs: Number(Math.max(0, Math.min(20, sleepHrs)).toFixed(1)),
  };
}

export function buildPg27BlocksForDate(entry: Pg27DayEntry): {
  logs: MomentLog[];
  watchPatch: Partial<WatchMetrics>;
  markAnkiDone: boolean;
} {
  const d = entry.date;
  const dutyMins = Math.round(Math.max(0, entry.dutyHrs) * 60);
  const studyMins = Math.round(Math.max(0, entry.studyHrs) * 60);
  const sleepMins = Math.round(Math.max(0, entry.sleepHrs) * 60);
  const logs: MomentLog[] = [];
  const now = Date.now();

  if (sleepMins > 0) {
    logs.push({
      id: uid(),
      categoryId: 'sleep',
      date: d,
      startMin: 30,
      endMin: Math.min(1439, 30 + sleepMins),
      count: null,
      trigger: '',
      note: 'Synced from PG2027',
      source: 'pg27',
      createdAt: now,
    });
  }
  if (dutyMins > 0) {
    logs.push({
      id: uid(),
      categoryId: 'duty',
      date: d,
      startMin: 510,
      endMin: Math.min(1439, 510 + dutyMins),
      count: null,
      trigger: 'Focused',
      note: 'Synced from PG2027',
      source: 'pg27',
      createdAt: now,
    });
  }
  if (studyMins > 0) {
    const stStart = dutyMins > 0 ? Math.min(1200, 510 + dutyMins + 45) : 900;
    logs.push({
      id: uid(),
      categoryId: 'study',
      date: d,
      startMin: stStart,
      endMin: Math.min(1439, stStart + studyMins),
      count: null,
      trigger: 'Focused',
      note: 'Synced from PG2027',
      source: 'pg27',
      createdAt: now,
    });
  }

  const watchPatch: Partial<WatchMetrics> = {};
  if (sleepMins > 0) watchPatch.sleep = Number((sleepMins / 60).toFixed(1));
  if (entry.hrv) watchPatch.hrv = entry.hrv;
  if (entry.rhr) watchPatch.rhr = entry.rhr;
  if (entry.steps) watchPatch.steps = entry.steps;

  return { logs, watchPatch, markAnkiDone: studyMins > 0 };
}

export function buildPg27DeepLinkSnippet(daypulseBaseUrl: string): string {
  const cleanUrl = daypulseBaseUrl.split('?')[0].split('#')[0];
  return `// Deep-link button or call inside neetpg-2027:\nconst d = today();\nconst url = \`${cleanUrl}?pg_date=\${d}&duty=\${(dutyOn(d).mins/60).toFixed(1)}&study=\${(studyHrs).toFixed(1)}&sleep=\${S.health[d]?.sleep || 0}\`;\nwindow.open(url, '_blank');`;
}
