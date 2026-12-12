import { create } from 'zustand';
import {
  CORE_HABITS,
  DAILY_EDGE_REPS,
  DAY_SCAFFOLDS,
  DEFAULT_MANIFESTO,
  FLOOR_ITEMS,
  FOOD_PRESETS,
  MICRO_AM_SKIN,
  MICRO_PM_SKIN,
  MICRO_ROOM_ZONES,
  PERSONALITY_ITEMS,
  STORAGE_KEY,
  getDefaultCategories,
} from '../data/constants';
import type {
  ActiveSession,
  AmbientMode,
  Category,
  CategoryGroup,
  DailyCheckin,
  DayMode,
  DayPulsePersistedState,
  FoodLog,
  FoodPreset,
  HistoryEntry,
  MomentLog,
  NightDebrief,
  NowSubTab,
  PgSyncRecord,
  SheetPayload,
  TabId,
  ToastItem,
  UrgeLog,
  WatchMetrics,
} from '../types';
import { getCurrentTier, getWatch, logsForDate } from '../lib/analytics';
import { playSoftChime, startAmbientMode, stopAmbientAudio } from '../lib/audio';
import { celebrateBurst } from '../lib/confetti';
import { nowMins, offsetDateISO, todayISO, uid } from '../lib/dates';
import {
  appendHistoryEntries,
  applySingleEntryRevert,
  diffSnapshots,
  snapshotState,
} from '../lib/history';
import { buildPg27BlocksForDate, type Pg27DayEntry } from '../lib/pg27Bridge';
import { getSupabaseAccount } from '../lib/supabase';

function createDefaultPersistedState(): DayPulsePersistedState {
  return {
    stealthMode: true,
    pinEnabled: false,
    pinCode: '1234',
    activeTab: 'today',
    nowSubTab: 'live',
    dayMode: 'floor',
    selectedDate: todayISO(),
    timelineFilter: 'all',
    taperCatId: 'cigs',
    activeSession: null,
    categories: getDefaultCategories(),
    logs: [],
    urges: [],
    xpTotal: 0,
    manifesto: DEFAULT_MANIFESTO,
    proteinGoal: 130,
    calorieGoal: 2400,
    moveGoal: 650,
    unitCostInr: 20,
    targetWeightKg: '',
    syncPrivateNotes: false,
    dailyCheckins: {},
    foodLogs: [],
    customFoodPresets: [],
    waterByDate: {},
    watchByDate: {},
    weightByDate: {},
    pgSyncByDate: {},
    debriefsByDate: {},
    morningLockDoneByDate: {},
    history: [],
    isDemoMode: false,
  };
}

function migrateLegacyTab(rawTab: unknown): { activeTab: TabId; nowSubTab?: NowSubTab } {
  switch (rawTab) {
    case 'ideal':
    case 'today':
      return { activeTab: 'today' };
    case 'now':
      return { activeTab: 'now' };
    case 'timeline':
      return { activeTab: 'now', nowSubTab: 'timeline' };
    case 'fuel':
    case 'health':
      return { activeTab: 'health' };
    case 'reduce':
    case 'control':
      return { activeTab: 'control' };
    case 'insights':
      return { activeTab: 'insights' };
    default:
      return { activeTab: 'today' };
  }
}

function loadInitialState(): DayPulsePersistedState {
  const base = createDefaultPersistedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<DayPulsePersistedState> & { activeTab?: unknown };
    if (!parsed || !Array.isArray(parsed.categories)) return base;

    const migratedTab = migrateLegacyTab(parsed.activeTab);
    const merged: DayPulsePersistedState = {
      ...base,
      ...parsed,
      activeTab: migratedTab.activeTab,
      nowSubTab: parsed.nowSubTab || migratedTab.nowSubTab || 'live',
      selectedDate: todayISO(),
      stealthMode: parsed.pinEnabled ? true : (parsed.stealthMode ?? true),
      categories: parsed.categories.length > 0 ? parsed.categories : base.categories,
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      urges: Array.isArray(parsed.urges) ? parsed.urges : [],
      foodLogs: Array.isArray(parsed.foodLogs) ? parsed.foodLogs : [],
      customFoodPresets: Array.isArray(parsed.customFoodPresets) ? parsed.customFoodPresets : [],
      waterByDate: parsed.waterByDate || {},
      watchByDate: parsed.watchByDate || {},
      weightByDate: parsed.weightByDate || {},
      pgSyncByDate: parsed.pgSyncByDate || {},
      debriefsByDate: parsed.debriefsByDate || {},
      morningLockDoneByDate: parsed.morningLockDoneByDate || {},
      dailyCheckins: parsed.dailyCheckins || {},
      history: Array.isArray(parsed.history) ? (parsed.history as HistoryEntry[]) : [],
      syncPrivateNotes: Boolean(parsed.syncPrivateNotes),
    };
    return merged;
  } catch {
    return base;
  }
}

