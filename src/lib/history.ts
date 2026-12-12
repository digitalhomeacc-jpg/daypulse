import {
  CORE_HABITS,
  FLOOR_ITEMS,
  MICRO_AM_SKIN,
  MICRO_PM_SKIN,
  MICRO_ROOM_ZONES,
  MOOD_OPTIONS,
  PERSONALITY_ITEMS,
} from '../data/constants';
import type {
  DailyCheckin,
  DayPulsePersistedState,
  FoodLog,
  HistoryAction,
  HistoryEntry,
  HistoryKind,
  MomentLog,
  NightDebrief,
  PgSyncRecord,
  UrgeLog,
  WatchMetrics,
} from '../types';
import { formatDuration, formatShortDate, minsToHHMM, uid } from './dates';

export const MAX_HISTORY_ENTRIES = 2000;
export const MAX_REVERT_PAYLOADS = 150;

export interface SnapshotRecord {
  kind: HistoryKind;
  title: string;
  stealthTitle?: string;
  sub?: string;
  catId?: string;
  isPrivate?: boolean;
  privateFields?: string[];
  fields: Record<string, string | null>;
  raw: unknown;
  rank?: number;
}

function cloneRaw<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function moodLabel(mood: number | null): string | null {
  if (mood == null) return null;
  const found = MOOD_OPTIONS.find((m) => m.val === mood);
  return found ? `${mood} · ${found.label}` : String(mood);
}

/**
 * Builds a flat, human-readable snapshot of all trackable DayPulse state (modeled on PG27 history.js).
 */
