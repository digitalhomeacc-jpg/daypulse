import { useEffect, useState } from 'react';
import { CloudDownload, Copy, KeyRound, RefreshCw, Smartphone } from 'lucide-react';
import { todayISO } from '../../lib/dates';
import { buildShortcutUrlTemplate, parseHealthPayload } from '../../lib/healthImport';
import {
  fetchHealthWebhookInfo,
  getHealthWebhookUrl,
  getOrSetupHealthWebhookKey,
  pullHealthWebhookInbox,
  rotateHealthWebhookKey,
} from '../../lib/supabase';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function HealthSyncSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const openSheet = useDayPulseStore((s) => s.openSheet);
  const cloudEmail = useDayPulseStore((s) => s.cloudEmail);
  const saveWatchMetrics = useDayPulseStore((s) => s.saveWatchMetrics);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const open = sheet.type === 'health-sync';
  const [paste, setPaste] = useState('');
  const [webhookKey, setWebhookKey] = useState<string | null>(null);
  const [lastDeliveryAt, setLastDeliveryAt] = useState<string | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !cloudEmail) return;
    let cancelled = false;
    setLoadingInfo(true);
    fetchHealthWebhookInfo()
      .then((info) => {
        if (cancelled) return;
        setWebhookKey(info.key);
        setLastDeliveryAt(info.updatedAt);
      })
      .catch(() => {
        // Ignore transient network errors on open
      })
      .finally(() => {
        if (!cancelled) setLoadingInfo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, cloudEmail]);

  const webhookUrl = getHealthWebhookUrl();
  const baseAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://digitalhomeacc-jpg.github.io/daypulse/';
  const shortcutUrlTemplate = buildShortcutUrlTemplate(baseAppUrl);

  const jsonSchemaPreview = JSON.stringify(
    {
      date: todayISO(),
      move: 680,
      exercise: 52,
      stand: 12,
      steps: 10420,
      sleep: 7.3,
      rhr: 57,
      hrv: 64,
      vo2: 46.5,
      spo2: 99,
      workoutDone: true,
    },
    null,
    2
  );

  const copyText = (txt: string, msg: string) => {
    navigator.clipboard?.writeText(txt).then(
      () => pushToast(msg, 'success'),
      () => pushToast('Copy manually from the box', 'info')
    );
  };

  const handleSetupWebhook = async () => {
    setBusy(true);
    try {
      const k = await getOrSetupHealthWebhookKey();
      setWebhookKey(k);
      pushToast('Auto Watch Sync turned on!', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not setup key', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateWebhook = async () => {
    setBusy(true);
    try {
      const k = await rotateHealthWebhookKey();
      setWebhookKey(k);
      pushToast('Created a new private key', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Rotate failed', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckInbox = async () => {
    setBusy(true);
    try {
      const res = await pullHealthWebhookInbox({ force: true });
      if (!res) {
        pushToast('No Apple Watch delivery received yet — run your Shortcut once first', 'info');
      } else {
        setWebhookKey(res.key);
        setLastDeliveryAt(res.updatedAt);
        saveWatchMetrics(
          res.date,
          { ...res.updates, source: 'iPhone Shortcut Webhook' },
          'Synced Apple Watch metrics from Shortcut'
        );
        closeSheet();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Check failed', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Apple Watch & iPhone Shortcut"
      subtitle="No coding needed — tap Copy, paste into Apple Shortcuts once, and automate."
    >
      <div className="space-y-4">
        {/* PG27 note */}
        <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-[11px] text-sky-200 leading-relaxed">
          <strong>Already using PG27’s Sleep Shortcut?</strong> Just sign in once under{' '}
          <button
            type="button"
            onClick={() => openSheet({ type: 'settings' })}
            className="underline font-semibold text-white cursor-pointer"
          >
            Settings
          </button>{' '}
          — Sleep, HRV, and RHR already come over from PG27 automatically. Add the Shortcut below
          for Move, Exercise, Stand, Steps, VO2 &amp; SpO2.
        </div>

        {/* Option 1: Silent Background Webhook (Recommended) */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
              1 · Silent Auto-Sync (Recommended)
            </span>
            {lastDeliveryAt && (
              <span className="text-[10px] font-mono text-zinc-400">
                Last run:{' '}
                {new Date(lastDeliveryAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          {!cloudEmail ? (
            <div className="space-y-2">
              <p className="text-xs text-zinc-300 leading-relaxed">
                Sign in with your PG27 email &amp; password once to get your private Shortcut URL and
                key.
              </p>
              <button
                type="button"
                onClick={() => openSheet({ type: 'settings' })}
                className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Sign In with PG27 Account →
              </button>
            </div>
          ) : loadingInfo ? (
            <div className="text-xs text-zinc-400 py-2">Checking your Shortcut key...</div>
          ) : !webhookKey ? (
            <div className="space-y-2">
              <p className="text-xs text-zinc-300 leading-relaxed">
                Tap below once to generate your private iPhone Shortcut key (no Safari popup needed
                when it runs).
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleSetupWebhook}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {busy ? 'Turning on...' : 'Turn On Auto Watch Sync'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Copyable URL & Key rows */}
              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-zinc-500">URL (already has apikey)</div>
                    <div className="text-[10px] font-mono text-sky-300 truncate">{webhookUrl}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(webhookUrl, 'Webhook URL copied')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-zinc-500">k (Your Private Key)</div>
                    <div className="text-[11px] font-mono text-emerald-300 truncate">{webhookKey}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(webhookKey, 'Private key copied')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckInbox}
                  className="flex-1 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  Check for Watch Data
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRotateWebhook}
                  title="Generate a new private key"
                  className="px-3 py-2 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-300 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  New Key
                </button>
              </div>

              {/* Zero-code Apple Shortcuts recipe */}
              <details className="rounded-xl bg-[#111114] border border-[#222228] p-3" open>
                <summary className="text-xs font-semibold text-white cursor-pointer">
                  Build the iPhone Shortcut (5 mins, once)
                </summary>
                <ol className="text-[11px] text-zinc-300 space-y-1.5 list-decimal list-inside mt-2.5 leading-relaxed">
                  <li>
                    Open Apple <strong>Shortcuts</strong> → tap <strong>+</strong> → add{' '}
                    <strong>Find Health Samples</strong> for today (repeat for <em>Steps</em>,{' '}
                    <em>Active Energy</em>, <em>Apple Exercise Time</em>, <em>Resting Heart Rate</em>,{' '}
                    <em>HRV</em>) or whichever Watch stats you want.
                  </li>
                  <li>
                    Add action <strong>Get Contents of URL</strong> → paste the{' '}
                    <strong>URL</strong> above (no Headers needed!).
                  </li>
                  <li>
                    Tap the arrow inside that action → Method: <strong>POST</strong> → Request Body:{' '}
                    <strong>JSON</strong>.
                  </li>
                  <li>
                    Add 2 fields inside Request Body:
                    <div className="mt-1 ml-3 p-2 rounded-lg bg-[#09090b] border border-[#222228] font-mono text-[10px] space-y-1">
                      <div>
                        1) Key <span className="text-emerald-300">k</span> (Text) = paste your{' '}
                        <strong>k</strong> key above
                      </div>
                      <div>
                        2) Key <span className="text-sky-300">payload</span> (Dictionary) = add
                        keys <span className="text-zinc-100">steps</span>,{' '}
                        <span className="text-zinc-100">move</span>,{' '}
                        <span className="text-zinc-100">exercise</span>,{' '}
                        <span className="text-zinc-100">stand</span>,{' '}
                        <span className="text-zinc-100">sleep</span>,{' '}
                        <span className="text-zinc-100">rhr</span>,{' '}
                        <span className="text-zinc-100">hrv</span>,{' '}
                        <span className="text-zinc-100">spo2</span>
                      </div>
                    </div>
                  </li>
                  <li>
                    Tap <strong>Play</strong> once (add <strong>Show Result</strong> to confirm it
                    says <code className="text-emerald-300">"ok"</code>).
                  </li>
                  <li>
                    Go to <strong>Automation</strong> tab → <strong>+</strong> →{' '}
                    <strong>Time of Day</strong> (e.g. 9:00 AM &amp; 10:30 PM) →{' '}
                    <strong>Run Immediately</strong> → pick this Shortcut.
                  </li>
                </ol>
              </details>
            </div>
          )}
        </div>

        {/* Option 2: Zero-Account Safari URL Link */}
        <details className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228]">
          <summary className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            Option 2 · Safari Link Shortcut (No Sign-In Needed)
          </summary>
          <div className="space-y-2.5 pt-2.5">
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Have Shortcuts open this link in Safari with your Watch numbers filled in:
            </p>
            <div className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] text-[10px] font-mono text-sky-300 break-all">
              {shortcutUrlTemplate}
            </div>
            <button
              type="button"
              onClick={() => copyText(shortcutUrlTemplate, 'Shortcut URL template copied')}
              className="w-full py-2 rounded-xl bg-[#18181d] hover:bg-zinc-800 border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Safari Link Template
            </button>
          </div>
        </details>

        {/* Manual Paste JSON / CSV / Health Auto Export */}
        <details className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228]">
          <summary className="text-xs font-semibold text-zinc-200 cursor-pointer">
            Paste JSON / CSV / Health Auto Export
          </summary>
          <div className="space-y-2 pt-2.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => copyText(jsonSchemaPreview, 'JSON schema template copied')}
                className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy JSON Example
              </button>
            </div>
            <textarea
              rows={3}
              placeholder="Paste Watch JSON, Health Auto Export payload, or CSV here..."
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={() => {
                const parsed = parseHealthPayload(paste, 'Shortcut / Paste');
                if (!parsed) {
                  pushToast('No recognized health fields found', 'danger');
                  return;
                }
                saveWatchMetrics(
                  parsed.date,
                  { ...parsed.updates, source: parsed.sourceLabel },
                  `Synced ${parsed.count} Watch metrics`
                );
                setPaste('');
                closeSheet();
              }}
              className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Parse &amp; Save Health Data
            </button>
          </div>
        </details>
      </div>
    </BottomSheet>
  );
}
