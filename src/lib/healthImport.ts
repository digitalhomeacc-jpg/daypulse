import type { WatchMetrics } from '../types';
import { todayISO } from './dates';

export interface ParsedHealthResult {
  date: string;
  updates: Partial<WatchMetrics>;
  sourceLabel: string;
  count: number;
}

function parseLooseNumber(val: unknown): number | undefined {
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  if (typeof val !== 'string') return undefined;
  const cleaned = val.replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const direct = Number(cleaned);
  if (Number.isFinite(direct)) return direct;
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return undefined;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : undefined;
}

function parseDurationHours(val: unknown): number | undefined {
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    const hm = s.match(/(\d+(?:\.\d+)?)\s*h(?:r|rs|our|ours)?\s*(?:(\d+(?:\.\d+)?)\s*m)?/);
    if (hm) {
      return Number(hm[1]) + (hm[2] ? Number(hm[2]) / 60 : 0);
    }
    const colon = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (colon) {
      return Number(colon[1]) + Number(colon[2]) / 60;
    }
    if (/\b(min|mins|minute|minutes)\b/.test(s)) {
      const n = parseLooseNumber(s);
      return n !== undefined ? n / 60 : undefined;
    }
  }
  return parseLooseNumber(val);
}

function mapNumericKeys(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && val !== '') {
      const n = parseLooseNumber(val);
      if (n !== undefined) return n;
    }
  }
  return undefined;
}

function mapSleepKeys(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && val !== '') {
      const n = parseDurationHours(val);
      if (n !== undefined) return n;
    }
  }
  return undefined;
}

function normalizeSleepHours(val: number): number {
  const hrs = val > 24 ? val / 60 : val;
  return Number(Math.max(0, Math.min(20, hrs)).toFixed(1));
}

function applyFlatObject(obj: Record<string, unknown>): Partial<WatchMetrics> {
  const updates: Partial<WatchMetrics> = {};
  const mv = mapNumericKeys(obj, ['move', 'activeEnergy', 'active_energy', 'activeCalories', 'caloriesBurned']);
  const ex = mapNumericKeys(obj, ['exercise', 'exerciseMinutes', 'exercise_time', 'activeMinutes']);
  const st = mapNumericKeys(obj, ['stand', 'standHours', 'stand_hours']);
  const sp = mapNumericKeys(obj, ['steps', 'stepCount', 'step_count']);
  const sl = mapSleepKeys(obj, ['sleep', 'sleepHours', 'sleep_hours', 'sleepDuration']);
  const rh = mapNumericKeys(obj, ['rhr', 'restingHeartRate', 'resting_hr', 'restingHR']);
  const hv = mapNumericKeys(obj, ['hrv', 'heartRateVariability', 'hrvMs']);
  const v2 = mapNumericKeys(obj, ['vo2', 'vo2Max', 'vo2_max']);
  const o2 = mapNumericKeys(obj, ['spo2', 'bloodOxygen', 'oxygenSaturation']);

  if (mv !== undefined) updates.move = Math.round(mv);
  if (ex !== undefined) updates.exercise = Math.round(ex);
  if (st !== undefined) updates.stand = Math.round(st);
  if (sp !== undefined) updates.steps = Math.round(sp);
  if (sl !== undefined && sl > 0) updates.sleep = normalizeSleepHours(sl);
  if (rh !== undefined && rh >= 25 && rh <= 200) updates.rhr = Math.round(rh);
  if (hv !== undefined && hv > 0 && hv <= 300) updates.hrv = Math.round(hv);
  if (v2 !== undefined && v2 > 10 && v2 <= 100) updates.vo2 = Number(v2.toFixed(1));
  if (o2 !== undefined && o2 > 0) updates.spo2 = Math.round(o2 <= 1 ? o2 * 100 : o2);
  if (obj.workoutDone !== undefined || obj.workout !== undefined) {
    const raw = obj.workoutDone ?? obj.workout;
    updates.workoutDone = raw === true || raw === 'true' || raw === '1' || raw === 1;
  }
  return updates;
}

/**
 * Parses Apple Health Auto Export JSON, Apple Health export.xml (grouped by date),
 * Google Health Connect JSON, or CSV into DayPulse WatchMetrics.
 */
