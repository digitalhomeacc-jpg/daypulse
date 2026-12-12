import { useEffect } from 'react';
import { parseHealthUrlParams } from '../lib/healthImport';
import { parsePg27UrlParams } from '../lib/pg27Bridge';
import { useDayPulseStore } from '../store/useDayPulseStore';

/**
 * Handles URL deep-link ingestion on mount:
 * 1) PG2027 handoff: ?pg_date=YYYY-MM-DD&duty=6&study=3.5&sleep=7
 * 2) Apple Shortcuts Health sync: ?health_sync=<json-or-base64> or ?health_sync=1&move=...&steps=...
 */
export function useUrlIngest() {
  const applyPg27Days = useDayPulseStore((s) => s.applyPg27Days);
  const saveWatchMetrics = useDayPulseStore((s) => s.saveWatchMetrics);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  useEffect(() => {
    const search = window.location.search;
    if (!search) return;

    let handled = false;

    const pgEntry = parsePg27UrlParams(search);
    if (pgEntry) {
      applyPg27Days([pgEntry], 'PG2027 Link');
      handled = true;
    }

    const healthRes = parseHealthUrlParams(search);
    if (healthRes) {
      saveWatchMetrics(
        healthRes.date,
        { ...healthRes.updates, source: healthRes.sourceLabel },
        `Synced ${healthRes.count} Watch metrics via Shortcut`
      );
      handled = true;
    }

    if (handled) {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      } catch {
        pushToast('Synced URL payload', 'success');
      }
    }
  }, [applyPg27Days, saveWatchMetrics, pushToast]);
}
