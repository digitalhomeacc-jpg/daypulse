/* DayPulse — Module 2: Persistent Store, Date/Time Utilities, XP & Modals */
'use strict';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function offsetDateISO(baseISO, deltaDays) {
  const p = baseISO.split('-').map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatNiceDate(iso) {
  const p = iso.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function minsToHHMM(mins) {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  if (clamped === 1440) return '23:59';
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function hhmmToMins(str) {
  if (!str || !str.includes(':')) return 0;
  const [h, m] = str.split(':').map(Number);
  return Math.max(0, Math.min(1439, (h || 0) * 60 + (m || 0)));
}

function formatDuration(totalMins) {
  const m = Math.max(0, Math.round(totalMins));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h === 0 ? `${rem}m` : `${h}h ${rem}m`;
}

function nowMins() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function uid() {
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let state = {
  stealthMode: true,
  pinEnabled: false,
  pinCode: '1234',
  activeTab: 'ideal',
  dayMode: 'floor', // 'floor' (Low-Battery Day) | 'build' (Full-Build Day)
  selectedDate: todayISO(),
  timelineFilter: 'all',
  taperCatId: 'cigs',
  activeSession: null,
  categories: getDefaultCategories(),
  logs: [],
  urges: [],
  xpTotal: 0,
  manifesto: 'First win the basics: out of bed, clean body, tidy room, simple skincare, real food. Then build the sharp, grounded, personality-maxxed version of myself one honest day at a time.',
  proteinGoal: 130,
  calorieGoal: 2400,
  moveGoal: 650,
  unitCostInr: 20,
  targetWeightKg: '',
  dailyCheckins: {}, // { [iso]: { floor: {}, micro: {}, presence: {}, core: {}, mood: null, note: '', edgeIdx: 0, edgeDone: false } }
  foodLogs: [],
  customFoodPresets: [],
  waterByDate: {},
  watchByDate: {},
  weightByDate: {},  // { [iso]: number }
  pgSyncByDate: {},  // { [iso]: { dutyHrs, studyHrs, sleepHrs, syncedAt } }
  debriefsByDate: {}, // { [iso]: { win, lesson, tomorrowLock, completedAt } }
  morningLockDoneByDate: {},
  isDemoMode: false
};

let liveInterval = null;
let liveSprintEndTs = null;
let urgeInterval = null;
let urgeSecondsLeft = 90;
let urgeRunning = false;
let rescueInterval = null;
let rescueSecondsLeft = 300;
let rescueRunning = false;
let sosSighInterval = null;
let sosSighRunning = false;
let sosActionIdx = 0;
let pinBuffer = '';
let pendingConfirmCallback = null;

// Offline Web Audio Ambient Engine
let audioCtx = null;
let ambientNode = null;
let ambientGain = null;
let ambientMode = 'off';

let chartRadar = null;
let chartAllocation = null;
let chartWeekly = null;
let chartTaper = null;
let chartTrajectory = null;
let chartWeight = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.categories)) {
        state = Object.assign({}, state, parsed);
        if (!Array.isArray(state.customFoodPresets)) state.customFoodPresets = [];
        if (!state.weightByDate) state.weightByDate = {};
        if (!state.debriefsByDate) state.debriefsByDate = {};
        if (!state.morningLockDoneByDate) state.morningLockDoneByDate = {};
        state.selectedDate = todayISO();
        if (state.pinEnabled) state.stealthMode = true;
      }
    }
  } catch (err) {}
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {}
}

function getDailyCheckin(iso) {
  if (!state.dailyCheckins[iso]) {
    const dayNum = Number(iso.replace(/-/g, '')) || 0;
    state.dailyCheckins[iso] = {
      floor: {},
      presence: {},
      core: {},
      mood: null,
      note: '',
      edgeIdx: dayNum % DAILY_EDGE_REPS.length,
      edgeDone: false
    };
  }
  if (!state.dailyCheckins[iso].floor) state.dailyCheckins[iso].floor = {};
  if (!state.dailyCheckins[iso].micro) state.dailyCheckins[iso].micro = {};
  return state.dailyCheckins[iso];
}

function getWatchData(iso) {
  if (!state.watchByDate[iso]) {
    state.watchByDate[iso] = {
      move: '', exercise: '', stand: '', steps: '',
      sleep: '', rhr: '', hrv: '', vo2: '', spo2: '',
      workoutDone: false, source: ''
    };
  }
  return state.watchByDate[iso];
}

function getCat(id) {
  return state.categories.find(c => c.id === id) || state.categories[0];
}

function catDisplayName(cat) {
  if (!cat) return 'Activity';
  return state.stealthMode ? (cat.stealthName || cat.name) : cat.name;
}

function celebrateBurst() {
  if (typeof confetti === 'function') {
    try {
      confetti({
        particleCount: 40,
        spread: 55,
        origin: { y: 0.74 },
        colors: ['#10b981', '#38bdf8', '#f59e0b', '#f4f4f5']
      });
    } catch (e) {}
  }
}

function getCurrentTier(xp) {
  let current = EVOLUTION_TIERS[0];
  for (let i = 0; i < EVOLUTION_TIERS.length; i++) {
    if (xp >= EVOLUTION_TIERS[i].minXp) current = EVOLUTION_TIERS[i];
  }
  return current;
}

function getNextTier(xp) {
  for (let i = 0; i < EVOLUTION_TIERS.length; i++) {
    if (xp < EVOLUTION_TIERS[i].minXp) return EVOLUTION_TIERS[i];
  }
  return null;
}

function awardXP(amount, reason) {
  const prevTier = getCurrentTier(state.xpTotal);
  state.xpTotal = Math.max(0, (state.xpTotal || 0) + amount);
  const newTier = getCurrentTier(state.xpTotal);
  if (newTier.level > prevTier.level) {
    celebrateBurst();
    showToast(`LEVEL UP · Lv ${newTier.level} ${newTier.name}`, 'success');
  } else if (reason && amount > 0) {
    showToast(`+${amount} XP · ${reason}`, 'success');
  }
}

function showToast(message, tone = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    info: 'bg-base-850 border-zinc-700 text-zinc-100',
    success: 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100',
    warn: 'bg-amber-950/95 border-amber-500/40 text-amber-100',
    danger: 'bg-rose-950/95 border-rose-500/40 text-rose-100'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl transition-all duration-300 ${colors[tone] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 250);
  }, 2800);
}

function openConfirm(title, message, onOk) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  pendingConfirmCallback = onOk;
  openModal('modal-confirm');
}

function closeModal(id) {
  if (id === 'modal-sos') stopSosSigh();
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('flex');
}

function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('flex');
}
