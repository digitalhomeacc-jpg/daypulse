import { useMemo } from 'react';
import { catDisplayName, computeDayStats, getCategory, logsForDate } from '../../lib/analytics';
import { formatDuration, minsToHHMM, nowMins, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

interface Day24hBarProps {
  iso: string;
  showEditButton?: boolean;
}

export function Day24hBar({ iso, showEditButton = false }: Day24hBarProps) {
  const logs = useDayPulseStore((s) => s.logs);
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const setSelectedDate = useDayPulseStore((s) => s.setSelectedDate);
  const setNowSubTab = useDayPulseStore((s) => s.setNowSubTab);

  const dayLogs = useMemo(() => logsForDate(logs, iso), [logs, iso]);
  const stats = useMemo(() => computeDayStats(logs, categories, iso), [logs, categories, iso]);
  const isToday = iso === todayISO();
  const nowLeftPct = ((nowMins() / 1440) * 100).toFixed(2);

  return (
    <section className="panel rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wider text-white">24-Hour Day Bar</div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="text-zinc-400">
            Mapped <strong className="text-white">{formatDuration(stats.totalMins)}</strong>
          </span>
          {showEditButton && (
            <button
              type="button"
              onClick={() => {
                setSelectedDate(iso);
                setNowSubTab('timeline');
              }}
              className="text-sky-400 hover:text-sky-300 font-sans font-semibold cursor-pointer"
            >
              Edit blocks →
            </button>
          )}
        </div>
      </div>

      {/* 24h visual track */}
      <div className="relative h-7 rounded-xl bg-[#09090b] border border-[#222228] overflow-hidden">
        {dayLogs.map((l) => {
          const left = (l.startMin / 1440) * 100;
          const width = Math.max(0.6, ((l.endMin - l.startMin) / 1440) * 100);
          const cat = getCategory(categories, l.categoryId);
          return (
            <div
              key={l.id}
              title={`${catDisplayName(cat, stealthMode)} (${minsToHHMM(l.startMin)}–${minsToHHMM(l.endMin)})`}
              className="absolute top-1 bottom-1 rounded"
              style={{
                left: `${left}%`,
                width: `${width}%`,
                backgroundColor: cat?.color || '#10b981',
                opacity: 0.9,
              }}
            />
          );
        })}
        {isToday && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
            style={{ left: `${nowLeftPct}%` }}
          />
        )}
      </div>

      <div className="flex justify-between text-[10px] font-mono text-zinc-500">
        <span>12a</span>
        <span>6a</span>
        <span>12p</span>
        <span>6p</span>
        <span>12a</span>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
        <div className="p-2 rounded-xl bg-[#09090b] border border-[#222228]">
          <div className="text-[10px] text-zinc-500">Productive</div>
          <div className="text-xs font-mono font-bold text-sky-400">{formatDuration(stats.prodMins)}</div>
        </div>
        <div className="p-2 rounded-xl bg-[#09090b] border border-[#222228]">
          <div className="text-[10px] text-zinc-500">Social</div>
          <div className="text-xs font-mono font-bold text-amber-400">{formatDuration(stats.socialMins)}</div>
        </div>
        <div className="p-2 rounded-xl bg-[#09090b] border border-[#222228]">
          <div className="text-[10px] text-zinc-500">Blocks</div>
          <div className="text-xs font-mono font-bold text-zinc-200">{stats.count}</div>
        </div>
      </div>
    </section>
  );
}