export function snapshotState(state: DayPulsePersistedState): Record<string, SnapshotRecord> {
  const recs: Record<string, SnapshotRecord> = {};
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  // 1. Floor, Micro-steps, Headspace, Edge & Core habits by date
  const checkinDates = new Set([
    ...Object.keys(state.dailyCheckins || {}),
    ...Object.keys(state.morningLockDoneByDate || {}),
  ]);
  for (const d of checkinDates) {
    const c = state.dailyCheckins[d];
    const lockDone = Boolean(state.morningLockDoneByDate[d]);
    if (!c && !lockDone) continue;

    const floorDone = c ? FLOOR_ITEMS.filter((it) => c.floor?.[it.id]) : [];
    const microTotal = MICRO_ROOM_ZONES.length + MICRO_AM_SKIN.length + MICRO_PM_SKIN.length;
    const microDoneCount = c
      ? [...MICRO_ROOM_ZONES, ...MICRO_AM_SKIN, ...MICRO_PM_SKIN].filter((m) => c.micro?.[m.id]).length
      : 0;
    const persDoneCount = c ? PERSONALITY_ITEMS.filter((it) => c.presence?.[it.id]).length : 0;
    const coreDoneCount = c ? CORE_HABITS.filter((it) => c.core?.[it.id]).length : 0;

    const fields: Record<string, string | null> = {
      Floor: `${floorDone.length}/${FLOOR_ITEMS.length}`,
      Basics: floorDone.length ? floorDone.map((x) => x.tag).join(', ') : null,
      MicroSteps: microDoneCount > 0 ? `${microDoneCount}/${microTotal}` : null,
      Mood: c ? moodLabel(c.mood ?? null) : null,
      Note: c?.note?.trim() ? c.note.trim() : null,
      Edge: c?.edgeDone ? 'Completed' : null,
      EdgeReps: persDoneCount > 0 ? `${persDoneCount}/${PERSONALITY_ITEMS.length}` : null,
      Core: coreDoneCount > 0 ? `${coreDoneCount}/${CORE_HABITS.length}` : null,
      MorningLock: lockDone ? 'Done' : null,
    };

    const hasAnything = Object.values(fields).some((v) => v !== null && v !== '0/7');
    if (!hasAnything) continue;

    recs[`floor:${d}`] = {
      kind: 'floor',
      title: `Daily Check-In · ${formatShortDate(d)}`,
      sub: d,
      privateFields: ['Note'],
      fields,
      raw: cloneRaw({ checkin: c || null, lockDone }),
      rank: floorDone.length + microDoneCount + persDoneCount + coreDoneCount + (c?.edgeDone ? 1 : 0) + (lockDone ? 1 : 0),
    };
  }

  // 2. Moments (Time blocks & watchlist logs)
  for (const l of state.logs) {
    const cat = catMap.get(l.categoryId);
    const dur = Math.max(0, l.endMin - l.startMin);
    const isPrivate = Boolean(cat?.isPrivate);
    recs[`moment:${l.id}`] = {
      kind: 'moment',
      title: cat?.name || l.categoryId,
      stealthTitle: cat?.stealthName || cat?.name || l.categoryId,
      sub: `${formatShortDate(l.date)} · ${minsToHHMM(l.startMin)}–${minsToHHMM(l.endMin)}`,
      catId: l.categoryId,
      isPrivate,
      privateFields: isPrivate ? ['Note'] : undefined,
      fields: {
        Date: formatShortDate(l.date),
        Time: `${minsToHHMM(l.startMin)}–${minsToHHMM(l.endMin)}`,
        Duration: formatDuration(dur),
        Trigger: l.trigger || null,
        Count: l.count ? String(l.count) : null,
        Note: l.note || null,
        Source: l.source === 'pg27' ? 'PG2027' : null,
      },
      raw: cloneRaw(l),
    };
  }

  // 3. Control / Urges beat
  for (const u of state.urges) {
    const cat = catMap.get(u.categoryId);
    const isPrivate = Boolean(cat?.isPrivate);
    recs[`urge:${u.id}`] = {
      kind: 'control',
      title: `Beat Urge · ${cat?.name || u.categoryId}`,
      stealthTitle: `Beat Urge · ${cat?.stealthName || cat?.name || u.categoryId}`,
      sub: formatShortDate(u.date),
      catId: u.categoryId,
      isPrivate,
      fields: {
        Date: formatShortDate(u.date),
        Trigger: u.trigger || null,
        Result: u.resisted ? 'Wave Beat' : 'Logged',
      },
      raw: cloneRaw(u),
    };
  }

  // 4. Meals
  for (const f of state.foodLogs) {
    recs[`meal:${f.id}`] = {
      kind: 'meal',
      title: f.name,
      sub: `${formatShortDate(f.date)} · ${f.slot}`,
      fields: {
        Date: formatShortDate(f.date),
        Slot: f.slot,
        Protein: `${f.p}g`,
        Calories: `${f.kcal} kcal`,
        Carbs: f.c ? `${f.c}g` : null,
        Fat: f.f ? `${f.f}g` : null,
      },
      raw: cloneRaw(f),
    };
  }

  // 5. Water
  for (const [d, glasses] of Object.entries(state.waterByDate || {})) {
    if (!glasses) continue;
    recs[`water:${d}`] = {
      kind: 'health',
      title: `Hydration · ${formatShortDate(d)}`,
      fields: {
        Glasses: `${glasses} × 250ml`,
        Volume: `${(glasses * 0.25).toFixed(2)}L`,
      },
      raw: glasses,
    };
  }

  // 6. Apple Watch / Health
  for (const [d, w] of Object.entries(state.watchByDate || {})) {
    const fields: Record<string, string | null> = {
      Move: w.move !== '' && w.move != null ? `${w.move} kcal` : null,
      Exercise: w.exercise !== '' && w.exercise != null ? `${w.exercise} min` : null,
      Stand: w.stand !== '' && w.stand != null ? `${w.stand} hrs` : null,
      Steps: w.steps !== '' && w.steps != null ? Number(w.steps).toLocaleString() : null,
      Sleep: w.sleep !== '' && w.sleep != null ? `${w.sleep}h` : null,
      'Resting HR': w.rhr !== '' && w.rhr != null ? `${w.rhr} bpm` : null,
      HRV: w.hrv !== '' && w.hrv != null ? `${w.hrv} ms` : null,
      'VO2 Max': w.vo2 !== '' && w.vo2 != null ? `${w.vo2}` : null,
      SpO2: w.spo2 !== '' && w.spo2 != null ? `${w.spo2}%` : null,
      Workout: w.workoutDone ? 'Done' : null,
      Source: w.source || null,
    };
    if (!Object.values(fields).some((v) => v !== null)) continue;
    recs[`watch:${d}`] = {
      kind: 'health',
      title: `Watch Vitals · ${formatShortDate(d)}`,
      sub: w.source || undefined,
      fields,
      raw: cloneRaw(w),
    };
  }

  // 7. Body Weight
  for (const [d, kg] of Object.entries(state.weightByDate || {})) {
    if (!kg) continue;
    recs[`weight:${d}`] = {
      kind: 'health',
      title: `Body Weight · ${formatShortDate(d)}`,
      fields: {
        Weight: `${kg} kg`,
      },
      raw: kg,
    };
  }

  // 8. PG27 Sync
  for (const [d, pg] of Object.entries(state.pgSyncByDate || {})) {
    recs[`pg27:${d}`] = {
      kind: 'pg27',
      title: `PG27 Sync · ${formatShortDate(d)}`,
      fields: {
        Duty: `${pg.dutyHrs}h`,
        Study: `${pg.studyHrs}h`,
        Sleep: `${pg.sleepHrs}h`,
      },
      raw: cloneRaw(pg),
    };
  }

  // 9. Night Debriefs
  for (const [d, db] of Object.entries(state.debriefsByDate || {})) {
    if (!db.win && !db.lesson && !db.tomorrowLock) continue;
    recs[`debrief:${d}`] = {
      kind: 'debrief',
      title: `Night Debrief · ${formatShortDate(d)}`,
      privateFields: ['Drag'],
      fields: {
        Win: db.win || null,
        Drag: db.lesson || null,
        'Tomorrow Lock': db.tomorrowLock || null,
      },
      raw: cloneRaw(db),
    };
  }

  // 10. Settings & Caps
  const settingsFields: Record<string, string | null> = {
    'Protein Goal': `${state.proteinGoal}g`,
    'Calorie Goal': `${state.calorieGoal} kcal`,
    'Move Goal': `${state.moveGoal} kcal`,
    'Unit Cost': `₹${state.unitCostInr}`,
    'Target Weight': state.targetWeightKg ? `${state.targetWeightKg} kg` : null,
    'PIN Lock': state.pinEnabled ? 'Enabled' : 'Off',
    Standard: state.manifesto,
  };
  const capsRaw: Record<string, number | null> = {};
  for (const cat of state.categories.filter((c) => c.group === 'reduce')) {
    settingsFields[`Cap · ${cat.stealthName}`] =
      cat.dailyCap !== null ? `${cat.dailyCap}${cat.capUnit === 'mins' ? 'm' : ''}` : null;
    capsRaw[cat.id] = cat.dailyCap;
  }
  recs.settings = {
    kind: 'settings',
    title: 'Settings & Daily Caps',
    fields: settingsFields,
    raw: cloneRaw({
      proteinGoal: state.proteinGoal,
      calorieGoal: state.calorieGoal,
      moveGoal: state.moveGoal,
      unitCostInr: state.unitCostInr,
      targetWeightKg: state.targetWeightKg,
      pinEnabled: state.pinEnabled,
      manifesto: state.manifesto,
      caps: capsRaw,
    }),
  };

  return recs;
}

