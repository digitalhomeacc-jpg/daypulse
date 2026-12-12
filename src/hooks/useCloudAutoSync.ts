import { useEffect } from 'react';
import {
  getSupabaseAccount,
  pullDayPulseFromSupabase,
  pullHealthWebhookInbox,
  pullPg27FromSupabase,
  pushDayPulseToSupabase,
} from '../lib/supabase';
import { extractPersistedSlice, useDayPulseStore } from '../store/useDayPulseStore';

let lastSyncMs = 0;
let syncInFlight = false;

/**
 * Syncs PG27 duty/study/sleep, Watch webhook inbox, and DayPulse cloud state when signed in.
 */
export async function runFullCloudSyncNow(opts?: { interactive?: boolean }): Promise<void> {
  const interactive = Boolean(opts?.interactive);
  if (!getSupabaseAccount()) return;
  if (syncInFlight) return;
  if (!interactive && Date.now() - lastSyncMs < 60_000) return;

  syncInFlight = true;
  lastSyncMs = Date.now();
  const store = useDayPulseStore.getState();

  try {
    // 1. Pull DayPulse cloud backup on interactive sync if remote is newer, or seed remote if empty
    if (interactive) {
      try {
        const remote = await pullDayPulseFromSupabase();
        const localUpdated = store.updatedAt || 0;
        const remoteUpdated = remote?.data?.updatedAt || (remote?.updatedAt ? Date.parse(remote.updatedAt) : 0);
        const hasLocalData =
          store.logs.length > 0 ||
          Object.keys(store.dailyCheckins).length > 0 ||
          store.foodLogs.length > 0;

        if (remote?.data && remoteUpdated > localUpdated && !store.isDemoMode) {
          store.mergeCloudState(remote.data, remote.updatedAt);
        } else if (!remote && hasLocalData && !store.isDemoMode) {
          const pushedAt = await pushDayPulseToSupabase(extractPersistedSlice(useDayPulseStore.getState()));
          store.setLastCloudSyncAt(pushedAt);
        }
      } catch {
        // Do not block PG27 or health sync if daypulse_state fails
      }
    }

    // 2. Pull PG27 Duty / Study / Sleep / Health (silently skips unchanged days)
    try {
      const pg = await pullPg27FromSupabase();
      if (pg.rows.length > 0) {
        const count = store.applyPg27Days(pg.rows, 'PG27 Cloud', { silent: !interactive });
        if (interactive && count === 0) {
          store.pushToast('PG27 already up to date', 'info');
        }
      }
    } catch {
      // Ignore transient network errors during background sync
    }

    // 3. Pull latest iPhone Shortcut Watch webhook delivery if new (or forced)
    try {
      const inbox = await pullHealthWebhookInbox({ force: interactive });
      if (inbox) {
        useDayPulseStore
          .getState()
          .saveWatchMetrics(
            inbox.date,
            { ...inbox.updates, source: 'iPhone Shortcut Webhook' },
            inbox.isNew ? 'New Apple Watch data synced' : 'Apple Watch metrics refreshed'
          );
      }
    } catch {
      // Ignore if table not set up or offline
    }

    useDayPulseStore.getState().setLastCloudSyncAt(new Date().toISOString());
  } finally {
    syncInFlight = false;
  }
}

export function useCloudAutoSync(): void {
  const cloudEmail = useDayPulseStore((s) => s.cloudEmail);

  useEffect(() => {
    if (!cloudEmail) return;
    void runFullCloudSyncNow({ interactive: false });

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void runFullCloudSyncNow({ interactive: false });
      }
    };
    const onOnline = () => {
      void runFullCloudSyncNow({ interactive: false });
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [cloudEmail]);
}
