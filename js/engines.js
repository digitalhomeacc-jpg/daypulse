/* DayPulse — Module 3: Behavioral Engines, Timers, Web Audio & Analytics */
'use strict';

// ===================== 5-MINUTE GET-UP & ROOM RESCUE TIMER =====================
function stopRescueTimer() {
  if (rescueInterval) { clearInterval(rescueInterval); rescueInterval = null; }
  rescueRunning = false;
}

function finishRescueReset() {
  stopRescueTimer();
  document.getElementById('rescue-active-bar').classList.add('hidden');
  document.getElementById('rescue-btn-label').textContent = '5-Min Get-Up Reset';
  const c = getDailyCheckin(todayISO());
  let newlyChecked = 0;
  ['out_of_bed', 'brush_teeth', 'room_tidy'].forEach(id => {
    if (!c.floor[id]) { c.floor[id] = true; newlyChecked++; }
  });
  awardXP(newlyChecked > 0 ? 40 : 15, '5-Min Reset crushed');
  celebrateBurst();
  saveState();
  renderAll();
}

function toggleRescueTimer() {
  const bar = document.getElementById('rescue-active-bar');
  const label = document.getElementById('rescue-btn-label');

  if (rescueRunning) {
    stopRescueTimer();
    bar.classList.add('hidden');
    label.textContent = '5-Min Get-Up Reset';
    rescueSecondsLeft = 300;
    return;
  }

  rescueRunning = true;
  rescueSecondsLeft = 300;
  bar.classList.remove('hidden');
  label.textContent = 'Stop Reset';

  const tick = () => {
    const m = Math.floor(rescueSecondsLeft / 60);
    const s = rescueSecondsLeft % 60;
    document.getElementById('rescue-clock').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    const stepIdx = Math.min(4, Math.floor((300 - rescueSecondsLeft) / 60));
    const step = RESCUE_STEPS[stepIdx];
    document.getElementById('rescue-step-badge').textContent = `Minute ${stepIdx + 1} of 5`;
    document.getElementById('rescue-step-title').textContent = step.title;
    document.getElementById('rescue-step-sub').textContent = step.sub;

    if (rescueSecondsLeft <= 0) {
      finishRescueReset();
      return;
    }
    rescueSecondsLeft -= 1;
  };

  tick();
  rescueInterval = setInterval(tick, 1000);
}

// ===================== WEB AUDIO AMBIENT FOCUS & CHIME ENGINE =====================
function ensureAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    try { audioCtx.resume(); } catch (e) {}
  }
  return audioCtx;
}

function playSoftChime() {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 1.15);
  } catch (e) {}
}

function stopAmbientAudio() {
  if (ambientNode) {
    try { ambientNode.stop ? ambientNode.stop() : ambientNode.disconnect(); } catch (e) {}
    ambientNode = null;
  }
  if (ambientGain) {
    try { ambientGain.disconnect(); } catch (e) {}
    ambientGain = null;
  }
}

function setAmbientMode(mode) {
  stopAmbientAudio();
  ambientMode = mode || 'off';
  document.querySelectorAll('.amb-pill').forEach(b => b.setAttribute('data-active', b.dataset.ambient === ambientMode ? 'true' : 'false'));
  const statusEl = document.getElementById('ambient-status-text');

  if (ambientMode === 'off') {
    if (statusEl) statusEl.textContent = 'Synthesized on-device for deep study, sleep, or late-night grounding';
    return;
  }

  try {
    const ctx = ensureAudioCtx();
    if (!ctx) { showToast('Audio not supported in this browser', 'warn'); return; }
    const volEl = document.getElementById('input-ambient-vol');
    const vol = volEl ? Number(volEl.value) || 0.16 : 0.16;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(vol, ctx.currentTime);
    masterGain.connect(ctx.destination);
    ambientGain = masterGain;

    if (ambientMode === 'brown' || ambientMode === 'rain') {
      const bufSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        if (ambientMode === 'brown') {
          data[i] = (lastOut + (0.02 * white)) / 1.02;
          lastOut = data[i];
          data[i] *= 3.2;
        } else {
          data[i] = (lastOut * 0.85) + (white * 0.15);
          lastOut = data[i];
          data[i] *= 1.6;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = ambientMode === 'brown' ? 'lowpass' : 'bandpass';
      filter.frequency.setValueAtTime(ambientMode === 'brown' ? 320 : 950, ctx.currentTime);
      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      ambientNode = src;
      if (statusEl) statusEl.textContent = ambientMode === 'brown' ? 'Playing: Deep Brown Noise (calms racing thoughts & study focus)' : 'Playing: Soft Rain Texture (on-device)';
    } else if (ambientMode === 'drone') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine'; osc1.frequency.setValueAtTime(110, ctx.currentTime);
      osc2.type = 'triangle'; osc2.frequency.setValueAtTime(164.81, ctx.currentTime);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, ctx.currentTime);
      const subGain = ctx.createGain(); subGain.gain.setValueAtTime(0.35, ctx.currentTime);
      osc1.connect(lp); osc2.connect(lp); lp.connect(subGain); subGain.connect(masterGain);
      osc1.start(); osc2.start();
      ambientNode = { stop: () => { try { osc1.stop(); osc2.stop(); } catch (e) {} } };
      if (statusEl) statusEl.textContent = 'Playing: Warm Grounding Hum (110Hz harmonic)';
    }
  } catch (e) {
    showToast('Tap again to start browser audio', 'info');
  }
}

