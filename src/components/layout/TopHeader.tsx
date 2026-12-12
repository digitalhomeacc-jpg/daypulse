import { useEffect, useState } from 'react';
import { EyeOff, History, Link2, Plus, Settings, ShieldCheck } from 'lucide-react';
import { catDisplayName } from '../../lib/analytics';
import { formatClockSec, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';

export function TopHeader() {
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const activeSession = useDayPulseStore((s) => s.activeSession);
  const categories = useDayPulseStore((s) => s.categories);
  const pgSyncedToday = useDayPulseStore((s) => Boolean(s.pgSyncByDate[todayISO()]));
  const setTab = useDayPulseStore((s) => s.setTab);
  const setNowSubTab = useDayPulseStore((s) => s.setNowSubTab);
  const requestToggleStealth = useDayPulseStore((s) => s.requestToggleStealth);
  const openSheet = useDayPulseStore((s) => s.openSheet);

  const [elapsedSecs, setElapsedSecs] = useState(0);

  useEffect(() => {
    if (!activeSession) {
      setElapsedSecs(0);
      return;
    }
    const update = () => setElapsedSecs(Math.max(0, Math.floor((Date.now() - activeSession.startTs) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const activeCat = activeSession ? categories.find((c) => c.id === activeSession.categoryId) : undefined;

  return (
    <header className="sticky top-0 z-30 bg-[#09090b]/85 backdrop-blur-xl border-b border-[#222228] pt-safe">
      <div className="max-w-3xl mx-auto px-3 sm:px-3.5 h-14 flex items-center justify-between gap-2">
        {/* Brand + Live Pill */}
        <div className="flex-1 flex items-center gap-2 min-w-0 overflow-hidden">
          <div className="w-8 h-8 rounded-xl bg-[#111114] border border-[#222228] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12h4l2.5-6 4 12 2.5-6h5" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-sm font-bold tracking-tight text-white shrink-0 ${
                  activeSession ? 'hidden sm:inline' : ''
                }`}
              >
                DayPulse
              </span>
              {activeSession && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('now');
                    setNowSubTab('live');
                  }}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-mono font-semibold tabular-nums max-w-full overflow-hidden spring-transition active:scale-95 cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 live-dot shrink-0" />
                  <span className="truncate">{catDisplayName(activeCat, stealthMode)}</span>
                  <span className="shrink-0">{formatClockSec(elapsedSecs)}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Compact Action Strip */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openSheet({ type: 'pg-sync' })}
            title="Sync Duty, Study & Sleep from PG2027"
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center gap-1 spring-transition active:scale-95 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px]">PG27</span>
            {pgSyncedToday && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
          </button>

          <button
            type="button"
            onClick={requestToggleStealth}
            title="Toggle Stealth Mode (H)"
            aria-label="Toggle Stealth Mode"
            className={`w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 spring-transition active:scale-95 cursor-pointer ${
              stealthMode
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                : 'bg-[#111114] border-[#222228] text-zinc-300'
            }`}
          >
            {stealthMode ? <ShieldCheck className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-400" />}
            <span className="hidden sm:inline">{stealthMode ? 'Stealth' : 'Open'}</span>
          </button>

          <button
            type="button"
            onClick={() => openSheet({ type: 'log', date: todayISO() })}
            title="Log a past moment"
            aria-label="Log a moment"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-zinc-200 flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => openSheet({ type: 'history' })}
            title="Change History & Undo"
            aria-label="Change History"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-zinc-300 flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => openSheet({ type: 'settings' })}
            title="Settings & Backup"
            aria-label="Settings"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-zinc-300 flex items-center justify-center spring-transition active:scale-95 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
