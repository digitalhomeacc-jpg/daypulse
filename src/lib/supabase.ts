import {
  SUPABASE_AUTH_KEY,
  SUPABASE_CFG_KEY,
  SUPABASE_HEALTH_AT_KEY,
  SUPABASE_LAST_EMAIL_KEY,
} from '../data/constants';
import type {
  DayPulsePersistedState,
  SupabaseAccount,
  SupabaseConfig,
  WatchMetrics,
} from '../types';
import { parseHealthPayload } from './healthImport';
import { parsePg27StateObject, type Pg27DayEntry } from './pg27Bridge';

// Same publishable Supabase project as neetpg-2027 (safe to ship; RLS isolates each user's row).
const DEFAULT_SUPABASE_URL = 'https://fudagzfmlmnajbjxhxni.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable__xFfVdvWbrb8oGRQxMVpWw_tIOx4gBZ';

const ENV_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+(rest|auth)\/v1\/?$/, '').replace(/\/$/, '');
const ENV_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export function getSupabaseConfig(): SupabaseConfig {
  if (ENV_URL && ENV_KEY) {
    return { url: ENV_URL, anonKey: ENV_KEY };
  }
  try {
    const raw = localStorage.getItem(SUPABASE_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      const customUrl = String(parsed.url || '').trim().replace(/\/+(rest|auth)\/v1\/?$/, '').replace(/\/$/, '');
      const customKey = String(parsed.anonKey || '').trim();
      if (customUrl && customKey) {
        return { url: customUrl, anonKey: customKey };
      }
    }
  } catch {
    // ignore
  }
  return { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_ANON_KEY };
}

export function isEnvConfigured(): boolean {
  return Boolean(ENV_URL && ENV_KEY);
}

export function isUsingBuiltInServer(): boolean {
  const c = getSupabaseConfig();
  return c.url === DEFAULT_SUPABASE_URL;
}

export function isSupabaseConfigured(): boolean {
  const c = getSupabaseConfig();
  return Boolean(c.url && c.anonKey);
}

export function getHealthWebhookUrl(): string {
  const { url, anonKey } = getSupabaseConfig();
  return `${url}/rest/v1/rpc/daypulse_health_push?apikey=${encodeURIComponent(anonKey)}`;
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  const clean: SupabaseConfig = {
    url: cfg.url.trim().replace(/\/+(rest|auth)\/v1\/?$/, '').replace(/\/$/, ''),
    anonKey: cfg.anonKey.trim(),
  };
  localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(clean));
}

export function clearSupabaseConfig(): void {
  localStorage.removeItem(SUPABASE_CFG_KEY);
}

let cachedAuth: SupabaseAccount | null = null;
try {
  const raw = localStorage.getItem(SUPABASE_AUTH_KEY);
  if (raw) cachedAuth = JSON.parse(raw) as SupabaseAccount;
} catch {
  cachedAuth = null;
}

function saveAuth(acc: SupabaseAccount | null): void {
  cachedAuth = acc;
  try {
    if (acc) localStorage.setItem(SUPABASE_AUTH_KEY, JSON.stringify(acc));
    else localStorage.removeItem(SUPABASE_AUTH_KEY);
  } catch {
    // ignore
  }
}

export function getSupabaseAccount(): { uid: string; email: string } | null {
  return cachedAuth ? { uid: cachedAuth.uid, email: cachedAuth.email } : null;
}