// ===================== READINESS, STREAKS, PROOF & PATTERNS ENGINE =====================
function computeReadiness(iso) {
  const w = getWatchData(iso);
  const sleepLogs = logsForDate(iso).filter(l => l.categoryId === 'sleep').reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
  const sleep = Number(w.sleep) || sleepLogs || 0;
  const hrv = Number(w.hrv) || 0;
  const rhr = Number(w.rhr) || 0;
  const spo2 = Number(w.spo2) || 0;
  if (!sleep && !hrv && !rhr) return { score: null, zone: 'No Data', advice: 'Import Apple Watch metrics or sync PG2027 sleep to compute training readiness.', color: '#a1a1aa' };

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

  if (score >= 80) return { score, zone: 'Prime · Push Heavy', advice: 'Recovery looks strong — great day for a heavy barbell lift and deep study blocks.', color: '#10b981' };
  if (score >= 60) return { score, zone: 'Moderate · Steady', advice: 'Solid footing — train moderate volume, prioritize protein, and protect tonight’s sleep.', color: '#f59e0b' };
  return { score, zone: 'Low · Recover First', advice: 'Body is taxed (post-duty / low sleep). Stick to Low-Battery Floor, walk 15 mins, and sleep early.', color: '#f43f5e' };
}

function computeFloorStreaks() {
  const today = todayISO();
  let current = 0, best = 0, running = 0;
  // Look back 45 days
  for (let i = -44; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    const c = state.dailyCheckins[iso];
    const doneFloor = c && c.floor ? FLOOR_ITEMS.filter(it => c.floor[it.id]).length : 0;
    const won = doneFloor >= 5; // 5+ of 7 floor items counts as Floor Won
    if (won) { running++; if (running > best) best = running; }
    else if (i < 0) { running = 0; }
  }
  // Current streak from today or yesterday backward
  const todayC = state.dailyCheckins[today];
  const todayWon = todayC && todayC.floor && FLOOR_ITEMS.filter(it => todayC.floor[it.id]).length >= 5;
  let idx = todayWon ? 0 : -1;
  while (idx >= -44) {
    const iso = offsetDateISO(today, idx);
    const c = state.dailyCheckins[iso];
    const doneFloor = c && c.floor ? FLOOR_ITEMS.filter(it => c.floor[it.id]).length : 0;
    if (doneFloor >= 5) { current++; idx--; } else break;
  }
  return { current, best };
}

function computeProofBadges() {
  const today = todayISO();
  const streaks = computeFloorStreaks();
  const anyFloorWin = Object.values(state.dailyCheckins).some(c => c && c.floor && FLOOR_ITEMS.filter(it => c.floor[it.id]).length >= 5);
  const totalResisted = state.urges.length;
  const anyPgSync = Object.keys(state.pgSyncByDate).length > 0;
  // Max single-day protein
  const protByDate = {};
  state.foodLogs.forEach(f => { protByDate[f.date] = (protByDate[f.date] || 0) + (Number(f.p) || 0); });
  const maxProt = Object.values(protByDate).reduce((m, v) => Math.max(m, v), 0);
  const todayScores = computePillarScores(today);
  const anyPeakBuild = todayScores.buildScore >= 70 || Object.keys(state.dailyCheckins).some(d => computePillarScores(d).buildScore >= 70);

  return [
    { id: 'b_floor', title: 'Floor Won', sub: '5+/7 basics in a day', icon: 'sun', unlocked: anyFloorWin },
    { id: 'b_streak', title: '3-Day Floor', sub: '3 consecutive Floor wins', icon: 'flame', unlocked: streaks.best >= 3 },
    { id: 'b_protein', title: '100g+ Fuel', sub: 'Hit 100g+ protein day', icon: 'utensils', unlocked: maxProt >= 100 },
    { id: 'b_pg', title: 'PG2027 Sync', sub: 'Connected duty/sleep', icon: 'link', unlocked: anyPgSync },
    { id: 'b_urge', title: '5 Urges Beat', sub: 'Outlasted 5 impulses', icon: 'shield-check', unlocked: totalResisted >= 5 },
    { id: 'b_build', title: '70% Full Build', sub: 'High-agency build day', icon: 'trophy', unlocked: anyPeakBuild }
  ];
}

