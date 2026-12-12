import { BatteryCharging, Edit3, Flame, MoonStar, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { computePillarScores, getCurrentTier, getNextTier } from '../../lib/analytics';
import { formatNiceDate, todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ProgressRing } from '../ui/ProgressRing';

export function HeroScoreCard() {
  const state = useDayPulseStore();
  const today = todayISO();

  const scores = useMemo(() => computePillarScores(state, today), [state, today]);
  const tier = getCurrentTier(state.xpTotal);
  const nextTier = getNextTier(state.xpTotal);
  const xpProgress = nextTier
    ? Math.min(100, Math.round(((state.xpTotal - tier.minXp) / Math.max(1, nextTier.minXp - tier.minXp)) * 100))
    : 100;

  const isFloorMode = state.dayMode === 'floor';
  const ringColor = scores.activeScore >= 80 ? '#10b981' : scores.activeScore >= 50 ? '#38bdf8' : '#f59e0b';

  return (
    <section className="panel rounded-2xl p-4 space-y-3.5">
      {/* Top row: Mode switch + XP + Debrief */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-0.5 rounded-xl bg-[#09090b] border border-[#222228]">
          <button
            type="button"
            onClick={() => state.setDayMode('floor')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 spring-transition cursor-pointer ${
              isFloorMode ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BatteryCharging className="w-3.5 h-3.5" />
            Low-Battery
          </button>
          <button
            type="button"
            onClick={() => state.setDayMode('build')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 spring-transition cursor-pointer ${
              !isFloorMode ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Full-Build
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1.5 rounded-xl bg-[#09090b] border border-[#222228] text-[11px] font-mono font-bold text-white tabular-nums">
            {state.xpTotal} XP
          </div>
          <button
            type="button"
            onClick={() => state.openSheet({ type: 'debrief' })}
            className="px-2.5 py-1.5 rounded-xl bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-[11px] font-semibold text-zinc-200 flex items-center gap-1 spring-transition active:scale-95 cursor-pointer"
          >
            <MoonStar className="w-3.5 h-3.5 text-sky-400" />
            <span>Debrief</span>
          </button>
        </div>
      </div>

      {/* Ring + Tier */}
      <div className="flex items-center gap-4">
        <ProgressRing percent={scores.activeScore} size={86} strokeWidth={7} strokeColor={ringColor}>
          <span className="text-xl font-bold text-white tabular-nums leading-none">{scores.activeScore}%</span>
          <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-400 mt-1">
            {isFloorMode ? 'Floor' : 'Build'}
          </span>
        </ProgressRing>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="text-[11px] font-mono text-zinc-400">{formatNiceDate(today)}</div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-white">
              Lv {tier.level} · {tier.name}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
              {scores.doneFloor}/7 basics
            </span>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-[#09090b] border border-[#222228] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                style={{ width: `${Math.max(4, xpProgress)}%` }}
              />
            </div>
            <div className="text-[10px] text-zinc-500 flex justify-between font-mono">
              <span>{nextTier ? `Next: ${nextTier.name}` : 'Max Tier Reached'}</span>
              <span>{nextTier ? `${nextTier.minXp - state.xpTotal} XP left` : 'Unstoppable'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Manifesto + Quick Sample toggle */}
      <div className="p-3 rounded-xl bg-[#09090b] border border-[#222228] flex items-start justify-between gap-2">
        <p className="text-xs text-zinc-300 leading-relaxed">{state.manifesto}</p>
        <button
          type="button"
          onClick={() => state.openSheet({ type: 'manifesto' })}
          aria-label="Edit standard"
          className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-[#18181d] shrink-0 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
      </div>

      {(state.logs.length === 0 || state.isDemoMode) && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-zinc-500">
            {state.isDemoMode ? 'Viewing 14-day sample dataset' : 'Fresh workspace — explore or start tapping below'}
          </span>
          <button
            type="button"
            onClick={() => (state.isDemoMode ? state.clearDemoData() : state.loadSampleWeek())}
            className="px-2.5 py-1 rounded-lg bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-[11px] font-medium text-zinc-300 flex items-center gap-1 shrink-0 spring-transition active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-amber-400" />
            {state.isDemoMode ? 'Clear Demo' : '14d Sample'}
          </button>
        </div>
      )}
    </section>
  );
}
