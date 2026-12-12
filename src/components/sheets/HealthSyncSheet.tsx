import { useState } from 'react';
import { CloudDownload, Copy, KeyRound, Smartphone } from 'lucide-react';
import { todayISO } from '../../lib/dates';
import { buildShortcutUrlTemplate, parseHealthPayload } from '../../lib/healthImport';
import {
  getOrSetupHealthWebhookKey,
  getSupabaseAccount,
  getSupabaseConfig,
  pullHealthWebhookInbox,
  rotateHealthWebhookKey,
} from '../../lib/supabase';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function HealthSyncSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const saveWatchMetrics = useDayPulseStore((s) => s.saveWatchMetrics);
  const pushToast = useDayPulseStore((s) => s.pushToast);

  const open = sheet.type === 'health-sync';
  const [paste, setPaste] = useState('');
  const [webhookKey, setWebhookKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const account = getSupabaseAccount();
  const sbCfg = getSupabaseConfig();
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
      pushToast('Shortcut webhook key ready', 'success');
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
      pushToast('Rotated webhook key', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Rotate failed', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckInbox = async () => {
    setBusy(true);
    try {
      const res = await pullHealthWebhookInbox();
      if (!res) {
        pushToast('No new Apple Shortcut webhook payload yet', 'info');
      } else {
        setWebhookKey(res.key);
        saveWatchMetrics(res.date, { ...res.updates, source: 'iPhone Shortcut Webhook' }, 'Synced Watch metrics from Shortcut');
        closeSheet();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Inbox check failed', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Apple Watch & iPhone Shortcut Sync"
      subtitle="Automated iOS Shortcuts bridge + manual XML/JSON/CSV paste."
    >
      <div className="space-y-4">
        {/* Option A: Automated iPhone Shortcut URL Bridge */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-emerald-500/30 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
            <Smartphone className="w-3.5 h-3.5" />
            Option A · Automated iPhone Shortcut (Zero Server Setup)
          </div>
          <ol className="text-xs text-zinc-300 space-y-1 list-decimal list-inside leading-relaxed">
            <li>Open Apple <strong>Shortcuts</strong> → Automation → Time of Day (8:30 AM &amp; 10:30 PM).</li>
            <li>Add <strong>Find Health Samples</strong> for Active Energy, Exercise, Stand, Steps, Sleep, RHR, HRV, VO2, SpO2.</li>
            <li>Build the DayPulse URL below and run <strong>Open URLs</strong>.</li>
          </ol>
          <div className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] text-[10px] font-mono text-sky-300 break-all">
            {shortcutUrlTemplate}
          </div>
          <button
            type="button"
            onClick={() => copyText(shortcutUrlTemplate, 'Shortcut URL template copied')}
            className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Shortcut URL Template
          </button>
        </div>

        {/* Option B: Background Supabase Webhook */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
              Option B · Silent Background Webhook (Supabase)
            </span>
          </div>
          {account && sbCfg.url ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSetupWebhook}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                  {webhookKey ? 'Show Webhook' : 'Get Webhook Key'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckInbox}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  Pull Inbox
                </button>
              </div>
              {webhookKey && (
                <div className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] space-y-1.5 text-[10px] font-mono text-zinc-300">
                  <div className="text-zinc-500">POST {sbCfg.url}/rest/v1/rpc/daypulse_health_push</div>
                  <div className="text-emerald-300 break-all">
                    {`{"k":"${webhookKey}","payload":${jsonSchemaPreview.replace(/\s+/g, '')}}`}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `${sbCfg.url}/rest/v1/rpc/daypulse_health_push`,
                          'Webhook endpoint copied'
                        )
                      }
                      className="text-sky-400 underline cursor-pointer"
                    >
                      Copy URL
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(webhookKey, 'Webhook key copied')}
                      className="text-emerald-400 underline cursor-pointer"
                    >
                      Copy Key
                    </button>
                    <button
                      type="button"
                      onClick={handleRotateWebhook}
                      className="text-amber-400 underline ml-auto cursor-pointer"
                    >
                      Rotate Key
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400">
              Sign in to Supabase in Settings to generate a private background webhook URL (`daypulse_health_push`).
            </p>
          )}
        </div>

        {/* Manual Paste JSON / CSV / Health Auto Export */}
        <div className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              Paste JSON / CSV / Health Auto Export
            </span>
            <button
              type="button"
              onClick={() => copyText(jsonSchemaPreview, 'JSON schema template copied')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy JSON Schema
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
      </div>
    </BottomSheet>
  );
}
