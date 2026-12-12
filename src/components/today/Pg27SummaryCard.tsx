import { Link2 } from 'lucide-react';
import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function Pg27SummaryCard() {
  const today = todayISO();
  const pgToday = useDayPulseStore((s) => s.pgSyncByDate[today]);
  const openSheet = useDayPulseStore((s) => s.openSheet);

  return (
    <section className="panel rounded-2xl p-3.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
          PG2027 Companion Bridge
        </div>
        {pgToday ? (
          <div className="text-xs text-zinc-200 font-mono mt-0.5 truncate">
            Duty {pgToday.dutyHrs}h · Study {pgToday.studyHrs}h · Sleep {pgToday.sleepHrs}h
          </div>
        ) : (
          <div className="text-xs text-zinc-400 mt-0.5 truncate">
            Pull Duty, Study &amp; Sleep from neetpg-2027
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => openSheet({ type: 'pg-sync' })}
        className="px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold flex items-center gap-1.5 shrink-0 spring-transition active:scale-95 cursor-pointer"
      >
        <Link2 className="w-3.5 h-3.5" />
        {pgToday ? 'Resync' : 'Sync PG27'}
      </button>
    </section>
  );
}
