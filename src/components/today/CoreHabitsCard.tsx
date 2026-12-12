import type { ChartData, ChartOptions } from 'chart.js';
import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { CORE_HABITS } from '../../data/constants';
import { computePillarScores } from '../../lib/analytics';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ChartCanvas } from '../ui/ChartCanvas';

export function CoreHabitsCard() {
  const state = useDayPulseStore();
  const today = todayISO();
  const core = state.dailyCheckins[today]?.core || {};
  const scores = useMemo(() => computePillarScores(state, today), [state, today]);
  const doneCount = CORE_HABITS.filter((h) => core[h.id]).length;

  const radarData = useMemo<ChartData<'radar'>>(
    () => ({
      labels: ['Basics', 'Body', 'Edge', 'Control', 'Headspace'],
      datasets: [
        {
          label: 'Today',
          data: [scores.basics, scores.physique, scores.personality, scores.discipline, scores.stability],
          backgroundColor: 'rgba(16, 185, 129, 0.16)',
          borderColor: '#10b981',
          borderWidth: 2,
          pointBackgroundColor: '#10b981',
          pointRadius: 3,
        },
      ],
    }),
    [scores.basics, scores.physique, scores.personality, scores.discipline, scores.stability]
  );

  const radarOptions = useMemo<ChartOptions<'radar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { display: false, stepSize: 25 },
          grid: { color: 'rgba(161, 161, 170, 0.14)' },
          angleLines: { color: 'rgba(161, 161, 170, 0.14)' },
          pointLabels: { color: '#d4d4d8', font: { size: 10, family: 'Inter' } },
        },
      },
      plugins: { legend: { display: false } },
    }),
    []
  );

  return (
    <section className="panel rounded-2xl p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            Full-Build Reps &amp; 5-Axis Balance
          </h3>
          <p className="text-[11px] text-zinc-400">Daily high-agency pillars</p>
        </div>
        <span className="text-xs font-mono font-bold text-sky-400">
          {doneCount}/{CORE_HABITS.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {CORE_HABITS.map((item) => {
          const done = Boolean(core[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => state.toggleCoreHabit(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left spring-transition active:scale-[0.985] cursor-pointer ${
                done
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
                  : 'bg-[#09090b] border-[#222228] text-zinc-200 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    done ? 'bg-emerald-500 border-emerald-400 text-zinc-950' : 'border-zinc-600 bg-[#111114]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                </span>
                <span className="text-xs font-medium leading-snug">{item.label}</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">{item.tag}</span>
            </button>
          );
        })}
      </div>

      <div className="h-52 pt-1">
        <ChartCanvas type="radar" data={radarData} options={radarOptions} />
      </div>
    </section>
  );
}
