import {
  CORE_HABITS,
  DAILY_EDGE_REPS,
  EVOLUTION_TIERS,
  FLOOR_ITEMS,
  PERSONALITY_ITEMS,
} from '../data/constants';
import type {
  Category,
  DailyCheckin,
  DayPulsePersistedState,
  MomentLog,
  WatchMetrics,
} from '../types';
import { nowMins, offsetDateISO, todayISO } from './dates';

export function getCheckin(state: Pick<DayPulsePersistedState, 'dailyCheckins'>, iso: string): DailyCheckin {
  const existing = state.dailyCheckins[iso];
  if (existing) {
    return {
      floor: existing.floor || {},
      micro: existing.micro || {},
      presence: existing.presence || {},
      core: existing.core || {},
      mood: existing.mood ?? null,
      note: existing.note || '',
      edgeIdx: typeof existing.edgeIdx === 'number' ? existing.edgeIdx : 0,
      edgeDone: Boolean(existing.edgeDone),
    };
  }
  const dayNum = Number(iso.replace(/-/g, '')) || 0;
  return {
    floor: {},
    micro: {},
    presence: {},
    core: {},
    mood: null,
    note: '',
    edgeIdx: dayNum % DAILY_EDGE_REPS.length,
    edgeDone: false,
  };
}

export function getWatch(state: Pick<DayPulsePersistedState, 'watchByDate'>, iso: string): WatchMetrics {
  return (
    state.watchByDate[iso] || {
      move: '',
      exercise: '',
      stand: '',
      steps: '',
      sleep: '',
      rhr: '',
      hrv: '',
      vo2: '',
      spo2: '',
      workoutDone: false,
      source: '',
    }
  );
}

export function getCategory(categories: Category[], id: string): Category {
  return categories.find((c) => c.id === id) || categories[0];
}

export function catDisplayName(cat: Category | undefined, stealthMode: boolean): string {
  if (!cat) return 'Activity';
  return stealthMode ? cat.stealthName || cat.name : cat.name;
}

export function logsForDate(logs: MomentLog[], iso: string): MomentLog[] {
  return logs.filter((l) => l.date === iso).sort((a, b) => a.startMin - b.startMin);
}

export function computeDayStats(logs: MomentLog[], categories: Category[], iso: string) {
  const list = logsForDate(logs, iso);
  let totalMins = 0;
  let prodMins = 0;
  let socialMins = 0;
  let reduceLogs = 0;
  let reduceMins = 0;

  for (const l of list) {
    const dur = Math.max(0, l.endMin - l.startMin);
    const cat = getCategory(categories, l.categoryId);
    totalMins += dur;
    if (!cat) continue;
    if (cat.group === 'productive') prodMins += dur;
    else if (cat.group === 'social') socialMins += dur;
    else if (cat.group === 'reduce') {
      reduceLogs += l.count || 1;
      reduceMins += dur;
    }
  }
  return { totalMins, prodMins, socialMins, reduceLogs, reduceMins, count: list.length };
}

export function computeHabitTodayUsage(
  logs: MomentLog[],
  categories: Category[],
  catId: string,
  iso: string
): number {
  const cat = getCategory(categories, catId);
  const list = logsForDate(logs, iso).filter((l) => l.categoryId === catId);
  if (cat && cat.capUnit === 'mins') {
    return list.reduce((sum, l) => sum + Math.max(0, l.endMin - l.startMin), 0);
  }
  return list.reduce((sum, l) => sum + (l.count || 1), 0);
}

export function computeCleanStreakText(logs: MomentLog[], catId: string): string {
  const matching = logs
    .filter((l) => l.categoryId === catId)
    .map((l) => {
      const [y, m, d] = l.date.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1, Math.floor(l.endMin / 60), l.endMin % 60).getTime();
    })
    .sort((a, b) => b - a);
  if (matching.length === 0) return 'Clean slate';
  const diffMs = Math.max(0, Date.now() - matching[0]);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays >= 1) return `${diffDays}d ${diffHrs % 24}h clean`;
  if (diffHrs >= 1) return `${diffHrs}h clean`;
  return `${Math.floor(diffMs / 60000)}m since last`;
}

export interface TimelineGap {
  startMin: number;
  endMin: number;
  dur: number;
}