function computeReclaimed7d() {
  const today = todayISO();
  const dates = [];
  for (let i = -6; i <= 0; i++) dates.push(offsetDateISO(today, i));
  const unitCost = Math.max(0, Number(state.unitCostInr) || 20);
  const weekUrges = state.urges.filter(u => dates.includes(u.date));
  // Units saved from urges resisted + days with logged activity staying below cigarette/J cap
  let unitsSaved = weekUrges.length;
  let minsReclaimed = weekUrges.length * 18;
  const countCats = state.categories.filter(c => c.group === 'reduce' && c.capUnit === 'count' && (c.dailyCap || 0) > 0);
  dates.forEach(d => {
    const hasDay = logsForDate(d).length > 0 || Boolean(state.dailyCheckins[d]);
    if (!hasDay) return;
    countCats.forEach(c => {
      const used = computeHabitTodayUsage(c.id, d);
      if (used < c.dailyCap) {
        const saved = c.dailyCap - used;
        unitsSaved += saved;
        minsReclaimed += saved * (c.defaultMins || 12);
      }
    });
  });
  return { money: Math.round(unitsSaved * unitCost), hours: Number((minsReclaimed / 60).toFixed(1)), unitsSaved };
}

function computePersonalPatterns() {
  const today = todayISO();
  const dates = [];
  for (let i = -13; i <= 0; i++) dates.push(offsetDateISO(today, i));
  const reduceIds = new Set(state.categories.filter(c => c.group === 'reduce').map(c => c.id));

  // 1. Sleep vs Slips
  let lowSleepSlips = [], goodSleepSlips = [];
  // 2. Floor vs Mood
  let floorWonMoods = [], floorLowMoods = [];
  // 3. Peak hour
  const hourCounts = new Array(24).fill(0);

  dates.forEach(d => {
    const dayLogs = logsForDate(d);
    const slips = dayLogs.filter(l => reduceIds.has(l.categoryId)).reduce((s, l) => s + (l.count || 1), 0);
    dayLogs.filter(l => reduceIds.has(l.categoryId)).forEach(l => {
      const hr = Math.min(23, Math.max(0, Math.floor(l.startMin / 60)));
      hourCounts[hr] += (l.count || 1);
    });
    const w = getWatchData(d);
    const sleepLogHrs = dayLogs.filter(l => l.categoryId === 'sleep').reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
    const sleepHrs = Number(w.sleep) || sleepLogHrs || 0;
    if (sleepHrs > 0) {
      if (sleepHrs < 6.5) lowSleepSlips.push(slips);
      else goodSleepSlips.push(slips);
    }
    const c = state.dailyCheckins[d];
    if (c && c.mood !== null) {
      const doneF = c.floor ? FLOOR_ITEMS.filter(it => c.floor[it.id]).length : 0;
      if (doneF >= 5) floorWonMoods.push(c.mood);
      else floorLowMoods.push(c.mood);
    }
  });

  const avg = arr => arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1) : null;
  const maxHrVal = Math.max(...hourCounts);
  const peakHr = maxHrVal > 0 ? hourCounts.indexOf(maxHrVal) : -1;

  const cards = [];
  const lowAvg = avg(lowSleepSlips), goodAvg = avg(goodSleepSlips);
  cards.push({
    label: 'Sleep → Self-Control',
    tone: 'text-indigo-300',
    value: (lowAvg !== null && goodAvg !== null)
      ? `${goodAvg} slips on 6.5h+ sleep vs ${lowAvg} on short sleep`
      : (goodAvg !== null ? `Averaging ${goodAvg} watchlist logs on 6.5h+ sleep days` : 'Log or sync PG2027 sleep for 3+ days to uncover your sleep threshold')
  });

  const fHigh = avg(floorWonMoods), fLow = avg(floorLowMoods);
  cards.push({
    label: 'Basics Floor → Headspace',
    tone: 'text-emerald-300',
    value: (fHigh !== null && fLow !== null)
      ? `Headspace averages ${fHigh}/5 on Floor-won days vs ${fLow}/5 when skipped`
      : (fHigh !== null ? `Headspace averages ${fHigh}/5 when you win The Floor` : 'Check in your mood + Floor to see how hygiene & room tidy lift mood')
  });

  cards.push({
    label: 'Peak Slip Window',
    tone: 'text-rose-300',
    value: peakHr >= 0
      ? `Highest vulnerability around ${String(peakHr).padStart(2, '0')}:00–${String((peakHr + 1) % 24).padStart(2, '0')}:00 (${maxHrVal} logs) — pre-plan a reset before this hour`
      : 'No watchlist slip window detected yet — clean slate'
  });

  const pgCount = Object.keys(state.pgSyncByDate).length;
  const totalDuty = Object.values(state.pgSyncByDate).reduce((s, p) => s + (Number(p.dutyHrs) || 0), 0);
  const totalStudy = Object.values(state.pgSyncByDate).reduce((s, p) => s + (Number(p.studyHrs) || 0), 0);
  cards.push({
    label: 'PG2027 Load Balance',
    tone: 'text-sky-300',
    value: pgCount > 0
      ? `Avg ${(totalDuty / pgCount).toFixed(1)}h duty + ${(totalStudy / pgCount).toFixed(1)}h study across ${pgCount} synced day${pgCount > 1 ? 's' : ''}`
      : 'Sync Duty, Study & Sleep from PG2027 to track workload vs recovery'
  });

  return { cards, hourCounts, peakHr, maxHrVal };
}

// ===================== SOS PHYSIOLOGICAL SIGH & DEBRIEF HELPERS =====================
function stopSosSigh() {
  if (sosSighInterval) { clearInterval(sosSighInterval); sosSighInterval = null; }
  sosSighRunning = false;
  const btn = document.getElementById('btn-sos-sigh-toggle');
  if (btn) btn.textContent = 'Start 5 Sighs';
}

