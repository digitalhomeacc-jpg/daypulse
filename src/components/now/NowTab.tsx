import { todayISO } from '../../lib/dates';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { ActivityTileGrid } from './ActivityTileGrid';
import { AmbientAudioBar } from './AmbientAudioBar';
import { Day24hBar } from './Day24hBar';
import { LiveTimerCard } from './LiveTimerCard';
import { TimelineView } from './TimelineView';

export function NowTab() {
  const nowSubTab = useDayPulseStore((s) => s.nowSubTab);
  const setNowSubTab = useDayPulseStore((s) => s.setNowSubTab);

  return (
    <div className="space-y-3.5 animate-tab-in">
      {/* Segmented pill cleanly integrating Timeline inside Now */}
      <div className="flex justify-center">
        <div className="inline-flex p-1 rounded-2xl bg-[#111114] border border-[#222228] w-full max-w-xs">
          <button
            type="button"
            onClick={() => setNowSubTab('live')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold spring-transition cursor-pointer ${
              nowSubTab === 'live' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Live Mapper
          </button>
          <button
            type="button"
            onClick={() => setNowSubTab('timeline')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold spring-transition cursor-pointer ${
              nowSubTab === 'timeline' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            24h Timeline
          </button>
        </div>
      </div>

      {nowSubTab === 'live' ? (
        <div className="space-y-3.5">
          <LiveTimerCard />
          <ActivityTileGrid />
          <AmbientAudioBar />
          <Day24hBar iso={todayISO()} showEditButton />
        </div>
      ) : (
        <TimelineView />
      )}
    </div>
  );
}
