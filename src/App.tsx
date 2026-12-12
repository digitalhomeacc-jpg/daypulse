import { Suspense, lazy, useEffect } from 'react';
import { BottomTabBar } from './components/layout/BottomTabBar';
import { TopHeader } from './components/layout/TopHeader';
import { ControlTab } from './components/control/ControlTab';
import { HealthTab } from './components/health/HealthTab';
import { NowTab } from './components/now/NowTab';
import { ConfirmSheet } from './components/sheets/ConfirmSheet';
import { HardMomentSosSheet } from './components/sheets/HardMomentSosSheet';
import { HealthSyncSheet } from './components/sheets/HealthSyncSheet';
import { HistorySheet } from './components/sheets/HistorySheet';
import { LogMomentSheet } from './components/sheets/LogMomentSheet';
import { ManifestoSheet } from './components/sheets/ManifestoSheet';
import { NightDebriefSheet } from './components/sheets/NightDebriefSheet';
import { PgSyncSheet } from './components/sheets/PgSyncSheet';
import { PinPadSheet } from './components/sheets/PinPadSheet';
import { SettingsSheet } from './components/sheets/SettingsSheet';
import { TodayTab } from './components/today/TodayTab';
import { ToastStack } from './components/ui/ToastStack';
import { useCloudAutoSync } from './hooks/useCloudAutoSync';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useUrlIngest } from './hooks/useUrlIngest';
import { useDayPulseStore } from './store/useDayPulseStore';

const InsightsTab = lazy(() =>
  import('./components/insights/InsightsTab').then((m) => ({ default: m.InsightsTab }))
);

export function App() {
  const activeTab = useDayPulseStore((s) => s.activeTab);

  useUrlIngest();
  useCloudAutoSync();
  useKeyboardShortcuts();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  return (
    <div className="min-h-dvh bg-[#09090b] text-zinc-100 flex flex-col">
      <TopHeader />

      <main className="flex-1 w-full max-w-3xl mx-auto px-3.5 pt-3.5 pb-nav-safe">
        {activeTab === 'today' && <TodayTab />}
        {activeTab === 'now' && <NowTab />}
        {activeTab === 'health' && <HealthTab />}
        {activeTab === 'control' && <ControlTab />}
        {activeTab === 'insights' && (
          <Suspense
            fallback={
              <div className="panel rounded-2xl p-6 text-center text-xs text-zinc-400">
                Loading insights...
              </div>
            }
          >
            <InsightsTab />
          </Suspense>
        )}
      </main>

      <BottomTabBar />

      {/* Bottom Sheets */}
      <NightDebriefSheet />
      <HardMomentSosSheet />
      <LogMomentSheet />
      <PgSyncSheet />
      <HealthSyncSheet />
      <HistorySheet />
      <PinPadSheet />
      <ManifestoSheet />
      <SettingsSheet />
      <ConfirmSheet />

      <ToastStack />
    </div>
  );
}
export default App;