/**
 * Compares two snapshots and returns chronological HistoryEntry records (newest first).
 */
export function diffSnapshots(
  prev: Record<string, SnapshotRecord>,
  next: Record<string, SnapshotRecord>,
  at = new Date().toISOString()
): HistoryEntry[] {
  const events: HistoryEntry[] = [];
  const allKeys = new Set([...Object.keys(prev), ...Object.keys(next)]);

  for (const key of allKeys) {
    const a = prev[key];
    const b = next[key];
    if (JSON.stringify(a?.fields ?? null) === JSON.stringify(b?.fields ?? null)) continue;

    const r = b || a;
    let action: HistoryAction = !a ? 'create' : !b ? 'delete' : 'edit';
    if (r.kind === 'floor' && a && b) {
      if ((b.rank ?? 0) > (a.rank ?? 0)) action = 'done';
      else if ((b.rank ?? 0) < (a.rank ?? 0)) action = 'undone';
    } else if (r.kind === 'floor' && !a) {
      action = 'done';
    } else if (r.kind === 'floor' && !b) {
      action = 'undone';
    } else if (r.kind === 'control') {
      action = !a ? 'done' : !b ? 'undone' : 'edit';
    }

    events.push({
      id: uid(),
      at,
      key,
      kind: r.kind,
      action,
      title: r.title,
      stealthTitle: r.stealthTitle,
      sub: r.sub,
      catId: r.catId,
      isPrivate: r.isPrivate,
      before: a ? a.fields : null,
      after: b ? b.fields : null,
      privateFields: b?.privateFields || a?.privateFields,
      revertData: a ? cloneRaw(a.raw) : null,
      hasRevert: true,
    });
  }

  if (events.length === 0) return [];

  if (events.length > 20) {
    const countKind = (k: HistoryKind) => events.filter((e) => e.kind === k).length;
    const summaryBits = (
      [
        ['moment', 'moments'],
        ['floor', 'check-ins'],
        ['meal', 'meals'],
        ['health', 'health days'],
        ['pg27', 'PG27 syncs'],
      ] as Array<[HistoryKind, string]>
    )
      .map(([k, lbl]) => {
        const n = countKind(k);
        return n > 0 ? `${n} ${lbl}` : '';
      })
      .filter(Boolean);

    return [
      {
        id: uid(),
        at,
        key: 'bulk',
        kind: 'other',
        action: 'bulk',
        title: 'Many changes at once',
        sub: summaryBits.join(' · ') || `${events.length} items updated`,
        before: null,
        after: null,
        n: events.length,
        hasRevert: false,
      },
    ];
  }

  return events.reverse();
}

