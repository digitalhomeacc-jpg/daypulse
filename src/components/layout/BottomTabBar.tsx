import { BarChart3, HeartPulse, Shield, Sun, Timer } from 'lucide-react';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import type { TabId } from '../../types';

const TABS: Array<{ id: TabId; label: string; icon: typeof Sun }> = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'now', label: 'Now', icon: Timer },
  { id: 'health', label: 'Health', icon: HeartPulse },
  { id: 'control', label: 'Control', icon: Shield },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
];

export function BottomTabBar() {
  const activeTab = useDayPulseStore((s) => s.activeTab);
  const setTab = useDayPulseStore((s) => s.setTab);
  const hasActiveSession = useDayPulseStore((s) => Boolean(s.activeSession));

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 inset-x-0 z-30 bg-[#09090b]/90 backdrop-blur-xl border-t border-[#222228] pb-safe"
    >
      <div className="max-w-3xl mx-auto px-2 py-1.5 flex items-center justify-around gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl min-h-[50px] spring-transition active:scale-95 cursor-pointer ${
                active ? 'text-white bg-white/[0.08]' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${active ? 'text-emerald-400' : ''}`} />
                {tab.id === 'now' && hasActiveSession && (
                  <span className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-emerald-400 live-dot" />
                )}
              </div>
              <span className={`text-[10px] tracking-tight ${active ? 'font-semibold text-white' : 'font-medium'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