function toggleSosSigh() {
  const ring = document.getElementById('sos-sigh-ring');
  const phaseEl = document.getElementById('sos-sigh-phase');
  const cycEl = document.getElementById('sos-sigh-cycle');
  const btn = document.getElementById('btn-sos-sigh-toggle');

  if (sosSighRunning) {
    stopSosSigh();
    phaseEl.textContent = 'Paused';
    ring.style.transform = 'scale(0.72)';
    return;
  }
  sosSighRunning = true;
  btn.textContent = 'Stop Sighs';
  let sec = 0;
  const totalCycles = 5;
  const cycleLen = 10; // 0-2 Inhale 1, 3 Top-up Inhale, 4-9 Long Exhale

  const tick = () => {
    const cycleNum = Math.floor(sec / cycleLen) + 1;
    if (cycleNum > totalCycles) {
      stopSosSigh();
      phaseEl.textContent = 'Calmer ✓';
      cycEl.textContent = '5 / 5';
      ring.style.transform = 'scale(0.84)';
      playSoftChime();
      return;
    }
    const inCycle = sec % cycleLen;
    cycEl.textContent = `${cycleNum} / ${totalCycles}`;
    if (inCycle < 3) { phaseEl.textContent = 'Inhale 1'; ring.style.transform = 'scale(0.96)'; }
    else if (inCycle === 3) { phaseEl.textContent = 'Top-Up +'; ring.style.transform = 'scale(1.10)'; }
    else { phaseEl.textContent = 'Long Exhale'; ring.style.transform = 'scale(0.66)'; }
    sec++;
  };
  tick();
  sosSighInterval = setInterval(tick, 1000);
}

function openSosModal() {
  sosActionIdx = Math.floor(Math.random() * SOS_MICRO_ACTIONS.length);
  document.getElementById('sos-action-text').textContent = SOS_MICRO_ACTIONS[sosActionIdx];
  document.getElementById('sos-sigh-phase').textContent = 'Ready';
  document.getElementById('sos-sigh-cycle').textContent = '0 / 5';
  openModal('modal-sos');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openDebriefModal() {
  const today = todayISO();
  const c = getDailyCheckin(today);
  const doneF = FLOOR_ITEMS.filter(it => c.floor[it.id]).length;
  const prot = state.foodLogs.filter(f => f.date === today).reduce((s, f) => s + (Number(f.p) || 0), 0);
  const urgesToday = state.urges.filter(u => u.date === today).length;
  const stats = computeDayStats(today);

  document.getElementById('debrief-scoreboard').innerHTML = `
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800"><div class="text-[10px] text-zinc-500">Floor</div><div class="text-sm font-bold text-emerald-400">${doneF}/${FLOOR_ITEMS.length}</div></div>
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800"><div class="text-[10px] text-zinc-500">Protein</div><div class="text-sm font-bold text-white">${prot}g</div></div>
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800"><div class="text-[10px] text-zinc-500">Mapped</div><div class="text-sm font-bold text-sky-400">${formatDuration(stats.totalMins)}</div></div>
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800"><div class="text-[10px] text-zinc-500">Urges Beat</div><div class="text-sm font-bold text-amber-400">${urgesToday}</div></div>
  `;
  const cur = state.debriefsByDate[today] || {};
  document.getElementById('debrief-win').value = cur.win || '';
  document.getElementById('debrief-lesson').value = cur.lesson ? (state.stealthMode ? '' : cur.lesson) : '';
  document.getElementById('debrief-tomorrow-lock').value = cur.tomorrowLock || '';
  openModal('modal-debrief');
}

// ===================== 5-AXIS SCORING (FLOOR-AWARE) =====================
function computePillarScores(iso) {
  const dayLogs = logsForDate(iso);
  const checkin = getDailyCheckin(iso);
  const watch = getWatchData(iso);
  const foods = state.foodLogs.filter(f => f.date === iso);
  const water = state.waterByDate[iso] || 0;

  // 1. Basics & Tidy (The Floor: out of bed, brush, shower, room tidy, AM/PM skincare, real meal)
  const doneFloor = FLOOR_ITEMS.filter(it => checkin.floor[it.id]).length;
  const basics = Math.round((doneFloor / FLOOR_ITEMS.length) * 100);

  // 2. Body & Health (Food/Protein + Water + Gym + Watch Move/Steps/Exercise)
  const totalP = foods.reduce((s, f) => s + (Number(f.p) || 0), 0);
  const proteinScore = state.proteinGoal > 0 ? Math.min(35, Math.round((totalP / state.proteinGoal) * 35)) : 0;
  const waterScore = Math.min(10, Math.round((water / 10) * 10));
  const gymMins = dayLogs.filter(l => l.categoryId === 'gym').reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0);
  const gymScore = (gymMins >= 30 || checkin.core.gym_lift || watch.workoutDone || Number(watch.exercise) >= 35) ? 25 : Math.min(20, Math.round((gymMins / 30) * 20));
  const moveRatio = state.moveGoal > 0 ? Math.min(1, (Number(watch.move) || 0) / state.moveGoal) : 0;
  const stepRatio = Math.min(1, (Number(watch.steps) || 0) / 10000);
  const watchScore = Math.round((moveRatio * 15) + (stepRatio * 15));
  const physique = Math.min(100, proteinScore + waterScore + gymScore + watchScore);

  // 3. Personality & Edge
  const donePers = PERSONALITY_ITEMS.filter(it => checkin.presence[it.id]).length;
  const edgeBonus = checkin.edgeDone ? 1 : 0;
  const personality = Math.min(100, Math.round(((donePers + edgeBonus) / (PERSONALITY_ITEMS.length + 1)) * 100));

  // 4. Self-Control
  const reduceCats = state.categories.filter(c => c.group === 'reduce');
  const hasAnyActivityToday = doneFloor > 0 || dayLogs.length > 0 || foods.length > 0 || donePers > 0 || checkin.mood !== null || state.urges.some(u => u.date === iso);
  let discipline = 0;
  if (hasAnyActivityToday) {
    let underCapCount = 0;
    reduceCats.forEach(cat => {
      const usage = computeHabitTodayUsage(cat.id, iso);
      const cap = cat.dailyCap !== null ? cat.dailyCap : 1;
      if (usage <= cap) underCapCount += 1;
    });
    const capRatio = reduceCats.length > 0 ? Math.round((underCapCount / reduceCats.length) * 65) : 65;
    const resistsToday = state.urges.filter(u => u.date === iso).length;
    const resistBonus = Math.min(20, resistsToday * 10);
    const checkBonus = (checkin.core.phone_away ? 8 : 0) + (checkin.core.zero_autopilot ? 7 : 0);
    discipline = Math.min(100, capRatio + resistBonus + checkBonus);
  }

  // 5. Headspace
  let stability = 0;
  if (checkin.mood !== null) stability += 35;
  if (checkin.note && checkin.note.trim().length > 0) stability += 25;
  const sleepMins = dayLogs.filter(l => l.categoryId === 'sleep').reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0);
  const watchSleep = Number(watch.sleep) || 0;
  if (sleepMins >= 390 || watchSleep >= 6.5) stability += 40;
  else if (sleepMins > 0 || watchSleep > 0) stability += 20;
  stability = Math.min(100, stability);

  // Ring score depends on Day Energy Mode:
  // Low-Battery Day: 80% weight on The Floor + 20% on Headspace check-in so winning the basics feels like a real 100% victory!
  // Full-Build Day: Equal 5-axis average.
  const floorScore = Math.min(100, Math.round((basics * 0.85) + (checkin.mood !== null ? 15 : 0)));
  const buildScore = Math.round((basics + physique + personality + discipline + stability) / 5);
  const overall = state.dayMode === 'floor' ? floorScore : buildScore;

  return { basics, physique, personality, discipline, stability, overall, floorScore, buildScore };
}