export function computeGaps(logs: MomentLog[], iso: string): TimelineGap[] {
  const list = logsForDate(logs, iso);
  if (list.length === 0) return [];
  const gaps: TimelineGap[] = [];
  const intervals = list.map((l) => [l.startMin, l.endMin] as [number, number]).sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [[intervals[0][0], intervals[0][1]]];

  for (let i = 1; i < intervals.length; i++) {
    const prev = merged[merged.length - 1];
    if (intervals[i][0] <= prev[1]) prev[1] = Math.max(prev[1], intervals[i][1]);
    else merged.push([intervals[i][0], intervals[i][1]]);
  }
  for (let i = 0; i < merged.length - 1; i++) {
    const dur = merged[i + 1][0] - merged[i][1];
    if (dur >= 15) gaps.push({ startMin: merged[i][1], endMin: merged[i + 1][0], dur });
  }
  if (iso === todayISO()) {
    const lastEnd = merged[merged.length - 1][1];
    const cur = nowMins();
    if (cur - lastEnd >= 20) gaps.push({ startMin: lastEnd, endMin: cur, dur: cur - lastEnd });
  }
  return gaps;
}

export function getCurrentTier(xp: number) {
  let current: (typeof EVOLUTION_TIERS)[number] = EVOLUTION_TIERS[0];
  for (const t of EVOLUTION_TIERS) {
    if (xp >= t.minXp) current = t;
  }
  return current;
}

export function getNextTier(xp: number) {
  for (const t of EVOLUTION_TIERS) {
    if (xp < t.minXp) return t;
  }
  return null;
}

export function computePillarScores(state: DayPulsePersistedState, iso: string) {
  const dayLogs = logsForDate(state.logs, iso);
  const checkin = getCheckin(state, iso);
  const watch = getWatch(state, iso);
  const foods = state.foodLogs.filter((f) => f.date === iso);
  const water = state.waterByDate[iso] || 0;

  const doneFloor = FLOOR_ITEMS.filter((it) => checkin.floor[it.id]).length;
  const basics = Math.round((doneFloor / FLOOR_ITEMS.length) * 100);

  const totalP = foods.reduce((s, f) => s + (Number(f.p) || 0), 0);
  const proteinScore =
    state.proteinGoal > 0 ? Math.min(35, Math.round((totalP / state.proteinGoal) * 35)) : 0;
  const waterScore = Math.min(10, Math.round((water / 10) * 10));
  const gymMins = dayLogs
    .filter((l) => l.categoryId === 'gym')
    .reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0);
  const gymScore =
    gymMins >= 30 || checkin.core.gym_lift || watch.workoutDone || Number(watch.exercise) >= 35
      ? 25
      : Math.min(20, Math.round((gymMins / 30) * 20));
  const moveRatio = state.moveGoal > 0 ? Math.min(1, (Number(watch.move) || 0) / state.moveGoal) : 0;
  const stepRatio = Math.min(1, (Number(watch.steps) || 0) / 10000);
  const watchScore = Math.round(moveRatio * 15 + stepRatio * 15);
  const physique = Math.min(100, proteinScore + waterScore + gymScore + watchScore);

  const donePers = PERSONALITY_ITEMS.filter((it) => checkin.presence[it.id]).length;
  const edgeBonus = checkin.edgeDone ? 1 : 0;
  const personality = Math.min(
    100,
    Math.round(((donePers + edgeBonus) / (PERSONALITY_ITEMS.length + 1)) * 100)
  );

  const reduceCats = state.categories.filter((c) => c.group === 'reduce');
  const hasAnyActivityToday =
    doneFloor > 0 ||
    dayLogs.length > 0 ||
    foods.length > 0 ||
    donePers > 0 ||
    checkin.mood !== null ||
    state.urges.some((u) => u.date === iso);

  let discipline = 0;
  if (hasAnyActivityToday) {
    let underCapCount = 0;
    for (const cat of reduceCats) {
      const usage = computeHabitTodayUsage(state.logs, state.categories, cat.id, iso);
      const cap = cat.dailyCap !== null ? cat.dailyCap : 1;
      if (usage <= cap) underCapCount += 1;
    }
    const capRatio = reduceCats.length > 0 ? Math.round((underCapCount / reduceCats.length) * 65) : 65;
    const resistsToday = state.urges.filter((u) => u.date === iso).length;
    const resistBonus = Math.min(20, resistsToday * 10);
    const checkBonus = (checkin.core.phone_away ? 8 : 0) + (checkin.core.zero_autopilot ? 7 : 0);
    discipline = Math.min(100, capRatio + resistBonus + checkBonus);
  }

  let stability = 0;
  if (checkin.mood !== null) stability += 35;
  if (checkin.note && checkin.note.trim().length > 0) stability += 25;
  const sleepMins = dayLogs
    .filter((l) => l.categoryId === 'sleep')
    .reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0);
  const watchSleep = Number(watch.sleep) || 0;
  if (sleepMins >= 390 || watchSleep >= 6.5) stability += 40;
  else if (sleepMins > 0 || watchSleep > 0) stability += 20;

  const doneCore = CORE_HABITS.filter((it) => checkin.core[it.id]).length;
  const buildScore = Math.min(
    100,
    Math.round(
      basics * 0.3 +
        physique * 0.25 +
        personality * 0.2 +
        discipline * 0.15 +
        stability * 0.1 +
        doneCore * 2
    )
  );
  const floorScore = basics;
  const activeScore = state.dayMode === 'floor' ? floorScore : buildScore;

  return {
    basics,
    physique,
    personality,
    discipline,
    stability,
    floorScore,
    buildScore,
    activeScore,
    doneFloor,
    donePers,
    doneCore,
    totalP,
  };
}

