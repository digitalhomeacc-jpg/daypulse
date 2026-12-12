import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Edit2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { DAY_SCAFFOLDS } from '../../data/constants';
import { catDisplayName, computeGaps, getCategory, logsForDate } from '../../lib/analytics';
import { formatDuration, formatNiceDate, minsToHHMM, offsetDateISO, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { Day24hBar } from './Day24hBar';

export function TimelineView() {
  const selectedDate = useDayPulseStore((s) => s.selectedDate);
  const timelineFilter = useDayPulseStore((s) => s.timelineFilter);
  const logs = useDayPulseStore((s) => s.logs);
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const setSelectedDate = useDayPulseStore((s) => s.setSelectedDate);
  const setTimelineFilter = useDayPulseStore((s) => s.setTimelineFilter);
  const applyDayScaffold = useDayPulseStore((s) => s.applyDayScaffold);
  const openSheet = useDayPulseStore((s) => s.openSheet);
  const deleteLog = useDayPulseStore((s) => s.deleteLog);

  const dayLogs = useMemo(() => logsForDate(logs, selectedDate), [logs, selectedDate]);
  const gaps = useMemo(() => computeGaps(logs, selectedDate), [logs, selectedDate]);
  const filtered = useMemo(
    () =>
      timelineFilter === 'all'
        ? dayLogs
        : dayLogs.filter((l) => l.categoryId === timelineFilter),
    [dayLogs, timelineFilter]
  );

  return (
    <div className="space-y-3.5 animate-tab-in">
      {/* Date switcher */}
      <section className="panel rounded-2xl p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDate(offsetDateISO(selectedDate, -1))}
            aria-label="Previous day"
            className="w-9 h-9 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-zinc-300 flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayISO())}
            className="px-2.5 h-9 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 spring-transition active:scale-95 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(offsetDateISO(selectedDate, 1))}
            aria-label="Next day"
            className="w-9 h-9 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-zinc-300 flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="text-right min-w-0">
          <div className="text-xs font-semibold text-white truncate">{formatNiceDate(selectedDate)}</div>
        </div>

        <button
          type="button"
          onClick={() => openSheet({ type: 'log', date: selectedDate })}
          className="px-3 h-9 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </section>

      <Day24hBar iso={selectedDate} />

      {/* 1-Tap Day Scaffolds */}
      <section className="panel rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
          <Sparkles className="w-3 h-3 text-amber-400" />
          1-Tap Day Scaffolds
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(Object.keys(DAY_SCAFFOLDS) as Array<keyof typeof DAY_SCAFFOLDS>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => applyDayScaffold(key)}
              className="px-3 py-1.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0 spring-transition active:scale-95 cursor-pointer"
            >
              {DAY_SCAFFOLDS[key].label}
            </button>
          ))}
        </div>
      </section>

      {/* Unmapped Gap Detector */}
      {gaps.length > 0 && (
        <section className="panel rounded-2xl p-3.5 space-y-2 border-amber-500/30">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
              Unmapped Gaps (≥ 15m)
            </span>
            <span className="text-[11px] font-mono text-zinc-400">{gaps.length} open</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {gaps.map((g) => (
              <button
                key={`${g.startMin}-${g.endMin}`}
                type="button"
                onClick={() =>
                  openSheet({ type: 'log', date: selectedDate, startMin: g.startMin, endMin: g.endMin })
                }
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/30 text-[11px] font-mono text-amber-200 spring-transition active:scale-95 cursor-pointer"
              >
                + Fill {minsToHHMM(g.startMin)}–{minsToHHMM(g.endMin)} ({formatDuration(g.dur)})
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setTimelineFilter('all')}
          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold shrink-0 cursor-pointer ${
            timelineFilter === 'all'
              ? 'bg-zinc-100 border-white text-zinc-950'
              : 'bg-[#111114] border-[#222228] text-zinc-400'
          }`}
        >
          All ({dayLogs.length})
        </button>
        {categories.map((c) => {
          const count = dayLogs.filter((l) => l.categoryId === c.id).length;
          if (count === 0 && timelineFilter !== c.id) return null;
          const active = timelineFilter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setTimelineFilter(c.id)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium shrink-0 flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-zinc-100 border-white text-zinc-950 font-semibold'
                  : 'bg-[#111114] border-[#222228] text-zinc-300'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
              {catDisplayName(c, stealthMode)} ({count})
            </button>
          );
        })}
      </div>

      {/* Block list */}
      <section className="space-y-2">
        {filtered.length === 0 ? (
          <div className="panel rounded-2xl p-6 text-center space-y-2">
            <p className="text-xs text-zinc-400">No moments logged for this day yet.</p>
            <button
              type="button"
              onClick={() => openSheet({ type: 'log', date: selectedDate })}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Log First Block
            </button>
          </div>
        ) : (
          filtered.map((l) => {
            const cat = getCategory(categories, l.categoryId);
            const dur = Math.max(0, l.endMin - l.startMin);
            const hideNote = stealthMode && cat?.isPrivate;
            return (
              <div
                key={l.id}
                className="panel rounded-2xl p-3.5 flex items-start justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: cat?.color || '#10b981' }}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-white">
                        {catDisplayName(cat, stealthMode)}
                      </span>
                      {l.source === 'pg27' && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                          PG2027
                        </span>
                      )}
                      {l.trigger && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#09090b] border border-[#222228] text-zinc-400">
                          {l.trigger}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400">
                      {minsToHHMM(l.startMin)}–{minsToHHMM(l.endMin)} · {formatDuration(dur)}
                      {l.count ? ` · ${l.count}x` : ''}
                    </div>
                    {!hideNote && l.note && (
                      <p className="text-[11px] text-zinc-400 leading-snug">{l.note}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSheet({ type: 'log', editLog: l })}
                    aria-label="Edit block"
                    className="p-2 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteLog(l.id)}
                    aria-label="Delete block"
                    className="p-2 rounded-xl bg-[#09090b] hover:bg-rose-500/15 border border-[#222228] text-zinc-400 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
