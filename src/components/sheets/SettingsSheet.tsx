import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { runFullCloudSyncNow } from '../../hooks/useCloudAutoSync';
import { catDisplayName } from '../../lib/analytics';
import { exportMomentsCSV, exportStateJSON } from '../../lib/export';
import {
  clearSupabaseConfig,
  friendlyAuthError,
  getDetectedPg27Email,
  getSupabaseConfig,
  isEnvConfigured,
  isUsingBuiltInServer,
  pullDayPulseFromSupabase,
  pushDayPulseToSupabase,
  resetPasswordSupabase,
  saveSupabaseConfig,
  signInSupabase,
  signOutSupabase,
  signUpSupabase,
  updatePasswordSupabase,
} from '../../lib/supabase';
import { extractPersistedSlice, useDayPulseStore } from '../../store/useDayPulseStore';
import type { CategoryGroup, DayPulsePersistedState } from '../../types';
import { BottomSheet } from '../ui/BottomSheet';

export function SettingsSheet() {
  const state = useDayPulseStore();
  const open = state.sheet.type === 'settings';

  const [pinInput, setPinInput] = useState(state.pinCode);
  const [sbUrl, setSbUrl] = useState(() => getSupabaseConfig().url);
  const [sbKey, setSbKey] = useState(() => getSupabaseConfig().anonKey);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [detectedSource, setDetectedSource] = useState<'pg27' | 'daypulse' | null>(null);
  const [authError, setAuthError] = useState('');
  const [authNote, setAuthNote] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);

  const [showChangePw, setShowChangePw] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [newPassword2, setNewPassword2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatStealth, setNewCatStealth] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<CategoryGroup>('productive');
  const [newCatColor, setNewCatColor] = useState('#14b8a6');

  const envLocked = isEnvConfigured();
  const builtInServer = isUsingBuiltInServer();

  useEffect(() => {
    if (!open) return;
    const detected = getDetectedPg27Email();
    if (!email && detected.email) {
      setEmail(detected.email);
      setDetectedSource(detected.source);
    }
    if (state.sheet.type === 'settings' && state.sheet.recovery) {
      setShowChangePw(true);
      setAuthError('');
      setAuthNote(
        'Recovery link verified! Choose a new password below — it works for both DayPulse and PG27.'
      );
    }
  }, [open, state.sheet]);

  const handleSaveSbConfig = () => {
    saveSupabaseConfig({ url: sbUrl, anonKey: sbKey });
    state.pushToast('Custom server saved locally', 'success');
  };

  const handleAuth = async (mode: 'signin' | 'signup') => {
    const cleanEmail = email.trim();
    setAuthError('');
    setAuthNote('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Enter your PG27 email address first.';
      setAuthError(msg);
      state.pushToast(msg, 'warn');
      return;
    }
    if (password.length < 6) {
      const msg = 'Password must be at least 6 characters.';
      setAuthError(msg);
      state.pushToast(msg, 'warn');
      return;
    }

    setSyncBusy(true);
    try {
      if (mode === 'signin') {
        await signInSupabase(cleanEmail, password);
        state.setCloudEmail(cleanEmail);
        setPassword('');
        const report = await runFullCloudSyncNow({ interactive: true });
        const summary = report ? `Connected! ${report.message}` : 'Signed in & synced!';
        setAuthNote(summary);
        state.pushToast(
          report ? report.message : 'Signed in! Syncing PG27 & Watch data...',
          report && !report.ok ? 'warn' : 'success'
        );
      } else {
        const res = await signUpSupabase(cleanEmail, password);
        setPassword('');
        if (res === 'confirm') {
          const msg = `Account created for ${cleanEmail}! Check your inbox (and spam) for the confirmation link, then sign in here.`;
          setAuthNote(msg);
          state.pushToast('Check your email to confirm account', 'success');
        } else {
          state.setCloudEmail(cleanEmail);
          const report = await runFullCloudSyncNow({ interactive: true });
          const summary = report
            ? `Account created! ${report.message}`
            : 'Account created & signed in';
          setAuthNote(summary);
          state.pushToast('Account created & signed in', 'success');
        }
      }
    } catch (err) {
      const friendly = friendlyAuthError(err instanceof Error ? err.message : 'Sign-in failed');
      setAuthError(friendly);
      state.pushToast(friendly, 'danger');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    setAuthError('');
    setAuthNote('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Enter your PG27 email above first, then tap Forgot password.';
      setAuthError(msg);
      state.pushToast(msg, 'warn');
      return;
    }
    setSyncBusy(true);
    try {
      await resetPasswordSupabase(cleanEmail);
      const msg = `If an account exists for ${cleanEmail}, a password reset link is on its way. Check inbox/spam — resetting updates both PG27 and DayPulse.`;
      setAuthNote(msg);
      state.pushToast('Password reset email sent', 'success');
    } catch (err) {
      const friendly = friendlyAuthError(
        err instanceof Error ? err.message : 'Could not send reset link'
      );
      setAuthError(friendly);
      state.pushToast(friendly, 'danger');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNote('');
    if (newPassword.length < 6) {
      const msg = 'New password must be at least 6 characters.';
      setAuthError(msg);
      state.pushToast(msg, 'warn');
      return;
    }
    if (newPassword !== newPassword2) {
      const msg = "The two passwords don't match.";
      setAuthError(msg);
      state.pushToast(msg, 'warn');
      return;
    }
    setPwBusy(true);
    try {
      await updatePasswordSupabase(newPassword);
      setNewPassword('');
      setNewPassword2('');
      setShowChangePw(false);
      const msg = 'Password updated! Use it for both DayPulse and PG27.';
      setAuthNote(msg);
      state.pushToast('Password updated', 'success');
    } catch (err) {
      const friendly = friendlyAuthError(
        err instanceof Error ? err.message : 'Could not update password'
      );
      setAuthError(friendly);
      state.pushToast(friendly, 'danger');
    } finally {
      setPwBusy(false);
    }
  };

  const handleSyncEverything = async () => {
    setAuthError('');
    setAuthNote('');
    setSyncBusy(true);
    try {
      const report = await runFullCloudSyncNow({ interactive: true });
      if (report) {
        if (report.ok || report.pg27Total > 0 || report.watchSynced) {
          setAuthNote(report.message);
        } else {
          setAuthError(report.message);
        }
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPush = async () => {
    setAuthError('');
    setAuthNote('');
    setSyncBusy(true);
    try {
      const iso = await pushDayPulseToSupabase(extractPersistedSlice(state));
      state.setLastCloudSyncAt(iso);
      setAuthNote('DayPulse cloud backup updated.');
      state.pushToast('DayPulse pushed to cloud', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Push failed';
      setAuthError(msg);
      state.pushToast(msg, 'danger');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPull = async () => {
    setAuthError('');
    setAuthNote('');
    setSyncBusy(true);
    try {
      const res = await pullDayPulseFromSupabase();
      if (!res) {
        setAuthNote('No DayPulse cloud backup found yet.');
        state.pushToast('No DayPulse cloud backup found yet', 'info');
      } else {
        state.mergeCloudState(res.data, res.updatedAt);
        setAuthNote('Pulled latest DayPulse cloud backup.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pull failed';
      setAuthError(msg);
      state.pushToast(msg, 'danger');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as DayPulsePersistedState;
        if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.logs)) {
          state.pushToast('Invalid backup JSON', 'danger');
          return;
        }
        state.importBackupState(parsed);
      } catch {
        state.pushToast('Could not parse JSON file', 'danger');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <BottomSheet
      open={open}
      onClose={state.closeSheet}
      title="Settings, Sync & Vault"
      subtitle="Privacy controls, PG27 cloud sync, goals, categories & backups."
    >
      <div className="space-y-4">
        {/* Stealth PIN Lock */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              Stealth PIN Lock
            </span>
            <button
              type="button"
              onClick={() => state.setPinLock(!state.pinEnabled, pinInput)}
              className={`px-3 py-1 rounded-xl text-[11px] font-semibold cursor-pointer ${
                state.pinEnabled
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-[#18181d] text-zinc-300 border border-[#222228]'
              }`}
            >
              {state.pinEnabled ? 'PIN Active' : 'Enable PIN'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="4-digit PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="flex-1 px-3 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!/^\d{4}$/.test(pinInput)) {
                  state.pushToast('Enter a 4-digit numeric PIN', 'warn');
                  return;
                }
                state.setPinLock(true, pinInput);
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Save PIN
            </button>
          </div>
        </section>

        {/* Cloud & PG27 Sync */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              Cloud &amp; PG27 Sync
            </span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-lg border flex items-center gap-1 ${
                state.cloudEmail
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                  : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              {state.cloudEmail ? 'Signed In' : builtInServer ? 'PG27 Server Ready' : 'Custom Server'}
            </span>
          </div>

          {state.cloudEmail ? (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-emerald-300 truncate flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span className="truncate">{state.cloudEmail}</span>
                  </div>
                  {state.lastCloudSyncAt && (
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                      Synced{' '}
                      {new Date(state.lastCloudSyncAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-emerald-200/80">
                  ● Connected · {Object.keys(state.pgSyncByDate).length} PG27 day
                  {Object.keys(state.pgSyncByDate).length === 1 ? '' : 's'} synced
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-[11px] text-rose-200 leading-snug"
                >
                  {authError}
                </div>
              )}
              {!authError && authNote && (
                <div
                  role="status"
                  className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-[11px] text-emerald-200 leading-snug"
                >
                  {authNote}
                </div>
              )}

              <button
                type="button"
                disabled={syncBusy}
                onClick={handleSyncEverything}
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                {syncBusy ? 'Syncing...' : 'Sync Everything Now (PG27 + Watch + Cloud)'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleCloudPush}
                  className="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Push Backup
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleCloudPull}
                  className="py-2 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-sky-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  Pull Backup
                </button>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.syncPrivateNotes}
                  onChange={(e) => state.updateSettings({ syncPrivateNotes: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Opt in to sync Stealth / private notes to cloud</span>
              </label>

              {showChangePw ? (
                <form
                  onSubmit={handleUpdatePassword}
                  className="p-2.5 rounded-xl bg-[#111114] border border-[#222228] space-y-2"
                >
                  <div className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                    Set New Password (DayPulse &amp; PG27)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="New password (6+ chars)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Confirm password"
                      value={newPassword2}
                      onChange={(e) => setNewPassword2(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={pwBusy}
                      className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {pwBusy ? 'Saving...' : 'Save New Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChangePw(false);
                        setNewPassword('');
                        setNewPassword2('');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    signOutSupabase();
                    state.setCloudEmail(null);
                    setAuthError('');
                    setAuthNote('');
                    setShowChangePw(false);
                    state.pushToast('Signed out', 'info');
                  }}
                  className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
                >
                  Sign out
                </button>
                {!showChangePw && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePw(true);
                      setAuthError('');
                    }}
                    className="text-[11px] text-sky-400 hover:text-sky-300 underline flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    Change Password
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAuth('signin');
              }}
              className="space-y-2"
            >
              <p className="text-[11px] text-zinc-400 leading-snug">
                Sign in with the same email &amp; password you use in PG27 to sync Duty, Study, Sleep, and Apple Watch automatically.
              </p>

              {detectedSource === 'pg27' && email && (
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/12 border border-sky-500/30 text-[10px] font-mono text-sky-300">
                  Detected from PG27 on this browser
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="PG27 Email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (detectedSource) setDetectedSource(null);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
                />
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pr-16 px-2.5 py-2 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg text-[10px] font-semibold text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-[11px] text-rose-200 leading-snug"
                >
                  {authError}
                </div>
              )}
              {!authError && authNote && (
                <div
                  role="status"
                  className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-[11px] text-emerald-200 leading-snug"
                >
                  {authNote}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={syncBusy}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {syncBusy ? 'Signing in...' : 'Sign In & Sync'}
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void handleAuth('signup')}
                  className="px-3 py-2.5 rounded-xl bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 cursor-pointer disabled:opacity-60"
                >
                  Create Account
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void handleForgotPassword()}
                  className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer disabled:opacity-60"
                >
                  Forgot password?
                </button>
              </div>
              <p className="text-[10px] text-zinc-500 leading-snug">
                Forgot which email you used? Open PG27 → Settings to see your signed-in email.
              </p>
            </form>
          )}

          {!envLocked && (
            <details className="pt-1">
              <summary className="text-[10px] font-mono text-zinc-500 cursor-pointer hover:text-zinc-300">
                Advanced: Custom Supabase server (pre-connected to PG27 by default)
              </summary>
              <div className="space-y-1.5 pt-2">
                <input
                  type="url"
                  placeholder="Supabase Project URL"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Supabase Anon Key"
                    value={sbKey}
                    onChange={(e) => setSbKey(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveSbConfig}
                    className="px-3 py-1.5 rounded-xl bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                {!builtInServer && (
                  <button
                    type="button"
                    onClick={() => {
                      clearSupabaseConfig();
                      const def = getSupabaseConfig();
                      setSbUrl(def.url);
                      setSbKey(def.anonKey);
                      state.pushToast('Reset to PG27 server', 'info');
                    }}
                    className="text-[10px] text-sky-400 underline cursor-pointer"
                  >
                    Reset to PG27 default server
                  </button>
                )}
              </div>
            </details>
          )}
        </section>

        {/* Daily Goals */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="text-xs font-bold text-white">Daily Goals &amp; Economics</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Protein (g)</span>
              <input
                type="number"
                value={state.proteinGoal}
                onChange={(e) => state.updateSettings({ proteinGoal: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Calories (kcal)</span>
              <input
                type="number"
                value={state.calorieGoal}
                onChange={(e) => state.updateSettings({ calorieGoal: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Move Goal</span>
              <input
                type="number"
                value={state.moveGoal}
                onChange={(e) => state.updateSettings({ moveGoal: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Unit Cost (₹)</span>
              <input
                type="number"
                value={state.unitCostInr}
                onChange={(e) => state.updateSettings({ unitCostInr: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Target kg</span>
              <input
                type="number"
                step="0.5"
                placeholder="72"
                value={state.targetWeightKg}
                onChange={(e) => state.updateSettings({ targetWeightKg: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs font-mono text-white"
              />
            </label>
          </div>
        </section>

        {/* Categories */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="text-xs font-bold text-white">Categories &amp; Daily Caps</div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {state.categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#111114] border border-[#222228]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-xs text-zinc-200 truncate">
                    {catDisplayName(cat, state.stealthMode)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {cat.group === 'reduce' && (
                    <input
                      type="number"
                      min="0"
                      value={cat.dailyCap ?? 0}
                      aria-label={`Cap for ${cat.stealthName}`}
                      onChange={(e) =>
                        state.updateCategory(cat.id, { dailyCap: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-12 px-1.5 py-1 rounded-lg bg-[#09090b] border border-[#222228] text-xs font-mono text-white text-center"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => state.toggleCategoryPrivate(cat.id)}
                    title="Toggle privacy mask"
                    className={`p-1.5 rounded-lg border text-[10px] cursor-pointer ${
                      cat.isPrivate
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-[#09090b] border-[#222228] text-zinc-500'
                    }`}
                  >
                    <Shield className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCatName.trim()) return;
              state.addCategory({
                name: newCatName,
                stealthName: newCatStealth,
                group: newCatGroup,
                color: newCatColor,
              });
              setNewCatName('');
              setNewCatStealth('');
            }}
            className="grid grid-cols-2 gap-1.5 pt-1"
          >
            <input
              type="text"
              placeholder="New category name"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
            />
            <input
              type="text"
              placeholder="Stealth label"
              value={newCatStealth}
              onChange={(e) => setNewCatStealth(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
            />
            <select
              value={newCatGroup}
              onChange={(e) => setNewCatGroup(e.target.value as CategoryGroup)}
              className="px-2.5 py-1.5 rounded-xl bg-[#111114] border border-[#222228] text-[16px] sm:text-xs text-white"
            >
              <option value="productive">Productive</option>
              <option value="social">Social</option>
              <option value="essential">Essential</option>
              <option value="reduce">Watchlist / Reduce</option>
            </select>
            <div className="flex gap-1.5">
              <input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                aria-label="Category color"
                className="w-10 h-8 rounded-lg bg-[#111114] border border-[#222228] cursor-pointer"
              />
              <button
                type="submit"
                className="flex-1 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>
        </section>

        {/* Change History & Undo */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-sky-400" />
              Change History ({state.history.length})
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {state.undoStack[0]
                ? `Last: ${state.undoStack[0].label}`
                : 'Before & after audit log of every change'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {state.undoStack.length > 0 && (
              <button
                type="button"
                onClick={() => state.undoLast()}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => state.openSheet({ type: 'history' })}
              className="px-3 py-1.5 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Open
            </button>
          </div>
        </section>

        {/* Data & Danger Zone */}
        <section className="p-3.5 rounded-2xl bg-[#09090b] border border-[#222228] space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                exportMomentsCSV(state);
                state.pushToast('CSV exported', 'success');
              }}
              className="flex-1 py-2 px-3 rounded-xl bg-[#111114] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                exportStateJSON(state);
                state.pushToast('JSON downloaded', 'success');
              }}
              className="flex-1 py-2 px-3 rounded-xl bg-[#111114] border border-[#222228] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <label className="flex-1 py-2 px-3 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Restore
              <input type="file" accept=".json" onChange={handleRestore} className="hidden" />
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (state.isDemoMode) state.clearDemoData();
                else state.loadSampleWeek();
                state.closeSheet();
              }}
              className="flex-1 py-2 rounded-xl bg-[#111114] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              {state.isDemoMode ? 'Clear Demo Data' : 'Load 14d Demo'}
            </button>
            <button
              type="button"
              onClick={() =>
                state.openSheet({
                  type: 'confirm',
                  title: 'Reset All Logged Data?',
                  message:
                    'This clears all moments, meals, watch metrics, PG27 syncs, check-ins, and XP from this browser.',
                  confirmLabel: 'Reset Everything',
                  tone: 'danger',
                  onConfirm: () => state.resetAllData(),
                })
              }
              className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset All
            </button>
          </div>
        </section>
      </div>
    </BottomSheet>
  );
}