export function computeReadiness(state: DayPulsePersistedState, iso: string) {
  const w = getWatch(state, iso);
  const sleepLogs =
    logsForDate(state.logs, iso)
      .filter((l) => l.categoryId === 'sleep')
      .reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
  const sleep = Number(w.sleep) || sleepLogs || 0;
  const hrv = Number(w.hrv) || 0;
  const rhr = Number(w.rhr) || 0;
  const spo2 = Number(w.spo2) || 0;

  if (!sleep && !hrv && !rhr) {
    return {
      score: null as number | null,
      zone: 'No Data',
      advice: 'Sync Apple Watch metrics or PG2027 sleep to compute training readiness.',
      color: '#a1a1aa',
    };
  }

  let score = 60;
  if (sleep >= 7.2) score += 20;
  else if (sleep >= 6.3) score += 10;
  else if (sleep > 0 && sleep < 5.5) score -= 18;

  if (hrv >= 65) score += 15;
  else if (hrv >= 48) score += 6;
  else if (hrv > 0 && hrv < 38) score -= 12;

  if (rhr > 0 && rhr <= 58) score += 8;
  else if (rhr >= 72) score -= 10;

  if (spo2 >= 97) score += 3;
  score = Math.max(15, Math.min(100, Math.round(score)));

  if (score >= 80) {
    return {
      score,
      zone: 'Prime · Push Heavy',
      advice: 'Recovery is high — great day for a heavy barbell session and deep study blocks.',
      color: '#10b981',
    };
  }
  if (score >= 60) {
    return {
      score,
      zone: 'Moderate · Steady',
      advice: 'Solid footing — moderate training volume, hit protein, and protect tonight’s sleep.',
      color: '#f59e0b',
    };
  }
  return {
    score,
    zone: 'Low · Recover First',
    advice: 'System is taxed (post-duty / low sleep). Keep Low-Battery Floor, walk 15m, and sleep early.',
    color: '#f43f5e',
  };
}

export function computeFloorStreaks(state: DayPulsePersistedState) {
  const today = todayISO();
  let current = 0;
  let best = 0;
  let running = 0;

  for (let i = -44; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    const c = state.dailyCheckins[iso];
    const doneFloor = c?.floor ? FLOOR_ITEMS.filter((it) => c.floor[it.id]).length : 0;
    if (doneFloor >= 5) {
      running++;
      if (running > best) best = running;
    } else if (i < 0) {
      running = 0;
    }
  }

  const todayC = state.dailyCheckins[today];
  const todayWon = todayC?.floor ? FLOOR_ITEMS.filter((it) => todayC.floor[it.id]).length >= 5 : false;
  let idx = todayWon ? 0 : -1;
  while (idx >= -44) {
    const iso = offsetDateISO(today, idx);
    const c = state.dailyCheckins[iso];
    const doneFloor = c?.floor ? FLOOR_ITEMS.filter((it) => c.floor[it.id]).length : 0;
    if (doneFloor >= 5) {
      current++;
      idx--;
    } else {
      break;
    }
  }
  return { current, best };
}