// ===================== LIVE TIMER =====================
function startMoment(categoryId) {
  const cat = getCat(categoryId);
  if (!cat) return;
  if (state.activeSession && state.activeSession.categoryId === categoryId) { stopAndSaveLive(); return; }
  if (state.activeSession) commitActiveSession(true);

  const now = new Date();
  state.activeSession = {
    id: uid(), categoryId: cat.id, startTs: now.getTime(), date: todayISO(),
    startMin: now.getHours() * 60 + now.getMinutes(), trigger: '', note: ''
  };
  saveState(); ensureLiveTicker(); renderAll();
  showToast(`Started: ${catDisplayName(cat)}`, 'info');
}

function commitActiveSession(silent = false) {
  if (!state.activeSession) return;
  const sess = state.activeSession;
  const cat = getCat(sess.categoryId);
  const elapsedMins = Math.max(1, Math.round((Date.now() - sess.startTs) / 60000));
  const endMin = Math.min(1440, sess.startMin + elapsedMins);
  const triggerEl = document.getElementById('live-trigger-select');
  const noteEl = document.getElementById('live-note-input');

  const entry = {
    id: uid(), categoryId: sess.categoryId, date: sess.date || todayISO(),
    startMin: sess.startMin, endMin: Math.max(sess.startMin + 1, endMin),
    count: cat && cat.capUnit === 'count' ? 1 : null,
    trigger: (triggerEl && triggerEl.value) || sess.trigger || '',
    note: (noteEl && noteEl.value.trim()) || sess.note || '',
    createdAt: Date.now()
  };

  state.logs.push(entry);
  state.activeSession = null;
  if (triggerEl) triggerEl.value = '';
  if (noteEl) noteEl.value = '';

  if (cat && cat.group === 'productive') {
    awardXP(Math.min(60, Math.max(10, Math.round((entry.endMin - entry.startMin) * 0.6))), silent ? '' : `${catDisplayName(cat)} logged`);
  }

  saveState();
  if (!silent && (!cat || cat.group !== 'productive')) {
    showToast(`Saved ${catDisplayName(cat)} (${formatDuration(entry.endMin - entry.startMin)})`, 'success');
  }
}

