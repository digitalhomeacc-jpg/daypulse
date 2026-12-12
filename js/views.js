/* DayPulse — Module 5: View Renderers (Ideal Me, Now, Health, Timeline, Control, Insights) */
'use strict';

// ===================== RENDERERS =====================
function renderHeaderAndNav() {
  document.getElementById('header-date-label').textContent = formatNiceDate(todayISO());
  const demoBadge = document.getElementById('demo-badge');
  if (state.isDemoMode) demoBadge.classList.remove('hidden');
  else demoBadge.classList.add('hidden');

  const tier = getCurrentTier(state.xpTotal);
  const lvlPill = document.getElementById('header-level-pill');
  if (lvlPill) lvlPill.textContent = `LV ${tier.level} · ${tier.name}`;

  const livePill = document.getElementById('btn-header-live-pill');
  if (state.activeSession && state.activeTab !== 'now') {
    livePill.classList.remove('hidden'); livePill.classList.add('flex');
    updateLiveClockDisplay();
  } else {
    livePill.classList.add('hidden'); livePill.classList.remove('flex');
  }

  const btn = document.getElementById('btn-stealth-toggle');
  const navReduce = document.getElementById('nav-reduce-label');
  const hintChip = document.getElementById('stealth-hint-chip');
  const reduceStatLabel = document.getElementById('stat-reduce-today-label');
  const socialStatLabel = document.getElementById('stat-social-today-label');
  const kpiSocialLabel = document.getElementById('kpi-social-label');

  if (state.stealthMode) {
    btn.className = 'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20';
    btn.innerHTML = '<i data-lucide="shield-check" class="w-3.5 h-3.5"></i><span>Stealth On</span>';
    navReduce.textContent = 'Control';
    if (reduceStatLabel) reduceStatLabel.textContent = 'Watchlist';
    if (socialStatLabel) socialStatLabel.textContent = 'Social + Games';
    if (kpiSocialLabel) kpiSocialLabel.textContent = 'Social + Games';
    if (hintChip) hintChip.innerHTML = '<i data-lucide="shield-check" class="w-3 h-3"></i> Discreet labels active';
  } else {
    btn.className = 'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer bg-base-850 border-zinc-700 text-zinc-300 hover:text-white';
    btn.innerHTML = '<i data-lucide="eye" class="w-3.5 h-3.5"></i><span>Stealth Off</span>';
    navReduce.textContent = 'Reduce';
    if (reduceStatLabel) reduceStatLabel.textContent = 'Reduce Logs';
    if (socialStatLabel) socialStatLabel.textContent = 'Gang + Poker';
    if (kpiSocialLabel) kpiSocialLabel.textContent = 'Gang + Poker';
    if (hintChip) hintChip.innerHTML = '<i data-lucide="eye" class="w-3 h-3"></i> Full labels visible';
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('data-active', b.dataset.tab === state.activeTab ? 'true' : 'false'));
  ['ideal', 'now', 'fuel', 'timeline', 'reduce', 'insights'].forEach(t => {
    const sec = document.getElementById(`view-${t}`);
    if (sec) sec.classList.toggle('hidden', t !== state.activeTab);
  });
}

