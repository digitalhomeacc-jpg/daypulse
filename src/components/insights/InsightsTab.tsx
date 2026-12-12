import type { ChartData, ChartOptions } from 'chart.js';
import { Download, Sparkles, Upload } from 'lucide-react';
import { useMemo } from 'react';
import {
  catDisplayName,
  computeDayStats,
  computeHabitTodayUsage,
  computePersonalPatterns,
  computePillarScores,
  computeReclaimed7d,
  getCategory,
  getWatch,
  logsForDate,
} from '../../lib/analytics';
import { formatShortDate, offsetDateISO, todayISO } from '../../lib/dates';
import { exportMomentsCSV, exportStateJSON } from '../../lib/export';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import type { DayPulsePersistedState } from '../../types';
import { ChartCanvas } from '../ui/ChartCanvas';

export function InsightsTab() {
  const state = useDayPulseStore();
  const today = todayISO();

  const { dates, dayLabels } = useMemo(() => {
    const dList: string[] = [];
    const labels: string[] = [];
    for (let i = -6; i <= 0; i++) {
      const d = offsetDateISO(today, i);
      dList.push(d);
      labels.push(formatShortDate(d));
    }
    return { dates: dList, dayLabels: labels };
  }, [today]);

  const kpis = useMemo(() => {
    const weekLogs = state.logs.filter((l) => dates.includes(l.date));
    const weekUrges = state.urges.filter((u) => dates.includes(u.date));
    let totalMins = 0;
    let prodMins = 0;
    let socialMins = 0;
    let reduceLogs = 0;
    for (const l of weekLogs) {
      const dur = Math.max(0, l.endMin - l.startMin);
      const cat = getCategory(state.categories, l.categoryId);
      totalMins += dur;
      if (cat?.group === 'productive') prodMins += dur;
      else if (cat?.group === 'social') socialMins += dur;
      else if (cat?.group === 'reduce') reduceLogs += l.count || 1;
    }
    return {
      hasRealData: weekLogs.length > 0,
      prodPct: totalMins > 0 ? Math.round((prodMins / totalMins) * 100) : 0,
      prodHrs: (prodMins / 60).toFixed(1),
      socialHrs: (socialMins / 60).toFixed(1),
      socialPct: totalMins > 0 ? Math.round((socialMins / totalMins) * 100) : 0,
      urgesBeat: weekUrges.length,
      reduceLogs,
    };
  }, [state.logs, state.urges, state.categories, dates]);

  const reclaimed = useMemo(() => computeReclaimed7d(state), [state]);
  const patterns = useMemo(() => computePersonalPatterns(state), [state]);

  // 1. 7-Day Time Breakdown Donut (or Target Blueprint)
  const donutData = useMemo<ChartData<'doughnut'>>(() => {
    const labels: string[] = [];
    const data: number[] = [];
    const colors: string[] = [];
    if (kpis.hasRealData) {
      const byCat: Record<string, number> = {};
      for (const l of state.logs) {
        if (dates.includes(l.date)) {
          byCat[l.categoryId] = (byCat[l.categoryId] || 0) + Math.max(0, l.endMin - l.startMin);
        }
      }
      Object.entries(byCat)
        .sort((a, b) => b[1] - a[1])
        .forEach(([cid, mins]) => {
          const cat = getCategory(state.categories, cid);
          labels.push(catDisplayName(cat, state.stealthMode));
          data.push(Number((mins / 60).toFixed(1)));
          colors.push(cat?.color || '#10b981');
        });
    } else {
      state.categories
        .filter((c) => (c.targetMins || 0) > 0)
        .forEach((cat) => {
          labels.push(catDisplayName(cat, state.stealthMode));
          data.push(Number(((cat.targetMins || 0) / 60).toFixed(1)));
          colors.push(cat.color);
        });
    }
    return {
      labels,
      datasets: [
        {
          data,
          backgroundColor: colors,
          borderColor: '#111114',
          borderWidth: 2,
          hoverOffset: 5,
        },
      ],
    };
  }, [kpis.hasRealData, state.logs, state.categories, state.stealthMode, dates]);

  const donutOptions = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#d4d4d8', font: { size: 10, family: 'Inter' }, boxWidth: 10, padding: 8 },
        },
      },
    }),
    []
  );

  // 2. 7-Day Stacked Balance Bar
  const stackedData = useMemo<ChartData<'bar'>>(() => {
    const prodSeries: number[] = [];
    const socialSeries: number[] = [];
    const driftSeries: number[] = [];
    for (const d of dates) {
      const st = computeDayStats(state.logs, state.categories, d);
      prodSeries.push(Number((st.prodMins / 60).toFixed(1)));
      socialSeries.push(Number((st.socialMins / 60).toFixed(1)));
      driftSeries.push(Number((st.reduceMins / 60).toFixed(1)));
    }
    return {
      labels: dayLabels,
      datasets: [
        { label: 'Duty + Study + Gym', data: prodSeries, backgroundColor: '#38bdf8', borderRadius: 4 },
        {
          label: state.stealthMode ? 'Social + Games' : 'Gang + Poker',
          data: socialSeries,
          backgroundColor: '#f59e0b',
          borderRadius: 4,
        },
        {
          label: state.stealthMode ? 'Watchlist' : 'Reduce / Drift',
          data: driftSeries,
          backgroundColor: '#f43f5e',
          borderRadius: 4,
        },
      ],
    };
  }, [dates, dayLabels, state.logs, state.categories, state.stealthMode]);

  const stackedOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 10 } } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: 'rgba(161,161,170,0.08)' },
          ticks: { color: '#a1a1aa', font: { size: 10 } },
        },
      },
      plugins: {
        legend: { labels: { color: '#d4d4d8', font: { size: 10 }, boxWidth: 10 } },
      },
    }),
    []
  );

  // 3. Taper Trend vs Cap
  const reduceCats = useMemo(() => state.categories.filter((c) => c.group === 'reduce'), [state.categories]);
  const taperCat =
    reduceCats.find((c) => c.id === state.taperCatId) || reduceCats[0] || state.categories[0];

  const taperData = useMemo<ChartData<'bar' | 'line'>>(() => {
    const vals = dates.map((d) => computeHabitTodayUsage(state.logs, state.categories, taperCat.id, d));
    const capVal = taperCat.dailyCap !== null ? taperCat.dailyCap : 1;
    return {
      labels: dayLabels,
      datasets: [
        {
          type: 'bar',
          label: `${catDisplayName(taperCat, state.stealthMode)} (${taperCat.capUnit === 'mins' ? 'mins' : 'count'})`,
          data: vals,
          backgroundColor: vals.map((v) =>
            v > capVal ? 'rgba(244,63,94,0.8)' : 'rgba(16,185,129,0.75)'
          ),
          borderRadius: 6,
          maxBarThickness: 32,
        },
        {
          type: 'line' as const,
          label: `Cap (${capVal}${taperCat.capUnit === 'mins' ? 'm' : ''})`,
          data: dates.map(() => capVal),
          borderColor: '#f59e0b',
          borderDash: [5, 5],
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
        },
      ],
    };
  }, [dates, dayLabels, state.logs, state.categories, taperCat, state.stealthMode]);

  const taperOptions = useMemo<ChartOptions<'bar'>>(() => {
    const capVal = taperCat.dailyCap !== null ? taperCat.dailyCap : 1;
    return {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 10 } } },
        y: {
          beginAtZero: true,
          suggestedMax: Math.max(capVal + 2, 3),
          grid: { color: 'rgba(161,161,170,0.08)' },
          ticks: { color: '#a1a1aa', font: { size: 10 } },
        },
      },
      plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 10 }, boxWidth: 10 } } },
    };
  }, [taperCat.dailyCap]);

  // 4. 14-Day Floor, Headspace & Sleep Trajectory
  const trajectoryData = useMemo<ChartData<'line'>>(() => {
    const tLabels: string[] = [];
    const floorArr: Array<number | null> = [];
    const moodArr: Array<number | null> = [];
    const sleepArr: Array<number | null> = [];

    for (let i = -13; i <= 0; i++) {
      const iso = offsetDateISO(today, i);
      tLabels.push(formatShortDate(iso));
      const sc = computePillarScores(state, iso);
      const c = state.dailyCheckins[iso];
      const w = getWatch(state, iso);
      const slLogs =
        logsForDate(state.logs, iso)
          .filter((l) => l.categoryId === 'sleep')
          .reduce((s, l) => s + Math.max(0, l.endMin - l.startMin), 0) / 60;
      const sl = Number(w.sleep) || slLogs || 0;
      floorArr.push(sc.basics > 0 || c ? sc.basics : null);
      moodArr.push(c && c.mood !== null ? c.mood * 20 : null);
      sleepArr.push(sl > 0 ? Math.min(100, Math.round(sl * 10)) : null);
    }

    return {
      labels: tLabels,
      datasets: [
        {
          label: 'Floor %',
          data: floorArr,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.08)',
          tension: 0.35,
          spanGaps: true,
          fill: true,
          pointRadius: 2.5,
        },
        {
          label: 'Headspace (×20)',
          data: moodArr,
          borderColor: '#f59e0b',
          tension: 0.35,
          spanGaps: true,
          pointRadius: 2.5,
        },
        {
          label: 'Sleep (hrs×10)',
          data: sleepArr,
          borderColor: '#38bdf8',
          borderDash: [4, 4],
          tension: 0.35,
          spanGaps: true,
          pointRadius: 2,
        },
      ],
    };
  }, [state, today]);

  const trajectoryOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false }, ticks: { color: '#a1a1aa', font: { size: 10 }, maxTicksLimit: 7 } },
        y: {
          min: 0,
          max: 100,
          grid: { color: 'rgba(161,161,170,0.08)' },
          ticks: { color: '#a1a1aa', font: { size: 10 } },
        },
      },
      plugins: { legend: { labels: { color: '#d4d4d8', font: { size: 10 }, boxWidth: 10 } } },
    }),
    []
  );

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as DayPulsePersistedState;
        if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.logs)) {
          state.pushToast('Invalid backup file', 'danger');
          return;
        }
        state.importBackupState(parsed);
      } catch {
        state.pushToast('Could not parse JSON backup', 'danger');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3.5 animate-tab-in">
      {!kpis.hasRealData && (
        <div className="panel rounded-2xl p-3.5 flex items-center justify-between gap-2">
          <div className="text-xs text-zinc-300">
            No moments mapped yet — load a 14-day preview to inspect every trend.
          </div>
          <button
            type="button"
            onClick={state.loadSampleWeek}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            14d Sample
          </button>
        </div>
      )}

      {/* KPI Strip + Reclaimed */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="panel rounded-2xl p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Productive</div>
          <div className="text-lg font-bold text-sky-400 mt-0.5 tabular-nums">{kpis.prodPct}%</div>
          <div className="text-[11px] text-zinc-400">{kpis.prodHrs}h last 7d</div>
        </div>
        <div className="panel rounded-2xl p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Social Balance</div>
          <div className="text-lg font-bold text-amber-400 mt-0.5 tabular-nums">{kpis.socialHrs}h</div>
          <div className="text-[11px] text-zinc-400">{kpis.socialPct}% of mapped</div>
        </div>
        <div className="panel rounded-2xl p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Urges Beat</div>
          <div className="text-lg font-bold text-emerald-400 mt-0.5 tabular-nums">{kpis.urgesBeat}</div>
          <div className="text-[11px] text-zinc-400">{kpis.reduceLogs} watchlist logs</div>
        </div>
        <div className="panel rounded-2xl p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">
            {state.stealthMode ? 'Reclaimed (7d)' : 'Won Back (7d)'}
          </div>
          <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
            ₹{reclaimed.money.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-400">{reclaimed.hours}h clean hours</div>
        </div>
      </section>

      {/* Personal Pattern Intelligence */}
      <section className="panel rounded-2xl p-4 space-y-2.5">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">
            Personal Pattern Intelligence
          </h2>
          <p className="text-[11px] text-zinc-400">Computed from your real logged days</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {patterns.cards.map((c) => (
            <div key={c.label} className="p-3 rounded-xl bg-[#09090b] border border-[#222228] space-y-1">
              <div className={`text-[10px] font-mono font-bold uppercase tracking-wider ${c.tone}`}>
                {c.label}
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">{c.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Chart 1: 7d Breakdown Donut */}
      <section className="panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            {kpis.hasRealData ? '7-Day Time Breakdown' : 'Daily Target Blueprint'}
          </h3>
          <span className="text-[11px] text-zinc-500">
            {kpis.hasRealData ? 'Actual hours logged' : 'Target hrs'}
          </span>
        </div>
        <div className="h-60">
          <ChartCanvas type="doughnut" data={donutData} options={donutOptions} />
        </div>
      </section>

      {/* Chart 2: 7d Stacked Balance */}
      <section className="panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            7-Day Allocation Balance
          </h3>
          <span className="text-[11px] text-zinc-500">Hours per day</span>
        </div>
        <div className="h-52">
          <ChartCanvas type="bar" data={stackedData} options={stackedOptions} />
        </div>
      </section>

      {/* Chart 3: Taper Trend */}
      <section className="panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Taper vs. Daily Cap</h3>
          <select
            value={taperCat.id}
            onChange={(e) => state.setTaperCatId(e.target.value)}
            aria-label="Select habit for taper chart"
            className="px-2.5 py-1 rounded-lg bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-zinc-200"
          >
            {reduceCats.map((c) => (
              <option key={c.id} value={c.id}>
                {catDisplayName(c, state.stealthMode)}
              </option>
            ))}
          </select>
        </div>
        <div className="h-48">
          <ChartCanvas type="bar" data={taperData as ChartData<'bar'>} options={taperOptions} />
        </div>
      </section>

      {/* Chart 4: 14-Day Floor / Mood / Sleep Trajectory */}
      <section className="panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            14-Day Floor, Mood &amp; Sleep Trajectory
          </h3>
        </div>
        <div className="h-52">
          <ChartCanvas type="line" data={trajectoryData} options={trajectoryOptions} />
        </div>
      </section>

      {/* Backup & Export strip */}
      <section className="panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-zinc-400">Local Portable Backups</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              exportMomentsCSV(state);
              state.pushToast('CSV exported', 'success');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportStateJSON(state);
              state.pushToast('Full JSON backup downloaded', 'success');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <label className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Restore
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </section>
    </div>
  );
}