export function computeProofBadges(state: DayPulsePersistedState) {
  const today = todayISO();
  const streaks = computeFloorStreaks(state);
  const anyFloorWin = Object.values(state.dailyCheckins).some(
    (c) => c?.floor && FLOOR_ITEMS.filter((it) => c.floor[it.id]).length >= 5
  );
  const totalResisted = state.urges.length;
  const anyPgSync = Object.keys(state.pgSyncByDate).length > 0;

  const protByDate: Record<string, number> = {};
  for (const f of state.foodLogs) {
    protByDate[f.date] = (protByDate[f.date] || 0) + (Number(f.p) || 0);
  }
  const maxProt = Object.values(protByDate).reduce((m, v) => Math.max(m, v), 0);

  const anyPeakBuild =
    computePillarScores(state, today).buildScore >= 70 ||
    Object.keys(state.dailyCheckins).some((d) => computePillarScores(state, d).buildScore >= 70);

  return [
    { id: 'b_floor', title: 'Floor Won', sub: '5+/7 basics in a day', icon: 'sun', unlocked: anyFloorWin },
    { id: 'b_streak', title: '3-Day Floor', sub: '3 consecutive Floor wins', icon: 'flame', unlocked: streaks.best >= 3 },
    { id: 'b_protein', title: '100g+ Fuel', sub: 'Hit 100g+ protein day', icon: 'utensils', unlocked: maxProt >= 100 },
    { id: 'b_pg', title: 'PG2027 Sync', sub: 'Connected duty & sleep', icon: 'link', unlocked: anyPgSync },
    { id: 'b_urge', title: '5 Urges Beat', sub: 'Outlasted 5 impulses', icon: 'shield-check', unlocked: totalResisted >= 5 },
    { id: 'b_build', title: '70% Full Build', sub: 'High-agency build day', icon: 'trophy', unlocked: anyPeakBuild },
  ];
}

export function computeReclaimed7d(state: DayPulsePersistedState) {
  const today = todayISO();
  const dates: string[] = [];
  for (let i = -6; i <= 0; i++) dates.push(offsetDateISO(today, i));
  const unitCost = Math.max(0, Number(state.unitCostInr) || 20);
  const weekUrges = state.urges.filter((u) => dates.includes(u.date));
  let unitsSaved = weekUrges.length;
  let minsReclaimed = weekUrges.length * 18;
  const countCats = state.categories.filter(
    (c) => c.group === 'reduce' && c.capUnit === 'count' && (c.dailyCap || 0) > 0
  );

  for (const d of dates) {
    const hasDay = logsForDate(state.logs, d).length > 0 || Boolean(state.dailyCheckins[d]);
    if (!hasDay) continue;
    for (const c of countCats) {
      const used = computeHabitTodayUsage(state.logs, state.categories, c.id, d);
      if (used < (c.dailyCap || 0)) {
        const saved = (c.dailyCap || 0) - used;
        unitsSaved += saved;
        minsReclaimed += saved * (c.defaultMins || 12);
      }
    }
  }
  return {
    money: Math.round(unitsSaved * unitCost),
    hours: Number((minsReclaimed / 60).toFixed(1)),
    unitsSaved,
  };
}

