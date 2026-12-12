/* DayPulse — Module 4: PG2027 Bridge, Apple/Google Health Importers, Scaffolds & Export */
'use strict';

// ===================== PG2027 APP SYNC (DUTY, STUDY & SLEEP) =====================
function applyPg2027Sync(dateISO, dutyHrs, studyHrs, sleepHrs) {
  const d = dateISO || todayISO();
  const dutyMins = Math.round(Math.max(0, Number(dutyHrs) || 0) * 60);
  const studyMins = Math.round(Math.max(0, Number(studyHrs) || 0) * 60);
  const sleepMins = Math.round(Math.max(0, Number(sleepHrs) || 0) * 60);

  if (dutyMins === 0 && studyMins === 0 && sleepMins === 0) {
    showToast('Enter at least one non-zero hour from PG2027', 'warn');
    return false;
  }

  // Remove previous PG2027-synced blocks for this date to avoid duplicates
  state.logs = state.logs.filter(l => !(l.date === d && l.source === 'pg2027'));

  if (sleepMins > 0) {
    const endS = Math.min(480, 60 + sleepMins);
    state.logs.push({
      id: uid(), categoryId: 'sleep', date: d, startMin: 30, endMin: Math.min(1439, 30 + sleepMins),
      count: null, trigger: '', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now()
    });
    // Also mirror sleep hours into Watch/Health card if empty
    const w = getWatchData(d);
    if (!w.sleep) {
      w.sleep = Number((sleepMins / 60).toFixed(1));
      w.source = w.source || 'PG2027 Sleep Sync';
    }
  }
  if (dutyMins > 0) {
    state.logs.push({
      id: uid(), categoryId: 'duty', date: d, startMin: 510, endMin: Math.min(1439, 510 + dutyMins),
      count: null, trigger: 'Focused', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now()
    });
  }
  if (studyMins > 0) {
    const stStart = dutyMins > 0 ? Math.min(1200, 510 + dutyMins + 45) : 900;
    state.logs.push({
      id: uid(), categoryId: 'study', date: d, startMin: stStart, endMin: Math.min(1439, stStart + studyMins),
      count: null, trigger: 'Focused', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now()
    });
    getDailyCheckin(d).core.anki_done = true;
  }

  state.pgSyncByDate[d] = {
    dutyHrs: Number((dutyMins / 60).toFixed(1)),
    studyHrs: Number((studyMins / 60).toFixed(1)),
    sleepHrs: Number((sleepMins / 60).toFixed(1)),
    syncedAt: Date.now()
  };

  awardXP(25, 'Synced Duty & Sleep from PG2027');
  saveState();
  renderAll();
  return true;
}

function applyPg2027RowQuiet(dateISO, dutyHrs, studyHrs, sleepHrs) {
  const d = dateISO || todayISO();
  const dutyMins = Math.round(Math.max(0, Number(dutyHrs) || 0) * 60);
  const studyMins = Math.round(Math.max(0, Number(studyHrs) || 0) * 60);
  const sleepMins = Math.round(Math.max(0, Number(sleepHrs) || 0) * 60);
  if (dutyMins === 0 && studyMins === 0 && sleepMins === 0) return false;

  state.logs = state.logs.filter(l => !(l.date === d && l.source === 'pg2027'));
  if (sleepMins > 0) {
    state.logs.push({ id: uid(), categoryId: 'sleep', date: d, startMin: 30, endMin: Math.min(1439, 30 + sleepMins), count: null, trigger: '', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now() });
    const w = getWatchData(d);
    if (!w.sleep) { w.sleep = Number((sleepMins / 60).toFixed(1)); w.source = w.source || 'PG2027 Sleep Sync'; }
  }
  if (dutyMins > 0) {
    state.logs.push({ id: uid(), categoryId: 'duty', date: d, startMin: 510, endMin: Math.min(1439, 510 + dutyMins), count: null, trigger: 'Focused', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now() });
  }
  if (studyMins > 0) {
    const stStart = dutyMins > 0 ? Math.min(1200, 510 + dutyMins + 45) : 900;
    state.logs.push({ id: uid(), categoryId: 'study', date: d, startMin: stStart, endMin: Math.min(1439, stStart + studyMins), count: null, trigger: 'Focused', note: 'Synced from PG2027', source: 'pg2027', createdAt: Date.now() });
    getDailyCheckin(d).core.anki_done = true;
  }
  state.pgSyncByDate[d] = { dutyHrs: Number((dutyMins / 60).toFixed(1)), studyHrs: Number((studyMins / 60).toFixed(1)), sleepHrs: Number((sleepMins / 60).toFixed(1)), syncedAt: Date.now() };
  return true;
}