export function appendHistoryEntries(
  existing: HistoryEntry[],
  incoming: HistoryEntry[]
): HistoryEntry[] {
  if (incoming.length === 0) return existing;
  const combined = [...incoming, ...existing];
  if (combined.length > MAX_HISTORY_ENTRIES) combined.length = MAX_HISTORY_ENTRIES;
  return combined.map((entry, idx) => {
    if (idx < MAX_REVERT_PAYLOADS) return entry;
    if (entry.revertData === undefined && !entry.hasRevert) return entry;
    const { revertData: _drop, ...rest } = entry;
    return { ...rest, hasRevert: false };
  });
}

/**
 * Applies a single-entry Restore/Revert cleanly against current persisted state.
 */
export function applySingleEntryRevert(
  state: DayPulsePersistedState,
  entry: HistoryEntry
): Partial<DayPulsePersistedState> | null {
  if (!entry.hasRevert || entry.action === 'bulk') return null;

  const sep = entry.key.indexOf(':');
  const prefix = sep >= 0 ? entry.key.slice(0, sep) : entry.key;
  const targetId = sep >= 0 ? entry.key.slice(sep + 1) : '';
  const raw = entry.revertData ?? null;

  if (prefix === 'moment') {
    const filtered = state.logs.filter((l) => l.id !== targetId);
    if (raw === null) return { logs: filtered };
    return { logs: [...filtered, cloneRaw(raw as MomentLog)] };
  }

  if (prefix === 'meal') {
    const filtered = state.foodLogs.filter((f) => f.id !== targetId);
    if (raw === null) return { foodLogs: filtered };
    return { foodLogs: [...filtered, cloneRaw(raw as FoodLog)] };
  }

  if (prefix === 'urge') {
    const filtered = state.urges.filter((u) => u.id !== targetId);
    if (raw === null) return { urges: filtered };
    return { urges: [...filtered, cloneRaw(raw as UrgeLog)] };
  }

  if (prefix === 'floor') {
    const nextCheckins = { ...state.dailyCheckins };
    const nextLock = { ...state.morningLockDoneByDate };
    if (raw === null) {
      delete nextCheckins[targetId];
      delete nextLock[targetId];
    } else {
      const data = raw as { checkin: DailyCheckin | null; lockDone: boolean };
      if (data.checkin) nextCheckins[targetId] = cloneRaw(data.checkin);
      else delete nextCheckins[targetId];
      if (data.lockDone) nextLock[targetId] = true;
      else delete nextLock[targetId];
    }
    return { dailyCheckins: nextCheckins, morningLockDoneByDate: nextLock };
  }

  if (prefix === 'water') {
    const next = { ...state.waterByDate };
    if (raw === null) delete next[targetId];
    else next[targetId] = Number(raw) || 0;
    return { waterByDate: next };
  }

  if (prefix === 'watch') {
    const next = { ...state.watchByDate };
    if (raw === null) delete next[targetId];
    else next[targetId] = cloneRaw(raw as WatchMetrics);
    return { watchByDate: next };
  }

  if (prefix === 'weight') {
    const next = { ...state.weightByDate };
    if (raw === null) delete next[targetId];
    else next[targetId] = Number(raw);
    return { weightByDate: next };
  }

  if (prefix === 'pg27') {
    const next = { ...state.pgSyncByDate };
    if (raw === null) delete next[targetId];
    else next[targetId] = cloneRaw(raw as PgSyncRecord);
    return { pgSyncByDate: next };
  }

  if (prefix === 'debrief') {
    const next = { ...state.debriefsByDate };
    if (raw === null) delete next[targetId];
    else next[targetId] = cloneRaw(raw as NightDebrief);
    return { debriefsByDate: next };
  }

  if (prefix === 'settings' && raw && typeof raw === 'object') {
    const data = raw as {
      proteinGoal: number;
      calorieGoal: number;
      moveGoal: number;
      unitCostInr: number;
      targetWeightKg: string;
      pinEnabled: boolean;
      manifesto: string;
      caps?: Record<string, number | null>;
    };
    const nextCats = data.caps
      ? state.categories.map((c) =>
          Object.prototype.hasOwnProperty.call(data.caps, c.id)
            ? { ...c, dailyCap: data.caps?.[c.id] ?? c.dailyCap }
            : c
        )
      : state.categories;
    return {
      proteinGoal: data.proteinGoal,
      calorieGoal: data.calorieGoal,
      moveGoal: data.moveGoal,
      unitCostInr: data.unitCostInr,
      targetWeightKg: data.targetWeightKg,
      pinEnabled: data.pinEnabled,
      manifesto: data.manifesto,
      categories: nextCats,
    };
  }

  return null;
}

export function formatHistoryStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatHistoryDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function localDayFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
