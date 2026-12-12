import { useMemo } from 'react';
import { FLOOR_ITEMS } from '../../data/constants';
import { computePillarScores } from '../../lib/analytics';
import { formatShortDate, offsetDateISO, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function ConsistencyHeatmap() {
  const state = useDayPulseStore();
  const today = todayISO();

  const cells = useMemo(() => {
    const out: Array<{ iso: string; doneFloor: number; score: number }> = [];
    for (let i = -29; i <= 0; i++) {
      const d = offsetDateISO(today, i);
      const c = state.dailyCheckins[d];
      const doneFloor = c?.floor ? FLOOR_ITEMS.filter((it) => c.floor[it.id]).length : 0;
      const sc = computePillarScores(state, d);
      out.push({ iso: d, doneFloor, score: sc.buildScore });
    }
    return out;
  }, [state, today]);

  const jumpToDay = (iso: string) => {
    state.setSelectedDate(iso);
    state.setTab('now');
    state.setNowSubTab('timeline');
  };

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">30-Day Consistency</h3>
          <p className="text-[11px] text-zinc-400">Tap any square to inspect that day’s timeline</p>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
          <span>Low</span>
          <span className="w-2.5 h-2.5 rounded bg-[#18181d] border border-[#222228]" />
          <span className="w-2.5 h-2.5 rounded bg-emerald-900/70" />
          <span className="w-2.5 h-2.5 rounded bg-emerald-600/80" />
          <span className="w-2.5 h-2.5 rounded bg-emerald-400" />
          <span>Full</span>
        </div>
      </div>

      <div className="grid grid-cols-10 gap-1.5">
        {cells.map((cell) => {
          let tone = 'bg-[#09090b] border-[#222228] text-zinc-600';
          if (cell.doneFloor >= 6 || cell.score >= 75) {
            tone = 'bg-emerald-400 border-emerald-300 text-zinc-950 font-bold';
          } else if (cell.doneFloor >= 5 || cell.score >= 55) {
            tone = 'bg-emerald-600/80 border-emerald-500/70 text-white';
          } else if (cell.doneFloor >= 3 || cell.score >= 30) {
            tone = 'bg-emerald-900/60 border-emerald-700/50 text-emerald-200';
          } else if (cell.doneFloor > 0) {
            tone = 'bg-amber-500/20 border-amber-500/40 text-amber-200';
          }

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => jumpToDay(cell.iso)}
              title={`${formatShortDate(cell.iso)}: ${cell.doneFloor}/7 basics`}
              className={`h-8 rounded-lg border text-[10px] font-mono flex items-center justify-center spring-transition active:scale-90 cursor-pointer ${tone}`}
            >
              {Number(cell.iso.slice(-2))}
            </button>
          );
        })}
      </div>
    </section>
  );
}
