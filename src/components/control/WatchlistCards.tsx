import { useMemo } from 'react';
import {
  catDisplayName,
  computeCleanStreakText,
  computeHabitTodayUsage,
} from '../../lib/analytics';
import { offsetDateISO, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { CategoryIcon } from '../ui/CategoryIcon';

export function WatchlistCards() {
  const today = todayISO();
  const categories = useDayPulseStore((s) => s.categories);
  const logs = useDayPulseStore((s) => s.logs);
  const urges = useDayPulseStore((s) => s.urges);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const quickLogReduce = useDayPulseStore((s) => s.quickLogReduce);
  const logUrgeResisted = useDayPulseStore((s) => s.logUrgeResisted);
  const stepDownCap = useDayPulseStore((s) => s.stepDownCap);

  const reduceCats = useMemo(() => categories.filter((c) => c.group === 'reduce'), [categories]);

  const last7Dates = useMemo(() => {
    const out: string[] = [];
    for (let i = -6; i <= 0; i++) out.push(offsetDateISO(today, i));
    return out;
  }, [today]);

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {reduceCats.map((cat) => {
        const todayVal = computeHabitTodayUsage(logs, categories, cat.id, today);
        const cap = cat.dailyCap !== null && cat.dailyCap !== undefined ? cat.dailyCap : 1;
        const unit = cat.capUnit === 'mins' ? 'm' : '';
        const pct = cap > 0 ? Math.min(100, Math.round((todayVal / cap) * 100)) : todayVal > 0 ? 100 : 0;
        const barColor = todayVal > cap ? '#f43f5e' : pct >= 80 ? '#f59e0b' : '#10b981';
        const weekTotal = last7Dates.reduce(
          (sum, d) => sum + computeHabitTodayUsage(logs, categories, cat.id, d),
          0
        );
        const weekResisted = urges.filter(
          (u) => u.categoryId === cat.id && last7Dates.includes(u.date)
        ).length;
        const iconName = stealthMode && cat.isPrivate ? 'shield' : cat.icon || 'shield';

        return (
          <div key={cat.id} className="panel rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${cat.color}1e`, color: cat.color }}
                >
                  <CategoryIcon name={iconName} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    {catDisplayName(cat, stealthMode)}
                  </h3>
                  <div className="text-xs text-emerald-400 font-medium">
                    {computeCleanStreakText(logs, cat.id)}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-bold text-white tabular-nums">
                  {todayVal}
                  {unit} <span className="text-zinc-500">/ {cap}{unit}</span>
                </div>
                <div className="text-[10px] text-zinc-500">Daily cap</div>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[#09090b] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: barColor }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                7d total: <strong className="text-zinc-200">{weekTotal}{unit}</strong>
              </span>
              <span>
                Urges beat: <strong className="text-emerald-400">{weekResisted}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => quickLogReduce(cat.id)}
                className="flex-1 py-2 rounded-xl text-xs font-medium bg-[#09090b] hover:bg-rose-500/15 hover:text-rose-200 border border-[#222228] text-zinc-200 spring-transition active:scale-95 cursor-pointer"
              >
                Log ({cat.capUnit === 'mins' ? `+${cat.defaultMins || 15}m` : '+1'})
              </button>
              <button
                type="button"
                onClick={() => logUrgeResisted(cat.id, 'Quick Resist')}
                className="flex-1 py-2 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 spring-transition active:scale-95 cursor-pointer"
              >
                Resist ✓
              </button>
              {cap > 0 && (
                <button
                  type="button"
                  onClick={() => stepDownCap(cat.id)}
                  title="Taper down daily cap"
                  className="px-2.5 py-2 rounded-xl text-[11px] font-mono font-semibold bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-amber-300 spring-transition active:scale-95 cursor-pointer"
                >
                  -1 Cap
                </button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