async function sbFetch<T = unknown>(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) throw new Error('Supabase URL and Anon Key are not configured.');

  const res = await fetch(`${url}${path}`, {
    method: opts.method || 'GET',
    headers: {
      apikey: anonKey,
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok || (text && data === null)) {
    const errObj = (data && typeof data === 'object' ? data : {}) as Record<string, string>;
    const msg =
      errObj.msg ||
      errObj.error_description ||
      errObj.message ||
      errObj.error ||
      `HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.ok ? 0 : res.status;
    throw err;
  }
  return data as T;
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email: string };
}

function storeSession(d: AuthResponse): void {
  if (!d.access_token || !d.refresh_token || !d.user) return;
  try {
    localStorage.setItem(SUPABASE_LAST_EMAIL_KEY, d.user.email);
  } catch {
    // ignore
  }
  saveAuth({
    token: d.access_token,
    refresh: d.refresh_token,
    exp: Date.now() + ((d.expires_in || 3600) - 60) * 1000,
    uid: d.user.id,
    email: d.user.email,
  });
}

let refreshingPromise: Promise<void> | null = null;

async function ensureToken(): Promise<{ token: string; uid: string }> {
  if (!cachedAuth) throw new Error('Not signed in');
  if (Date.now() < cachedAuth.exp) {
    return { token: cachedAuth.token, uid: cachedAuth.uid };
  }
  if (!refreshingPromise) {
    const usedRefresh = cachedAuth.refresh;
    refreshingPromise = (async () => {
      try {
        const res = await sbFetch<AuthResponse>('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: { refresh_token: usedRefresh },
        });
        storeSession(res);
      } catch (err) {
        const status = (err as { status?: number }).status || 0;
        if (cachedAuth && cachedAuth.refresh === usedRefresh && status >= 400 && status < 500 && status !== 408 && status !== 429) {
          try {
            localStorage.setItem(SUPABASE_LAST_EMAIL_KEY, cachedAuth.email);
          } catch {
            // ignore
          }
          saveAuth(null);
          throw new Error('Session expired — please sign in again.');
        }
        throw err;
      } finally {
        refreshingPromise = null;
      }
    })();
  }
  await refreshingPromise;
  if (!cachedAuth) throw new Error('Session expired — please sign in again.');
  return { token: cachedAuth.token, uid: cachedAuth.uid };
}

export async function signInSupabase(email: string, password: string): Promise<void> {
  const res = await sbFetch<AuthResponse>('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  });
  storeSession(res);
}

export async function signUpSupabase(email: string, password: string): Promise<'ok' | 'confirm'> {
  const res = await sbFetch<AuthResponse>('/auth/v1/signup', {
    method: 'POST',
    body: { email, password },
  });
  if (!res.access_token) return 'confirm';
  storeSession(res);
  return 'ok';
}

export function signOutSupabase(): void {
  saveAuth(null);
}

/**
 * Reads only the user's email from same-origin PG27 storage or DayPulse's own last email.
 * Never reads or reuses pg27.auth's refresh/access tokens (refresh tokens are single-use).
 */
export function getDetectedPg27Email(): { email: string; source: 'pg27' | 'daypulse' | null } {
  try {
    const pgAuthRaw = localStorage.getItem('pg27.auth');
    if (pgAuthRaw) {
      const parsed = JSON.parse(pgAuthRaw) as { email?: unknown };
      if (typeof parsed?.email === 'string' && parsed.email.trim()) {
        return { email: parsed.email.trim(), source: 'pg27' };
      }
    }
    const pgLast = localStorage.getItem('pg27.lastEmail');
    if (pgLast && pgLast.trim()) {
      return { email: pgLast.trim(), source: 'pg27' };
    }
    const dpLast = localStorage.getItem(SUPABASE_LAST_EMAIL_KEY);
    if (dpLast && dpLast.trim()) {
      return { email: dpLast.trim(), source: 'daypulse' };
    }
  } catch {
    // ignore storage/parse failures
  }
  return { email: '', source: null };
}

export function friendlyAuthError(message: string): string {
  const m = String(message || '').trim();
  if (/invalid login credentials/i.test(m)) {
    return 'Wrong email or password. Double-check the email you use in PG27, or tap "Forgot password?" below.';
  }
  if (/already registered|already exists/i.test(m)) {
    return 'This email already has an account. Tap Sign In instead (or Forgot password?).';
  }
  if (/email not confirmed/i.test(m)) {
    return 'Email not confirmed yet — open the confirmation link in your inbox, then sign in.';
  }
  if (/password should be at least|weak password/i.test(m)) {
    return 'Password must be at least 6 characters.';
  }
  if (/rate limit|too many/i.test(m)) {
    return 'Too many attempts — wait a minute and try again.';
  }
  if (/failed to fetch|network/i.test(m)) {
    return 'No internet connection. Check your network and try again.';
  }
  return m || 'Sign-in failed';
}

export async function resetPasswordSupabase(email: string): Promise<void> {
  let path = '/auth/v1/recover';
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    const redirectTo = window.location.origin + window.location.pathname;
    path += `?redirect_to=${encodeURIComponent(redirectTo)}`;
  }
  await sbFetch(path, {
    method: 'POST',
    body: { email },
  });
}

export async function updatePasswordSupabase(newPassword: string): Promise<void> {
  const { token } = await ensureToken();
  await sbFetch('/auth/v1/user', {
    method: 'PUT',
    token,
    body: { password: newPassword },
  });
}

export async function consumeSupabaseAuthHash(): Promise<{ email: string; type: string } | null> {
  try {
    if (typeof window === 'undefined' || !window.location.hash) return null;
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash.includes('access_token=')) return null;
    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (!accessToken || !refreshToken) return null;

    const user = await sbFetch<{ id: string; email: string }>('/auth/v1/user', {
      token: accessToken,
    });
    if (!user?.id || !user?.email) return null;

    storeSession({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: Number(params.get('expires_in')) || 3600,
      user,
    });

    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // ignore
    }

    return {
      email: user.email,
      type: params.get('type') || 'magiclink',
    };
  } catch {
    return null;
  }
}

/**
 * Strips Stealth/private notes and PIN code from cloud payload unless explicitly opted in.
 */
export function sanitizeStateForCloud(state: DayPulsePersistedState): DayPulsePersistedState {
  const copy = JSON.parse(JSON.stringify(state)) as DayPulsePersistedState;
  copy.pinCode = '1234';
  copy.isDemoMode = false;
  if (!state.syncPrivateNotes) {
    const privateIds = new Set(copy.categories.filter((c) => c.isPrivate).map((c) => c.id));
    copy.logs = copy.logs.map((l) => (privateIds.has(l.categoryId) ? { ...l, note: '' } : l));
    for (const c of Object.values(copy.dailyCheckins)) {
      if (c) c.note = '';
    }
    for (const d of Object.values(copy.debriefsByDate)) {
      if (d) d.lesson = '';
    }
    copy.history = (copy.history || []).map((entry) => {
      const masked = { ...entry };
      if (masked.isPrivate && masked.stealthTitle) {
        masked.title = masked.stealthTitle;
      }
      if (masked.isPrivate || (masked.privateFields && masked.privateFields.length > 0)) {
        delete masked.revertData;
        masked.hasRevert = false;
      }
      if (masked.privateFields?.length) {
        if (masked.before) {
          masked.before = { ...masked.before };
          for (const pf of masked.privateFields) {
            if (masked.before[pf]) masked.before[pf] = null;
          }
        }
        if (masked.after) {
          masked.after = { ...masked.after };
          for (const pf of masked.privateFields) {
            if (masked.after[pf]) masked.after[pf] = null;
          }
        }
      }
      return masked;
    });
  }
  return copy;
}

export async function pushDayPulseToSupabase(state: DayPulsePersistedState): Promise<string> {
  const { token, uid } = await ensureToken();
  const nowIso = new Date().toISOString();
  const clean = sanitizeStateForCloud({ ...state, updatedAt: Date.now() });

  const existing = await sbFetch<Array<{ user_id: string }>>(
    `/rest/v1/daypulse_state?user_id=eq.${uid}&select=user_id`,
    { token }
  );

  if (!existing || existing.length === 0) {
    await sbFetch('/rest/v1/daypulse_state', {
      method: 'POST',
      token,
      headers: { Prefer: 'return=minimal' },
      body: { user_id: uid, data: clean, updated_at: nowIso },
    });
  } else {
    await sbFetch(`/rest/v1/daypulse_state?user_id=eq.${uid}`, {
      method: 'PATCH',
      token,
      headers: { Prefer: 'return=minimal' },
      body: { data: clean, updated_at: nowIso },
    });
  }
  return nowIso;
}

export async function pullDayPulseFromSupabase(): Promise<{
  data: Partial<DayPulsePersistedState>;
  updatedAt: string;
} | null> {
  const { token, uid } = await ensureToken();
  const rows = await sbFetch<Array<{ data: Partial<DayPulsePersistedState>; updated_at: string }>>(
    `/rest/v1/daypulse_state?user_id=eq.${uid}&select=data,updated_at`,
    { token }
  );
  const row = rows?.[0];
  if (!row || !row.data) return null;
  return { data: row.data, updatedAt: row.updated_at };
}

export async function pullPg27FromSupabase(): Promise<{
  rows: Pg27DayEntry[];
  updatedAt: string | null;
}> {
  const { token, uid } = await ensureToken();
  const rows = await sbFetch<Array<{ data: unknown; updated_at: string }>>(
    `/rest/v1/pg27_state?user_id=eq.${uid}&select=data,updated_at`,
    { token }
  );
  const row = rows?.[0];
  if (!row?.data) return { rows: [], updatedAt: null };
  return { rows: parsePg27StateObject(row.data), updatedAt: row.updated_at };
}

function makeWebhookKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function getOrSetupHealthWebhookKey(): Promise<string> {
  const { token, uid } = await ensureToken();
  const rows = await sbFetch<Array<{ key: string }>>(
    `/rest/v1/daypulse_health?user_id=eq.${uid}&select=key`,
    { token }
  );
  if (rows?.[0]?.key) return rows[0].key;
  const key = makeWebhookKey();
  await sbFetch('/rest/v1/daypulse_health', {
    method: 'POST',
    token,
    headers: { Prefer: 'return=minimal' },
    body: { user_id: uid, key },
  });
  return key;
}

export async function rotateHealthWebhookKey(): Promise<string> {
  const { token, uid } = await ensureToken();
  const key = makeWebhookKey();
  await sbFetch(`/rest/v1/daypulse_health?user_id=eq.${uid}`, {
    method: 'PATCH',
    token,
    headers: { Prefer: 'return=minimal' },
    body: { key },
  });
  return key;
}

export async function fetchHealthWebhookInfo(): Promise<{
  key: string | null;
  updatedAt: string | null;
}> {
  const { token, uid } = await ensureToken();
  const rows = await sbFetch<Array<{ key: string; data: unknown; updated_at: string }>>(
    `/rest/v1/daypulse_health?user_id=eq.${uid}&select=key,data,updated_at`,
    { token }
  );
  const row = rows?.[0];
  if (!row) return { key: null, updatedAt: null };
  return { key: row.key || null, updatedAt: row.data ? row.updated_at : null };
}

export async function pullHealthWebhookInbox(opts?: { force?: boolean }): Promise<{
  key: string | null;
  date: string;
  updates: Partial<WatchMetrics>;
  updatedAt: string;
  isNew: boolean;
} | null> {
  const { token, uid } = await ensureToken();
  const rows = await sbFetch<Array<{ key: string; data: unknown; updated_at: string }>>(
    `/rest/v1/daypulse_health?user_id=eq.${uid}&select=key,data,updated_at`,
    { token }
  );
  const row = rows?.[0];
  if (!row || !row.data) return null;
  const seen = localStorage.getItem(SUPABASE_HEALTH_AT_KEY);
  const isNew = seen !== row.updated_at;
  if (!isNew && !opts?.force) return null;

  const parsed = parseHealthPayload(JSON.stringify(row.data), 'iPhone Shortcut Webhook');
  if (!parsed) return null;
  localStorage.setItem(SUPABASE_HEALTH_AT_KEY, row.updated_at);
  return {
    key: row.key,
    date: parsed.date,
    updates: parsed.updates,
    updatedAt: row.updated_at,
    isNew,
  };
}