function autoScanPg2027Storage() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k !== STORAGE_KEY && /pg2027|neet|duty|sleep|study/i.test(k)) keys.push(k);
    }
    if (keys.length === 0) {
      showToast('No PG2027 storage found on this origin yet — host both apps on the same GitHub Pages account or use Quick Sync', 'info');
      return false;
    }
    let imported = 0;
    keys.forEach(k => {
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (!parsed || typeof parsed !== 'object') return;
        const rows = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.logs) ? parsed.logs : [parsed]);
        rows.forEach(obj => {
          if (!obj || typeof obj !== 'object') return;
          const d = (obj.date && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)) ? obj.date : todayISO();
          const duty = obj.dutyHours ?? obj.duty_hours ?? (obj.dutyMins ? obj.dutyMins / 60 : 0);
          const study = obj.studyHours ?? obj.study_hours ?? (obj.studyMins ? obj.studyMins / 60 : 0);
          const sleep = obj.sleepHours ?? obj.sleep_hours ?? (obj.sleepMins ? obj.sleepMins / 60 : 0);
          if (applyPg2027RowQuiet(d, duty, study, sleep)) imported++;
        });
      } catch (err) {}
    });
    if (imported > 0) {
      awardXP(Math.min(60, imported * 20), `Auto-synced ${imported} day${imported > 1 ? 's' : ''} from PG2027`);
      saveState(); renderAll(); closeModal('modal-pg-sync');
      return true;
    }
    showToast(`Found ${keys.length} PG2027 key(s) but no matching duty/sleep numbers — use Quick Sync or Copy JS Helper`, 'warn');
    return false;
  } catch (err) {
    showToast('Browser storage access unavailable', 'warn');
    return false;
  }
}

