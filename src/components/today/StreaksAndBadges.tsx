import { Award, Flame, Link2, ShieldCheck, Sun, Trophy, Utensils } from 'lucide-react';
import { useMemo } from 'react';
import { computeFloorStreaks, computeProofBadges } from '../../lib/analytics';
import { useDayPulseStore } from '../../store/useDayPulseStore';

function BadgeIcon({ id, unlocked }: { id: string; unlocked: boolean }) {
  const cls = `w-4 h-4 ${unlocked ? 'text-emerald-400' : 'text-zinc-600'}`;
  switch (id) {
    case 'b_floor':
      return <Sun className={cls} />;
    case 'b_streak':
      return <Flame className={cls} />;
    case 'b_protein':
      return <Utensils className={cls} />;
    case 'b_pg':
      return <Link2 className={cls} />;
    case 'b_urge':
      return <ShieldCheck className={cls} />;
    case 'b_build':
      return <Trophy className={cls} />;
    default:
      return <Award className={cls} />;
  }
}

export function StreaksAndBadges() {
  const state = useDayPulseStore();
  const streaks = useMemo(() => computeFloorStreaks(state), [state]);
  const badges = useMemo(() => computeProofBadges(state), [state]);
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <section className="panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">
            Floor Streaks &amp; Proof Badges
          </h3>
          <p className="text-[11px] text-zinc-400">Auto-verified from real logged days</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
            {streaks.current}d streak
          </span>
          <span className="text-zinc-500">Best {streaks.best}d</span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {badges.map((b) => (
          <div
            key={b.id}
            className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${
              b.unlocked
                ? 'bg-emerald-500/8 border-emerald-500/35'
                : 'bg-[#09090b] border-[#222228] opacity-55'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                b.unlocked ? 'bg-emerald-500/15' : 'bg-[#18181d]'
              }`}
            >
              <BadgeIcon id={b.id} unlocked={b.unlocked} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-white truncate">{b.title}</div>
              <div className="text-[10px] text-zinc-400 leading-tight">{b.sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="text-[10px] font-mono text-zinc-500 text-right">
        {unlockedCount}/{badges.length} badges unlocked
      </div>
    </section>
  );
}