function renderIdealView() {
  const today = todayISO();
  const scores = computePillarScores(today);
  const checkin = getDailyCheckin(today);

  // Energy Mode buttons
  document.getElementById('btn-mode-floor').setAttribute('data-selected', state.dayMode === 'floor' ? 'true' : 'false');
  document.getElementById('btn-mode-build').setAttribute('data-selected', state.dayMode === 'build' ? 'true' : 'false');
  document.getElementById('ideal-ring-caption').textContent = state.dayMode === 'floor' ? 'Floor Today' : 'Full Build';

  const arc = document.getElementById('ideal-ring-arc');
  if (arc) arc.style.strokeDashoffset = String((314.16 - (314.16 * (scores.overall / 100))).toFixed(2));
  document.getElementById('ideal-score-pct').textContent = `${scores.overall}%`;

  const tier = getCurrentTier(state.xpTotal);
  const nextTier = getNextTier(state.xpTotal);
  document.getElementById('ideal-tier-badge').textContent = `LV ${tier.level} · ${tier.name.toUpperCase()}`;
  document.getElementById('ideal-xp-val').textContent = `${state.xpTotal} XP`;

  const demoBtn = document.getElementById('btn-ideal-demo');
  if (demoBtn) demoBtn.textContent = state.isDemoMode ? 'Clear Demo' : 'Preview Sample Week';

  if (nextTier) {
    const span = Math.max(1, nextTier.minXp - tier.minXp);
    const prog = Math.min(100, Math.max(2, Math.round(((state.xpTotal - tier.minXp) / span) * 100)));
    document.getElementById('ideal-next-tier-label').textContent = `Next tier: Lv ${nextTier.level} · ${nextTier.name}`;
    document.getElementById('ideal-xp-needed').textContent = `${state.xpTotal} / ${nextTier.minXp} XP`;
    document.getElementById('ideal-xp-bar').style.width = `${prog}%`;
  } else {
    document.getElementById('ideal-next-tier-label').textContent = 'Top Tier — Hold the Line';
    document.getElementById('ideal-xp-needed').textContent = `${state.xpTotal} XP`;
    document.getElementById('ideal-xp-bar').style.width = '100%';
  }

  document.getElementById('ideal-manifesto-text').textContent = state.manifesto;

  const pillars = [
    { name: 'Basics & Tidy', val: scores.basics, color: '#10b981' },
    { name: 'Body & Health', val: scores.physique, color: '#38bdf8' },
    { name: 'Personality', val: scores.personality, color: '#f59e0b' },
    { name: 'Self-Control', val: scores.discipline, color: '#f43f5e' },
    { name: 'Headspace', val: scores.stability, color: '#a78bfa' }
  ];
  document.getElementById('pillar-mini-strip').innerHTML = pillars.map(p => `
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800/90 space-y-1.5">
      <div class="flex items-center justify-between text-[11px]">
        <span class="text-zinc-400 font-medium truncate">${p.name}</span>
        <span class="font-mono font-bold text-white">${p.val}%</span>
      </div>
      <div class="h-1.5 w-full rounded-full bg-base-900 overflow-hidden">
        <div class="h-full rounded-full transition-all duration-500" style="width:${p.val}%;background:${p.color}"></div>
      </div>
    </div>
  `).join('');

  // The Floor Checklist (Basics: Out of bed, brush, shower, room tidy, AM/PM skincare, real meal)
  const doneFloor = FLOOR_ITEMS.filter(it => checkin.floor[it.id]).length;
  document.getElementById('floor-progress-pill').textContent = `${doneFloor}/${FLOOR_ITEMS.length}`;
  document.getElementById('checklist-floor').innerHTML = FLOOR_ITEMS.map(it => {
    const done = Boolean(checkin.floor[it.id]);
    return `
      <button type="button" data-action="toggle-check" data-list="floor" data-item-id="${it.id}" data-done="${done}"
        class="check-item w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-base-950 border border-zinc-800 hover:border-emerald-500/40 text-left transition-all cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600'}">
            ${done ? '<i data-lucide="check" class="w-3.5 h-3.5"></i>' : ''}
          </span>
          <span class="text-xs font-medium leading-snug ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}">${escapeHtml(it.label)}</span>
        </div>
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-base-850 text-emerald-400 shrink-0">${it.tag}</span>
      </button>
    `;
  }).join('');

  // Radar
  if (typeof Chart !== 'undefined') {
    if (chartRadar) chartRadar.destroy();
    chartRadar = new Chart(document.getElementById('chart-ideal-radar'), {
      type: 'radar',
      data: {
        labels: ['Basics & Tidy', 'Body & Health', 'Personality', 'Self-Control', 'Headspace'],
        datasets: [
          {
            label: 'Full Target',
            data: [100, 100, 100, 100, 100],
            borderColor: 'rgba(161, 161, 170, 0.25)',
            borderDash: [4, 4],
            backgroundColor: 'rgba(161, 161, 170, 0.03)',
            pointRadius: 0,
            borderWidth: 1.5
          },
          {
            label: 'Today',
            data: [scores.basics, scores.physique, scores.personality, scores.discipline, scores.stability],
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.18)',
            pointBackgroundColor: '#10b981',
            pointBorderColor: '#ffffff',
            pointRadius: 4,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            min: 0, max: 100,
            ticks: { display: false, stepSize: 25 },
            grid: { color: 'rgba(161, 161, 170, 0.12)' },
            angleLines: { color: 'rgba(161, 161, 170, 0.12)' },
            pointLabels: { color: '#d4d4d8', font: { size: 11, family: 'Inter', weight: '600' } }
          }
        },
        plugins: { legend: { position: 'bottom', labels: { color: '#a1a1aa', font: { size: 11 }, boxWidth: 10 } } }
      }
    });
  }

  // Headspace
  const moodLabels = { 5: 'Locked In', 4: 'Steady', 3: 'Restless', 2: 'Heavy', 1: 'Drained' };
  document.querySelectorAll('.mood-pill').forEach(b => b.setAttribute('data-selected', Number(b.dataset.mood) === checkin.mood ? 'true' : 'false'));
  const badge = document.getElementById('stability-status-badge');
  if (checkin.mood && MOOD_COACH[checkin.mood]) {
    badge.textContent = moodLabels[checkin.mood];
    document.getElementById('coach-title').textContent = MOOD_COACH[checkin.mood].title;
    document.getElementById('coach-text').textContent = MOOD_COACH[checkin.mood].text;
  } else {
    badge.textContent = 'Check in';
  }
  const noteInput = document.getElementById('input-stability-note');
  if (noteInput && document.activeElement !== noteInput) {
    noteInput.value = checkin.note ? (state.stealthMode ? '•••••• (saved · hidden in Stealth)' : checkin.note) : '';
  }

  // Personality & Edge Checklist
  const donePers = PERSONALITY_ITEMS.filter(it => checkin.presence[it.id]).length;
  document.getElementById('presence-progress-pill').textContent = `${donePers}/${PERSONALITY_ITEMS.length}`;
  document.getElementById('checklist-presence').innerHTML = PERSONALITY_ITEMS.map(it => {
    const done = Boolean(checkin.presence[it.id]);
    return `
      <button type="button" data-action="toggle-check" data-list="presence" data-item-id="${it.id}" data-done="${done}"
        class="check-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-base-950 border border-zinc-800 hover:border-zinc-600 text-left transition-all cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600'}">
            ${done ? '<i data-lucide="check" class="w-3 h-3"></i>' : ''}
          </span>
          <span class="text-xs font-medium truncate ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}">${escapeHtml(it.label)}</span>
        </div>
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-base-850 text-zinc-400 shrink-0">${it.tag} · +${it.xp}</span>
      </button>
    `;
  }).join('');

  // Edge Rep
  const edgeIdx = (checkin.edgeIdx || 0) % DAILY_EDGE_REPS.length;
  document.getElementById('daily-edge-text').textContent = DAILY_EDGE_REPS[edgeIdx];
  const edgeBtn = document.getElementById('btn-complete-edge');
  if (checkin.edgeDone) {
    edgeBtn.textContent = 'Completed Today ✓';
    edgeBtn.className = 'w-full py-1.5 rounded-lg text-xs font-semibold border cursor-pointer bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
  } else {
    edgeBtn.textContent = 'Mark Rep Done (+30 XP)';
    edgeBtn.className = 'w-full py-1.5 rounded-lg text-xs font-semibold border cursor-pointer bg-base-850 hover:bg-base-800 border-zinc-700 text-zinc-100';
  }

  // Build Mode Checklist + PG2027 Status
  const doneCore = CORE_HABITS.filter(it => checkin.core[it.id]).length;
  document.getElementById('core-habits-progress-pill').textContent = `${doneCore}/${CORE_HABITS.length}`;
  document.getElementById('checklist-core').innerHTML = CORE_HABITS.map(it => {
    const done = Boolean(checkin.core[it.id]);
    return `
      <button type="button" data-action="toggle-check" data-list="core" data-item-id="${it.id}" data-done="${done}"
        class="check-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-base-950 border border-zinc-800 hover:border-zinc-600 text-left transition-all cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600'}">
            ${done ? '<i data-lucide="check" class="w-3 h-3"></i>' : ''}
          </span>
          <span class="text-xs font-medium truncate ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}">${escapeHtml(it.label)}</span>
        </div>
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-base-850 text-sky-400 shrink-0">+${it.xp} XP</span>
      </button>
    `;
  }).join('');

  const pgToday = state.pgSyncByDate[today];
  document.getElementById('pg2027-status-text').textContent = pgToday
    ? `Synced today: Duty ${pgToday.dutyHrs}h · Study ${pgToday.studyHrs}h · Sleep ${pgToday.sleepHrs}h`
    : 'Import Duty, Study & Sleep from your pg2027 app';

  // Morning Lock Banner (from yesterday's or today's debrief)
  const yesterday = offsetDateISO(today, -1);
  const lockText = (state.debriefsByDate[yesterday] && state.debriefsByDate[yesterday].tomorrowLock)
    || (state.debriefsByDate[today] && state.debriefsByDate[today].tomorrowLock) || '';
  const lockBanner = document.getElementById('morning-lock-banner');
  if (lockText && !state.morningLockDoneByDate[today]) {
    lockBanner.classList.remove('hidden');
    document.getElementById('morning-lock-text').textContent = lockText;
  } else {
    lockBanner.classList.add('hidden');
  }

  // Micro-Steps Drawer inside The Floor (Room 4 zones, AM Skin 4 steps, PM Skin 2 steps)
  const micro = checkin.micro || {};
  const renderMicroList = (items, containerId) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = items.map(it => {
      const done = Boolean(micro[it.id]);
      return `
        <button type="button" data-action="toggle-micro" data-micro-id="${it.id}"
          class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-base-900 border ${done ? 'border-emerald-500/40 text-zinc-500 line-through' : 'border-zinc-800 hover:border-zinc-600 text-zinc-200'} text-[11px] text-left transition-colors cursor-pointer">
          <span class="w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600'}">${done ? '✓' : ''}</span>
          <span class="truncate">${escapeHtml(it.label)}</span>
        </button>
      `;
    }).join('');
  };
  renderMicroList(MICRO_ROOM_ZONES, 'micro-room-list');
  renderMicroList(MICRO_AM_SKIN, 'micro-am-skin-list');
  renderMicroList(MICRO_PM_SKIN, 'micro-pm-skin-list');
  const allMicro = [...MICRO_ROOM_ZONES, ...MICRO_AM_SKIN, ...MICRO_PM_SKIN];
  const doneMicro = allMicro.filter(it => micro[it.id]).length;
  document.getElementById('micro-steps-count').textContent = `${doneMicro}/${allMicro.length} micro-wins`;

  // 30-Day Consistency Heatmap & Streaks
  const streaks = computeFloorStreaks();
  document.getElementById('streak-current-pill').textContent = `${streaks.current}d Floor Streak`;
  document.getElementById('streak-best-pill').textContent = `Best: ${streaks.best}d`;

  const heatEl = document.getElementById('heatmap-30d-grid');
  let heatHtml = '';
  for (let i = -29; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    const sc = computePillarScores(iso);
    const c = state.dailyCheckins[iso];
    const doneF = c && c.floor ? FLOOR_ITEMS.filter(it => c.floor[it.id]).length : 0;
    const hasLogs = logsForDate(iso).length > 0;
    let cls = 'bg-base-950 border-zinc-800/80';
    if (sc.buildScore >= 75) cls = 'bg-emerald-400 border-emerald-300';
    else if (doneF >= 5 || sc.buildScore >= 50) cls = 'bg-emerald-600/80 border-emerald-500/60';
    else if (doneF > 0 || hasLogs) cls = 'bg-emerald-950 border-emerald-800';
    const isCur = iso === today;
    const tip = `${formatNiceDate(iso)} · Floor ${doneF}/7 · Build ${sc.buildScore}%`;
    heatHtml += `<button type="button" data-action="jump-date" data-iso="${iso}" title="${escapeHtml(tip)}" class="heat-cell aspect-square rounded-md border ${cls} ${isCur ? 'ring-1 ring-white' : ''} cursor-pointer"></button>`;
  }
  heatEl.innerHTML = heatHtml;

  // Proof Locker Badges
  const badges = computeProofBadges();
  const unlockedCount = badges.filter(b => b.unlocked).length;
  document.getElementById('proof-count-label').textContent = `${unlockedCount} / ${badges.length} unlocked`;
  document.getElementById('proof-badges-grid').innerHTML = badges.map(b => `
    <div class="p-2.5 rounded-xl border ${b.unlocked ? 'bg-emerald-500/10 border-emerald-500/35' : 'bg-base-950 border-zinc-800/80 opacity-55'} space-y-1">
      <div class="flex items-center justify-between">
        <i data-lucide="${b.icon}" class="w-3.5 h-3.5 ${b.unlocked ? 'text-emerald-400' : 'text-zinc-500'}"></i>
        <span class="text-[9px] font-mono uppercase ${b.unlocked ? 'text-emerald-300' : 'text-zinc-600'}">${b.unlocked ? 'Proof' : 'Locked'}</span>
      </div>
      <div class="text-[11px] font-bold ${b.unlocked ? 'text-white' : 'text-zinc-400'} truncate">${b.title}</div>
      <div class="text-[10px] text-zinc-500 truncate">${b.sub}</div>
    </div>
  `).join('');
}