export function computePersonalPatterns(state: DayPulsePersistedState) {
  const today = todayISO();
  const dates: string[] = [];
  for (let i = -13; i <= 0; i++) dates.push(offsetDateISO(today, i));
  const reduceIds = new Set(state.categories.filter((c) => c.group === 'reduce').map((c) => c.id));

  const lowSleepSlips: number[] = [];
  const goodSleepSlips: number[] = [];
  const floorWonMoods: number[] = [];
  const floorLowMoods: number[] = [];
  const hourCounts = new Array<number>(24).fill(0);

  for (const d of dates) {
    const dayLogs = logsForDate(state.logs, d);
    const reduceLogs = dayLogs.filter((l) => reduceIds.has(l.categoryId));
    const slips = reduceLogs.reduce((s, l) => s + (l.count || 1), 0);
    for (const l of reduceLogs) {
      const hr = Math.min(23, Math.max(0, Math.floor(l.startMin / 60)));
      hourCounts[hr] += l.count || 1;
    }

    const w = getWatch(state, d);
    const slLogs =
      dayLogs
        .filter((l) => l.categoryId === 'sleep')
        .reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
    const sleep = Number(w.sleep) || slLogs || 0;
    if (sleep > 0 && sleep < 6.2) lowSleepSlips.push(slips);
    else if (sleep >= 6.5) goodSleepSlips.push(slips);

    const c = state.dailyCheckins[d];
    if (c && c.mood !== null) {
      const doneF = FLOOR_ITEMS.filter((it) => c.floor?.[it.id]).length;
      if (doneF >= 5) floorWonMoods.push(c.mood);
      else floorLowMoods.push(c.mood);
    }
  }

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null;

  let peakHr = -1;
  let maxHrVal = 0;
  hourCounts.forEach((v, hr) => {
    if (v > maxHrVal) {
      maxHrVal = v;
      peakHr = hr;
    }
  });

  const sLow = avg(lowSleepSlips);
  const sGood = avg(goodSleepSlips);
  const fHigh = avg(floorWonMoods);
  const fLow = avg(floorLowMoods);

  const cards = [
    {
      label: 'Sleep vs. Slips',
      tone: 'text-sky-300',
      value:
        sLow !== null && sGood !== null
          ? `${sLow} avg slips after <6h sleep vs ${sGood} when sleeping 6.5h+`
          : 'Log 3+ nights of sleep & watchlist moments to unlock sleep correlation',
    },
    {
      label: 'Floor vs. Headspace',
      tone: 'text-emerald-300',
      value:
        fHigh !== null && fLow !== null
          ? `Headspace averages ${fHigh}/5 on Floor-won days vs ${fLow}/5 when skipped`
          : fHigh !== null
            ? `Headspace averages ${fHigh}/5 when you win The Floor`
            : 'Check in your mood + Floor to see how basics lift mood',
    },
    {
      label: 'Peak Risk Window',
      tone: 'text-rose-300',
      value:
        peakHr >= 0
          ? `Highest vulnerability at ${String(peakHr).padStart(2, '0')}:00–${String((peakHr + 1) % 24).padStart(2, '0')}:00 (${maxHrVal} logs) — pre-plan a reset before this hour`
          : 'No watchlist slip window detected yet — clean slate',
    },
  ];

  const pgEntries = Object.values(state.pgSyncByDate);
  const pgCount = pgEntries.length;
  const totalDuty = pgEntries.reduce((s, p) => s + (Number(p.dutyHrs) || 0), 0);
  const totalStudy = pgEntries.reduce((s, p) => s + (Number(p.studyHrs) || 0), 0);
  const totalSleep = pgEntries.reduce((s, p) => s + (Number(p.sleepHrs) || 0), 0);
  cards.push({
    label: 'PG2027 Load Balance',
    tone: 'text-amber-300',
    value:
      pgCount > 0
        ? `Avg ${(totalDuty / pgCount).toFixed(1)}h duty · ${(totalStudy / pgCount).toFixed(1)}h study · ${(totalSleep / pgCount).toFixed(1)}h sleep (${pgCount}d)`
        : 'Sync Duty, Study & Sleep from PG2027 to track workload vs recovery',
  });

  return { cards, hourCounts, peakHr, maxHrVal };
}

export function computeTriggerBreakdown(logs: MomentLog[], categories: Category[]) {
  const reduceIds = new Set(categories.filter((c) => c.group === 'reduce').map((c) => c.id));
  const triggerMap: Record<string, number> = {};
  let total = 0;
  for (const l of logs) {
    if (reduceIds.has(l.categoryId)) {
      const key = l.trigger || 'Unspecified';
      const amt = l.count || 1;
      triggerMap[key] = (triggerMap[key] || 0) + amt;
      total += amt;
    }
  }
  const items = Object.entries(triggerMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({
      name,
      count,
      pct: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
  return { items, total };
}