function stopAndSaveLive() { commitActiveSession(false); stopLiveTicker(); renderAll(); }
function discardLive() { state.activeSession = null; stopLiveTicker(); saveState(); renderAll(); showToast('Running timer discarded', 'warn'); }
function ensureLiveTicker() { stopLiveTicker(); if (!state.activeSession) return; updateLiveClockDisplay(); liveInterval = setInterval(updateLiveClockDisplay, 1000); }
function stopLiveTicker() { if (liveInterval) { clearInterval(liveInterval); liveInterval = null; } }

function updateLiveClockDisplay() {
  if (!state.activeSession) return;
  const diffSec = Math.max(0, Math.floor((Date.now() - state.activeSession.startTs) / 1000));
  const h = Math.floor(diffSec / 3600), m = Math.floor((diffSec % 3600) / 60), s = diffSec % 60;
  const el = document.getElementById('live-timer');
  if (el) el.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  const hdrText = document.getElementById('header-live-text');
  if (hdrText) hdrText.textContent = h > 0 ? `${h}h ${m}m` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const sprintEl = document.getElementById('live-sprint-badge');
  if (sprintEl) {
    if (liveSprintEndTs) {
      const rem = Math.max(0, Math.ceil((liveSprintEndTs - Date.now()) / 1000));
      sprintEl.classList.remove('hidden');
      sprintEl.textContent = `Sprint ${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
      if (rem <= 0) {
        liveSprintEndTs = null;
        sprintEl.textContent = 'Sprint Done!';
        playSoftChime();
        celebrateBurst();
        showToast('Focus sprint complete!', 'success');
      }
    } else {
      sprintEl.classList.add('hidden');
    }
  }
}

function quickLogEvent(categoryId) {
  const cat = getCat(categoryId);
  if (!cat) return;
  const dur = cat.defaultMins || 10;
  const end = Math.max(dur, nowMins());
  const start = Math.max(0, end - dur);
  state.logs.push({
    id: uid(), categoryId: cat.id, date: todayISO(), startMin: start, endMin: Math.min(1440, start + dur),
    count: cat.capUnit === 'count' ? 1 : null,
    trigger: nowMins() >= 1320 || nowMins() < 240 ? 'Late Night' : '', note: '', createdAt: Date.now()
  });
  saveState(); renderAll();
  showToast(`Logged ${catDisplayName(cat)} (+1 · ${dur}m mapped)`, 'warn');
}

function logUrgeResisted(categoryId, trigger = '') {
  const cat = getCat(categoryId);
  if (!cat) return;
  state.urges.push({ id: uid(), categoryId: cat.id, date: todayISO(), timestamp: Date.now(), trigger: trigger || 'Autopilot', resisted: true });
  awardXP(30, `Resisted ${catDisplayName(cat)}`);
  celebrateBurst(); saveState(); renderAll();
}

// ===================== SAMPLE DEMO WEEK =====================
function loadSampleWeek() {
  const today = todayISO();
  const demoLogs = [], demoUrges = [], demoFoods = [];
  const demoCheckins = {}, demoWater = {}, demoWatch = {}, demoPg = {}, demoWeight = {}, demoDebriefs = {};

  for (let offset = -13; offset <= 0; offset++) {
    const d = offsetDateISO(today, offset);
    const isToday = offset === 0;
    const capEnd = isToday ? Math.min(1420, Math.max(600, nowMins())) : 1420;
    const roughDay = offset === -11 || offset === -8 || offset === -4;
    const sleepHrs = roughDay ? 5.2 : Number((6.6 + ((offset + 13) * 0.08)).toFixed(1));
    const sleepMins = Math.round(sleepHrs * 60);

    const blocks = [
      { cat: 'sleep', s: 30, e: Math.min(500, 30 + sleepMins), trig: '', note: 'Synced from PG2027', src: 'pg2027' },
      { cat: 'routine', s: 455, e: 500, trig: '', note: 'Brush, shower, 5m room tidy, AM skincare' },
      { cat: 'duty', s: 510, e: 840, trig: 'Focused', note: 'Synced from PG2027', src: 'pg2027' },
      { cat: 'routine', s: 840, e: 890, trig: '', note: 'Lunch & power shake' },
      { cat: 'study', s: 900, e: roughDay ? 975 : 1050, trig: 'Focused', note: 'Synced from PG2027', src: 'pg2027' }
    ];
    if (!roughDay) {
      blocks.push({ cat: 'gym', s: 1065, e: 1130, trig: 'Focused', note: offset % 2 === 0 ? 'Barbell push session' : 'Pull & Legs' });
      blocks.push({ cat: 'craft', s: 1240, e: 1275, trig: 'Focused', note: 'Acoustic guitar rep' });
    }
    blocks.push({ cat: 'gang', s: 1150, e: 1215, trig: 'Social', note: 'Hostel chai with gang' });
    if (offset % 2 !== 0) blocks.push({ cat: 'poker', s: 1300, e: 1360, trig: 'Social', note: 'Hostel poker table' });
    else blocks.push({ cat: 'procrast', s: 1310, e: roughDay ? 1385 : 1340, trig: 'Late Night', note: 'Late scroll drift' });

    const cigCount = roughDay ? 4 : Math.max(1, 3 - Math.floor((offset + 13) / 6));
    for (let i = 0; i < cigCount; i++) {
      const st = i === 0 ? 855 : (i === 1 ? 1190 : 1330 + (i * 15));
      if (st + 10 <= capEnd) blocks.push({ cat: 'cigs', s: st, e: st + 10, count: 1, trig: i === 0 ? 'Post-Duty' : (i === 1 ? 'Social' : 'Late Night'), note: 'Quick break outside' });
    }
    if (offset <= -3 && offset % 3 === 0) blocks.push({ cat: 'joints', s: 1205, e: 1230, count: 1, trig: 'Social', note: 'Evening terrace' });
    if (roughDay) blocks.push({ cat: 'private_reset', s: 1385, e: 1400, count: 1, trig: 'Late Night', note: 'Alone late night' });

    blocks.forEach(b => {
      if (b.s < capEnd) {
        const e = Math.min(b.e, capEnd);
        if (e > b.s) demoLogs.push({ id: uid(), categoryId: b.cat, date: d, startMin: b.s, endMin: e, count: b.count || null, trigger: b.trig || '', note: b.note || '', source: b.src || '', createdAt: Date.now() + offset * 86400000 });
      }
    });

    const wins = offset >= -4 ? 2 : 1;
    for (let w = 0; w < wins; w++) {
      demoUrges.push({ id: uid(), categoryId: w === 0 ? 'cigs' : 'private_reset', date: d, timestamp: Date.now() + offset * 86400000, trigger: w === 0 ? 'Post-Duty' : 'Late Night', resisted: true });
    }

    demoPg[d] = { dutyHrs: 5.5, studyHrs: roughDay ? 1.3 : 2.5, sleepHrs, syncedAt: Date.now() + offset * 86400000 };
    demoWatch[d] = {
      move: roughDay ? 420 : 690 + (offset % 3) * 30,
      exercise: roughDay ? 22 : 55,
      stand: roughDay ? 9 : 12,
      steps: roughDay ? 6400 : 10800 + (offset % 4) * 400,
      sleep: sleepHrs,
      rhr: roughDay ? 64 : 56,
      hrv: roughDay ? 42 : 66,
      vo2: 47.2,
      spo2: 99,
      workoutDone: !roughDay,
      source: 'Apple Watch Sample'
    };
    demoWeight[d] = Number((75.4 - ((offset + 13) * 0.08)).toFixed(1));
    demoWater[d] = roughDay ? 5 : 8;
    demoCheckins[d] = {
      floor: roughDay
        ? { out_of_bed: true, brush_teeth: true, shower_bath: false, room_tidy: false, am_skincare: false, pm_skincare: false, eat_real_meal: true }
        : { out_of_bed: true, brush_teeth: true, shower_bath: true, room_tidy: true, am_skincare: true, pm_skincare: !isToday, eat_real_meal: true },
      micro: roughDay
        ? { zone_trash: true }
        : { zone_bed: true, zone_desk: true, zone_trash: true, zone_laundry: true, am_cleanser: true, am_vitc: true, am_dam: true, am_spf: true, pm_cleanser: !isToday, pm_moist: !isToday },
      presence: roughDay
        ? { social_courage: false, calm_composure: false, guitar_edge: true, sharp_mind: false, present_offline: false }
        : { social_courage: true, calm_composure: true, guitar_edge: true, sharp_mind: offset % 2 === 0, present_offline: true },
      core: { anki_done: true, gym_lift: !roughDay, builder_rep: offset % 2 === 0, phone_away: !roughDay, zero_autopilot: !roughDay },
      mood: roughDay ? 2 : (offset >= -2 ? 4 : 3),
      note: roughDay ? 'Heavy post-duty day — kept Low-Battery Floor going.' : 'Clean morning, room tidy, stayed sharp.',
      edgeIdx: Math.abs(offset) % DAILY_EDGE_REPS.length,
      edgeDone: !roughDay
    };

    if (offset === -1) {
      demoDebriefs[d] = {
        win: 'Showered, tidied hostel desk, hit protein goal.',
        lesson: 'Put phone on desk charger before 12:30 AM.',
        tomorrowLock: 'Feet on floor -> Cold water -> 5-Min Get-Up Reset before touching phone',
        completedAt: Date.now() - 36000000
      };
    }

    if (isToday) {
      demoFoods.push(
        { id: uid(), date: d, name: '4 Boiled Eggs + 2 Toast', slot: 'Breakfast', kcal: 420, p: 28, c: 32, f: 20, createdAt: Date.now() - 18000000 },
        { id: uid(), date: d, name: 'Signature Power Shake', slot: 'Post-Workout', kcal: 720, p: 38, c: 84, f: 24, createdAt: Date.now() - 7200000 },
        { id: uid(), date: d, name: 'Tandoori Chicken (Half)', slot: 'Dinner', kcal: 480, p: 52, c: 8, f: 24, createdAt: Date.now() - 1800000 }
      );
    }
  }

  state.logs = demoLogs; state.urges = demoUrges; state.foodLogs = demoFoods;
  state.waterByDate = demoWater; state.watchByDate = demoWatch; state.pgSyncByDate = demoPg;
  state.weightByDate = demoWeight; state.debriefsByDate = demoDebriefs;
  state.dailyCheckins = demoCheckins; state.xpTotal = 1840; state.isDemoMode = true;
  saveState(); renderAll();
  showToast('14-day sample loaded across Ideal Me, Heatmap, Health & Patterns', 'info');
}

// ===================== ANALYTICS HELPERS =====================
function logsForDate(iso) { return state.logs.filter(l => l.date === iso).sort((a, b) => a.startMin - b.startMin); }

function computeDayStats(iso) {
  const list = logsForDate(iso);
  let totalMins = 0, prodMins = 0, socialMins = 0, reduceLogs = 0, reduceMins = 0;
  list.forEach(l => {
    const dur = Math.max(0, l.endMin - l.startMin);
    const cat = getCat(l.categoryId);
    totalMins += dur;
    if (!cat) return;
    if (cat.group === 'productive') prodMins += dur;
    else if (cat.group === 'social') socialMins += dur;
    else if (cat.group === 'reduce') { reduceLogs += (l.count || 1); reduceMins += dur; }
  });
  return { totalMins, prodMins, socialMins, reduceLogs, reduceMins, count: list.length };
}

function computeHabitTodayUsage(catId, iso) {
  const cat = getCat(catId);
  const list = logsForDate(iso).filter(l => l.categoryId === catId);
  if (cat && cat.capUnit === 'mins') return list.reduce((sum, l) => sum + Math.max(0, l.endMin - l.startMin), 0);
  return list.reduce((sum, l) => sum + (l.count || 1), 0);
}

function computeCleanStreakText(catId) {
  const matching = state.logs
    .filter(l => l.categoryId === catId)
    .map(l => { const p = l.date.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], Math.floor(l.endMin / 60), l.endMin % 60).getTime(); })
    .sort((a, b) => b - a);
  if (matching.length === 0) return 'Clean slate';
  const diffMs = Math.max(0, Date.now() - matching[0]);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays >= 1) return `${diffDays}d ${diffHrs % 24}h clean`;
  if (diffHrs >= 1) return `${diffHrs}h clean`;
  return `${Math.floor(diffMs / 60000)}m since last`;
}

function computeGaps(iso) {
  const list = logsForDate(iso);
  if (list.length === 0) return [];
  const gaps = [];
  const intervals = list.map(l => [l.startMin, l.endMin]).sort((a, b) => a[0] - b[0]);
  const merged = [intervals[0].slice()];
  for (let i = 1; i < intervals.length; i++) {
    const prev = merged[merged.length - 1];
    if (intervals[i][0] <= prev[1]) prev[1] = Math.max(prev[1], intervals[i][1]);
    else merged.push(intervals[i].slice());
  }
  for (let i = 0; i < merged.length - 1; i++) {
    if (merged[i + 1][0] - merged[i][1] >= 15) gaps.push({ startMin: merged[i][1], endMin: merged[i + 1][0], dur: merged[i + 1][0] - merged[i][1] });
  }
  if (iso === todayISO()) {
    const lastEnd = merged[merged.length - 1][1];
    const cur = nowMins();
    if (cur - lastEnd >= 20) gaps.push({ startMin: lastEnd, endMin: cur, dur: cur - lastEnd });
  }
  return gaps;
}

function stopUrgeTimer() { if (urgeInterval) { clearInterval(urgeInterval); urgeInterval = null; } urgeRunning = false; }

function toggleUrgeTimer() {
  const btn = document.getElementById('btn-start-urge-timer');
  const ring = document.getElementById('breath-ring');
  const phaseEl = document.getElementById('urge-phase-text');
  const countEl = document.getElementById('urge-countdown');

  if (urgeRunning) {
    stopUrgeTimer(); urgeSecondsLeft = 90; countEl.textContent = '01:30'; phaseEl.textContent = 'Paused'; ring.style.transform = 'scale(0.75)'; btn.textContent = 'Start 90s Pause';
    return;
  }
  urgeRunning = true; urgeSecondsLeft = 90; btn.textContent = 'Cancel Pause';

  const tick = () => {
    countEl.textContent = `${String(Math.floor(urgeSecondsLeft / 60)).padStart(2, '0')}:${String(urgeSecondsLeft % 60).padStart(2, '0')}`;
    const cycle = (90 - urgeSecondsLeft) % 14;
    if (cycle < 4) { phaseEl.textContent = 'Inhale slowly...'; ring.style.transform = 'scale(1.02)'; }
    else if (cycle < 8) { phaseEl.textContent = 'Hold steady...'; ring.style.transform = 'scale(1.02)'; }
    else { phaseEl.textContent = 'Exhale & drop...'; ring.style.transform = 'scale(0.72)'; }

    if (urgeSecondsLeft <= 0) {
      stopUrgeTimer(); btn.textContent = 'Start 90s Pause'; phaseEl.textContent = 'Wave passed'; ring.style.transform = 'scale(0.85)';
      logUrgeResisted(document.getElementById('urge-habit-select').value, document.getElementById('urge-trigger-select').value);
      return;
    }
    urgeSecondsLeft -= 1;
  };
  tick(); urgeInterval = setInterval(tick, 1000);
}
