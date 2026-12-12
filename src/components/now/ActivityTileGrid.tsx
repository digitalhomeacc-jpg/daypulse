import { catDisplayName } from '../../lib/analytics';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { CategoryIcon } from '../ui/CategoryIcon';

export function ActivityTileGrid() {
  const categories = useDayPulseStore((s) => s.categories);
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const activeCatId = useDayPulseStore((s) => s.activeSession?.categoryId || null);
  const startMoment = useDayPulseStore((s) => s.startMoment);

  const tiles = categories.filter((c) => c.group !== 'reduce');

  return (
    <section className="panel rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-white">1-Tap Activity Tiles</h3>
        <span className="text-[11px] text-zinc-500">Tap to switch live</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tiles.map((cat) => {
          const isRunning = activeCatId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => startMoment(cat.id)}
              style={
                isRunning
                  ? { boxShadow: `0 0 0 2px ${cat.color}`, backgroundColor: '#1a1a20' }
                  : undefined
              }
              className="p-3 rounded-xl bg-[#09090b] hover:bg-[#16161b] border border-[#222228] flex flex-col items-start gap-2 text-left spring-transition active:scale-[0.97] cursor-pointer"
            >
              <div className="w-full flex items-center justify-between">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                >
                  <CategoryIcon name={cat.icon} className="w-4 h-4" />
                </div>
                {isRunning && (
                  <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    Active
                  </span>
                )}
              </div>
              <div className="min-w-0 w-full">
                <div className="text-xs font-semibold text-white truncate">
                  {catDisplayName(cat, stealthMode)}
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  {cat.defaultMins}m default
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