function renderDayBar(containerId, iso) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = logsForDate(iso);
  let html = '';
  list.forEach(l => {
    const cat = getCat(l.categoryId);
    const leftPct = (l.startMin / 1440) * 100;
    const widthPct = Math.max(0.4, ((l.endMin - l.startMin) / 1440) * 100);
    const title = `${catDisplayName(cat)} · ${minsToHHMM(l.startMin)}–${minsToHHMM(l.endMin)} (${formatDuration(l.endMin - l.startMin)})`;
    html += `<div title="${escapeHtml(title)}" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;background:${cat ? cat.color : '#10b981'}" class="absolute top-0 bottom-0 opacity-90 hover:opacity-100 transition-opacity"></div>`;
  });
  if (iso === todayISO()) {
    const nowPct = (nowMins() / 1440) * 100;
    html += `<div title="Now (${minsToHHMM(nowMins())})" style="left:${nowPct.toFixed(2)}%" class="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_#fff] z-10"></div>`;
  }
  el.innerHTML = html;
}

function renderNowView() {
  const idleEl = document.getElementById('live-idle-state');
  const activeEl = document.getElementById('live-active-state');
  const demoBtn = document.getElementById('btn-demo-banner');
  if (demoBtn) demoBtn.textContent = state.isDemoMode ? 'Clear Demo Data' : 'Preview Sample Week';

  if (state.activeSession) {
    idleEl.classList.add('hidden'); activeEl.classList.remove('hidden');
    const cat = getCat(state.activeSession.categoryId);
    document.getElementById('live-cat-name').textContent = catDisplayName(cat);
    document.getElementById('live-started-at').textContent = `Started ${minsToHHMM(state.activeSession.startMin)}`;
    const wrap = document.getElementById('live-icon-wrap');
    wrap.style.backgroundColor = `${cat.color}22`; wrap.style.color = cat.color;
    wrap.innerHTML = `<i data-lucide="${escapeHtml(cat.icon || 'activity')}" class="w-5 h-5"></i>`;
    updateLiveClockDisplay();
  } else {
    idleEl.classList.remove('hidden'); activeEl.classList.add('hidden');
  }

  const today = todayISO();
  renderDayBar('mini-day-bar', today);
  const stats = computeDayStats(today);
  document.getElementById('today-mapped-pill').textContent = `${formatDuration(stats.totalMins)} mapped`;
  document.getElementById('stat-prod-today').textContent = formatDuration(stats.prodMins);
  document.getElementById('stat-social-today').textContent = formatDuration(stats.socialMins);
  document.getElementById('stat-reduce-today').textContent = stats.reduceLogs === 1 ? '1 log' : `${stats.reduceLogs} logs`;

  document.getElementById('grid-core-social').innerHTML = state.categories.filter(c => c.group !== 'reduce').map(cat => {
    const isRunning = state.activeSession && state.activeSession.categoryId === cat.id;
    const todayMins = logsForDate(today).filter(l => l.categoryId === cat.id).reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0);
    return `
      <button type="button" data-action="start-moment" data-cat-id="${escapeHtml(cat.id)}"
        style="--tile-color:${cat.color}"
        class="group text-left p-3.5 rounded-2xl bg-base-900 hover:bg-base-850 border border-zinc-800/90 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${isRunning ? 'tile-active' : ''}">
        <div class="flex items-center justify-between gap-2">
          <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${cat.color}1e;color:${cat.color}">
            <i data-lucide="${escapeHtml(cat.icon || 'circle')}" class="w-4 h-4"></i>
          </div>
          ${isRunning
            ? `<span class="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Live</span>`
            : `<span class="text-[11px] font-mono text-zinc-400">${todayMins > 0 ? formatDuration(todayMins) : '0m'}</span>`
          }
        </div>
        <div>
          <div class="text-sm font-semibold text-white truncate">${escapeHtml(catDisplayName(cat))}</div>
          <div class="text-[11px] text-zinc-500 capitalize">${isRunning ? 'Tap to stop & save' : cat.group}</div>
        </div>
      </button>
    `;
  }).join('');

  document.getElementById('grid-reduce').innerHTML = state.categories.filter(c => c.group === 'reduce').map(cat => {
    const isRunning = state.activeSession && state.activeSession.categoryId === cat.id;
    const usage = computeHabitTodayUsage(cat.id, today);
    const cap = cat.dailyCap !== null && cat.dailyCap !== undefined ? cat.dailyCap : 1;
    const unit = cat.capUnit === 'mins' ? 'm' : '';
    const overCap = usage > cap;
    const statusCls = overCap ? 'text-rose-400 bg-rose-500/15 border-rose-500/30' : 'text-zinc-300 bg-base-950 border-zinc-800';
    return `
      <div style="--tile-color:${cat.color}" class="p-3.5 rounded-2xl bg-base-900 border border-zinc-800/90 flex flex-col gap-3 ${isRunning ? 'tile-active' : ''}">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${cat.color}1e;color:${cat.color}">
              <i data-lucide="${escapeHtml(state.stealthMode && cat.isPrivate ? 'shield' : (cat.icon || 'alert-circle'))}" class="w-4 h-4"></i>
            </div>
            <div class="min-w-0">
              <div class="text-sm font-semibold text-white truncate">${escapeHtml(catDisplayName(cat))}</div>
              <div class="text-[11px] text-zinc-400">${escapeHtml(computeCleanStreakText(cat.id))}</div>
            </div>
          </div>
          <span class="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-lg border shrink-0 ${statusCls}">${usage}${unit} / ${cap}${unit}</span>
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" data-action="start-moment" data-cat-id="${escapeHtml(cat.id)}"
            class="py-1.5 px-2 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${isRunning ? 'bg-emerald-500 border-emerald-400 text-zinc-950 font-semibold' : 'bg-base-850 hover:bg-base-800 border-zinc-800 text-zinc-200'}">
            ${isRunning ? 'Stop' : 'Time It'}
          </button>
          <button type="button" data-action="quick-log" data-cat-id="${escapeHtml(cat.id)}"
            class="py-1.5 px-2 rounded-xl text-[11px] font-medium bg-base-850 hover:bg-rose-500/20 hover:text-rose-200 hover:border-rose-500/40 border border-zinc-800 text-zinc-200 transition-colors cursor-pointer">
            ${cat.capUnit === 'mins' ? `+${cat.defaultMins || 15}m` : '+1 Log'}
          </button>
          <button type="button" data-action="resist-urge" data-cat-id="${escapeHtml(cat.id)}"
            class="py-1.5 px-2 rounded-xl text-[11px] font-medium bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 transition-colors cursor-pointer">
            Resisted ✓
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderFuelView() {
  const today = todayISO();
  const watch = getWatchData(today);
  const moveGoal = Math.max(100, Number(state.moveGoal) || 650);

  // Readiness Banner & Body Weight input
  const ready = computeReadiness(today);
  const scoreEl = document.getElementById('readiness-score-badge');
  scoreEl.textContent = ready.score !== null ? String(ready.score) : '--';
  scoreEl.style.color = ready.color;
  scoreEl.style.borderColor = ready.score !== null ? `${ready.color}66` : '#3f3f46';
  const zoneEl = document.getElementById('readiness-zone-pill');
  zoneEl.textContent = ready.zone;
  zoneEl.style.color = ready.color;
  document.getElementById('readiness-advice-text').textContent = ready.advice;
  const wtInput = document.getElementById('input-body-weight');
  if (wtInput && document.activeElement !== wtInput) {
    wtInput.value = state.weightByDate[today] !== undefined ? state.weightByDate[today] : '';
  }

  const metrics = [
    { label: 'Move Ring', val: watch.move !== '' ? `${watch.move}` : '—', unit: `/ ${moveGoal} kcal`, pct: watch.move ? Math.min(100, Math.round((Number(watch.move) / moveGoal) * 100)) : 0, color: '#f43f5e' },
    { label: 'Exercise', val: watch.exercise !== '' ? `${watch.exercise}` : '—', unit: '/ 45 min', pct: watch.exercise ? Math.min(100, Math.round((Number(watch.exercise) / 45) * 100)) : 0, color: '#10b981' },
    { label: 'Stand', val: watch.stand !== '' ? `${watch.stand}` : '—', unit: '/ 12 hrs', pct: watch.stand ? Math.min(100, Math.round((Number(watch.stand) / 12) * 100)) : 0, color: '#38bdf8' },
    { label: 'Steps', val: watch.steps !== '' ? Number(watch.steps).toLocaleString() : '—', unit: '/ 10k', pct: watch.steps ? Math.min(100, Math.round((Number(watch.steps) / 10000) * 100)) : 0, color: '#f59e0b' },
    { label: 'Sleep', val: watch.sleep !== '' ? `${watch.sleep}h` : '—', unit: 'target 7.5h', pct: watch.sleep ? Math.min(100, Math.round((Number(watch.sleep) / 7.5) * 100)) : 0, color: '#818cf8' },
    { label: 'Resting HR', val: watch.rhr !== '' ? `${watch.rhr}` : '—', unit: 'bpm', pct: watch.rhr ? 100 : 0, color: '#fb7185' },
    { label: 'HRV (Recovery)', val: watch.hrv !== '' ? `${watch.hrv}` : '—', unit: 'ms', pct: watch.hrv ? Math.min(100, Math.round((Number(watch.hrv) / 80) * 100)) : 0, color: '#34d399' },
    { label: 'VO2 Max', val: watch.vo2 !== '' ? `${watch.vo2}` : '—', unit: 'mL/kg', pct: watch.vo2 ? Math.min(100, Math.round((Number(watch.vo2) / 55) * 100)) : 0, color: '#0ea5e9' },
    { label: 'Blood O2', val: watch.spo2 !== '' ? `${watch.spo2}%` : '—', unit: 'SpO2', pct: watch.spo2 ? Number(watch.spo2) : 0, color: '#22d3ee' },
    { label: 'Strength Lift', val: watch.workoutDone ? 'Closed' : 'Pending', unit: 'Barbell', pct: watch.workoutDone ? 100 : 0, color: '#10b981' }
  ];

  document.getElementById('health-metrics-grid').innerHTML = metrics.map(m => `
    <div class="p-3 rounded-xl bg-base-950 border border-zinc-800/90 space-y-1.5">
      <div class="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
        <span>${m.label}</span>
        <span class="w-1.5 h-1.5 rounded-full" style="background:${m.color}"></span>
      </div>
      <div class="flex items-baseline gap-1">
        <span class="text-lg font-extrabold text-white tabular-nums">${m.val}</span>
        <span class="text-[10px] font-mono text-zinc-500">${m.unit}</span>
      </div>
      <div class="h-1 w-full rounded-full bg-base-900 overflow-hidden">
        <div class="h-full rounded-full transition-all duration-300" style="width:${m.pct}%;background:${m.color}"></div>
      </div>
    </div>
  `).join('');

  document.getElementById('watch-sync-source-badge').textContent = watch.source ? `Synced: ${watch.source}` : 'Tap to edit or import above';
  document.getElementById('watch-move').value = watch.move === '' ? '' : watch.move;
  document.getElementById('watch-exercise').value = watch.exercise === '' ? '' : watch.exercise;
  document.getElementById('watch-stand').value = watch.stand === '' ? '' : watch.stand;
  document.getElementById('watch-steps').value = watch.steps === '' ? '' : watch.steps;
  document.getElementById('watch-sleep').value = watch.sleep === '' ? '' : watch.sleep;
  document.getElementById('watch-rhr').value = watch.rhr === '' ? '' : watch.rhr;
  document.getElementById('watch-hrv').value = watch.hrv === '' ? '' : watch.hrv;
  document.getElementById('watch-vo2').value = watch.vo2 === '' ? '' : watch.vo2;
  document.getElementById('watch-spo2').value = watch.spo2 === '' ? '' : watch.spo2;
  document.getElementById('watch-workout-done').checked = Boolean(watch.workoutDone);

  const todaysFoods = state.foodLogs.filter(f => f.date === today);
  const totalP = todaysFoods.reduce((s, f) => s + (Number(f.p) || 0), 0);
  const totalKcal = todaysFoods.reduce((s, f) => s + (Number(f.kcal) || 0), 0);
  const totalC = todaysFoods.reduce((s, f) => s + (Number(f.c) || 0), 0);
  const totalF = todaysFoods.reduce((s, f) => s + (Number(f.f) || 0), 0);
  const pGoal = Math.max(1, Number(state.proteinGoal) || 130);
  const cGoal = Math.max(1, Number(state.calorieGoal) || 2400);
  const pPct = Math.min(100, Math.round((totalP / pGoal) * 100));
  const cPct = Math.min(100, Math.round((totalKcal / cGoal) * 100));

  document.getElementById('fuel-protein-val').textContent = `${totalP}g`;
  document.getElementById('fuel-protein-target-lbl').textContent = `/ ${pGoal}g`;
  document.getElementById('fuel-protein-pct').textContent = `${pPct}%`;
  document.getElementById('fuel-protein-bar').style.width = `${pPct}%`;
  document.getElementById('fuel-protein-rem').textContent = totalP >= pGoal ? 'Target hit' : `${pGoal - totalP}g left`;

  document.getElementById('fuel-cal-val').textContent = String(totalKcal);
  document.getElementById('fuel-cal-target-lbl').textContent = `/ ${cGoal} kcal`;
  document.getElementById('fuel-cal-pct').textContent = `${cPct}%`;
  document.getElementById('fuel-cal-bar').style.width = `${cPct}%`;
  document.getElementById('fuel-macro-split').innerHTML = `<span>C: ${totalC}g</span><span>F: ${totalF}g</span><span>Meals: ${todaysFoods.length}</span>`;

  const water = state.waterByDate[today] || 0;
  document.getElementById('fuel-water-val').textContent = `${water} / 10`;
  let dots = '';
  for (let i = 1; i <= 10; i++) dots += `<div class="h-4 rounded transition-colors ${i <= water ? 'bg-sky-400' : 'bg-base-950 border border-zinc-800'}"></div>`;
  document.getElementById('water-dots-row').innerHTML = dots;

  const allPresets = [...FOOD_PRESETS, ...(state.customFoodPresets || [])];
  document.getElementById('food-presets-grid').innerHTML = allPresets.map(pr => `
    <div class="relative group">
      <button type="button" data-action="log-food-preset" data-preset-id="${escapeHtml(pr.id)}"
        class="w-full text-left p-3 rounded-xl bg-base-950 hover:bg-base-850 border border-zinc-800 hover:border-emerald-500/40 transition-all cursor-pointer space-y-1">
        <div class="flex items-center justify-between gap-2 pr-4">
          <span class="text-xs font-semibold text-white truncate">${escapeHtml(pr.name)}</span>
          <span class="text-[11px] font-mono font-bold text-emerald-400 shrink-0">${pr.p}g P</span>
        </div>
        <div class="text-[10px] text-zinc-500 truncate">${escapeHtml(pr.desc || pr.slot)}</div>
        <div class="text-[10px] font-mono text-zinc-500">${pr.kcal} kcal · C ${pr.c || 0}g · F ${pr.f || 0}g</div>
      </button>
      ${pr.custom ? `<button type="button" data-action="delete-custom-preset" data-preset-id="${escapeHtml(pr.id)}" title="Remove custom staple" class="absolute top-2 right-2 p-1 rounded text-zinc-500 hover:text-rose-400 cursor-pointer"><i data-lucide="x" class="w-3 h-3"></i></button>` : ''}
    </div>
  `).join('');

  document.getElementById('food-log-count').textContent = `${todaysFoods.length} ${todaysFoods.length === 1 ? 'item' : 'items'}`;
  const listEl = document.getElementById('food-log-list');
  if (todaysFoods.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-zinc-500 py-4 text-center">No meals logged today yet.</p>`;
  } else {
    listEl.innerHTML = todaysFoods.slice().reverse().map(f => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-base-950 border border-zinc-800">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-white truncate">${escapeHtml(f.name)}</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-base-850 text-zinc-400">${escapeHtml(f.slot)}</span>
          </div>
          <div class="text-[11px] font-mono text-zinc-400 mt-0.5">
            <span class="text-emerald-400 font-semibold">${f.p}g P</span> · ${f.kcal} kcal · C ${f.c || 0}g · F ${f.f || 0}g
          </div>
        </div>
        <button type="button" data-action="delete-food" data-food-id="${escapeHtml(f.id)}" title="Remove meal"
          class="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    `).join('');
  }

  // 14-Day Body Weight Trend Chart
  const wDates = [], wLabels = [], wVals = [];
  for (let i = -13; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    wDates.push(iso);
    const p = iso.split('-').map(Number);
    wLabels.push(new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    wVals.push(state.weightByDate[iso] !== undefined ? Number(state.weightByDate[iso]) : null);
  }
  const nonNullWeights = wVals.filter(v => v !== null);
  const deltaEl = document.getElementById('weight-delta-pill');
  if (nonNullWeights.length >= 2) {
    const delta = (nonNullWeights[nonNullWeights.length - 1] - nonNullWeights[0]).toFixed(1);
    deltaEl.textContent = `Latest: ${nonNullWeights[nonNullWeights.length - 1]} kg (${Number(delta) > 0 ? '+' : ''}${delta} kg / 14d)`;
  } else if (nonNullWeights.length === 1) {
    deltaEl.textContent = `Latest: ${nonNullWeights[0]} kg${state.targetWeightKg ? ` · Goal ${state.targetWeightKg} kg` : ''}`;
  } else {
    deltaEl.textContent = 'Log your morning weight above';
  }
  if (typeof Chart !== 'undefined') {
    if (chartWeight) chartWeight.destroy();
    const datasets = [{
      label: 'Weight (kg)', data: wVals, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.12)',
      tension: 0.35, spanGaps: true, fill: true, pointRadius: 3, pointBackgroundColor: '#10b981'
    }];
    if (state.targetWeightKg) {
      datasets.push({
        label: `Goal (${state.targetWeightKg} kg)`, data: wDates.map(() => Number(state.targetWeightKg)),
        borderColor: '#f59e0b', borderDash: [5, 5], borderWidth: 1.5, pointRadius: 0, fill: false
      });
    }
    chartWeight = new Chart(document.getElementById('chart-weight'), {
      type: 'line',
      data: { labels: wLabels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { x: { grid: { display: false }, ticks: { color: '#71717a', font: { size: 10 }, maxTicksLimit: 7 } }, y: { grid: { color: 'rgba(161,161,170,0.08)' }, ticks: { color: '#a1a1aa', font: { size: 10 } } } },
        plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 11 }, boxWidth: 10 } } }
      }
    });
  }
}

