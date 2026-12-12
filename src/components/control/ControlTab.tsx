import { EyeOff, ShieldCheck } from 'lucide-react';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { UrgeShieldCard } from './UrgeShieldCard';
import { VulnerabilityRadar } from './VulnerabilityRadar';
import { WatchlistCards } from './WatchlistCards';

export function ControlTab() {
  const stealthMode = useDayPulseStore((s) => s.stealthMode);
  const requestToggleStealth = useDayPulseStore((s) => s.requestToggleStealth);

  return (
    <div className="space-y-3.5 animate-tab-in">
      {/* Stealth Banner */}
      <div className="panel rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {stealthMode ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {stealthMode ? 'Stealth Mode Active' : 'Open Labels Visible'}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {stealthMode
                ? 'Sensitive labels & private notes are masked on screen'
                : 'Tap Stealth to mask private labels'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={requestToggleStealth}
          className="px-3 py-1.5 rounded-xl bg-[#09090b] border border-[#222228] text-xs font-semibold text-zinc-200 shrink-0 spring-transition active:scale-95 cursor-pointer"
        >
          {stealthMode ? 'Unlock' : 'Lock Stealth'}
        </button>
      </div>

      <UrgeShieldCard />
      <WatchlistCards />
      <VulnerabilityRadar />
    </div>
  );
}
