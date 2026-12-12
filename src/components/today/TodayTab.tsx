import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';
import { CoreHabitsCard } from './CoreHabitsCard';
import { FloorChecklist } from './FloorChecklist';
import { HeadspaceCard } from './HeadspaceCard';
import { HeroScoreCard } from './HeroScoreCard';
import { MorningLockBanner } from './MorningLockBanner';
import { PersonalityEdgeCard } from './PersonalityEdgeCard';
import { Pg27SummaryCard } from './Pg27SummaryCard';
import { StreaksAndBadges } from './StreaksAndBadges';

export function TodayTab() {
  const dayMode = useDayPulseStore((s) => s.dayMode);
  const [showBuildExtras, setShowBuildExtras] = useState(false);

  const showFullBuildLayer = dayMode === 'build' || showBuildExtras;

  return (
    <div className="space-y-3.5 animate-tab-in">
      <MorningLockBanner />
      <HeroScoreCard />
      <FloorChecklist />
      <HeadspaceCard />
      <Pg27SummaryCard />

      {dayMode === 'floor' && (
        <button
          type="button"
          onClick={() => setShowBuildExtras((v) => !v)}
          className="w-full panel rounded-2xl px-4 py-3 flex items-center justify-between text-left hover:border-zinc-700 spring-transition active:scale-[0.99] cursor-pointer"
        >
          <div>
            <div className="text-xs font-semibold text-zinc-200">
              Full-Build Layer (Edge, Radar, 30d Heatmap &amp; Badges)
            </div>
            <div className="text-[11px] text-zinc-500">
              Hidden by default on Low-Battery days — tap to peek anytime
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
              showBuildExtras ? 'rotate-180 text-emerald-400' : ''
            }`}
          />
        </button>
      )}

      {showFullBuildLayer && (
        <div className="space-y-3.5 animate-tab-in">
          <PersonalityEdgeCard />
          <CoreHabitsCard />
          <ConsistencyHeatmap />
          <StreaksAndBadges />
        </div>
      )}
    </div>
  );
}