export function parseHealthPayload(rawText: string, sourceLabel = 'Imported'): ParsedHealthResult | null {
  const today = todayISO();
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  let updates: Partial<WatchMetrics> = {};
  let targetDate = today;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const obj = (Array.isArray(parsed) ? parsed[parsed.length - 1] || {} : parsed) as Record<string, unknown>;
      if (typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)) {
        targetDate = obj.date;
      }

      const dataBlock = obj.data as { metrics?: Array<{ name?: string; data?: Array<Record<string, unknown>> }> } | undefined;
      if (dataBlock && Array.isArray(dataBlock.metrics)) {
        for (const m of dataBlock.metrics) {
          const name = String(m.name || '').toLowerCase();
          const pts = Array.isArray(m.data) ? m.data : [];
          const last = pts[pts.length - 1];
          const val = last ? Number(last.qty ?? last.Avg ?? last.value ?? 0) : 0;
          if (!val) continue;
          if (typeof last.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(last.date)) {
            targetDate = last.date.slice(0, 10);
          }
          if (name.includes('active_energy')) updates.move = Math.round(val);
          else if (name.includes('exercise_time')) updates.exercise = Math.round(val);
          else if (name.includes('stand_hour')) updates.stand = Math.round(val);
          else if (name.includes('step_count')) updates.steps = Math.round(val);
          else if (name.includes('sleep')) updates.sleep = normalizeSleepHours(val);
          else if (name.includes('resting_heart')) updates.rhr = Math.round(val);
          else if (name.includes('heart_rate_variability')) updates.hrv = Math.round(val);
          else if (name.includes('vo2')) updates.vo2 = Number(val.toFixed(1));
          else if (name.includes('oxygen')) updates.spo2 = Math.round(val <= 1 ? val * 100 : val);
        }
      } else {
        updates = applyFlatObject(obj);
      }
    } catch {
      return null;
    }
  } else if (trimmed.includes('<Record') || trimmed.includes('HKQuantityTypeIdentifier')) {
    // Group XML records by date (YYYY-MM-DD) so multi-year exports only take the latest recorded day
    const byDate: Record<string, { move: number; exercise: number; steps: number; rhr?: number; hrv?: number; vo2?: number; spo2?: number }> = {};
    const re = /<Record[^>]*type="([^"]+)"[^>]*?(?:startDate="(\d{4}-\d{2}-\d{2})[^"]*"[^>]*?)?value="([^"]+)"[^>]*>/gi;
    const reAlt = /<Record[^>]*value="([^"]+)"[^>]*type="([^"]+)"[^>]*>/gi;
    let m: RegExpExecArray | null;
    let matched = 0;

    while ((m = re.exec(trimmed)) !== null) {
      matched++;
      const type = m[1];
      const recDate = m[2] || today;
      const val = Number(m[3]);
      if (!Number.isFinite(val)) continue;
      if (!byDate[recDate]) byDate[recDate] = { move: 0, exercise: 0, steps: 0 };
      const bucket = byDate[recDate];
      if (type.includes('ActiveEnergyBurned')) bucket.move += val;
      else if (type.includes('AppleExerciseTime')) bucket.exercise += val;
      else if (type.includes('StepCount')) bucket.steps += val;
      else if (type.includes('RestingHeartRate')) bucket.rhr = Math.round(val);
      else if (type.includes('HeartRateVariabilitySDNN')) bucket.hrv = Math.round(val);
      else if (type.includes('VO2Max')) bucket.vo2 = Number(val.toFixed(1));
      else if (type.includes('OxygenSaturation')) bucket.spo2 = Math.round(val <= 1 ? val * 100 : val);
    }

    if (matched === 0) {
      while ((m = reAlt.exec(trimmed)) !== null) {
        const val = Number(m[1]);
        const type = m[2];
        if (!Number.isFinite(val)) continue;
        if (!byDate[today]) byDate[today] = { move: 0, exercise: 0, steps: 0 };
        const bucket = byDate[today];
        if (type.includes('ActiveEnergyBurned')) bucket.move += val;
        else if (type.includes('AppleExerciseTime')) bucket.exercise += val;
        else if (type.includes('StepCount')) bucket.steps += val;
        else if (type.includes('RestingHeartRate')) bucket.rhr = Math.round(val);
        else if (type.includes('HeartRateVariabilitySDNN')) bucket.hrv = Math.round(val);
        else if (type.includes('VO2Max')) bucket.vo2 = Number(val.toFixed(1));
        else if (type.includes('OxygenSaturation')) bucket.spo2 = Math.round(val <= 1 ? val * 100 : val);
      }
    }

    const latestDay = Object.keys(byDate).sort().pop();
    if (latestDay) {
      targetDate = latestDay;
      const b = byDate[latestDay];
      if (b.move > 0) updates.move = Math.round(b.move);
      if (b.exercise > 0) updates.exercise = Math.round(b.exercise);
      if (b.steps > 0) updates.steps = Math.round(b.steps);
      if (b.rhr !== undefined) updates.rhr = b.rhr;
      if (b.hrv !== undefined) updates.hrv = b.hrv;
      if (b.vo2 !== undefined) updates.vo2 = b.vo2;
      if (b.spo2 !== undefined) updates.spo2 = b.spo2;
    }
  } else if (trimmed.includes(',') && trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    if (lines.length >= 2) {
      const headers = lines[0].split(',').map((h) => h.replace(/"/g, '').trim().toLowerCase());
      const vals = lines[lines.length - 1].split(',').map((v) => v.replace(/"/g, '').trim());
      headers.forEach((h, idx) => {
        const raw = vals[idx] ?? '';
        if (!raw) return;
        if (h.includes('date') && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
          targetDate = raw.slice(0, 10);
          return;
        }
        const n = Number(raw);
        if (!Number.isFinite(n)) return;
        if (h.includes('move') || h.includes('active_energy') || h.includes('active_cal')) updates.move = Math.round(n);
        else if (h.includes('exercise')) updates.exercise = Math.round(n);
        else if (h.includes('stand')) updates.stand = Math.round(n);
        else if (h.includes('step')) updates.steps = Math.round(n);
        else if (h.includes('sleep')) updates.sleep = normalizeSleepHours(n);
        else if (h.includes('rhr') || h.includes('resting')) updates.rhr = Math.round(n);
        else if (h.includes('hrv')) updates.hrv = Math.round(n);
        else if (h.includes('vo2')) updates.vo2 = Number(n.toFixed(1));
        else if (h.includes('spo2') || h.includes('oxygen')) updates.spo2 = Math.round(n <= 1 ? n * 100 : n);
      });
    }
  }

  const count = Object.keys(updates).length;
  if (count === 0) return null;
  return { date: targetDate, updates, sourceLabel, count };
}

function decodeBase64Safe(raw: string): string | null {
  try {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    return atob(normalized);
  } catch {
    return null;
  }
}

/**
 * Supports:
 * 1) ?health_sync=<json-or-base64>
 * 2) ?health_sync=1&date=YYYY-MM-DD&move=680&exercise=52&stand=12&steps=10400&sleep=7.4&rhr=57&hrv=64&vo2=47&spo2=99&workout=1
 * 3) ?health=1&...
 */
export function parseHealthUrlParams(search: string): ParsedHealthResult | null {
  const q = new URLSearchParams(search);
  const hs = q.get('health_sync');
  const legacyH = q.get('health');
  if (hs === null && legacyH === null) return null;

  if (hs && hs !== '1' && hs !== 'true') {
    const trimmed = hs.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const res = parseHealthPayload(trimmed, 'iPhone Shortcut URL');
      if (res) return res;
    }
    const decoded = decodeBase64Safe(trimmed);
    if (decoded && (decoded.trim().startsWith('{') || decoded.trim().startsWith('['))) {
      const res = parseHealthPayload(decoded, 'iPhone Shortcut URL');
      if (res) return res;
    }
  }

  const flatObj: Record<string, unknown> = {};
  const keys = ['move', 'exercise', 'stand', 'steps', 'sleep', 'rhr', 'hrv', 'vo2', 'spo2', 'workoutDone', 'workout'];
  for (const k of keys) {
    const v = q.get(k);
    if (v !== null && v !== '') flatObj[k] = v;
  }
  const updates = applyFlatObject(flatObj);
  const count = Object.keys(updates).length;
  if (count === 0) return null;
  const rawDate = q.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
  return { date, updates, sourceLabel: 'iPhone Shortcut URL', count };
}

export function buildShortcutUrlTemplate(baseUrl: string): string {
  const cleanBase = baseUrl.split('?')[0].split('#')[0];
  return `${cleanBase}?health_sync=1&date=YYYY-MM-DD&move=680&exercise=45&stand=12&steps=9800&sleep=7.3&rhr=57&hrv=62&spo2=99`;
}
