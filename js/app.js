/* DayPulse — Module 6: Stealth Vault, Event Wiring & App Bootstrap */
'use strict';

// ===================== STEALTH, PIN, EXPORT & COPY =====================
function requestToggleStealth() {
  if (!state.stealthMode) { state.stealthMode = true; saveState(); renderAll(); showToast('Stealth Mode ON', 'success'); return; }
  if (state.pinEnabled) { pinBuffer = ''; updatePinDots(); document.getElementById('pin-error').classList.add('hidden'); openModal('modal-pin'); }
  else { state.stealthMode = false; saveState(); renderAll(); showToast('Stealth Mode OFF', 'info'); }
}

function updatePinDots() {
  document.querySelectorAll('#pin-dots span').forEach((d, idx) => {
    d.className = idx < pinBuffer.length ? 'w-3 h-3 rounded-full bg-emerald-400 border border-emerald-400' : 'w-3 h-3 rounded-full border border-zinc-600';
  });
}

function handlePinInput(key) {
  const err = document.getElementById('pin-error');
  err.classList.add('hidden');
  if (key === 'clear') pinBuffer = '';
  else if (key === 'back') pinBuffer = pinBuffer.slice(0, -1);
  else if (pinBuffer.length < 4) pinBuffer += key;
  updatePinDots();
  if (pinBuffer.length === 4) {
    if (pinBuffer === state.pinCode) { closeModal('modal-pin'); state.stealthMode = false; saveState(); renderAll(); showToast('Vault unlocked', 'success'); }
    else { err.classList.remove('hidden'); pinBuffer = ''; setTimeout(updatePinDots, 250); }
  }
}

// ===================== WIRING =====================
function openPgSyncModal() {
  const cur = state.pgSyncByDate[todayISO()] || {};
  document.getElementById('pg-duty-hrs').value = cur.dutyHrs || '';
  document.getElementById('pg-study-hrs').value = cur.studyHrs || '';
  document.getElementById('pg-sleep-hrs').value = cur.sleepHrs || '';
  const histEl = document.getElementById('pg-sync-history-list');
  const entries = Object.entries(state.pgSyncByDate).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  if (entries.length === 0) {
    histEl.innerHTML = `<div class="text-[11px] text-zinc-500">No PG2027 days synced yet.</div>`;
  } else {
    histEl.innerHTML = entries.map(([d, v]) => `
      <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-base-950 border border-zinc-800 text-[11px] font-mono">
        <span class="text-zinc-300">${d}</span>
        <span class="text-sky-300">Duty ${v.dutyHrs}h · Study ${v.studyHrs}h · Sleep ${v.sleepHrs}h</span>
      </div>
    `).join('');
  }
  openModal('modal-pg-sync');
}

