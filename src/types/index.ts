export type TabId = 'today' | 'now' | 'health' | 'control' | 'insights';
export type NowSubTab = 'live' | 'timeline';
export type DayMode = 'floor' | 'build';
export type CategoryGroup = 'productive' | 'social' | 'essential' | 'reduce';
export type CategoryMode = 'time' | 'count' | 'both';
export type CapUnit = 'mins' | 'count';
export type AmbientMode = 'off' | 'brown' | 'rain' | 'drone';

export interface Category {
  id: string;
  name: string;
  stealthName: string;
  group: CategoryGroup;
  color: string;
  icon: string;
  mode: CategoryMode;
  isPrivate: boolean;
  dailyCap: number | null;
  capUnit: CapUnit;
  defaultMins: number;
  targetMins: number;
}

export interface MomentLog {
  id: string;
  categoryId: string;
  date: string; // YYYY-MM-DD
  startMin: number; // 0-1439
  endMin: number; // 1-1440
  count: number | null;
  trigger: string;
  note: string;
  source?: string;
  createdAt: number;
}

export interface UrgeLog {
  id: string;
  categoryId: string;
  date: string;
  timestamp: number;
  trigger: string;
  resisted: boolean;
}

export interface DailyCheckin {
  floor: Record<string, boolean>;
  micro: Record<string, boolean>;
  presence: Record<string, boolean>;
  core: Record<string, boolean>;
  mood: number | null;
  note: string;
  edgeIdx: number;
  edgeDone: boolean;
}

export interface FoodLog {
  id: string;
  date: string;
  name: string;
  slot: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  createdAt: number;
}

export interface FoodPreset {
  id: string;
  name: string;
  desc: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  slot: string;
}

export interface WatchMetrics {
  move: number | '';
  exercise: number | '';
  stand: number | '';
  steps: number | '';
  sleep: number | '';
  rhr: number | '';
  hrv: number | '';
  vo2: number | '';
  spo2: number | '';
  workoutDone: boolean;
  source: string;
  updatedAt?: number;
}

export interface PgSyncRecord {
  dutyHrs: number;
  studyHrs: number;
  sleepHrs: number;
  syncedAt: number;
}

export interface NightDebrief {
  win: string;
  lesson: string;
  tomorrowLock: string;
  completedAt: number;
}

export interface ActiveSession {
  id: string;
  categoryId: string;
  startTs: number;
  date: string;
  sprintEndTs: number | null;
}

export type HistoryKind =
  | 'floor'
  | 'moment'
  | 'meal'
  | 'health'
  | 'control'
  | 'debrief'
  | 'pg27'
  | 'settings'
  | 'other';

export type HistoryAction = 'create' | 'done' | 'edit' | 'delete' | 'undone' | 'bulk';

export interface HistoryEntry {
  id: string;
  at: string;
  key: string;
  kind: HistoryKind;
  action: HistoryAction;
  title: string;
  stealthTitle?: string;
  sub?: string;
  catId?: string;
  isPrivate?: boolean;
  before: Record<string, string | null> | null;
  after: Record<string, string | null> | null;
  privateFields?: string[];
  n?: number;
  revertData?: unknown;
  hasRevert?: boolean;
}

export interface DayPulsePersistedState {
  stealthMode: boolean;
  pinEnabled: boolean;
  pinCode: string;
  activeTab: TabId;
  nowSubTab: NowSubTab;
  dayMode: DayMode;
  selectedDate: string;
  timelineFilter: string;
  taperCatId: string;
  activeSession: ActiveSession | null;
  categories: Category[];
  logs: MomentLog[];
  urges: UrgeLog[];
  xpTotal: number;
  manifesto: string;
  proteinGoal: number;
  calorieGoal: number;
  moveGoal: number;
  unitCostInr: number;
  targetWeightKg: string;
  syncPrivateNotes: boolean;
  dailyCheckins: Record<string, DailyCheckin>;
  foodLogs: FoodLog[];
  customFoodPresets: FoodPreset[];
  waterByDate: Record<string, number>;
  watchByDate: Record<string, WatchMetrics>;
  weightByDate: Record<string, number>;
  pgSyncByDate: Record<string, PgSyncRecord>;
  debriefsByDate: Record<string, NightDebrief>;
  morningLockDoneByDate: Record<string, boolean>;
  history: HistoryEntry[];
  isDemoMode: boolean;
  updatedAt?: number;
}

export type SheetPayload =
  | { type: 'none' }
  | { type: 'debrief' }
  | { type: 'sos' }
  | { type: 'pg-sync' }
  | { type: 'health-sync' }
  | { type: 'pin' }
  | { type: 'manifesto' }
  | { type: 'settings'; recovery?: boolean }
  | { type: 'history'; filterKey?: string }
  | {
      type: 'log';
      editLog?: MomentLog;
      date?: string;
      startMin?: number;
      endMin?: number;
      categoryId?: string;
    }
  | {
      type: 'confirm';
      title: string;
      message: string;
      confirmLabel?: string;
      tone?: 'danger' | 'primary';
      onConfirm: () => void;
    };

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warn' | 'danger';
  undoId?: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseAccount {
  uid: string;
  email: string;
  token: string;
  refresh: string;
  exp: number;
}