function renderTimelineView() {
  const picker = document.getElementById('timeline-date-picker');
  if (picker) picker.value = state.selectedDate;
  renderDayBar('timeline-day-bar', state.selectedDate);
  const dayStats = computeDayStats(state.selectedDate);
  document.getElementById('timeline-day-summary').textContent = `${formatDuration(dayStats.totalMins)} logged (${Math.round((dayStats.totalMins / 1440) * 100)}% of 24h)`;

  const gaps = computeGaps(state.selectedDate);
  const gapsContainer = document.getElementById('gaps-container');
  if (gaps.length > 0) {
    gapsContainer.classList.remove('hidden');
    document.getElementById('gaps-list').innerHTML = gaps.map(g => `
      <button type="button" data-action="fill-gap" data-start="${g.startMin}" data-end="${g.endMin}"
        class="px-2.5 py-1.5 rounded-xl text-xs bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200 font-mono transition-colors cursor-pointer">
        + ${minsToHHMM(g.startMin)}–${minsToHHMM(g.endMin)} (${formatDuration(g.dur)})
      </button>
    `).join('');
  } else {
    gapsContainer.classList.add('hidden');
  }

  let list = logsForDate(state.selectedDate);
  if (state.timelineFilter !== 'all') list = list.filter(l => { const c = getCat(l.categoryId); return c && c.group === state.timelineFilter; });

  document.getElementById('timeline-count-label').textContent = `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`;
  const entriesEl = document.getElementById('timeline-entries');
  if (list.length === 0) {
    entriesEl.innerHTML = `<div class="text-center py-10 px-4 space-y-2"><p class="text-sm font-medium text-zinc-300">No moments logged for ${escapeHtml(formatNiceDate(state.selectedDate))}</p><p class="text-xs text-zinc-500">Tap "Log Block", sync PG2027, or start a live timer from Now.</p></div>`;
    return;
  }

  entriesEl.innerHTML = list.map(l => {
    const cat = getCat(l.categoryId);
    const dur = Math.max(1, l.endMin - l.startMin);
    const maskNote = state.stealthMode && cat && cat.isPrivate;
    const displayNote = l.note ? (maskNote ? '•••••• (hidden in Stealth)' : l.note) : '';
    return `
      <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-base-950 border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-1.5 self-stretch rounded-full shrink-0" style="background:${cat ? cat.color : '#10b981'}"></div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs font-semibold text-zinc-300">${minsToHHMM(l.startMin)} – ${minsToHHMM(l.endMin)}</span>
              <span class="text-sm font-semibold text-white truncate">${escapeHtml(catDisplayName(cat))}</span>
              <span class="text-[11px] px-1.5 py-0.5 rounded bg-base-850 text-zinc-300 font-mono">${formatDuration(dur)}</span>
              ${l.source === 'pg2027' ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono">PG2027</span>` : ''}
              ${l.count ? `<span class="text-[11px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono">×${l.count}</span>` : ''}
            </div>
            ${(l.trigger || displayNote) ? `
              <div class="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-zinc-400">
                ${l.trigger ? `<span class="px-1.5 py-0.5 rounded bg-base-850 text-zinc-300 border border-zinc-700">${escapeHtml(l.trigger)}</span>` : ''}
                ${displayNote ? `<span class="truncate">${escapeHtml(displayNote)}</span>` : ''}
              </div>
            ` : ''}
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-action="edit-log" data-log-id="${escapeHtml(l.id)}" title="Edit block" class="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-base-800 cursor-pointer"><i data-lucide="edit-3" class="w-3.5 h-3.5"></i></button>
          <button type="button" data-action="delete-log" data-log-id="${escapeHtml(l.id)}" title="Delete block" class="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
      </div>
    `;
  }).join('');
}

function renderReduceView() {
  const reduceCats = state.categories.filter(c => c.group === 'reduce');
  const urgeSelect = document.getElementById('urge-habit-select');
  const prevSel = urgeSelect.value;
  urgeSelect.innerHTML = reduceCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(catDisplayName(c))}</option>`).join('');
  if (prevSel && reduceCats.some(c => c.id === prevSel)) urgeSelect.value = prevSel;

  const today = todayISO();
  const last7Dates = [];
  for (let i = -6; i <= 0; i++) last7Dates.push(offsetDateISO(today, i));

  document.getElementById('reduce-cards-grid').innerHTML = reduceCats.map(cat => {
    const todayVal = computeHabitTodayUsage(cat.id, today);
    const cap = cat.dailyCap !== null && cat.dailyCap !== undefined ? cat.dailyCap : 1;
    const unit = cat.capUnit === 'mins' ? 'm' : '';
    const pct = cap > 0 ? Math.min(100, Math.round((todayVal / cap) * 100)) : (todayVal > 0 ? 100 : 0);
    const barColor = todayVal > cap ? '#f43f5e' : (pct >= 80 ? '#f59e0b' : '#10b981');
    const weekTotal = last7Dates.reduce((s, d) => s + computeHabitTodayUsage(cat.id, d), 0);
    const weekResisted = state.urges.filter(u => u.categoryId === cat.id && last7Dates.includes(u.date)).length;

    return `
      <div class="panel rounded-2xl p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${cat.color}1e;color:${cat.color}">
              <i data-lucide="${escapeHtml(state.stealthMode && cat.isPrivate ? 'shield' : (cat.icon || 'shield'))}" class="w-5 h-5"></i>
            </div>
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-white truncate">${escapeHtml(catDisplayName(cat))}</h3>
              <div class="text-xs text-emerald-400 font-medium">${escapeHtml(computeCleanStreakText(cat.id))}</div>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-xs font-mono font-bold text-white">${todayVal}${unit} <span class="text-zinc-500">/ ${cap}${unit}</span></div>
            <div class="text-[10px] text-zinc-500">Daily cap</div>
          </div>
        </div>
        <div class="h-2 w-full rounded-full bg-base-950 overflow-hidden"><div class="h-full rounded-full transition-all duration-300" style="width:${pct}%;background:${barColor}"></div></div>
        <div class="flex items-center justify-between text-[11px] text-zinc-400">
          <span>7-day total: <strong class="text-zinc-200">${weekTotal}${unit}</strong></span>
          <span>Urges beat: <strong class="text-emerald-400">${weekResisted}</strong></span>
        </div>
        <div class="flex items-center gap-2 pt-1">
          <button type="button" data-action="quick-log" data-cat-id="${escapeHtml(cat.id)}" class="flex-1 py-1.5 rounded-xl text-xs font-medium bg-base-850 hover:bg-rose-500/20 hover:text-rose-200 border border-zinc-800 text-zinc-200 transition-colors cursor-pointer">
            Log Slip (${cat.capUnit === 'mins' ? `+${cat.defaultMins || 15}m` : '+1'})
          </button>
          <button type="button" data-action="resist-urge" data-cat-id="${escapeHtml(cat.id)}" class="flex-1 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 transition-colors cursor-pointer">
            Beat an Urge ✓
          </button>
          ${cap > 0 ? `<button type="button" data-action="step-down-cap" data-cat-id="${escapeHtml(cat.id)}" title="Lower daily cap to taper further" class="px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-semibold bg-base-950 hover:bg-base-800 border border-zinc-800 text-amber-300 cursor-pointer">-Cap</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  const reduceIds = new Set(reduceCats.map(c => c.id));
  const triggerMap = {};
  let totalSlipWithTrigger = 0;
  state.logs.forEach(l => {
    if (reduceIds.has(l.categoryId)) {
      const key = l.trigger || 'Unspecified';
      triggerMap[key] = (triggerMap[key] || 0) + (l.count || 1);
      totalSlipWithTrigger += (l.count || 1);
    }
  });

  document.getElementById('total-resisted-badge').textContent = `${state.urges.length} Urges Beat`;
  const trigEl = document.getElementById('trigger-breakdown-list');
  const sortedTriggers = Object.entries(triggerMap).sort((a, b) => b[1] - a[1]);
  if (sortedTriggers.length === 0) {
    trigEl.innerHTML = `<p class="text-xs text-zinc-500 py-2">No watchlist slips logged yet.</p>`;
  } else {
    trigEl.innerHTML = sortedTriggers.slice(0, 5).map(([name, count]) => {
      const pct = totalSlipWithTrigger > 0 ? Math.round((count / totalSlipWithTrigger) * 100) : 0;
      return `<div class="space-y-1"><div class="flex items-center justify-between text-xs"><span class="font-medium text-zinc-200">${escapeHtml(name)}</span><span class="font-mono text-zinc-400">${count} (${pct}%)</span></div><div class="h-1.5 w-full rounded-full bg-base-950 overflow-hidden"><div class="h-full rounded-full bg-amber-400" style="width:${pct}%"></div></div></div>`;
    }).join('');
  }

  // 24-Hour Vulnerability Radar
  const { hourCounts, peakHr, maxHrVal } = computePersonalPatterns();
  const peakEl = document.getElementById('peak-danger-badge');
  if (peakHr >= 0) {
    peakEl.textContent = `Peak Risk: ${String(peakHr).padStart(2, '0')}:00–${String((peakHr + 1) % 24).padStart(2, '0')}:00 (${maxHrVal})`;
    peakEl.className = 'text-[11px] font-mono px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300';
  } else {
    peakEl.textContent = 'No risk hours logged yet';
    peakEl.className = 'text-[11px] font-mono px-2.5 py-1 rounded-lg bg-base-950 border border-zinc-800 text-zinc-400';
  }
  const vStrip = document.getElementById('vulnerability-24h-strip');
  if (vStrip) {
    vStrip.innerHTML = hourCounts.map((cnt, hr) => {
      const intensity = maxHrVal > 0 ? cnt / maxHrVal : 0;
      let bg = 'bg-base-950 border-zinc-800/80 text-zinc-600';
      if (intensity >= 0.7) bg = 'bg-rose-500/75 border-rose-400 text-white font-bold';
      else if (intensity >= 0.35) bg = 'bg-amber-500/45 border-amber-500/50 text-amber-100';
      else if (cnt > 0) bg = 'bg-amber-500/20 border-amber-500/30 text-amber-200';
      return `<div title="${String(hr).padStart(2, '0')}:00 — ${cnt} slip${cnt === 1 ? '' : 's'}" class="h-8 rounded-md border flex items-center justify-center text-[9px] font-mono ${bg}">${String(hr).padStart(2, '0')}</div>`;
    }).join('');
  }
}

function renderInsightsView() {
  const today = todayISO();
  const dates = [], dayLabels = [];
  for (let i = -6; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    dates.push(iso);
    const p = iso.split('-').map(Number);
    dayLabels.push(new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { weekday: 'short' }));
  }

  const weekLogs = state.logs.filter(l => dates.includes(l.date));
  const weekUrges = state.urges.filter(u => dates.includes(u.date));
  const hasRealData = weekLogs.length > 0;
  document.getElementById('insights-empty-banner').classList.toggle('hidden', hasRealData);

  let totalMins = 0, prodMins = 0, socialMins = 0, reduceEvents = 0;
  weekLogs.forEach(l => {
    const dur = Math.max(0, l.endMin - l.startMin);
    const c = getCat(l.categoryId);
    totalMins += dur;
    if (!c) return;
    if (c.group === 'productive') prodMins += dur;
    else if (c.group === 'social') socialMins += dur;
    else if (c.group === 'reduce') reduceEvents += (l.count || 1);
  });

  const totalHrs = totalMins / 60;
  document.getElementById('kpi-7d-mapped').textContent = `${totalHrs.toFixed(1)}h`;
  document.getElementById('kpi-7d-avg').textContent = `${(totalHrs / 7).toFixed(1)}h / day avg`;
  document.getElementById('kpi-prod-ratio').textContent = `${totalMins > 0 ? Math.round((prodMins / totalMins) * 100) : 0}%`;
  document.getElementById('kpi-prod-hrs').textContent = `${(prodMins / 60).toFixed(1)}h last 7d`;
  document.getElementById('kpi-social-hrs').textContent = `${(socialMins / 60).toFixed(1)}h`;
  document.getElementById('kpi-social-share').textContent = `${totalMins > 0 ? Math.round((socialMins / totalMins) * 100) : 0}% of mapped`;
  document.getElementById('kpi-urges-7d').textContent = String(weekUrges.length);
  document.getElementById('kpi-reduce-events').textContent = `${reduceEvents} watchlist logs`;

  const reduceCats = state.categories.filter(c => c.group === 'reduce');
  const taperSel = document.getElementById('taper-metric-select');
  taperSel.innerHTML = reduceCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(catDisplayName(c))}</option>`).join('');
  if (reduceCats.some(c => c.id === state.taperCatId)) taperSel.value = state.taperCatId;
  else if (reduceCats.length > 0) state.taperCatId = reduceCats[0].id;

  if (typeof Chart === 'undefined') return;

  let donutLabels = [], donutData = [], donutColors = [];
  if (hasRealData) {
    document.getElementById('chart-donut-title').textContent = '7-Day Time Breakdown';
    document.getElementById('chart-donut-sub').textContent = 'Actual hours logged';
    const byCat = {};
    weekLogs.forEach(l => { byCat[l.categoryId] = (byCat[l.categoryId] || 0) + Math.max(0, l.endMin - l.startMin); });
    Object.entries(byCat).sort((a, b) => b[1] - a[1]).forEach(([cid, mins]) => {
      const cat = getCat(cid);
      donutLabels.push(catDisplayName(cat));
      donutData.push(Number((mins / 60).toFixed(1)));
      donutColors.push(cat ? cat.color : '#10b981');
    });
  } else {
    document.getElementById('chart-donut-title').textContent = 'Daily Target Blueprint';
    document.getElementById('chart-donut-sub').textContent = 'Target hrs (starts clean)';
    state.categories.filter(c => (c.targetMins || 0) > 0).forEach(cat => {
      donutLabels.push(catDisplayName(cat));
      donutData.push(Number(((cat.targetMins || 0) / 60).toFixed(1)));
      donutColors.push(cat.color);
    });
  }

  if (chartAllocation) chartAllocation.destroy();
  chartAllocation = new Chart(document.getElementById('chart-allocation'), {
    type: 'doughnut',
    data: { labels: donutLabels, datasets: [{ data: donutData, backgroundColor: donutColors, borderColor: '#111114', borderWidth: 2, hoverOffset: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { position: 'right', labels: { color: '#d4d4d8', font: { size: 11, family: 'Inter' }, boxWidth: 10, padding: 10 } } } }
  });

  const prodSeries = [], socialSeries = [], driftSeries = [];
  dates.forEach(d => {
    const st = computeDayStats(d);
    prodSeries.push(Number((st.prodMins / 60).toFixed(1)));
    socialSeries.push(Number((st.socialMins / 60).toFixed(1)));
    driftSeries.push(Number((st.reduceMins / 60).toFixed(1)));
  });

  if (chartWeekly) chartWeekly.destroy();
  chartWeekly = new Chart(document.getElementById('chart-weekly-stack'), {
    type: 'bar',
    data: {
      labels: dayLabels,
      datasets: [
        { label: 'Duty + Study + Gym', data: prodSeries, backgroundColor: '#38bdf8', borderRadius: 4 },
        { label: state.stealthMode ? 'Social + Games' : 'Gang + Poker', data: socialSeries, backgroundColor: '#f59e0b', borderRadius: 4 },
        { label: state.stealthMode ? 'Watchlist' : 'Reduce / Drift', data: driftSeries, backgroundColor: '#f43f5e', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { stacked: true, grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 11 } } }, y: { stacked: true, beginAtZero: true, grid: { color: 'rgba(161,161,170,0.08)' }, ticks: { color: '#a1a1aa', font: { size: 11 } } } },
      plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 11 }, boxWidth: 10 } } }
    }
  });

  const taperCat = getCat(state.taperCatId);
  const taperVals = dates.map(d => computeHabitTodayUsage(taperCat.id, d));
  const capVal = taperCat && taperCat.dailyCap !== null ? taperCat.dailyCap : 1;

  if (chartTaper) chartTaper.destroy();
  chartTaper = new Chart(document.getElementById('chart-taper'), {
    type: 'bar',
    data: {
      labels: dayLabels,
      datasets: [
        { type: 'bar', label: `${catDisplayName(taperCat)} (${taperCat.capUnit === 'mins' ? 'mins' : 'count'})`, data: taperVals, backgroundColor: taperVals.map(v => v > capVal ? 'rgba(244,63,94,0.8)' : 'rgba(16,185,129,0.75)'), borderRadius: 6, maxBarThickness: 36 },
        { type: 'line', label: `Daily Cap (${capVal}${taperCat.capUnit === 'mins' ? 'm' : ''})`, data: dates.map(() => capVal), borderColor: '#f59e0b', borderDash: [5, 5], borderWidth: 2, pointRadius: 0, fill: false }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 11 } } }, y: { beginAtZero: true, suggestedMax: Math.max(capVal + 2, 3), grid: { color: 'rgba(161,161,170,0.08)' }, ticks: { color: '#a1a1aa', font: { size: 11 } } } },
      plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 11 }, boxWidth: 12 } } }
    }
  });

  // Personal Pattern Intelligence + Reclaimed Resources
  const { cards } = computePersonalPatterns();
  document.getElementById('patterns-intelligence-grid').innerHTML = cards.map(c => `
    <div class="p-3 rounded-xl bg-base-950 border border-zinc-800/90 space-y-1">
      <div class="text-[10px] font-mono font-bold uppercase tracking-wider ${c.tone}">${escapeHtml(c.label)}</div>
      <p class="text-xs text-zinc-200 leading-relaxed">${escapeHtml(c.value)}</p>
    </div>
  `).join('');

  const reclaimed = computeReclaimed7d();
  document.getElementById('reclaimed-title').textContent = state.stealthMode ? 'Resources Reclaimed (7d)' : 'Money & Time Won Back (7d)';
  document.getElementById('reclaimed-money-val').textContent = `₹${reclaimed.money.toLocaleString('en-IN')}`;
  document.getElementById('reclaimed-time-val').textContent = `${reclaimed.hours}h`;

  // 14-Day Mood, Floor & Sleep Trajectory
  const tLabels = [], floorArr = [], moodArr = [], sleepArr = [];
  for (let i = -13; i <= 0; i++) {
    const iso = offsetDateISO(today, i);
    const p = iso.split('-').map(Number);
    tLabels.push(new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    const sc = computePillarScores(iso);
    const c = state.dailyCheckins[iso];
    const w = getWatchData(iso);
    const slLogs = logsForDate(iso).filter(l => l.categoryId === 'sleep').reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
    const sl = Number(w.sleep) || slLogs || 0;
    floorArr.push(sc.basics > 0 || c ? sc.basics : null);
    moodArr.push(c && c.mood !== null ? c.mood * 20 : null);
    sleepArr.push(sl > 0 ? Math.min(100, Math.round(sl * 10)) : null);
  }
  if (chartTrajectory) chartTrajectory.destroy();
  chartTrajectory = new Chart(document.getElementById('chart-trajectory'), {
    type: 'line',
    data: {
      labels: tLabels,
      datasets: [
        { label: 'Floor Basics %', data: floorArr, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.08)', tension: 0.35, spanGaps: true, fill: true, pointRadius: 3 },
        { label: 'Headspace (×20)', data: moodArr, borderColor: '#a78bfa', tension: 0.35, spanGaps: true, pointRadius: 3 },
        { label: 'Sleep (hrs×10)', data: sleepArr, borderColor: '#38bdf8', borderDash: [4, 4], tension: 0.35, spanGaps: true, pointRadius: 2 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 10 }, maxTicksLimit: 7 } }, y: { min: 0, max: 100, grid: { color: 'rgba(161,161,170,0.08)' }, ticks: { color: '#a1a1aa', font: { size: 10 } } } },
      plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 11 }, boxWidth: 10 } } }
    }
  });
}

function renderSettingsModal() {
  const pinBtn = document.getElementById('btn-toggle-pin-lock');
  pinBtn.textContent = state.pinEnabled ? 'PIN Active' : 'Off';
  pinBtn.className = state.pinEnabled
    ? 'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
    : 'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer bg-base-850 border-zinc-700 text-zinc-300';

  document.getElementById('setting-protein-goal').value = state.proteinGoal || 130;
  document.getElementById('setting-cal-goal').value = state.calorieGoal || 2400;
  document.getElementById('setting-move-goal').value = state.moveGoal || 650;
  document.getElementById('setting-unit-cost').value = state.unitCostInr !== undefined ? state.unitCostInr : 20;
  document.getElementById('setting-target-weight').value = state.targetWeightKg || '';
  document.getElementById('btn-settings-demo').textContent = state.isDemoMode ? 'Clear Demo Data' : 'Load Sample Week';

  document.getElementById('settings-cat-list').innerHTML = state.categories.map(cat => `
    <div class="p-2.5 rounded-xl bg-base-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-2">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <span class="w-3 h-3 rounded-full shrink-0" style="background:${cat.color}"></span>
        <input type="text" value="${escapeHtml(state.stealthMode && cat.isPrivate ? '•••• (Unlock Stealth)' : cat.name)}"
          ${state.stealthMode && cat.isPrivate ? 'disabled' : ''} data-cat-edit="name" data-cat-id="${escapeHtml(cat.id)}"
          class="w-full sm:w-36 bg-base-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-white disabled:opacity-50" />
        <input type="text" value="${escapeHtml(cat.stealthName)}" data-cat-edit="stealthName" data-cat-id="${escapeHtml(cat.id)}"
          class="w-full sm:w-32 bg-base-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-emerald-300" />
      </div>
      <div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
        ${cat.group === 'reduce' ? `<label class="flex items-center gap-1 text-[11px] text-zinc-400">Cap:<input type="number" min="0" max="600" value="${cat.dailyCap !== null ? cat.dailyCap : 1}" data-cat-edit="dailyCap" data-cat-id="${escapeHtml(cat.id)}" class="w-14 bg-base-900 border border-zinc-800 rounded-lg px-1.5 py-1 text-xs text-white text-center" /><span>${cat.capUnit === 'mins' ? 'm' : ''}</span></label>` : `<span class="text-[10px] font-mono uppercase text-zinc-500">${cat.group}</span>`}
        <button type="button" data-action="toggle-private" data-cat-id="${escapeHtml(cat.id)}"
          class="px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${cat.isPrivate ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-base-900 border-zinc-800 text-zinc-400'}">
          ${cat.isPrivate ? 'Private' : 'Normal'}
        </button>
      </div>
    </div>
  `).join('');
}

function renderAll() {
  renderHeaderAndNav();
  if (state.activeTab === 'ideal') renderIdealView();
  else if (state.activeTab === 'now') renderNowView();
  else if (state.activeTab === 'fuel') renderFuelView();
  else if (state.activeTab === 'timeline') renderTimelineView();
  else if (state.activeTab === 'reduce') renderReduceView();
  else if (state.activeTab === 'insights') renderInsightsView();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ===================== LOG MODAL & URGE TIMER =====================
function openLogModal(opts = {}) {
  const sel = document.getElementById('log-cat-select');
  sel.innerHTML = state.categories.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(catDisplayName(c))}</option>`).join('');
  document.getElementById('log-form-error').classList.add('hidden');

  if (opts.editLog) {
    const l = opts.editLog;
    document.getElementById('modal-log-title').textContent = 'Edit Moment Block';
    document.getElementById('log-edit-id').value = l.id;
    sel.value = l.categoryId;
    document.getElementById('log-date').value = l.date;
    document.getElementById('log-start').value = minsToHHMM(l.startMin);
    document.getElementById('log-end').value = minsToHHMM(l.endMin);
    document.getElementById('log-trigger').value = l.trigger || '';
    document.getElementById('log-note').value = l.note || '';
    document.getElementById('log-count').value = l.count || 1;
  } else {
    document.getElementById('modal-log-title').textContent = 'Log a Moment Block';
    document.getElementById('log-edit-id').value = '';
    sel.value = opts.categoryId || state.categories[0].id;
    document.getElementById('log-date').value = opts.date || state.selectedDate || todayISO();
    const endM = opts.endMin !== undefined ? opts.endMin : nowMins();
    const startM = opts.startMin !== undefined ? opts.startMin : Math.max(0, endM - 30);
    document.getElementById('log-start').value = minsToHHMM(startM);
    document.getElementById('log-end').value = minsToHHMM(Math.max(startM + 5, endM));
    document.getElementById('log-trigger').value = '';
    document.getElementById('log-note').value = '';
    document.getElementById('log-count').value = 1;
  }
  syncLogCountVisibility();
  openModal('modal-log');
}

function syncLogCountVisibility() {
  const cat = getCat(document.getElementById('log-cat-select').value);
  document.getElementById('log-count-row').classList.toggle('hidden', !(cat && cat.capUnit === 'count'));
}
