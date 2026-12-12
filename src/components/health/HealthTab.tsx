import { FuelCard } from './FuelCard';
import { HydrationCard } from './HydrationCard';
import { ReadinessHeroCard } from './ReadinessHeroCard';
import { WatchMetricsCard } from './WatchMetricsCard';
import { WeightTrendCard } from './WeightTrendCard';

export function HealthTab() {
  return (
    <div className="space-y-3.5 animate-tab-in">
      <ReadinessHeroCard />
      <WatchMetricsCard />
      <FuelCard />
      <HydrationCard />
      <WeightTrendCard />
    </div>
  );
}
