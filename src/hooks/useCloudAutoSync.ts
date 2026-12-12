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

export interface CloudSyncReport {
  ok: boolean;
  pg27Updated: number;
  pg27Total: number;
  watchSynced: boolean;
  cloudSynced: boolean;
  message: string;
}

/**
 * Syncs PG27 duty/study/sleep, Watch webhook inbox, and DayPulse cloud state when signed in.
 */
export async function runFullCloudSyncNow(opts?: {
  interactive?: boolean;
}): Promise<CloudSyncReport | null> {
  const interactive = Boolean(opts?.interactive);
  if (!getSupabaseAccount()) return null;
  if (syncInFlight) return null;
  if (!interactive && Date.now() - lastSyncMs < 60_000) return null;

  syncInFlight = true;
  lastSyncMs = Date.now();
  const store = useDayPulseStore.getState();

  let cloudSynced = false;
  let pg27Updated = 0;
  let pg27Total = 0;
  let watchSynced = false;
  const errors: string[] = [];

  try {
    // 1. Pull DayPulse cloud backup on interactive sync if remote is newer, or seed remote if empty
    if (interactive) {
      try {
        const remote = await pullDayPulseFromSupabase();
        const localUpdated = store.updatedAt || 0;
        const remoteUpdated =
          remote?.data?.updatedAt || (remote?.updatedAt ? Date.parse(remote.updatedAt) : 0);
        const hasLocalData =
          store.logs.length > 0 ||
          Object.keys(store.dailyCheckins).length > 0 ||
          store.foodLogs.length > 0;

        if (remote?.data && remoteUpdated > localUpdated && !store.isDemoMode) {
          store.mergeCloudState(remote.data, remote.updatedAt);
          cloudSynced = true;
        } else if (!remote && hasLocalData && !store.isDemoMode) {
          const pushedAt = await pushDayPulseToSupabase(
            extractPersistedSlice(useDayPulseStore.getState())
          );
          store.setLastCloudSyncAt(pushedAt);
          cloudSynced = true;
        } else if (remote?.data) {
          cloudSynced = true;
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : 'Cloud backup sync failed');
      }
    }

    // 2. Pull PG27 Duty / Study / Sleep / Health (silently skips unchanged days)
    try {
      const pg = await pullPg27FromSupabase();
      pg27Total = pg.rows.length;
      if (pg.rows.length > 0) {
        pg27Updated = store.applyPg27Days(pg.rows, 'PG27 Cloud', { silent: !interactive });
      }
    } catch (err) {
      if (interactive) {
        errors.push(err instanceof Error ? err.message : 'PG27 sync failed');
      }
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
        watchSynced = true;
      }
    } catch (err) {
      if (interactive) {
        const msg = err instanceof Error ? err.message : '';
        if (msg && !/could not find the table|PGRST205|does not exist/i.test(msg)) {
          errors.push(msg);
        }
      }
    }

    useDayPulseStore.getState().setLastCloudSyncAt(new Date().toISOString());

    const parts: string[] = [];
    if (pg27Updated > 0) {
      parts.push(`Synced ${pg27Updated} PG27 day${pg27Updated === 1 ? '' : 's'}`);
    } else if (pg27Total > 0) {
      parts.push(`PG27 already up to date (${pg27Total} days)`);
    } else {
      parts.push('Connected (0 PG27 rows logged yet)');
    }
    if (watchSynced) parts.push('Apple Watch synced');
    if (cloudSynced && pg27Updated === 0 && !watchSynced) parts.push('Cloud backup checked');

    let message = parts.join(' · ');
    if (errors.length > 0) {
      message =
        pg27Total === 0 && !watchSynced && !cloudSynced
          ? errors[0]
          : `${message} · Note: ${errors[0]}`;
    }

    const report: CloudSyncReport = {
      ok: errors.length === 0,
      pg27Updated,
      pg27Total,
      watchSynced,
      cloudSynced,
      message,
    };

    if (interactive && !report.ok && pg27Updated === 0 && !watchSynced) {
      store.pushToast(report.message, 'danger');
    } else if (interactive && pg27Updated === 0 && !watchSynced) {
      store.pushToast(report.message, 'info');
    }

    return report;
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