function wireEvents() {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => { state.activeTab = btn.dataset.tab; renderAll(); }));
  document.getElementById('btn-header-live-pill').addEventListener('click', () => { state.activeTab = 'now'; renderAll(); });
  document.getElementById('btn-stealth-toggle').addEventListener('click', requestToggleStealth);
  document.getElementById('btn-open-log-modal').addEventListener('click', () => openLogModal({ date: todayISO() }));
  document.getElementById('btn-open-settings').addEventListener('click', () => { renderSettingsModal(); openModal('modal-settings'); });

  // PG2027 Sync triggers
  document.getElementById('btn-open-pg-sync-hdr').addEventListener('click', openPgSyncModal);
  document.getElementById('btn-open-pg-sync-card').addEventListener('click', openPgSyncModal);
  document.getElementById('btn-open-pg-sync-now').addEventListener('click', openPgSyncModal);

  document.getElementById('form-pg-quick-sync').addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = applyPg2027Sync(
      todayISO(),
      document.getElementById('pg-duty-hrs').value,
      document.getElementById('pg-study-hrs').value,
      document.getElementById('pg-sleep-hrs').value
    );
    if (ok) closeModal('modal-pg-sync');
  });
  document.getElementById('input-import-pg').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { if (parsePg2027Payload(String(r.result || ''))) closeModal('modal-pg-sync'); };
    r.readAsText(f); e.target.value = '';
  });
  document.getElementById('btn-parse-pg-paste').addEventListener('click', () => {
    if (parsePg2027Payload(document.getElementById('textarea-pg-paste').value)) {
      document.getElementById('textarea-pg-paste').value = '';
      closeModal('modal-pg-sync');
    }
  });
  document.getElementById('btn-auto-scan-pg2027').addEventListener('click', autoScanPg2027Storage);
  document.getElementById('btn-copy-pg-schema').addEventListener('click', () => {
    copyTextSafe(JSON.stringify({ date: todayISO(), dutyHours: 6, studyHours: 3.5, sleepHours: 7 }), 'PG2027 JSON format copied');
  });
  document.getElementById('btn-copy-pg-bridge-code').addEventListener('click', () => {
    const snippet = `// Paste in your neetpg-2027 app to copy DayPulse-ready JSON:\nnavigator.clipboard.writeText(JSON.stringify({ date: new Date().toISOString().slice(0,10), dutyHours: todayDutyHrs, studyHours: todayStudyHrs, sleepHours: todaySleepHrs }));`;
    copyTextSafe(snippet, 'PG2027 JS export helper copied');
  });

  // Night Debrief & Morning Lock
  document.getElementById('btn-open-debrief').addEventListener('click', openDebriefModal);
  document.querySelectorAll('.lock-preset-btn').forEach(b => b.addEventListener('click', () => {
    document.getElementById('debrief-tomorrow-lock').value = b.dataset.lockPreset;
  }));
  document.getElementById('form-night-debrief').addEventListener('submit', (e) => {
    e.preventDefault();
    const today = todayISO();
    const had = Boolean(state.debriefsByDate[today]);
    state.debriefsByDate[today] = {
      win: document.getElementById('debrief-win').value.trim(),
      lesson: document.getElementById('debrief-lesson').value.trim(),
      tomorrowLock: document.getElementById('debrief-tomorrow-lock').value.trim(),
      completedAt: Date.now()
    };
    if (!had) awardXP(25, 'Night Debrief locked');
    else showToast('Night Debrief updated', 'success');
    saveState(); closeModal('modal-debrief'); renderIdealView();
  });
  document.getElementById('btn-complete-morning-lock').addEventListener('click', () => {
    const today = todayISO();
    state.morningLockDoneByDate[today] = true;
    getDailyCheckin(today).floor.out_of_bed = true;
    awardXP(20, 'First move crushed');
    celebrateBurst(); saveState(); renderAll();
  });

  // Hard Moment SOS Modal
  document.getElementById('btn-open-sos-headspace').addEventListener('click', openSosModal);
  document.getElementById('btn-open-sos-control').addEventListener('click', openSosModal);
  document.getElementById('btn-sos-sigh-toggle').addEventListener('click', toggleSosSigh);
  document.getElementById('btn-sos-brown-noise').addEventListener('click', () => setAmbientMode(ambientMode === 'brown' ? 'off' : 'brown'));
  document.getElementById('btn-sos-shuffle').addEventListener('click', () => {
    sosActionIdx = (sosActionIdx + 1) % SOS_MICRO_ACTIONS.length;
    document.getElementById('sos-action-text').textContent = SOS_MICRO_ACTIONS[sosActionIdx];
  });
  document.getElementById('btn-sos-did-it').addEventListener('click', () => {
    stopSosSigh();
    const sel = document.getElementById('urge-habit-select');
    const catId = (sel && sel.value) || 'cigs';
    logUrgeResisted(catId, 'SOS Reset');
    closeModal('modal-sos');
  });

  // Focus Sprint buttons & Ambient Audio Engine
  document.querySelectorAll('.sprint-btn').forEach(b => b.addEventListener('click', () => {
    const mins = Number(b.dataset.sprint) || 0;
    liveSprintEndTs = mins > 0 ? Date.now() + mins * 60000 : null;
    updateLiveClockDisplay();
    showToast(mins > 0 ? `${mins}m Focus Sprint started` : 'Sprint timer cleared', 'info');
  }));
  document.querySelectorAll('.amb-pill').forEach(b => b.addEventListener('click', () => setAmbientMode(b.dataset.ambient)));
  document.getElementById('input-ambient-vol').addEventListener('input', (e) => {
    if (ambientGain && audioCtx) {
      try { ambientGain.gain.setValueAtTime(Number(e.target.value) || 0.16, audioCtx.currentTime); } catch (err) {}
    }
  });

  // Body Weight log
  document.getElementById('btn-save-weight').addEventListener('click', () => {
    const v = Number(document.getElementById('input-body-weight').value);
    if (!v || v < 35 || v > 180) { showToast('Enter a valid weight in kg', 'warn'); return; }
    const today = todayISO();
    const had = state.weightByDate[today] !== undefined;
    state.weightByDate[today] = Number(v.toFixed(1));
    if (!had) awardXP(10, `Logged ${v.toFixed(1)} kg`);
    else showToast(`Weight updated: ${v.toFixed(1)} kg`, 'success');
    saveState(); renderFuelView();
  });

  // Day Scaffold buttons
  document.querySelectorAll('.scaffold-btn').forEach(b => b.addEventListener('click', () => applyDayScaffold(b.dataset.scaffold)));

  // Day Energy Mode
  document.getElementById('btn-mode-floor').addEventListener('click', () => { state.dayMode = 'floor'; saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });
  document.getElementById('btn-mode-build').addEventListener('click', () => { state.dayMode = 'build'; saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });

  // 5-Min Get-Up & Room Rescue Timer
  document.getElementById('btn-rescue-timer').addEventListener('click', toggleRescueTimer);
  document.getElementById('btn-rescue-done-early').addEventListener('click', finishRescueReset);

  // Demo toggle
  const handleDemoToggle = () => {
    if (state.isDemoMode) {
      state.logs = []; state.urges = []; state.foodLogs = [];
      state.waterByDate = {}; state.watchByDate = {}; state.pgSyncByDate = {}; state.weightByDate = {}; state.debriefsByDate = {}; state.morningLockDoneByDate = {}; state.dailyCheckins = {};
      state.xpTotal = 0; state.isDemoMode = false;
      saveState(); renderAll(); showToast('Demo data cleared', 'info');
    } else {
      loadSampleWeek();
    }
  };
  document.getElementById('btn-ideal-demo').addEventListener('click', handleDemoToggle);
  document.getElementById('btn-demo-banner').addEventListener('click', handleDemoToggle);
  document.getElementById('btn-insights-load-demo').addEventListener('click', loadSampleWeek);

  // Ideal Me controls
  document.getElementById('btn-edit-manifesto').addEventListener('click', () => { document.getElementById('textarea-manifesto').value = state.manifesto; openModal('modal-manifesto'); });
  document.getElementById('btn-save-manifesto').addEventListener('click', () => {
    const v = document.getElementById('textarea-manifesto').value.trim();
    if (v) { state.manifesto = v; saveState(); closeModal('modal-manifesto'); renderIdealView(); showToast('Standard updated', 'success'); }
  });

  document.getElementById('btn-shuffle-edge').addEventListener('click', () => {
    const c = getDailyCheckin(todayISO());
    c.edgeIdx = ((c.edgeIdx || 0) + 1) % DAILY_EDGE_REPS.length;
    saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons();
  });
  document.getElementById('btn-complete-edge').addEventListener('click', () => {
    const c = getDailyCheckin(todayISO());
    if (!c.edgeDone) { c.edgeDone = true; awardXP(30, 'Out-in-the-world rep done'); celebrateBurst(); }
    else { c.edgeDone = false; state.xpTotal = Math.max(0, state.xpTotal - 30); }
    saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons();
  });

  document.querySelectorAll('.mood-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = getDailyCheckin(todayISO());
      const wasUnset = c.mood === null;
      const moodVal = Number(btn.dataset.mood);
      c.mood = moodVal;
      if (moodVal <= 2) state.dayMode = 'floor';
      if (wasUnset) awardXP(15, 'Headspace checked in');
      saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons();
    });
  });

  document.getElementById('btn-save-stability').addEventListener('click', () => {
    const input = document.getElementById('input-stability-note');
    const txt = input.value.trim();
    if (!txt || txt.startsWith('••••••')) { showToast('Write a quick 1-line check-in first', 'warn'); return; }
    const c = getDailyCheckin(todayISO());
    const hadNote = Boolean(c.note);
    c.note = txt;
    if (!hadNote) awardXP(15, 'Headspace anchored');
    else showToast('Check-in updated', 'success');
    saveState(); renderIdealView(); if (typeof lucide !== 'undefined') lucide.createIcons();
  });

  // Live controls
  document.getElementById('btn-stop-live').addEventListener('click', stopAndSaveLive);
  document.getElementById('btn-discard-live').addEventListener('click', discardLive);
  document.getElementById('btn-jump-timeline').addEventListener('click', () => { state.activeTab = 'timeline'; state.selectedDate = todayISO(); renderAll(); });

  // Health Import & Shortcut Bridge
  document.getElementById('input-import-health').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => parseAndApplyHealthPayload(String(reader.result || ''), file.name);
    reader.readAsText(file); e.target.value = '';
  });

  document.getElementById('btn-open-shortcut-modal').addEventListener('click', () => {
    document.getElementById('shortcut-schema-preview').textContent = JSON.stringify({
      date: todayISO(), move: 680, exercise: 52, stand: 12, steps: 10420, sleep: 7.3, rhr: 57, hrv: 64, vo2: 46.5, spo2: 99, workoutDone: true
    });
    openModal('modal-shortcut');
  });
  document.getElementById('btn-copy-shortcut-schema').addEventListener('click', () => {
    copyTextSafe(document.getElementById('shortcut-schema-preview').textContent, 'Shortcut JSON template copied');
  });
  document.getElementById('btn-parse-health-paste').addEventListener('click', () => {
    if (parseAndApplyHealthPayload(document.getElementById('textarea-health-paste').value, 'Shortcut / Paste')) {
      document.getElementById('textarea-health-paste').value = '';
      closeModal('modal-shortcut');
    }
  });

  document.getElementById('form-watch-sync').addEventListener('submit', (e) => {
    e.preventDefault();
    const today = todayISO();
    const cur = getWatchData(today);
    const hadPrev = Boolean(cur.move || cur.steps || cur.hrv);
    const updated = {
      move: document.getElementById('watch-move').value,
      exercise: document.getElementById('watch-exercise').value,
      stand: document.getElementById('watch-stand').value,
      steps: document.getElementById('watch-steps').value,
      sleep: document.getElementById('watch-sleep').value,
      rhr: document.getElementById('watch-rhr').value,
      hrv: document.getElementById('watch-hrv').value,
      vo2: document.getElementById('watch-vo2').value,
      spo2: document.getElementById('watch-spo2').value,
      workoutDone: document.getElementById('watch-workout-done').checked,
      source: 'Manual Watch Sync'
    };
    state.watchByDate[today] = updated;
    if (updated.workoutDone) getDailyCheckin(today).core.gym_lift = true;
    if (!hadPrev) awardXP(25, 'Apple Watch trackers synced');
    else showToast('Watch & Health metrics updated', 'success');
    saveState(); renderFuelView();
  });

  // Hydration & Food
  document.getElementById('btn-water-plus').addEventListener('click', () => {
    const today = todayISO();
    state.waterByDate[today] = Math.min(16, (state.waterByDate[today] || 0) + 1);
    if (state.waterByDate[today] === 10) { awardXP(20, '10/10 Hydration Hit'); celebrateBurst(); }
    saveState(); renderFuelView();
  });
  document.getElementById('btn-water-minus').addEventListener('click', () => {
    const today = todayISO();
    state.waterByDate[today] = Math.max(0, (state.waterByDate[today] || 0) - 1);
    saveState(); renderFuelView();
  });

  document.getElementById('form-add-food').addEventListener('submit', (e) => {
    e.preventDefault();
    const today = todayISO();
    const name = document.getElementById('food-name').value.trim();
    const slot = document.getElementById('food-slot').value;
    const kcal = Math.max(0, Number(document.getElementById('food-kcal').value) || 0);
    const p = Math.max(0, Number(document.getElementById('food-protein').value) || 0);
    const c = Math.max(0, Number(document.getElementById('food-carbs').value) || 0);
    const f = Math.max(0, Number(document.getElementById('food-fat').value) || 0);
    if (!name) return;

    const prevP = state.foodLogs.filter(x => x.date === today).reduce((s, x) => s + (Number(x.p) || 0), 0);
    state.foodLogs.push({ id: uid(), date: today, name, slot, kcal, p, c, f, createdAt: Date.now() });
    const savePreEl = document.getElementById('food-save-preset');
    if (savePreEl && savePreEl.checked) {
      state.customFoodPresets.push({ id: uid(), name, desc: slot, kcal, p, c, f, slot, custom: true });
      savePreEl.checked = false;
    }
    getDailyCheckin(today).floor.eat_real_meal = true;
    document.getElementById('food-name').value = '';
    document.getElementById('food-kcal').value = '';
    document.getElementById('food-protein').value = '';
    document.getElementById('food-carbs').value = '';
    document.getElementById('food-fat').value = '';

    if (prevP < state.proteinGoal && (prevP + p) >= state.proteinGoal) { awardXP(35, 'Daily Protein Target Hit'); celebrateBurst(); }
    else awardXP(10, `Logged ${name}`);
    saveState(); renderFuelView(); if (typeof lucide !== 'undefined') lucide.createIcons();
  });

  // Timeline controls
  document.getElementById('btn-prev-day').addEventListener('click', () => { state.selectedDate = offsetDateISO(state.selectedDate, -1); renderTimelineView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });
  document.getElementById('btn-next-day').addEventListener('click', () => { state.selectedDate = offsetDateISO(state.selectedDate, 1); renderTimelineView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });
  document.getElementById('btn-today-day').addEventListener('click', () => { state.selectedDate = todayISO(); renderTimelineView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });
  document.getElementById('timeline-date-picker').addEventListener('change', (e) => { if (e.target.value) { state.selectedDate = e.target.value; renderTimelineView(); if (typeof lucide !== 'undefined') lucide.createIcons(); } });
  document.getElementById('timeline-filter-group').addEventListener('change', (e) => { state.timelineFilter = e.target.value; renderTimelineView(); if (typeof lucide !== 'undefined') lucide.createIcons(); });
  document.getElementById('btn-timeline-add').addEventListener('click', () => openLogModal({ date: state.selectedDate }));

  // Urge Shield
  document.getElementById('btn-start-urge-timer').addEventListener('click', toggleUrgeTimer);
  document.getElementById('btn-instant-resist').addEventListener('click', () => logUrgeResisted(document.getElementById('urge-habit-select').value, document.getElementById('urge-trigger-select').value));

  // Insights & Export
  document.getElementById('taper-metric-select').addEventListener('change', (e) => { state.taperCatId = e.target.value; renderInsightsView(); });
  document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
  document.getElementById('btn-export-json').addEventListener('click', exportJSON);
  document.getElementById('input-import-json').addEventListener('change', (e) => { if (e.target.files && e.target.files[0]) { importJSON(e.target.files[0]); e.target.value = ''; } });

  // Log Modal Form
  document.getElementById('log-cat-select').addEventListener('change', syncLogCountVisibility);
  document.querySelectorAll('.dur-preset-btn').forEach(b => b.addEventListener('click', () => {
    const startM = hhmmToMins(document.getElementById('log-start').value);
    document.getElementById('log-end').value = minsToHHMM(Math.min(1439, startM + (Number(b.dataset.dur) || 15)));
  }));

  document.getElementById('form-log-moment').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('log-edit-id').value;
    const categoryId = document.getElementById('log-cat-select').value;
    const date = document.getElementById('log-date').value;
    const startMin = hhmmToMins(document.getElementById('log-start').value);
    const endMin = hhmmToMins(document.getElementById('log-end').value);
    const trigger = document.getElementById('log-trigger').value;
    const note = document.getElementById('log-note').value.trim();
    const cat = getCat(categoryId);
    const count = cat && cat.capUnit === 'count' ? Math.max(1, Number(document.getElementById('log-count').value) || 1) : null;
    const errEl = document.getElementById('log-form-error');

    if (endMin <= startMin) { errEl.textContent = 'End time must be after start time (same-day block).'; errEl.classList.remove('hidden'); return; }

    if (editId) {
      const idx = state.logs.findIndex(l => l.id === editId);
      if (idx !== -1) state.logs[idx] = Object.assign({}, state.logs[idx], { categoryId, date, startMin, endMin, count, trigger, note });
      showToast('Moment updated', 'success');
    } else {
      state.logs.push({ id: uid(), categoryId, date, startMin, endMin, count, trigger, note, createdAt: Date.now() });
      if (cat && cat.group === 'productive') awardXP(Math.min(50, Math.max(10, Math.round((endMin - startMin) * 0.5))), `${catDisplayName(cat)} mapped`);
      else showToast(`Added ${catDisplayName(cat)} (${formatDuration(endMin - startMin)})`, 'success');
    }

    state.selectedDate = date; saveState(); closeModal('modal-log'); renderAll();
  });

  // PIN Pad
  document.querySelectorAll('.pin-key').forEach(btn => btn.addEventListener('click', () => handlePinInput(btn.dataset.pinKey)));

  // Settings
  document.getElementById('btn-toggle-pin-lock').addEventListener('click', () => {
    state.pinEnabled = !state.pinEnabled; saveState(); renderSettingsModal();
    showToast(state.pinEnabled ? `PIN lock ON (Current PIN: ${state.pinCode})` : 'PIN lock OFF', 'info');
  });
  document.getElementById('btn-save-pin').addEventListener('click', () => {
    const val = document.getElementById('input-new-pin').value.trim();
    if (!/^\d{4}$/.test(val)) { showToast('Enter exactly 4 numeric digits', 'danger'); return; }
    state.pinCode = val; state.pinEnabled = true; document.getElementById('input-new-pin').value = '';
    saveState(); renderSettingsModal(); showToast('4-digit PIN saved & enabled', 'success');
  });

  document.getElementById('setting-protein-goal').addEventListener('change', (e) => { state.proteinGoal = Math.max(50, Number(e.target.value) || 130); saveState(); renderAll(); });
  document.getElementById('setting-cal-goal').addEventListener('change', (e) => { state.calorieGoal = Math.max(1200, Number(e.target.value) || 2400); saveState(); renderAll(); });
  document.getElementById('setting-move-goal').addEventListener('change', (e) => { state.moveGoal = Math.max(200, Number(e.target.value) || 650); saveState(); renderAll(); });
  document.getElementById('setting-unit-cost').addEventListener('change', (e) => { state.unitCostInr = Math.max(0, Number(e.target.value) || 0); saveState(); renderAll(); });
  document.getElementById('setting-target-weight').addEventListener('change', (e) => { state.targetWeightKg = e.target.value ? Number(e.target.value) : ''; saveState(); renderAll(); });

  document.getElementById('settings-cat-list').addEventListener('change', (e) => {
    const field = e.target.dataset.catEdit, catId = e.target.dataset.catId;
    if (!field || !catId) return;
    const cat = getCat(catId);
    if (!cat) return;
    if (field === 'dailyCap') cat.dailyCap = Math.max(0, Number(e.target.value) || 0);
    else if (field === 'name' || field === 'stealthName') { const v = e.target.value.trim(); if (v) cat[field] = v; }
    saveState(); renderAll();
  });

  document.getElementById('settings-cat-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="toggle-private"]');
    if (!btn) return;
    const cat = getCat(btn.dataset.catId);
    if (!cat) return;
    cat.isPrivate = !cat.isPrivate; saveState(); renderSettingsModal(); renderAll();
  });

  document.getElementById('form-add-category').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('new-cat-name').value.trim();
    if (!name) return;
    const stealthName = document.getElementById('new-cat-stealth').value.trim() || name;
    const group = document.getElementById('new-cat-group').value;
    const color = document.getElementById('new-cat-color').value || '#06b6d4';
    state.categories.push({ id: uid(), name, stealthName, group, color, icon: group === 'reduce' ? 'shield' : 'target', mode: group === 'reduce' ? 'both' : 'time', isPrivate: group === 'reduce', dailyCap: group === 'reduce' ? 1 : null, capUnit: 'count', defaultMins: 15, targetMins: 30 });
    document.getElementById('new-cat-name').value = ''; document.getElementById('new-cat-stealth').value = '';
    saveState(); renderSettingsModal(); renderAll(); showToast(`Added "${name}"`, 'success');
  });

  document.getElementById('btn-settings-demo').addEventListener('click', () => { closeModal('modal-settings'); handleDemoToggle(); });
  document.getElementById('btn-clear-all-data').addEventListener('click', () => {
    openConfirm('Reset All Logged Data?', 'This clears all logged moments, meals, watch metrics, PG2027 syncs, check-ins, and XP from this browser.', () => {
      state.logs = []; state.urges = []; state.foodLogs = [];
      state.waterByDate = {}; state.watchByDate = {}; state.pgSyncByDate = {}; state.weightByDate = {}; state.debriefsByDate = {}; state.morningLockDoneByDate = {}; state.dailyCheckins = {};
      state.xpTotal = 0; state.activeSession = null; state.isDemoMode = false;
      stopLiveTicker(); saveState(); closeModal('modal-settings'); renderAll(); showToast('All logs cleared', 'warn');
    });
  });

  document.getElementById('btn-confirm-cancel').addEventListener('click', () => { pendingConfirmCallback = null; closeModal('modal-confirm'); });
  document.getElementById('btn-confirm-ok').addEventListener('click', () => { const fn = pendingConfirmCallback; pendingConfirmCallback = null; closeModal('modal-confirm'); if (typeof fn === 'function') fn(); });

  document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.closeModal)));
  ['modal-pg-sync', 'modal-shortcut', 'modal-log', 'modal-manifesto', 'modal-pin', 'modal-settings', 'modal-confirm', 'modal-debrief', 'modal-sos'].forEach(mid => {
    const el = document.getElementById(mid);
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(mid); });
  });

  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const today = todayISO();

    if (action === 'start-moment') startMoment(btn.dataset.catId);
    else if (action === 'quick-log') quickLogEvent(btn.dataset.catId);
    else if (action === 'resist-urge') logUrgeResisted(btn.dataset.catId);
    else if (action === 'toggle-check') {
      const listName = btn.dataset.list, itemId = btn.dataset.itemId;
      const checkin = getDailyCheckin(today);
      const wasDone = Boolean(checkin[listName][itemId]);
      checkin[listName][itemId] = !wasDone;
      const src = listName === 'floor' ? FLOOR_ITEMS : (listName === 'presence' ? PERSONALITY_ITEMS : CORE_HABITS);
      const item = src.find(x => x.id === itemId);
      if (!wasDone && item) {
        awardXP(item.xp, item.tag + ' done');
        if (src.every(x => checkin[listName][x.id])) {
          celebrateBurst();
          if (listName === 'floor') showToast('THE FLOOR IS WON! You saved today.', 'success');
        }
      } else if (wasDone && item) {
        state.xpTotal = Math.max(0, state.xpTotal - item.xp);
      }
      saveState(); renderAll();
    } else if (action === 'toggle-micro') {
      const mid = btn.dataset.microId;
      const c = getDailyCheckin(today);
      c.micro[mid] = !c.micro[mid];
      // Auto-complete parent Floor item when all its micro-steps are done
      if (MICRO_ROOM_ZONES.every(x => c.micro[x.id]) && !c.floor.room_tidy) { c.floor.room_tidy = true; awardXP(25, 'Room Reset complete'); celebrateBurst(); }
      if (MICRO_AM_SKIN.every(x => c.micro[x.id]) && !c.floor.am_skincare) { c.floor.am_skincare = true; awardXP(20, 'AM Skincare complete'); }
      if (MICRO_PM_SKIN.every(x => c.micro[x.id]) && !c.floor.pm_skincare) { c.floor.pm_skincare = true; awardXP(15, 'PM Skincare complete'); }
      saveState(); renderAll();
    } else if (action === 'jump-date') {
      if (btn.dataset.iso) { state.selectedDate = btn.dataset.iso; state.activeTab = 'timeline'; renderAll(); }
    } else if (action === 'step-down-cap') {
      const cat = getCat(btn.dataset.catId);
      if (cat && (cat.dailyCap || 0) > 0) {
        const step = cat.capUnit === 'mins' ? 5 : 1;
        cat.dailyCap = Math.max(0, cat.dailyCap - step);
        awardXP(15, `Tightened ${catDisplayName(cat)} cap to ${cat.dailyCap}${cat.capUnit === 'mins' ? 'm' : ''}`);
        saveState(); renderAll();
      }
    } else if (action === 'delete-custom-preset') {
      state.customFoodPresets = (state.customFoodPresets || []).filter(x => x.id !== btn.dataset.presetId);
      saveState(); renderFuelView(); if (typeof lucide !== 'undefined') lucide.createIcons();
      showToast('Custom staple removed', 'warn');
    } else if (action === 'log-food-preset') {
      const pr = [...FOOD_PRESETS, ...(state.customFoodPresets || [])].find(x => x.id === btn.dataset.presetId);
      if (!pr) return;
      const prevP = state.foodLogs.filter(x => x.date === today).reduce((s, x) => s + (Number(x.p) || 0), 0);
      state.foodLogs.push({ id: uid(), date: today, name: pr.name, slot: pr.slot, kcal: pr.kcal, p: pr.p, c: pr.c, f: pr.f, createdAt: Date.now() });
      getDailyCheckin(today).floor.eat_real_meal = true;
      if (prevP < state.proteinGoal && (prevP + pr.p) >= state.proteinGoal) { awardXP(35, 'Daily Protein Target Hit'); celebrateBurst(); }
      else awardXP(10, `Logged ${pr.name}`);
      saveState(); renderFuelView(); if (typeof lucide !== 'undefined') lucide.createIcons();
    } else if (action === 'delete-food') {
      state.foodLogs = state.foodLogs.filter(f => f.id !== btn.dataset.foodId);
      saveState(); renderFuelView(); if (typeof lucide !== 'undefined') lucide.createIcons(); showToast('Meal removed', 'warn');
    } else if (action === 'fill-gap') {
      openLogModal({ date: state.selectedDate, startMin: Number(btn.dataset.start), endMin: Number(btn.dataset.end) });
    } else if (action === 'edit-log') {
      const log = state.logs.find(l => l.id === btn.dataset.logId);
      if (log) openLogModal({ editLog: log });
    } else if (action === 'delete-log') {
      state.logs = state.logs.filter(l => l.id !== btn.dataset.logId);
      saveState(); renderAll(); showToast('Moment deleted', 'warn');
    }
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'h' || e.key === 'H') requestToggleStealth();
  });
}

loadState();
wireEvents();
if (state.activeSession) ensureLiveTicker();
renderAll();

// Register offline Service Worker when served over HTTPS (GitHub Pages)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
