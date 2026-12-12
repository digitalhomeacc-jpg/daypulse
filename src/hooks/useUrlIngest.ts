import { useEffect } from 'react';
import { parseHealthUrlParams } from '../lib/healthImport';
import { parsePg27UrlParams } from '../lib/pg27Bridge';
import { consumeSupabaseAuthHash } from '../lib/supabase';
import { useDayPulseStore } from '../store/useDayPulseStore';
import { runFullCloudSyncNow } from './useCloudAutoSync';

/**
 * Handles URL deep-link ingestion and Supabase recovery/magic-link hashes on mount:
 * 1) PG2027 handoff: ?pg_date=YYYY-MM-DD&duty=6&study=3.5&sleep=7
 * 2) Apple Shortcuts Health sync: ?health_sync=<json-or-base64> or ?health_sync=1&move=...&steps=...
 * 3) Supabase email recovery / magic link hash: #access_token=...&refresh_token=...&type=recovery
 */
export function useUrlIngest() {
  const applyPg27Days = useDayPulseStore((s) => s.applyPg27Days);
  const saveWatchMetrics = useDayPulseStore((s) => s.saveWatchMetrics);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  useEffect(() => {
    let cancelled = false;
    const search = window.location.search;
    if (search) {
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
    }

    if (window.location.hash && window.location.hash.includes('access_token=')) {
      void (async () => {
        const res = await consumeSupabaseAuthHash();
        if (cancelled || !res) return;
        const store = useDayPulseStore.getState();
        store.setCloudEmail(res.email);
        if (res.type === 'recovery') {
          store.openSheet({ type: 'settings', recovery: true });
          store.pushToast('Recovery link verified — set your new password', 'success');
        } else {
          store.pushToast(`Signed in as ${res.email}`, 'success');
          void runFullCloudSyncNow({ interactive: true });
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [applyPg27Days, saveWatchMetrics, pushToast]);
}