function parsePg2027Payload(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) { showToast('Nothing to import', 'danger'); return false; }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      let imported = 0;
      rows.forEach(obj => {
        if (!obj || typeof obj !== 'object') return;
        const date = (obj.date && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)) ? obj.date : todayISO();
        const duty = obj.dutyHours ?? obj.duty_hours ?? (obj.dutyMins ? obj.dutyMins / 60 : 0);
        const study = obj.studyHours ?? obj.study_hours ?? (obj.studyMins ? obj.studyMins / 60 : 0);
        const sleep = obj.sleepHours ?? obj.sleep_hours ?? (obj.sleepMins ? obj.sleepMins / 60 : 0);
        if (applyPg2027RowQuiet(date, duty, study, sleep)) imported++;
      });
      if (imported > 0) {
        awardXP(Math.min(75, imported * 25), `Synced ${imported} day${imported > 1 ? 's' : ''} from PG2027`);
        saveState(); renderAll();
        return true;
      }
      showToast('No non-zero PG2027 hours found', 'warn');
      return false;
    } catch (e) {
      showToast('Invalid PG2027 JSON format', 'danger');
      return false;
    }
  }
  // Multi-row CSV support (date,duty,study,sleep)
  if (trimmed.includes(',') && trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const headers = lines[0].split(',').map(h => h.replace(/"/g, '').trim().toLowerCase());
    let imported = 0;
    for (let r = 1; r < lines.length; r++) {
      const vals = lines[r].split(',').map(v => v.replace(/"/g, '').trim());
      let date = todayISO(), duty = 0, study = 0, sleep = 0;
      headers.forEach((h, idx) => {
        if (h.includes('date') && /^\d{4}-\d{2}-\d{2}$/.test(vals[idx])) date = vals[idx];
        else if (h.includes('duty')) duty = Number(vals[idx]) || 0;
        else if (h.includes('study')) study = Number(vals[idx]) || 0;
        else if (h.includes('sleep')) sleep = Number(vals[idx]) || 0;
      });
      if (applyPg2027RowQuiet(date, duty, study, sleep)) imported++;
    }
    if (imported > 0) {
      awardXP(Math.min(75, imported * 25), `Synced ${imported} day${imported > 1 ? 's' : ''} from PG2027 CSV`);
      saveState(); renderAll();
      return true;
    }
  }
  showToast('Paste valid JSON or CSV from PG2027', 'danger');
  return false;
}

// ===================== DAY SCAFFOLD HELPER =====================
function applyDayScaffold(kind) {
  const d = state.selectedDate || todayISO();
  const existing = logsForDate(d);
  const run = () => {
    state.logs = state.logs.filter(l => l.date !== d);
    const templates = {
      duty: [
        { cat: 'sleep', s: 30, e: 420, note: 'Night sleep' },
        { cat: 'routine', s: 420, e: 475, note: 'Out of bed, brush, shower, 5m room reset, AM skincare' },
        { cat: 'duty', s: 510, e: 840, trig: 'Focused', note: 'Hospital internship shift' },
        { cat: 'routine', s: 840, e: 890, note: 'Lunch & power shake' },
        { cat: 'study', s: 900, e: 1050, trig: 'Focused', note: 'CoreBTR / Anki FSRS' },
        { cat: 'gym', s: 1065, e: 1125, trig: 'Focused', note: 'Barbell training' },
        { cat: 'gang', s: 1150, e: 1215, trig: 'Social', note: 'Chai & unwind with gang' },
        { cat: 'routine', s: 1290, e: 1320, note: 'Dinner & PM skincare' }
      ],
      crash: [
        { cat: 'sleep', s: 60, e: 540, note: 'Post-duty recovery sleep' },
        { cat: 'routine', s: 540, e: 590, note: '5-min room reset, shower, AM skincare, real meal' },
        { cat: 'study', s: 660, e: 750, trig: 'Post-Duty', note: 'Light Anki review only' },
        { cat: 'gang', s: 1020, e: 1110, trig: 'Social', note: 'Easy evening chai' },
        { cat: 'craft', s: 1140, e: 1180, trig: 'Focused', note: 'Acoustic guitar decompress' },
        { cat: 'routine', s: 1260, e: 1290, note: 'Dinner & PM skincare' }
      ],
      study: [
        { cat: 'sleep', s: 30, e: 450, note: 'Full 7h sleep' },
        { cat: 'routine', s: 450, e: 500, note: 'Brush, shower, room tidy, AM skincare' },
        { cat: 'study', s: 510, e: 720, trig: 'Focused', note: 'Morning NEET PG deep block' },
        { cat: 'routine', s: 720, e: 780, note: 'Lunch & walk' },
        { cat: 'study', s: 810, e: 1020, trig: 'Focused', note: 'Marrow QBank + Anki' },
        { cat: 'gym', s: 1050, e: 1115, trig: 'Focused', note: 'Strength session' },
        { cat: 'gang', s: 1140, e: 1210, trig: 'Social', note: 'Evening break with friends' },
        { cat: 'routine', s: 1260, e: 1300, note: 'Dinner & PM skincare' }
      ]
    };
    (templates[kind] || []).forEach(b => {
      state.logs.push({ id: uid(), categoryId: b.cat, date: d, startMin: b.s, endMin: b.e, count: null, trigger: b.trig || '', note: b.note || '', createdAt: Date.now() });
    });
    saveState(); renderAll();
    showToast('Day scaffold applied — edit any block to match reality', 'success');
  };
  if (existing.length > 0) {
    openConfirm('Replace Blocks on This Day?', `This will replace the ${existing.length} existing blocks on ${formatNiceDate(d)} with the selected scaffold.`, run);
  } else {
    run();
  }
}

// ===================== APPLE HEALTH / GOOGLE HEALTH PARSER =====================
function parseAndApplyHealthPayload(rawText, sourceLabel) {
  const today = todayISO();
  const trimmed = String(rawText || '').trim();
  if (!trimmed) { showToast('No health data found to import', 'danger'); return false; }

  const updates = {};
  let targetDate = today;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const obj = Array.isArray(parsed) ? (parsed[parsed.length - 1] || {}) : parsed;
      if (obj.date && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)) targetDate = obj.date;

      if (obj.data && Array.isArray(obj.data.metrics)) {
        obj.data.metrics.forEach(m => {
          const name = String(m.name || '').toLowerCase();
          const pts = Array.isArray(m.data) ? m.data : [];
          const last = pts[pts.length - 1];
          const val = last ? Number(last.qty ?? last.Avg ?? last.value ?? 0) : 0;
          if (!val) return;
          if (name.includes('active_energy')) updates.move = Math.round(val);
          else if (name.includes('exercise_time')) updates.exercise = Math.round(val);
          else if (name.includes('stand_hour')) updates.stand = Math.round(val);
          else if (name.includes('step_count')) updates.steps = Math.round(val);
          else if (name.includes('sleep')) updates.sleep = Number((val > 24 ? val / 60 : val).toFixed(1));
          else if (name.includes('resting_heart')) updates.rhr = Math.round(val);
          else if (name.includes('heart_rate_variability')) updates.hrv = Math.round(val);
          else if (name.includes('vo2')) updates.vo2 = Number(val.toFixed(1));
          else if (name.includes('oxygen')) updates.spo2 = Math.round(val <= 1 ? val * 100 : val);
        });
      } else {
        const mapNum = (keys) => {
          for (const k of keys) {
            if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
              const n = Number(obj[k]);
              if (!Number.isNaN(n)) return n;
            }
          }
          return undefined;
        };
        const mv = mapNum(['move', 'activeEnergy', 'active_energy', 'activeCalories', 'caloriesBurned']);
        const ex = mapNum(['exercise', 'exerciseMinutes', 'exercise_time', 'activeMinutes']);
        const st = mapNum(['stand', 'standHours', 'stand_hours']);
        const sp = mapNum(['steps', 'stepCount', 'step_count']);
        const sl = mapNum(['sleep', 'sleepHours', 'sleep_hours', 'sleepDuration']);
        const rh = mapNum(['rhr', 'restingHeartRate', 'resting_hr', 'restingHR']);
        const hv = mapNum(['hrv', 'heartRateVariability', 'hrvMs']);
        const v2 = mapNum(['vo2', 'vo2Max', 'vo2_max']);
        const o2 = mapNum(['spo2', 'bloodOxygen', 'oxygenSaturation']);
        if (mv !== undefined) updates.move = Math.round(mv);
        if (ex !== undefined) updates.exercise = Math.round(ex);
        if (st !== undefined) updates.stand = Math.round(st);
        if (sp !== undefined) updates.steps = Math.round(sp);
        if (sl !== undefined) updates.sleep = Number((sl > 24 ? sl / 60 : sl).toFixed(1));
        if (rh !== undefined) updates.rhr = Math.round(rh);
        if (hv !== undefined) updates.hrv = Math.round(hv);
        if (v2 !== undefined) updates.vo2 = Number(v2.toFixed(1));
        if (o2 !== undefined) updates.spo2 = Math.round(o2 <= 1 ? o2 * 100 : o2);
        if (obj.workoutDone !== undefined) updates.workoutDone = Boolean(obj.workoutDone);
      }
    } catch (e) {
      showToast('Invalid JSON format — check template and try again', 'danger');
      return false;
    }
  } else if (trimmed.includes('<Record') || trimmed.includes('HKQuantityTypeIdentifier')) {
    const sumMap = { move: 0, exercise: 0, steps: 0 };
    const latestMap = {};
    const re = /<Record[^>]*type="([^"]+)"[^>]*value="([^"]+)"[^>]*>/gi;
    let m;
    while ((m = re.exec(trimmed)) !== null) {
      const type = m[1], val = Number(m[2]);
      if (Number.isNaN(val)) continue;
      if (type.includes('ActiveEnergyBurned')) sumMap.move += val;
      else if (type.includes('AppleExerciseTime')) sumMap.exercise += val;
      else if (type.includes('StepCount')) sumMap.steps += val;
      else if (type.includes('RestingHeartRate')) latestMap.rhr = Math.round(val);
      else if (type.includes('HeartRateVariabilitySDNN')) latestMap.hrv = Math.round(val);
      else if (type.includes('VO2Max')) latestMap.vo2 = Number(val.toFixed(1));
      else if (type.includes('OxygenSaturation')) latestMap.spo2 = Math.round(val <= 1 ? val * 100 : val);
    }
    if (sumMap.move > 0) updates.move = Math.round(sumMap.move);
    if (sumMap.exercise > 0) updates.exercise = Math.round(sumMap.exercise);
    if (sumMap.steps > 0) updates.steps = Math.round(sumMap.steps);
    Object.assign(updates, latestMap);
  } else if (trimmed.includes(',') && trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    if (lines.length >= 2) {
      const headers = lines[0].split(',').map(h => h.replace(/"/g, '').trim().toLowerCase());
      const vals = lines[lines.length - 1].split(',').map(v => v.replace(/"/g, '').trim());
      headers.forEach((h, idx) => {
        const n = Number(vals[idx]);
        if (Number.isNaN(n) || vals[idx] === '') return;
        if (h.includes('move') || h.includes('active_energy') || h.includes('active_cal')) updates.move = Math.round(n);
        else if (h.includes('exercise')) updates.exercise = Math.round(n);
        else if (h.includes('stand')) updates.stand = Math.round(n);
        else if (h.includes('step')) updates.steps = Math.round(n);
        else if (h.includes('sleep')) updates.sleep = Number((n > 24 ? n / 60 : n).toFixed(1));
        else if (h.includes('rhr') || h.includes('resting')) updates.rhr = Math.round(n);
        else if (h.includes('hrv')) updates.hrv = Math.round(n);
        else if (h.includes('vo2')) updates.vo2 = Number(n.toFixed(1));
        else if (h.includes('spo2') || h.includes('oxygen')) updates.spo2 = Math.round(n <= 1 ? n * 100 : n);
      });
    }
  }

  const keysFound = Object.keys(updates);
  if (keysFound.length === 0) {
    showToast('No recognized Apple Health / Google Health fields found', 'danger');
    return false;
  }

  const cur = getWatchData(targetDate);
  const hadPrev = Boolean(cur.move || cur.steps || cur.hrv);
  state.watchByDate[targetDate] = Object.assign({}, cur, updates, { source: sourceLabel || 'Imported' });
  if (updates.workoutDone || (updates.exercise && updates.exercise >= 40)) {
    getDailyCheckin(targetDate).core.gym_lift = true;
  }
  if (!hadPrev) awardXP(25, `Synced ${keysFound.length} health metrics`);
  else showToast(`Synced ${keysFound.length} health metrics (${sourceLabel})`, 'success');
  saveState();
  renderAll();
  return true;
}

function copyTextSafe(text, toastMsg = 'Copied to clipboard') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(toastMsg, 'success')).catch(() => fallbackCopy(text, toastMsg));
  } else {
    fallbackCopy(text, toastMsg);
  }
}

function fallbackCopy(text, toastMsg) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); showToast(toastMsg, 'success'); } catch (e) { showToast('Copy manually from the box', 'info'); }
  ta.remove();
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCSV() {
  const headers = ['Date', 'Start', 'End', 'Duration_Mins', 'Activity', 'Group', 'Count', 'Trigger', 'Note'];
  const rows = state.logs.slice().sort((a, b) => (a.date + minsToHHMM(a.startMin)).localeCompare(b.date + minsToHHMM(b.startMin))).map(l => {
    const cat = getCat(l.categoryId);
    const note = (state.stealthMode && cat && cat.isPrivate) ? '' : (l.note || '');
    return [l.date, minsToHHMM(l.startMin), minsToHHMM(l.endMin), Math.max(0, l.endMin - l.startMin), catDisplayName(cat), cat ? cat.group : '', l.count || '', l.trigger || '', note].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });
  downloadFile(`daypulse_${todayISO()}.csv`, [headers.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
  showToast('CSV exported', 'success');
}

function exportJSON() {
  downloadFile(`daypulse_backup_${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json');
  showToast('Full JSON backup downloaded', 'success');
}

function importJSON(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || '{}'));
      if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.logs)) { showToast('Invalid backup file', 'danger'); return; }
      state = Object.assign({}, state, parsed);
      saveState(); renderAll();
      showToast(`Restored ${state.logs.length} moments`, 'success');
    } catch (e) { showToast('Could not parse JSON file', 'danger'); }
  };
  reader.readAsText(file);
}