function ensureCheckin(dailyCheckins: Record<string, DailyCheckin>, iso: string): DailyCheckin {
  const cur = dailyCheckins[iso];
  if (cur) {
    return {
      floor: { ...(cur.floor || {}) },
      micro: { ...(cur.micro || {}) },
      presence: { ...(cur.presence || {}) },
      core: { ...(cur.core || {}) },
      mood: cur.mood ?? null,
      note: cur.note || '',
      edgeIdx: typeof cur.edgeIdx === 'number' ? cur.edgeIdx : 0,
      edgeDone: Boolean(cur.edgeDone),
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

export function extractPersistedSlice(state: DayPulsePersistedState): DayPulsePersistedState {
  return {
    stealthMode: state.stealthMode,
    pinEnabled: state.pinEnabled,
    pinCode: state.pinCode,
    activeTab: state.activeTab,
    nowSubTab: state.nowSubTab,
    dayMode: state.dayMode,
    selectedDate: state.selectedDate,
    timelineFilter: state.timelineFilter,
    taperCatId: state.taperCatId,
    activeSession: state.activeSession,
    categories: state.categories,
    logs: state.logs,
    urges: state.urges,
    xpTotal: state.xpTotal,
    manifesto: state.manifesto,
    proteinGoal: state.proteinGoal,
    calorieGoal: state.calorieGoal,
    moveGoal: state.moveGoal,
    unitCostInr: state.unitCostInr,
    targetWeightKg: state.targetWeightKg,
    syncPrivateNotes: state.syncPrivateNotes,
    dailyCheckins: state.dailyCheckins,
    foodLogs: state.foodLogs,
    customFoodPresets: state.customFoodPresets,
    waterByDate: state.waterByDate,
    watchByDate: state.watchByDate,
    weightByDate: state.weightByDate,
    pgSyncByDate: state.pgSyncByDate,
    debriefsByDate: state.debriefsByDate,
    morningLockDoneByDate: state.morningLockDoneByDate,
    history: state.history,
    isDemoMode: state.isDemoMode,
    updatedAt: state.updatedAt,
  };
}

type UndoSlice = Pick<
  DayPulsePersistedState,
  | 'logs'
  | 'urges'
  | 'dailyCheckins'
  | 'foodLogs'
  | 'customFoodPresets'
  | 'waterByDate'
  | 'watchByDate'
  | 'weightByDate'
  | 'pgSyncByDate'
  | 'debriefsByDate'
  | 'morningLockDoneByDate'
  | 'categories'
  | 'xpTotal'
  | 'manifesto'
  | 'proteinGoal'
  | 'calorieGoal'
  | 'moveGoal'
  | 'unitCostInr'
  | 'targetWeightKg'
  | 'pinEnabled'
  | 'dayMode'
  | 'isDemoMode'
>;

export interface UndoStackEntry {
  id: string;
  label: string;
  snap: UndoSlice;
}

function captureUndoSlice(s: DayPulsePersistedState): UndoSlice {
  return JSON.parse(
    JSON.stringify({
      logs: s.logs,
      urges: s.urges,
      dailyCheckins: s.dailyCheckins,
      foodLogs: s.foodLogs,
      customFoodPresets: s.customFoodPresets,
      waterByDate: s.waterByDate,
      watchByDate: s.watchByDate,
      weightByDate: s.weightByDate,
      pgSyncByDate: s.pgSyncByDate,
      debriefsByDate: s.debriefsByDate,
      morningLockDoneByDate: s.morningLockDoneByDate,
      categories: s.categories,
      xpTotal: s.xpTotal,
      manifesto: s.manifesto,
      proteinGoal: s.proteinGoal,
      calorieGoal: s.calorieGoal,
      moveGoal: s.moveGoal,
      unitCostInr: s.unitCostInr,
      targetWeightKg: s.targetWeightKg,
      pinEnabled: s.pinEnabled,
      dayMode: s.dayMode,
      isDemoMode: s.isDemoMode,
    })
  ) as UndoSlice;
}

interface DayPulseStore extends DayPulsePersistedState {
  // Ephemeral UI state
  sheet: SheetPayload;
  toasts: ToastItem[];
  ambientMode: AmbientMode;
  ambientVolume: number;
  rescueRunning: boolean;
  rescueStartedAt: number | null;
  lastCloudSyncAt: string | null;
  cloudEmail: string | null;
  undoStack: UndoStackEntry[];

  // Navigation & Sheets
  setTab: (tab: TabId) => void;
  setNowSubTab: (sub: NowSubTab) => void;
  setSelectedDate: (iso: string) => void;
  setTimelineFilter: (catId: string) => void;
  setTaperCatId: (catId: string) => void;
  openSheet: (sheet: SheetPayload) => void;
  closeSheet: () => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;

  // Today actions
  setDayMode: (mode: DayMode) => void;
  toggleFloorItem: (itemId: string) => void;
  toggleMicroStep: (microId: string) => void;
  togglePersonalityItem: (itemId: string) => void;
  toggleCoreHabit: (itemId: string) => void;
  setMood: (val: number) => void;
  saveStabilityNote: (note: string) => void;
  shuffleEdge: () => void;
  toggleEdgeDone: () => void;
  completeMorningLock: () => void;
  saveDebrief: (debrief: Omit<NightDebrief, 'completedAt'>) => void;
  saveManifesto: (text: string) => void;

  // 5-Min Get-Up Reset
  startRescueTimer: () => void;
  stopRescueTimer: () => void;
  finishRescueReset: () => void;

  // Now + Timeline actions
  startMoment: (categoryId: string) => void;
  setSprintMins: (mins: number) => void;
  stopAndSaveLive: () => void;
  discardLive: () => void;
  setAmbient: (mode: AmbientMode) => void;
  setAmbientVol: (vol: number) => void;
  upsertLog: (log: Omit<MomentLog, 'id' | 'createdAt'> & { id?: string }) => void;
  deleteLog: (logId: string) => void;
  applyDayScaffold: (kind: keyof typeof DAY_SCAFFOLDS) => void;

  // Health & Fuel actions
  logFoodPreset: (presetId: string) => void;
  addCustomFood: (meal: { name: string; slot: string; kcal: number; p: number; c: number; f: number; saveAsPreset: boolean }) => void;
  deleteFood: (foodId: string) => void;
  deleteCustomPreset: (presetId: string) => void;
  adjustWater: (delta: number) => void;
  saveWatchMetrics: (date: string, patch: Partial<WatchMetrics>, toastMsg?: string) => void;
  saveWeight: (kg: number) => void;

  // Control actions
  quickLogReduce: (catId: string) => void;
  logUrgeResisted: (catId: string, trigger?: string) => void;
  stepDownCap: (catId: string) => void;

  // Stealth & Settings
  requestToggleStealth: () => void;
  unlockStealthWithPin: (pin: string) => boolean;
  setPinLock: (enabled: boolean, pinCode?: string) => void;
  updateSettings: (patch: Partial<Pick<DayPulsePersistedState, 'proteinGoal' | 'calorieGoal' | 'moveGoal' | 'unitCostInr' | 'targetWeightKg' | 'syncPrivateNotes'>>) => void;
  addCategory: (cat: { name: string; stealthName: string; group: CategoryGroup; color: string }) => void;
  updateCategory: (catId: string, patch: Partial<Category>) => void;
  toggleCategoryPrivate: (catId: string) => void;

  // Bridges, History, Undo & Data
  applyPg27Days: (rows: Pg27DayEntry[], sourceLabel?: string, opts?: { silent?: boolean }) => number;
  loadSampleWeek: () => void;
  clearDemoData: () => void;
  resetAllData: () => void;
  importBackupState: (parsed: DayPulsePersistedState) => void;
  mergeCloudState: (remote: Partial<DayPulsePersistedState>, syncIso: string) => void;
  setLastCloudSyncAt: (iso: string) => void;
  setCloudEmail: (email: string | null) => void;
  undoLast: () => boolean;
  undoById: (undoId: string) => boolean;
  revertHistoryEntry: (entryId: string) => boolean;
}

const initial = loadInitialState();
let prevSnap = snapshotState(initial);
let skipAutoUndo = false;

export const useDayPulseStore = create<DayPulseStore>((rawSet, get) => {
  const set: typeof rawSet = (partial, replace) => {
    if (replace) {
      rawSet(partial as DayPulseStore, true);
      return;
    }
    const prev = get();
    const patch = typeof partial === 'function' ? partial(prev) : partial;
    if (patch === prev) return;

    const candidate = { ...prev, ...(patch as Partial<DayPulseStore>) };
    const nextSnap = snapshotState(extractPersistedSlice(candidate));
    const events = diffSnapshots(prevSnap, nextSnap);

    if (events.length === 0) {
      rawSet(patch as Partial<DayPulseStore>);
      return;
    }

    prevSnap = nextSnap;
    const nextHistory = appendHistoryEntries(candidate.history || [], events);
    let nextUndoStack = prev.undoStack;
    let nextToasts = (patch as Partial<DayPulseStore>).toasts ?? prev.toasts;

    if (!skipAutoUndo) {
      const undoId = uid();
      const first = events[0];
      const label = first.isPrivate && first.stealthTitle ? first.stealthTitle : first.title;
      nextUndoStack = [{ id: undoId, label, snap: captureUndoSlice(prev) }, ...prev.undoStack].slice(0, 40);

      const prevLastId = prev.toasts[prev.toasts.length - 1]?.id;
      const newLast = nextToasts[nextToasts.length - 1];
      if (newLast && newLast.id !== prevLastId && !newLast.undoId) {
        nextToasts = [...nextToasts.slice(0, -1), { ...newLast, undoId }];
      }
    }

    rawSet({
      ...(patch as Partial<DayPulseStore>),
      history: nextHistory,
      undoStack: nextUndoStack,
      toasts: nextToasts,
    });
  };

  const awardXpInState = (
    curXp: number,
    amount: number,
    reason: string | undefined,
    toasts: ToastItem[]
  ): { xpTotal: number; toasts: ToastItem[] } => {
    const prevTier = getCurrentTier(curXp);
    const nextXp = Math.max(0, curXp + amount);
    const nextTier = getCurrentTier(nextXp);
    let msg = reason && amount > 0 ? `+${amount} XP · ${reason}` : '';
    if (nextTier.level > prevTier.level) {
      msg = `LEVEL UP · Lv ${nextTier.level} ${nextTier.name}`;
      celebrateBurst();
    }
    if (!msg) return { xpTotal: nextXp, toasts };
    const t: ToastItem = { id: uid(), message: msg, tone: 'success' };
    return { xpTotal: nextXp, toasts: [...toasts.slice(-2), t] };
  };

  return {
    ...initial,
    sheet: { type: 'none' },
    toasts: [],
    ambientMode: 'off',
    ambientVolume: 0.16,
    rescueRunning: false,
    rescueStartedAt: null,
    lastCloudSyncAt: null,
    cloudEmail: getSupabaseAccount()?.email || null,
    undoStack: [],

    setTab: (tab) => set({ activeTab: tab }),
    setNowSubTab: (sub) => set({ nowSubTab: sub }),
    setSelectedDate: (iso) => set({ selectedDate: iso }),
    setTimelineFilter: (catId) => set({ timelineFilter: catId }),
    setTaperCatId: (catId) => set({ taperCatId: catId }),
    openSheet: (sheet) => set({ sheet }),
    closeSheet: () => set({ sheet: { type: 'none' } }),

    pushToast: (message, tone = 'info') =>
      set((s) => ({
        toasts: [...s.toasts.slice(-2), { id: uid(), message, tone }],
      })),

    dismissToast: (id) =>
      set((s) => ({
        toasts: s.toasts.filter((t) => t.id !== id),
      })),

    setDayMode: (mode) => set({ dayMode: mode }),

    toggleFloorItem: (itemId) =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const wasDone = Boolean(c.floor[itemId]);
        c.floor[itemId] = !wasDone;
        const item = FLOOR_ITEMS.find((x) => x.id === itemId);
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!wasDone && item) {
          const awarded = awardXpInState(xpTotal, item.xp, `${item.tag} done`, toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
          if (FLOOR_ITEMS.every((x) => c.floor[x.id])) {
            celebrateBurst();
            toasts = [...toasts.slice(-2), { id: uid(), message: 'The Floor is Won — 100% Baseline.', tone: 'success' }];
          }
        } else if (wasDone && item) {
          xpTotal = Math.max(0, xpTotal - item.xp);
          toasts = [...toasts.slice(-2), { id: uid(), message: `Unchecked ${item.tag}`, tone: 'info' }];
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    toggleMicroStep: (microId) =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        c.micro[microId] = !c.micro[microId];
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;

        if (MICRO_ROOM_ZONES.every((x) => c.micro[x.id]) && !c.floor.room_tidy) {
          c.floor.room_tidy = true;
          const awarded = awardXpInState(xpTotal, 25, 'Room Reset complete', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
          celebrateBurst();
        }
        if (MICRO_AM_SKIN.every((x) => c.micro[x.id]) && !c.floor.am_skincare) {
          c.floor.am_skincare = true;
          const awarded = awardXpInState(xpTotal, 20, 'AM Skincare complete', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        }
        if (MICRO_PM_SKIN.every((x) => c.micro[x.id]) && !c.floor.pm_skincare) {
          c.floor.pm_skincare = true;
          const awarded = awardXpInState(xpTotal, 15, 'PM Skincare complete', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    togglePersonalityItem: (itemId) =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const wasDone = Boolean(c.presence[itemId]);
        c.presence[itemId] = !wasDone;
        const item = PERSONALITY_ITEMS.find((x) => x.id === itemId);
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!wasDone && item) {
          const awarded = awardXpInState(xpTotal, item.xp, `${item.tag} rep`, toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
          if (PERSONALITY_ITEMS.every((x) => c.presence[x.id])) celebrateBurst();
        } else if (wasDone && item) {
          xpTotal = Math.max(0, xpTotal - item.xp);
          toasts = [...toasts.slice(-2), { id: uid(), message: `Unchecked ${item.tag}`, tone: 'info' }];
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    toggleCoreHabit: (itemId) =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const wasDone = Boolean(c.core[itemId]);
        c.core[itemId] = !wasDone;
        const item = CORE_HABITS.find((x) => x.id === itemId);
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!wasDone && item) {
          const awarded = awardXpInState(xpTotal, item.xp, `${item.tag} done`, toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
          if (CORE_HABITS.every((x) => c.core[x.id])) celebrateBurst();
        } else if (wasDone && item) {
          xpTotal = Math.max(0, xpTotal - item.xp);
          toasts = [...toasts.slice(-2), { id: uid(), message: `Unchecked ${item.tag}`, tone: 'info' }];
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    setMood: (val) =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const wasUnset = c.mood === null;
        c.mood = val;
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (wasUnset) {
          const awarded = awardXpInState(xpTotal, 15, 'Headspace checked in', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          dayMode: val <= 2 ? 'floor' : s.dayMode,
          xpTotal,
          toasts,
        };
      }),

    saveStabilityNote: (note) =>
      set((s) => {
        const trimmed = note.trim();
        if (!trimmed) return s;
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const hadNote = Boolean(c.note);
        c.note = trimmed;
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!hadNote) {
          const awarded = awardXpInState(xpTotal, 15, 'Headspace anchored', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [...toasts.slice(-2), { id: uid(), message: 'Check-in updated', tone: 'success' }];
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    shuffleEdge: () =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        c.edgeIdx = (c.edgeIdx + 1) % DAILY_EDGE_REPS.length;
        return { dailyCheckins: { ...s.dailyCheckins, [today]: c } };
      }),

    toggleEdgeDone: () =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        const wasDone = c.edgeDone;
        c.edgeDone = !wasDone;
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!wasDone) {
          const awarded = awardXpInState(xpTotal, 30, 'Out-in-the-world rep done', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
          celebrateBurst();
        } else {
          xpTotal = Math.max(0, xpTotal - 30);
        }
        return {
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal,
          toasts,
        };
      }),

    completeMorningLock: () =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        c.floor.out_of_bed = true;
        const awarded = awardXpInState(s.xpTotal, 20, 'First move crushed', s.toasts);
        celebrateBurst();
        return {
          morningLockDoneByDate: { ...s.morningLockDoneByDate, [today]: true },
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    saveDebrief: (debrief) =>
      set((s) => {
        const today = todayISO();
        const had = Boolean(s.debriefsByDate[today]);
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!had) {
          const awarded = awardXpInState(xpTotal, 25, 'Night Debrief locked', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [...toasts.slice(-2), { id: uid(), message: 'Night Debrief updated', tone: 'success' }];
        }
        return {
          debriefsByDate: {
            ...s.debriefsByDate,
            [today]: { ...debrief, completedAt: Date.now() },
          },
          xpTotal,
          toasts,
          sheet: { type: 'none' },
        };
      }),

    saveManifesto: (text) =>
      set((s) => {
        const v = text.trim();
        if (!v) return s;
        return {
          manifesto: v,
          sheet: { type: 'none' },
          toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Personal standard updated', tone: 'success' }],
        };
      }),

    startRescueTimer: () => set({ rescueRunning: true, rescueStartedAt: Date.now() }),
    stopRescueTimer: () => set({ rescueRunning: false, rescueStartedAt: null }),
    finishRescueReset: () =>
      set((s) => {
        const today = todayISO();
        const c = ensureCheckin(s.dailyCheckins, today);
        let newlyChecked = 0;
        for (const id of ['out_of_bed', 'brush_teeth', 'room_tidy']) {
          if (!c.floor[id]) {
            c.floor[id] = true;
            newlyChecked++;
          }
        }
        const awarded = awardXpInState(
          s.xpTotal,
          newlyChecked > 0 ? 40 : 15,
          '5-Min Get-Up Reset crushed',
          s.toasts
        );
        celebrateBurst();
        playSoftChime();
        return {
          rescueRunning: false,
          rescueStartedAt: null,
          dailyCheckins: { ...s.dailyCheckins, [today]: c },
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    startMoment: (categoryId) =>
      set((s) => {
        const now = Date.now();
        let nextLogs = s.logs;
        let toasts = s.toasts;

        if (s.activeSession) {
          const prev = s.activeSession;
          const durMins = Math.max(1, Math.round((now - prev.startTs) / 60000));
          const startD = new Date(prev.startTs);
          const sMin = startD.getHours() * 60 + startD.getMinutes();
          const eMin = Math.min(1440, sMin + durMins);
          nextLogs = [
            ...nextLogs,
            {
              id: uid(),
              categoryId: prev.categoryId,
              date: prev.date,
              startMin: sMin,
              endMin: eMin > sMin ? eMin : Math.min(1440, sMin + 1),
              count: null,
              trigger: 'Focused',
              note: '',
              createdAt: now,
            },
          ];
          const prevCat = s.categories.find((c) => c.id === prev.categoryId);
          toasts = [
            ...toasts.slice(-2),
            {
              id: uid(),
              message: `Saved ${prevCat ? (s.stealthMode ? prevCat.stealthName : prevCat.name) : 'moment'}`,
              tone: 'info',
            },
          ];
        }

        const nextSession: ActiveSession = {
          id: uid(),
          categoryId,
          startTs: now,
          date: todayISO(),
          sprintEndTs: null,
        };
        const cat = s.categories.find((c) => c.id === categoryId);
        return {
          logs: nextLogs,
          activeSession: nextSession,
          toasts: [
            ...toasts.slice(-2),
            {
              id: uid(),
              message: `Started ${cat ? (s.stealthMode ? cat.stealthName : cat.name) : 'Moment'}`,
              tone: 'success',
            },
          ],
        };
      }),

    setSprintMins: (mins) =>
      set((s) => {
        if (!s.activeSession) return s;
        return {
          activeSession: {
            ...s.activeSession,
            sprintEndTs: mins > 0 ? Date.now() + mins * 60000 : null,
          },
          toasts: [
            ...s.toasts.slice(-2),
            {
              id: uid(),
              message: mins > 0 ? `${mins}m Focus Sprint armed` : 'Focus Sprint cleared',
              tone: 'info',
            },
          ],
        };
      }),

    stopAndSaveLive: () =>
      set((s) => {
        if (!s.activeSession) return s;
        const prev = s.activeSession;
        const now = Date.now();
        const durMins = Math.max(1, Math.round((now - prev.startTs) / 60000));
        const startD = new Date(prev.startTs);
        const sMin = startD.getHours() * 60 + startD.getMinutes();
        const eMin = Math.min(1440, sMin + durMins);
        const newLog: MomentLog = {
          id: uid(),
          categoryId: prev.categoryId,
          date: prev.date,
          startMin: sMin,
          endMin: eMin > sMin ? eMin : Math.min(1440, sMin + 1),
          count: null,
          trigger: 'Focused',
          note: '',
          createdAt: now,
        };
        const cat = s.categories.find((c) => c.id === prev.categoryId);
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (cat?.group === 'productive' && durMins >= 20) {
          const awarded = awardXpInState(xpTotal, Math.min(40, Math.round(durMins / 2)), `${cat.stealthName} logged`, toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [...toasts.slice(-2), { id: uid(), message: `Logged ${durMins}m`, tone: 'success' }];
        }
        return {
          logs: [...s.logs, newLog],
          activeSession: null,
          xpTotal,
          toasts,
        };
      }),

    discardLive: () =>
      set((s) => ({
        activeSession: null,
        toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Live timer discarded', tone: 'warn' }],
      })),

    setAmbient: (mode) => {
      const ok = startAmbientMode(mode, get().ambientVolume);
      if (!ok && mode !== 'off') {
        get().pushToast('Tap again to activate browser audio', 'info');
        set({ ambientMode: 'off' });
        return;
      }
      set({ ambientMode: mode });
    },

    setAmbientVol: (vol) => {
      set({ ambientVolume: vol });
    },

    upsertLog: (payload) =>
      set((s) => {
        const now = Date.now();
        let nextLogs: MomentLog[];
        if (payload.id) {
          nextLogs = s.logs.map((l) =>
            l.id === payload.id
              ? { ...l, ...payload, id: l.id, createdAt: l.createdAt }
              : l
          );
        } else {
          nextLogs = [
            ...s.logs,
            {
              ...payload,
              id: uid(),
              createdAt: now,
            },
          ];
        }
        return {
          logs: nextLogs,
          sheet: { type: 'none' },
          toasts: [
            ...s.toasts.slice(-2),
            { id: uid(), message: payload.id ? 'Moment updated' : 'Moment logged', tone: 'success' },
          ],
        };
      }),

    deleteLog: (logId) =>
      set((s) => ({
        logs: s.logs.filter((l) => l.id !== logId),
        toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Moment deleted', tone: 'warn' }],
      })),

    applyDayScaffold: (kind) => {
      const s = get();
      const d = s.selectedDate || todayISO();
      const existing = logsForDate(s.logs, d);
      const execute = () => {
        set((cur) => {
          const tpl = DAY_SCAFFOLDS[kind];
          const kept = cur.logs.filter((l) => l.date !== d);
          const now = Date.now();
          const created: MomentLog[] = tpl.blocks.map((b) => ({
            id: uid(),
            categoryId: b.cat,
            date: d,
            startMin: b.s,
            endMin: b.e,
            count: null,
            trigger: b.trig,
            note: b.note,
            createdAt: now,
          }));
          return {
            logs: [...kept, ...created],
            toasts: [
              ...cur.toasts.slice(-2),
              { id: uid(), message: `${tpl.label} applied — tap any block to refine`, tone: 'success' },
            ],
          };
        });
      };

      if (existing.length > 0) {
        s.openSheet({
          type: 'confirm',
          title: 'Replace Blocks on This Day?',
          message: `This will replace ${existing.length} existing blocks on ${d} with ${DAY_SCAFFOLDS[kind].label}.`,
          confirmLabel: 'Replace Day',
          tone: 'primary',
          onConfirm: execute,
        });
      } else {
        execute();
      }
    },

    logFoodPreset: (presetId) =>
      set((s) => {
        const all = [...FOOD_PRESETS, ...s.customFoodPresets];
        const pr = all.find((x) => x.id === presetId);
        if (!pr) return s;
        const today = todayISO();
        const prevP = s.foodLogs
          .filter((f) => f.date === today)
          .reduce((sum, f) => sum + (Number(f.p) || 0), 0);
        const newLog: FoodLog = {
          id: uid(),
          date: today,
          name: pr.name,
          slot: pr.slot,
          kcal: pr.kcal,
          p: pr.p,
          c: pr.c,
          f: pr.f,
          createdAt: Date.now(),
        };
        const chk = ensureCheckin(s.dailyCheckins, today);
        chk.floor.eat_real_meal = true;
        const hitGoal = prevP < s.proteinGoal && prevP + pr.p >= s.proteinGoal;
        const awarded = awardXpInState(
          s.xpTotal,
          hitGoal ? 35 : 10,
          hitGoal ? 'Daily Protein Target Hit' : `Logged ${pr.name}`,
          s.toasts
        );
        if (hitGoal) celebrateBurst();
        return {
          foodLogs: [...s.foodLogs, newLog],
          dailyCheckins: { ...s.dailyCheckins, [today]: chk },
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    addCustomFood: (meal) =>
      set((s) => {
        const today = todayISO();
        const newLog: FoodLog = {
          id: uid(),
          date: today,
          name: meal.name,
          slot: meal.slot,
          kcal: meal.kcal,
          p: meal.p,
          c: meal.c,
          f: meal.f,
          createdAt: Date.now(),
        };
        const chk = ensureCheckin(s.dailyCheckins, today);
        chk.floor.eat_real_meal = true;
        let customFoodPresets = s.customFoodPresets;
        if (meal.saveAsPreset) {
          const preset: FoodPreset = {
            id: uid(),
            name: meal.name,
            desc: 'Custom saved staple',
            kcal: meal.kcal,
            p: meal.p,
            c: meal.c,
            f: meal.f,
            slot: meal.slot,
          };
          customFoodPresets = [...customFoodPresets, preset];
        }
        const awarded = awardXpInState(s.xpTotal, 10, `Logged ${meal.name}`, s.toasts);
        return {
          foodLogs: [...s.foodLogs, newLog],
          customFoodPresets,
          dailyCheckins: { ...s.dailyCheckins, [today]: chk },
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    deleteFood: (foodId) =>
      set((s) => ({
        foodLogs: s.foodLogs.filter((f) => f.id !== foodId),
        toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Meal removed', tone: 'warn' }],
      })),

    deleteCustomPreset: (presetId) =>
      set((s) => ({
        customFoodPresets: s.customFoodPresets.filter((x) => x.id !== presetId),
        toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Custom staple removed', tone: 'warn' }],
      })),

    adjustWater: (delta) =>
      set((s) => {
        const today = todayISO();
        const cur = s.waterByDate[today] || 0;
        const next = Math.max(0, Math.min(20, cur + delta));
        if (next === cur) return s;
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (cur < 8 && next >= 8) {
          const awarded = awardXpInState(xpTotal, 15, 'Hydration target hit (2L+)', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [
            ...toasts.slice(-2),
            { id: uid(), message: `Water: ${(next * 0.25).toFixed(2)}L`, tone: 'info' },
          ];
        }
        return {
          waterByDate: { ...s.waterByDate, [today]: next },
          xpTotal,
          toasts,
        };
      }),

    saveWatchMetrics: (date, patch, toastMsg) =>
      set((s) => {
        const cur = getWatch(s, date);
        const hadPrev = Boolean(cur.move || cur.steps || cur.hrv);
        const nextWatch: WatchMetrics = {
          ...cur,
          ...patch,
          updatedAt: Date.now(),
        };
        const chk = ensureCheckin(s.dailyCheckins, date);
        if (nextWatch.workoutDone || (Number(nextWatch.exercise) || 0) >= 40) {
          chk.core.gym_lift = true;
        }
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!hadPrev) {
          const awarded = awardXpInState(xpTotal, 25, toastMsg || 'Health metrics synced', toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [...toasts.slice(-2), { id: uid(), message: toastMsg || 'Health metrics saved', tone: 'success' }];
        }
        return {
          watchByDate: { ...s.watchByDate, [date]: nextWatch },
          dailyCheckins: { ...s.dailyCheckins, [date]: chk },
          xpTotal,
          toasts,
        };
      }),

    saveWeight: (kg) =>
      set((s) => {
        const today = todayISO();
        const had = s.weightByDate[today] !== undefined;
        const val = Number(kg.toFixed(1));
        let xpTotal = s.xpTotal;
        let toasts = s.toasts;
        if (!had) {
          const awarded = awardXpInState(xpTotal, 10, `Logged ${val} kg`, toasts);
          xpTotal = awarded.xpTotal;
          toasts = awarded.toasts;
        } else {
          toasts = [...toasts.slice(-2), { id: uid(), message: `Weight updated: ${val} kg`, tone: 'success' }];
        }
        return {
          weightByDate: { ...s.weightByDate, [today]: val },
          xpTotal,
          toasts,
        };
      }),

    quickLogReduce: (catId) =>
      set((s) => {
        const cat = s.categories.find((c) => c.id === catId);
        if (!cat) return s;
        const today = todayISO();
        const end = Math.max(15, nowMins());
        const dur = cat.defaultMins || 15;
        const log: MomentLog = {
          id: uid(),
          categoryId: catId,
          date: today,
          startMin: Math.max(0, end - dur),
          endMin: end,
          count: cat.capUnit === 'count' ? 1 : null,
          trigger: 'Unplanned',
          note: '',
          createdAt: Date.now(),
        };
        const label = s.stealthMode ? cat.stealthName : cat.name;
        return {
          logs: [...s.logs, log],
          toasts: [...s.toasts.slice(-2), { id: uid(), message: `Logged ${label}`, tone: 'warn' }],
        };
      }),

    logUrgeResisted: (catId, trigger = 'Wave Beat') =>
      set((s) => {
        const today = todayISO();
        const urge: UrgeLog = {
          id: uid(),
          categoryId: catId,
          date: today,
          timestamp: Date.now(),
          trigger,
          resisted: true,
        };
        const awarded = awardXpInState(s.xpTotal, 20, 'Urge defeated', s.toasts);
        celebrateBurst();
        playSoftChime();
        return {
          urges: [...s.urges, urge],
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    stepDownCap: (catId) =>
      set((s) => {
        const cat = s.categories.find((c) => c.id === catId);
        if (!cat || (cat.dailyCap || 0) <= 0) return s;
        const step = cat.capUnit === 'mins' ? 5 : 1;
        const nextCap = Math.max(0, (cat.dailyCap || 0) - step);
        const label = s.stealthMode ? cat.stealthName : cat.name;
        const awarded = awardXpInState(
          s.xpTotal,
          15,
          `Lowered ${label} cap to ${nextCap}${cat.capUnit === 'mins' ? 'm' : ''}`,
          s.toasts
        );
        return {
          categories: s.categories.map((c) => (c.id === catId ? { ...c, dailyCap: nextCap } : c)),
          xpTotal: awarded.xpTotal,
          toasts: awarded.toasts,
        };
      }),

    requestToggleStealth: () => {
      const s = get();
      if (!s.stealthMode) {
        set((cur) => ({
          stealthMode: true,
          toasts: [...cur.toasts.slice(-2), { id: uid(), message: 'Stealth Mode ON', tone: 'success' }],
        }));
        return;
      }
      if (s.pinEnabled) {
        set({ sheet: { type: 'pin' } });
      } else {
        set((cur) => ({
          stealthMode: false,
          toasts: [...cur.toasts.slice(-2), { id: uid(), message: 'Stealth Mode OFF', tone: 'info' }],
        }));
      }
    },

    unlockStealthWithPin: (pin) => {
      const s = get();
      if (pin === s.pinCode) {
        set((cur) => ({
          stealthMode: false,
          sheet: { type: 'none' },
          toasts: [...cur.toasts.slice(-2), { id: uid(), message: 'Vault unlocked', tone: 'success' }],
        }));
        return true;
      }
      return false;
    },

    setPinLock: (enabled, pinCode) =>
      set((s) => ({
        pinEnabled: enabled,
        pinCode: pinCode && /^\d{4}$/.test(pinCode) ? pinCode : s.pinCode,
        stealthMode: enabled ? true : s.stealthMode,
        toasts: [
          ...s.toasts.slice(-2),
          { id: uid(), message: enabled ? '4-digit PIN lock enabled' : 'PIN lock disabled', tone: 'info' },
        ],
      })),

    updateSettings: (patch) => set((s) => ({ ...s, ...patch })),

    addCategory: ({ name, stealthName, group, color }) =>
      set((s) => {
        const clean = name.trim();
        if (!clean) return s;
        const nextCat: Category = {
          id: uid(),
          name: clean,
          stealthName: stealthName.trim() || clean,
          group,
          color: color || '#14b8a6',
          icon: group === 'reduce' ? 'shield' : 'target',
          mode: group === 'reduce' ? 'both' : 'time',
          isPrivate: group === 'reduce',
          dailyCap: group === 'reduce' ? 1 : null,
          capUnit: 'count',
          defaultMins: 15,
          targetMins: 30,
        };
        return {
          categories: [...s.categories, nextCat],
          toasts: [...s.toasts.slice(-2), { id: uid(), message: `Added "${clean}"`, tone: 'success' }],
        };
      }),

    updateCategory: (catId, patch) =>
      set((s) => ({
        categories: s.categories.map((c) => (c.id === catId ? { ...c, ...patch } : c)),
      })),

    toggleCategoryPrivate: (catId) =>
      set((s) => ({
        categories: s.categories.map((c) => (c.id === catId ? { ...c, isPrivate: !c.isPrivate } : c)),
      })),

    applyPg27Days: (rows, sourceLabel = 'PG2027', opts) => {
      if (rows.length === 0) return 0;
      const silent = Boolean(opts?.silent);
      let appliedCount = 0;

      skipAutoUndo = silent;
      try {
        set((s) => {
          const effectiveRows = silent
            ? rows.filter((row) => {
                const prev = s.pgSyncByDate[row.date];
                const curWatch = getWatch(s, row.date);
                const pgChanged =
                  !prev ||
                  prev.dutyHrs !== row.dutyHrs ||
                  prev.studyHrs !== row.studyHrs ||
                  prev.sleepHrs !== row.sleepHrs;
                const watchChanged =
                  (row.hrv !== undefined && curWatch.hrv !== row.hrv) ||
                  (row.rhr !== undefined && curWatch.rhr !== row.rhr) ||
                  (row.steps !== undefined && curWatch.steps !== row.steps);
                return pgChanged || watchChanged;
              })
            : rows;

          if (effectiveRows.length === 0) return s;
          appliedCount = effectiveRows.length;

          const targetDates = new Set(effectiveRows.map((r) => r.date));
          let nextLogs = s.logs.filter((l) => !(targetDates.has(l.date) && l.source === 'pg27'));
          const nextWatch = { ...s.watchByDate };
          const nextCheckins = { ...s.dailyCheckins };
          const nextPgSync: Record<string, PgSyncRecord> = { ...s.pgSyncByDate };

          for (const row of effectiveRows) {
            const built = buildPg27BlocksForDate(row);
            nextLogs = [...nextLogs, ...built.logs];
            const curWatch = getWatch({ watchByDate: nextWatch }, row.date);
            nextWatch[row.date] = {
              ...curWatch,
              ...built.watchPatch,
              sleep: curWatch.sleep || built.watchPatch.sleep || '',
              source: curWatch.source || `${sourceLabel} Sync`,
            };
            if (built.markAnkiDone) {
              const chk = ensureCheckin(nextCheckins, row.date);
              chk.core.anki_done = true;
              nextCheckins[row.date] = chk;
            }
            nextPgSync[row.date] = {
              dutyHrs: row.dutyHrs,
              studyHrs: row.studyHrs,
              sleepHrs: row.sleepHrs,
              syncedAt: Date.now(),
            };
          }

          if (silent) {
            return {
              logs: nextLogs,
              watchByDate: nextWatch,
              dailyCheckins: nextCheckins,
              pgSyncByDate: nextPgSync,
            };
          }

          const awarded = awardXpInState(
            s.xpTotal,
            Math.min(75, effectiveRows.length * 25),
            `Synced ${effectiveRows.length} day${effectiveRows.length > 1 ? 's' : ''} from ${sourceLabel}`,
            s.toasts
          );
          return {
            logs: nextLogs,
            watchByDate: nextWatch,
            dailyCheckins: nextCheckins,
            pgSyncByDate: nextPgSync,
            xpTotal: awarded.xpTotal,
            toasts: awarded.toasts,
          };
        });
      } finally {
        skipAutoUndo = false;
      }
      return appliedCount;
    },

    loadSampleWeek: () =>
      set((s) => {
        const today = todayISO();
        const demoLogs: MomentLog[] = [];
        const demoUrges: UrgeLog[] = [];
        const demoFood: FoodLog[] = [];
        const demoWater: Record<string, number> = {};
        const demoWatch: Record<string, WatchMetrics> = {};
        const demoPg: Record<string, PgSyncRecord> = {};
        const demoWeight: Record<string, number> = {};
        const demoDebriefs: Record<string, NightDebrief> = {};
        const demoCheckins: Record<string, DailyCheckin> = {};

        for (let offset = -13; offset <= 0; offset++) {
          const d = offsetDateISO(today, offset);
          const isToday = offset === 0;
          const capEnd = isToday ? Math.max(480, nowMins() - 10) : 1420;
          const roughDay = offset === -11 || offset === -6 || offset === -3;
          const sleepHrs = roughDay ? 5.2 : 7.3;

          const blocks = [
            { cat: 'sleep', s: 30, e: 30 + Math.round(sleepHrs * 60), trig: '', note: 'Synced from PG2027', src: 'pg27' },
            { cat: 'routine', s: 470, e: 510, trig: '', note: 'Brush, shower, 5m room tidy, skincare', src: '' },
            { cat: 'duty', s: 520, e: 850, trig: 'Focused', note: 'Synced from PG2027', src: 'pg27' },
            { cat: 'study', s: 900, e: roughDay ? 980 : 1050, trig: 'Focused', note: 'Synced from PG2027', src: 'pg27' },
            ...(!roughDay ? [{ cat: 'gym', s: 1065, e: 1125, trig: 'Focused', note: 'Barbell lift', src: '' }] : []),
            { cat: 'gang', s: 1140, e: 1200, trig: 'Social', note: 'Chai & unwind', src: '' },
            { cat: 'craft', s: 1215, e: 1245, trig: 'Focused', note: 'Acoustic guitar', src: '' },
            ...(roughDay ? [{ cat: 'cigs', s: 1320, e: 1330, count: 1, trig: 'Post-Duty', note: '', src: '' }] : []),
          ];

          for (const b of blocks) {
            if (b.s < capEnd) {
              const e = Math.min(b.e, capEnd);
              if (e > b.s) {
                demoLogs.push({
                  id: uid(),
                  categoryId: b.cat,
                  date: d,
                  startMin: b.s,
                  endMin: e,
                  count: (b as { count?: number }).count || null,
                  trigger: b.trig,
                  note: b.note,
                  source: b.src || undefined,
                  createdAt: Date.now() + offset * 86400000,
                });
              }
            }
          }

          const wins = offset >= -4 ? 2 : 1;
          for (let w = 0; w < wins; w++) {
            demoUrges.push({
              id: uid(),
              categoryId: w === 0 ? 'cigs' : 'private_reset',
              date: d,
              timestamp: Date.now() + offset * 86400000,
              trigger: w === 0 ? 'Post-Duty' : 'Late Night',
              resisted: true,
            });
          }

          demoPg[d] = {
            dutyHrs: 5.5,
            studyHrs: roughDay ? 1.3 : 2.5,
            sleepHrs,
            syncedAt: Date.now() + offset * 86400000,
          };

          demoWatch[d] = {
            move: roughDay ? 420 : 690 + (Math.abs(offset) % 3) * 30,
            exercise: roughDay ? 22 : 55,
            stand: roughDay ? 9 : 12,
            steps: roughDay ? 6400 : 10800 + (Math.abs(offset) % 4) * 400,
            sleep: sleepHrs,
            rhr: roughDay ? 64 : 56,
            hrv: roughDay ? 42 : 66,
            vo2: 47.2,
            spo2: 99,
            workoutDone: !roughDay,
            source: 'Apple Watch Sample',
          };

          demoWeight[d] = Number((75.4 - (offset + 13) * 0.08).toFixed(1));
          demoWater[d] = roughDay ? 5 : 8;
          demoCheckins[d] = {
            floor: roughDay
              ? { out_of_bed: true, brush_teeth: true, shower_bath: false, room_tidy: false, am_skincare: false, pm_skincare: false, eat_real_meal: true }
              : { out_of_bed: true, brush_teeth: true, shower_bath: true, room_tidy: true, am_skincare: true, pm_skincare: !isToday, eat_real_meal: true },
            micro: roughDay
              ? { zone_trash: true }
              : { zone_bed: true, zone_desk: true, zone_trash: true, zone_laundry: true, am_cleanser: true, am_vitc: true, am_dam: true, am_spf: true, pm_cleanser: !isToday, pm_moist: !isToday },
            presence: roughDay
              ? { guitar_edge: true }
              : { social_courage: true, calm_composure: true, guitar_edge: true, sharp_mind: offset % 2 === 0, present_offline: true },
            core: { anki_done: true, gym_lift: !roughDay, builder_rep: offset % 2 === 0, phone_away: !roughDay, zero_autopilot: !roughDay },
            mood: roughDay ? 2 : offset >= -2 ? 4 : 3,
            note: roughDay ? 'Heavy post-duty day — kept Low-Battery Floor going.' : 'Clean morning, room tidy, stayed sharp.',
            edgeIdx: Math.abs(offset) % DAILY_EDGE_REPS.length,
            edgeDone: !roughDay,
          };

          if (offset === -1) {
            demoDebriefs[d] = {
              win: 'Showered, tidied hostel desk, hit protein goal.',
              lesson: 'Put phone on desk charger before 12:30 AM.',
              tomorrowLock: 'Feet on floor → Cold water → 5-Min Get-Up Reset before touching phone',
              completedAt: Date.now() - 36000000,
            };
          }

          if (isToday) {
            demoFood.push(
              { id: uid(), date: d, name: '4 Boiled Eggs + 2 Toast', slot: 'Breakfast', kcal: 420, p: 28, c: 32, f: 20, createdAt: Date.now() - 18000000 },
              { id: uid(), date: d, name: 'Signature Power Shake', slot: 'Post-Workout', kcal: 720, p: 38, c: 84, f: 24, createdAt: Date.now() - 7200000 },
              { id: uid(), date: d, name: 'Tandoori Chicken (Half)', slot: 'Dinner', kcal: 480, p: 52, c: 8, f: 24, createdAt: Date.now() - 1800000 }
            );
          }
        }

        return {
          logs: demoLogs,
          urges: demoUrges,
          foodLogs: demoFood,
          waterByDate: demoWater,
          watchByDate: demoWatch,
          pgSyncByDate: demoPg,
          weightByDate: demoWeight,
          debriefsByDate: demoDebriefs,
          dailyCheckins: demoCheckins,
          xpTotal: 1840,
          isDemoMode: true,
          toasts: [...s.toasts.slice(-2), { id: uid(), message: '14-day sample loaded across all tabs', tone: 'info' }],
        };
      }),

    clearDemoData: () =>
      set((s) => ({
        logs: [],
        urges: [],
        foodLogs: [],
        waterByDate: {},
        watchByDate: {},
        pgSyncByDate: {},
        weightByDate: {},
        debriefsByDate: {},
        morningLockDoneByDate: {},
        dailyCheckins: {},
        xpTotal: 0,
        isDemoMode: false,
        toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Demo data cleared', tone: 'info' }],
      })),

    resetAllData: () => {
      stopAmbientAudio();
      set((s) => ({
        ...createDefaultPersistedState(),
        categories: s.categories,
        history: s.history,
        ambientMode: 'off',
        rescueRunning: false,
        rescueStartedAt: null,
        sheet: { type: 'none' },
        toasts: [{ id: uid(), message: 'All logs reset cleanly', tone: 'warn' }],
      }));
    },

    importBackupState: (parsed) =>
      set((s) => ({
        ...s,
        ...parsed,
        history: Array.isArray(parsed.history) ? parsed.history : s.history,
        selectedDate: todayISO(),
        sheet: { type: 'none' },
        toasts: [
          ...s.toasts.slice(-2),
          { id: uid(), message: `Restored ${parsed.logs.length} moments`, tone: 'success' },
        ],
      })),

    mergeCloudState: (remote, syncIso) => {
      skipAutoUndo = true;
      try {
        set((s) => ({
          ...s,
          ...remote,
          history: Array.isArray(remote.history) && remote.history.length > 0 ? remote.history : s.history,
          selectedDate: todayISO(),
          lastCloudSyncAt: syncIso,
          toasts: [...s.toasts.slice(-2), { id: uid(), message: 'Cloud state synced', tone: 'success' }],
        }));
      } finally {
        skipAutoUndo = false;
      }
    },

    setLastCloudSyncAt: (iso) => set({ lastCloudSyncAt: iso }),
    setCloudEmail: (email) => set({ cloudEmail: email }),

    undoLast: () => {
      const top = get().undoStack[0];
      if (!top) return false;
      return get().undoById(top.id);
    },

    undoById: (undoId) => {
      const s = get();
      const idx = s.undoStack.findIndex((u) => u.id === undoId);
      if (idx < 0) return false;
      const target = s.undoStack[idx];
      const restoredSnap = JSON.parse(JSON.stringify(target.snap)) as UndoSlice;
      const candidate: DayPulseStore = { ...s, ...restoredSnap };
      const nextSnap = snapshotState(extractPersistedSlice(candidate));
      const events = diffSnapshots(prevSnap, nextSnap);
      prevSnap = nextSnap;
      const nextHistory = appendHistoryEntries(s.history, events);
      const nextUndoStack = s.undoStack.slice(idx + 1);
      rawSet({
        ...restoredSnap,
        history: nextHistory,
        undoStack: nextUndoStack,
        toasts: [
          ...s.toasts.filter((t) => t.undoId !== undoId).slice(-2),
          { id: uid(), message: `Undid: ${target.label}`, tone: 'info' },
        ],
      });
      return true;
    },

    revertHistoryEntry: (entryId) => {
      const s = get();
      const entry = s.history.find((h) => h.id === entryId);
      if (!entry || !entry.hasRevert) return false;
      const patch = applySingleEntryRevert(extractPersistedSlice(s), entry);
      if (!patch) return false;
      const label = entry.isPrivate && entry.stealthTitle ? entry.stealthTitle : entry.title;
      set((cur) => ({
        ...patch,
        toasts: [
          ...cur.toasts.slice(-2),
          { id: uid(), message: `Restored: ${label}`, tone: 'info' },
        ],
      }));
      return true;
    },
  };
});

// Debounced persistence to localStorage + immediate flush on tab hide/unload
let persistTimer: ReturnType<typeof setTimeout> | null = null;
function writePersistedNow(state: DayPulseStore) {
  try {
    const slice = extractPersistedSlice(state);
    slice.updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // ignore storage quota / private mode
  }
}

useDayPulseStore.subscribe((state) => {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => writePersistedNow(state), 150);
});

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => writePersistedNow(useDayPulseStore.getState()));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writePersistedNow(useDayPulseStore.getState());
  });
}
