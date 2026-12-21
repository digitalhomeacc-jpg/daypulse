// Cloud: the same Supabase project as PG 2027.
// • daypulse_state  — this app's JSON document (merged across your devices).
// • daypulse_inbox  — events your Back Tap / Action Button / Health Shortcuts dropped in the
//                     background; drained here on open, focus and refresh.
// • pg27_state / pg27_health — READ ONLY: PG27's sleep, duty and study, painted onto the 24h map.
import { S, save, onSave, replaceState, mergeState, addDays, today, screenMins, changeSrc, moment, showName } from './core.js';
import { paint } from './ledger.js';
import { SYNC } from './config.js';
import { applyQuick, applyHealthPayload } from './quick.js';
import { ingestPg27State, ingestPg27Health, pgCache, PGV } from './pg27.js';
import { pgDoneOut, alarmsOutDp, briefOut, applyPgTicks } from './tasks.js';
import { flowOut, pgMovesOut, setDayOut } from './pva.js';
import { dayOut } from './playbooks.js';
setDayOut(dayOut);

const AUTH = 'daypulse.auth', PG_AUTH = 'pg27.auth';
const conf = () => ({ url: SYNC.url.replace(/\/$/, ''), key: SYNC.anonKey });
export const syncConf = conf;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let auth = read(AUTH);
const saveAuth = a => { auth = a; try { a ? localStorage.setItem(AUTH, JSON.stringify(a)) : localStorage.removeItem(AUTH); } catch { /* ignore */ } };
// PG27's sign-in on this same github.io origin (works in Safari; a Home Screen app has its own
// storage). DayPulse only BORROWS its access token while it's valid and never refreshes it:
// refresh codes are single-use, so refreshing here would sign PG27 out.
const borrowed = () => { const a = read(PG_AUTH); return a?.token && a.uid && Date.now() < a.exp ? a : null; };
export const account = () => auth ? { email: auth.email, own: true } : borrowed() ? { email: borrowed().email, own: false } : null;
export const status = { state: 'idle', at: null, error: '', needSql: '', key: null, inboxAt: null, inboxN: 0, pg: { at: null, error: '' } };
const emit = () => document.dispatchEvent(new Event('dp:sync'));

async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const { url, key } = conf();
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  let res;
  try {
    res = await fetch(url + path, { method, signal: ctl.signal, headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  } finally { clearTimeout(t); }
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok || (text && data === null)) {
    const err = new Error(data?.msg || data?.error_description || data?.message || data?.error || `HTTP ${res.status}`);
    err.status = res.ok ? 0 : res.status; throw err;
  }
  return data;
}
const keep = d => saveAuth({ token: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in - 60) * 1000, uid: d.user.id, email: d.user.email });
export async function signIn(email, password) {
  keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
  try { localStorage.setItem('daypulse.lastEmail', email); } catch { /* ignore */ }
  S.sync = { lastPulled: null, dirty: true, was: S.sync?.lastPulled || S.sync?.was || null }; save({ quiet: true }); return syncNow();
}
export const resetPassword = email => call('/auth/v1/recover', { method: 'POST', body: { email } });
export function signOut() { saveAuth(null); S.sync = null; save({ quiet: true }); emit(); }
export const lastEmail = () => { try { return localStorage.getItem('daypulse.lastEmail') || borrowed()?.email || read(PG_AUTH)?.email || ''; } catch { return ''; } };

let refreshing = null;
async function session() {
  if (auth) {
    if (Date.now() < auth.exp) return { tk: auth.token, uid: auth.uid };
    refreshing ||= (async () => {
      const used = auth.refresh;
      try { keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: used } })); }
      catch (e) {
        if (auth && auth.refresh !== used) return;
        if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) { saveAuth(null); throw new Error('Signed out. Please sign in again.'); }
        throw e;
      } finally { refreshing = null; }
    })();
    await refreshing;
    return { tk: auth.token, uid: auth.uid };
  }
  const b = borrowed();
  if (b) return { tk: b.token, uid: b.uid, borrowed: true };
  throw new Error('Not signed in');
}

/* ---------- merge two copies of the DayPulse document ---------- */
const LOCAL = ['ui', 'sync'];
const appUrl = () => location.href.split('#')[0].split('?')[0];
const ROUTE = { reset: 'reset', sos: 'sos', debrief: 'debrief', urge_resisted: 'sos' };
// Extra read-only snapshots for the server (widget numbers, nudge texts), set by main.js.
let extrasFn = null;
export const setExtras = fn => { extrasFn = fn; };
const XSIG = 'daypulse.xsig';
const extras = () => { try { return extrasFn ? extrasFn() : {}; } catch (e) { console.warn(e); return {}; } };
const sigOf = x => JSON.stringify(x, (k, v) => k === 'at' ? undefined : v);
function strip(st) {
  const o = { ...st }; for (const k of LOCAL) delete o[k];
  Object.assign(o, extras());
  // Open-the-app menu items carry their URL so the Shortcut can open it straight away.
  o.actionMap = (st.actionMap || []).map(a => a.open ? { ...a, url: `${appUrl()}#${ROUTE[a.kind] || 'today'}` } : a);
  // Screen Time per day, iPhone + iPad added together: PG27 reads this (read only) for "Wasted".
  // Tasks ticked here that PG27 should mark (revisions, lectures, mistakes), and the alarms for
  // PG27's alarm Shortcut to hand to the Clock app.
  try { o.pgDone = pgDoneOut(); o.alarmsOut = alarmsOutDp(); o.brief = briefOut(); o.flowOut = flowOut(); o.pgMoves = pgMovesOut(); o.dayOut = dayOut(); } catch (e) { console.warn(e); }
  o.screenDays = {};
  for (let i = 0; i < 45; i++) { const d = addDays(today(), -i), m = screenMins(d); if (m.total) o.screenDays[d] = { total: m.total, iphone: m.iphone, ipad: m.ipad }; }
  // Exercise and sport per day (the Gym timer, walks, Watch workouts like table tennis): PG27 reads
  // it (read only) and takes it out of "Wasted" as its own slice. Minutes as painted on the day, so
  // never on top of PG27's own study, duty or sleep.
  try { o.moveDays = moveDays(); o.groupDays = groupDays(); } catch (e) { console.warn(e); }
  return o;
}
export function moveDays() {
  const out = {};
  for (let i = 0; i < 45; i++) { const d = addDays(today(), -i), T = paint(d).totals, by = {};
    for (const [id, m] of Object.entries(T)) if (m > 0 && (id === 'gym' || id === 'walk' || id.startsWith('w-'))) by[showName(moment(id) || { name: id })] = m;
    const m = Object.values(by).reduce((a, x) => a + x, 0); if (m) out[d] = { m, by }; }
  return out;
}
export function groupDays() {
  const out = {};
  for (let i = 0; i < 45; i++) {
    const d = addDays(today(), -i), T = paint(d).totals, by = {};
    for (const [id, m] of Object.entries(T)) {
      if (!(m > 0) || ['sleep', 'inbed', 'duty', 'study', 'screen'].includes(id)) continue;
      const mo = moment(id); if (mo?.vault) continue;
      by[showName(mo || { name: id })] = { m, c: mo?.color || '#64748b', i: mo?.icon || '•', k: mo?.kind || 'neutral', id };
    }
    if (Object.keys(by).length) out[d] = by;
  }
  return out;
}
/* Three-way merge: what both devices last agreed on (the sync base, kept for the last 3 weeks)
   decides, field by field, which side changed. A day edited on both keeps both edits (a tick on
   the phone and a "seen" on the iPad); only a field changed on both sides goes to the newer copy. */
const BASE = 'daypulse.syncbase', BASE_DAYS = 21;
const same = (x, y) => x === y || JSON.stringify(x) === JSON.stringify(y);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
function arr3(L = [], R = [], O = [], lw) {
  if (![...L, ...R].every(e => e && e.id != null)) return lw ? L : R;
  const m = x => new Map((x || []).map(e => [e.id, e])), Lm = m(L), Rm = m(R), Om = m(O), out = [];
  for (const id of new Set([...L.map(e => e.id), ...R.map(e => e.id)])) {
    const l = Lm.get(id), r = Rm.get(id), o = Om.get(id);
    if (l && r) out.push(same(l, r) || same(r, o) ? l : same(l, o) ? r : lw ? l : r);
    else { const x = l || r; if (!o || !same(x, o)) out.push(x); } // the other side deleted it, unless this side changed it since
  }
  return out;
}
function obj3(l = {}, r = {}, o = {}, lw, deep = true) {
  const out = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const lv = l[k], rv = r[k], ov = o?.[k];
    let v;
    if (same(lv, rv) || same(rv, ov)) v = lv;
    else if (same(lv, ov)) v = rv;
    else if (deep && isObj(lv) && isObj(rv)) v = obj3(lv, rv, isObj(ov) ? ov : {}, lw, false);
    else if (deep && Array.isArray(lv) && Array.isArray(rv)) v = arr3(lv, rv, Array.isArray(ov) ? ov : [], lw);
    else v = lw ? lv : rv;
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const readBase = () => { try { return JSON.parse(localStorage.getItem(BASE)) || null; } catch { return null; } };
export function keepBase(st) {
  try {
    const from = addDays(today(), -BASE_DAYS), pick = x => Object.fromEntries(Object.entries(x || {}).filter(([d]) => d >= from));
    localStorage.setItem(BASE, JSON.stringify({ days: pick(st.days), health: pick(st.health), top: { exp: st.exp ?? null, exps: st.exps || [] } }));
  } catch { /* full storage: the merge falls back to the newer copy */ }
}
export function merge(a, b, base = readBase()) {
  const gone = { ...(b.gone || {}), ...(a.gone || {}) }, old = Date.now() - 120 * 864e5;
  for (const k of Object.keys(gone)) if (gone[k] < old) delete gone[k];
  const byId = (x = [], y = []) => {
    const m = new Map();
    for (const e of [...y, ...x]) { const o = m.get(e.id); if (!o || (e.u || 0) >= (o.u || 0)) m.set(e.id, e); }
    return [...m.values()].filter(e => !gone[e.id]).sort((p, q) => (p.at || p.a) - (q.at || q.a));
  };
  // A day both sides have: merged field by field against the base when there is one, else the newer.
  const dict = (x = {}, y = {}, f, B) => { const o = { ...y }; for (const k of Object.keys(x)) {
    const lw = (x[k]?.[f] || 0) >= (o[k]?.[f] || 0);
    if (!o[k]) o[k] = x[k];
    else if (B?.[k] && isObj(x[k]) && isObj(o[k]) && !same(x[k], o[k])) { const m = obj3(x[k], o[k], B[k], lw); if (f in m || x[k][f] != null || o[k][f] != null) m[f] = Math.max(x[k][f] || 0, o[k][f] || 0); o[k] = m; }
    else if (lw) o[k] = x[k];
  } return o; };
  const top = k => base?.top && k in base.top ? (same(a[k], base.top[k]) ? b[k] : a[k]) : a[k];
  const newer = k => ((a.t?.[k] || 0) >= (b.t?.[k] || 0) ? a : b)[k];
  return {
    ...b, ...a, gone,
    events: byId(a.events, b.events), blocks: byId(a.blocks, b.blocks),
    days: dict(a.days, b.days, 't', base?.days), health: dict(a.health, b.health, 'at', base?.health), weeks: dict(a.weeks, b.weeks, 't'),
    // The running experiment and past ones: whichever side changed them (the other's are only older).
    exp: top('exp') ?? null, exps: top('exps') || [],
    settings: newer('settings'), lists: newer('lists'), actionMap: newer('actionMap'),
    t: { settings: Math.max(a.t?.settings || 0, b.t?.settings || 0), lists: Math.max(a.t?.lists || 0, b.t?.lists || 0), actionMap: Math.max(a.t?.actionMap || 0, b.t?.actionMap || 0) },
  };
}

/* ---------- sync ---------- */
let busy = false, again = false, timer = null, quiet = false, edits = 0;
const offline = e => /failed to fetch|load failed|network|abort|HTTP 5|HTTP 0/i.test(e.message) || e.status === 0 || e.status >= 500;
export async function syncNow() {
  if (busy) { again = true; return; }
  let ses; try { ses = await session(); } catch { status.state = 'off'; emit(); return; }
  busy = true; status.state = 'syncing'; status.error = ''; emit();
  try {
    const { tk, uid } = ses;
    await syncState(tk, uid);
    await drainInbox(tk, uid);
    await purgeInbox(tk, uid);
    await pullPg27(tk, uid);
    status.state = 'ok'; status.at = new Date();
  } catch (e) {
    status.state = 'error';
    status.error = offline(e) ? 'Offline. It will sync when you\'re back.' : /daypulse_(state|inbox)/i.test(e.message) && /exist|schema|relation|could not find/i.test(e.message)
      ? 'Run tools/daypulse_supabase.sql once in Supabase (SQL Editor).' : e.message;
    if (/daypulse_/i.test(e.message) && /exist|schema|relation|could not find/i.test(e.message)) status.needSql = 'state';
  } finally {
    busy = false; emit();
    if (again) { again = false; setTimeout(syncNow, 200); }
  }
}
async function syncState(tk, uid) {
  const start = edits;
  for (let attempt = 0; attempt < 4; attempt++) {
    const rows = await call(`/rest/v1/daypulse_state?user_id=eq.${uid}&select=data,updated_at`, { token: tk });
    status.needSql = '';
    const remote = rows?.[0], sy = S.sync || { lastPulled: null, dirty: true };
    // The widget / nudge snapshot changed (a new NOW move, a new danger window): push it.
    const xs = sigOf(extras());
    if (xs !== localStorage.getItem(XSIG)) sy.dirty = true;
    let next = S;
    const legacy = remote && remote.data?.app !== 'daypulse';
    if (legacy) { try { localStorage.setItem('daypulse.legacyCloud', JSON.stringify(remote.data)); } catch { /* ignore */ } }
    if (remote && !legacy && remote.updated_at !== sy.lastPulled) {
      // A copy that has never pulled (a new phone, the app's first sign-in) takes the cloud's settings
      // and lists: its own are only defaults, however recent their date.
      const mine = sy.lastPulled || sy.was ? S : { ...S, t: { ...S.t, settings: 0, lists: 0, actionMap: 0 } };
      next = mergeState(merge(mine, remote.data)); next.ui = S.ui;
      if (!sy.dirty && edits === start) { // nothing new here: just take theirs
        next.sync = { lastPulled: remote.updated_at, dirty: false }; keepBase(remote.data); quiet = true; changeSrc('From your other device', 'sync'); replaceState(next); quiet = false;
        document.dispatchEvent(new Event('dp:render')); return;
      }
    }
    if (remote && !legacy && !sy.dirty && remote.updated_at === sy.lastPulled) return;
    const at = new Date().toISOString(), data = strip(next);
    // The same signature line 217 compares against: every extra key, as it went up in this upload.
    try { localStorage.setItem(XSIG, sigOf(Object.fromEntries(Object.keys(extras()).map(k => [k, data[k]])))); } catch { /* ignore */ }
    if (!remote) await call('/rest/v1/daypulse_state', { method: 'POST', token: tk, headers: { Prefer: 'return=minimal' }, body: { user_id: uid, data, updated_at: at } });
    else {
      const done = await call(`/rest/v1/daypulse_state?user_id=eq.${uid}&updated_at=eq.${encodeURIComponent(remote.updated_at)}`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=representation' }, body: { data, updated_at: at } });
      if (!done?.length) continue; // another device wrote first: re-read and merge
    }
    keepBase(data);
    if (edits !== start) { // you tapped something meanwhile: keep it, push again shortly
      if (next !== S) { const mine = S; const m = mergeState(merge(mine, next)); m.ui = mine.ui; m.sync = { lastPulled: at, dirty: true }; quiet = true; changeSrc('From your other device', 'sync'); replaceState(m); quiet = false; }
      else { S.sync = { lastPulled: at, dirty: true }; quiet = true; save({ quiet: true }); quiet = false; }
      schedule(400);
    } else if (next !== S) { next.sync = { lastPulled: at, dirty: false }; quiet = true; changeSrc('From your other device', 'sync'); replaceState(next); quiet = false; document.dispatchEvent(new Event('dp:render')); }
    else { S.sync = { lastPulled: at, dirty: false }; save({ quiet: true }); }
    return;
  }
}

/* ---------- the Shortcut inbox ---------- */
async function drainInbox(tk, uid) {
  let rows;
  try { rows = await call(`/rest/v1/daypulse_inbox?user_id=eq.${uid}&consumed=eq.false&select=id,kind,payload,created_at&order=created_at.asc&limit=500`, { token: tk }); }
  catch (e) { if (/daypulse_inbox/i.test(e.message)) { status.needSql = 'inbox'; return; } throw e; }
  status.inboxAt = new Date();
  if (!rows?.length) return 0;
  const msgs = [];
  for (const r of rows) {
    const at = Date.parse(r.created_at), p = r.payload || {};
    const m = r.kind === 'health' ? applyHealthPayload(p, at) : applyQuick({ kind: r.kind, val: p.val, note: p.note, at, id: r.id, src: 'shortcut' });
    if (m) msgs.push(m);
  }
  changeSrc(msgs.length ? `Shortcut: ${msgs.slice(0, 3).join(' · ')}${msgs.length > 3 ? ` +${msgs.length - 3}` : ''}` : 'Shortcut', 'shortcut');
  save();
  for (let i = 0; i < rows.length; i += 80) {
    const ids = rows.slice(i, i + 80).map(r => r.id).join(',');
    await call(`/rest/v1/daypulse_inbox?id=in.(${ids})`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=minimal' }, body: { consumed: true } });
  }
  status.inboxN = rows.length; purge = true;
  document.dispatchEvent(new CustomEvent('dp:inbox', { detail: { n: rows.length, msgs, kinds: rows.map(r => r.kind) } }));
  document.dispatchEvent(new Event('dp:render'));
  return rows.length;
}

// The widget counts what the cloud copy holds plus inbox rows it doesn't hold yet. Once this
// phone's copy is up there (nothing waiting to send), applied rows are deleted: a log you then
// delete or move in the app can't still be counted by the widget, and nothing is counted twice.
let purge = true;
async function purgeInbox(tk, uid) {
  if (!purge || S.sync?.dirty) return;
  await call(`/rest/v1/daypulse_inbox?user_id=eq.${uid}&consumed=eq.true`, { method: 'DELETE', token: tk, headers: { Prefer: 'return=minimal' } });
  purge = false;
}

/* ---------- PG27, read only ---------- */
const PG_STAMP = 'daypulse.pg27stamp';
async function pullPg27(tk, uid, light = false) {
  try {
    const head = await call(`/rest/v1/pg27_state?user_id=eq.${uid}&select=updated_at`, { token: tk });
    const stamp = head?.[0]?.updated_at;
    const stale = pgCache()?.v !== PGV; // older cache shape: rebuild it once
    if (light && !stale && (!stamp || stamp === localStorage.getItem(PG_STAMP))) return;
    if (stamp && (stale || stamp !== localStorage.getItem(PG_STAMP))) {
      const rows = await call(`/rest/v1/pg27_state?user_id=eq.${uid}&select=health:data->health,duty:data->duty,progress:data->progress,sessions:data->sessions,settings:data->settings,runtimes:data->runtimes,btrVideos:data->btrVideos,focus:data->focus,watch:data->watch,attend:data->attend,digest:data->digest`, { token: tk });
      if (rows?.[0]) { await ingestPg27State(rows[0], stamp); try { localStorage.setItem(PG_STAMP, stamp); } catch { /* ignore */ } try { applyPgTicks(rows[0].digest?.dpTicks); } catch (e) { console.warn(e); } }
    }
    // One read of PG27's health row, with the alarms its Shortcut already handed to the Clock app (not
    // offered again here). Only if that column isn't there is the row read again without it.
    let hr;
    try { hr = await call(`/rest/v1/pg27_health?user_id=eq.${uid}&select=key,data,updated_at,alarms_sent`, { token: tk }); }
    catch { hr = await call(`/rest/v1/pg27_health?user_id=eq.${uid}&select=key,data,updated_at`, { token: tk }); }
    status.key = hr?.[0]?.key || null;
    try { const L = hr?.[0]?.alarms_sent; if (Array.isArray(L)) localStorage.setItem('daypulse.alsent', JSON.stringify(L.filter(x => String(x).includes('|dp|')))); } catch { /* storage full: fine */ }
    if (hr?.[0]?.data) ingestPg27Health(hr[0].data, hr[0].updated_at);
    status.pg = { at: new Date(), error: '' };
    document.dispatchEvent(new Event('dp:render'));
  } catch (e) { status.pg = { at: status.pg.at, error: offline(e) ? '' : e.message }; }
}

/* ---------- your private Shortcut key (shared with PG27's Health Shortcut) ---------- */
const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function ensureKey() {
  const { tk, uid } = await session();
  const rows = await call(`/rest/v1/pg27_health?user_id=eq.${uid}&select=key`, { token: tk });
  if (rows?.[0]?.key) return (status.key = rows[0].key);
  const key = newKey();
  await call('/rest/v1/pg27_health', { method: 'POST', token: tk, headers: { Prefer: 'return=minimal' }, body: { user_id: uid, key } });
  return (status.key = key);
}
export async function rotateKey() {
  const { tk, uid } = await session();
  const key = newKey();
  await call(`/rest/v1/pg27_health?user_id=eq.${uid}`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=minimal' }, body: { key } });
  return (status.key = key);
}
// Send one event through the same path a Shortcut uses (the "Test" buttons in Shortcuts Studio).
export async function testLog(kind, val = 1) {
  const key = status.key || await ensureKey();
  const r = await call('/rest/v1/rpc/daypulse_quick_log', { method: 'POST', body: { k: key, kind, val, note: 'test' } });
  setTimeout(syncNow, 400); return r;
}

/* ---------- wiring ---------- */
const schedule = (ms = 1200) => { clearTimeout(timer); timer = setTimeout(() => { timer = null; syncNow(); }, ms); };
onSave(() => {
  if (quiet) return;
  edits++;
  if (!S.sync?.dirty) { S.sync = { ...(S.sync || {}), dirty: true }; quiet = true; save({ quiet: true }); quiet = false; }
  if (auth || borrowed()) schedule();
});
let lastFocus = 0;
// Shortcut taps (Back Tap, widgets, the Action Button) land in the inbox: while DayPulse is on
// screen it looks every 15 seconds, so a tap shows up here without reopening anything.
async function pollInbox() {
  if (busy || document.visibilityState !== 'visible') return;
  let ses; try { ses = await session(); } catch { return; }
  busy = true;
  // ...and at PG27, so a study session started there shows up here within seconds.
  try { const n = (await drainInbox(ses.tk, ses.uid)) || 0; status.inboxAt = new Date(); if (n >= 1) await purgeInbox(ses.tk, ses.uid); await pullPg27(ses.tk, ses.uid, true); } catch { /* the next full sync retries */ } finally { busy = false; if (again) { again = false; setTimeout(syncNow, 200); } }
}
export function startSync() {
  const poke = () => { if (Date.now() - lastFocus > 4000) { lastFocus = Date.now(); syncNow(); } };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') poke();
    // Put away right after a change: send it now, so widgets and Shortcuts see it straight away.
    else if (timer) { clearTimeout(timer); timer = null; syncNow(); }
  });
  setInterval(pollInbox, 60000); // coming back to the app (focus, visibility) syncs at once, so a slower poll costs nothing you'd notice
  window.addEventListener('focus', poke);
  window.addEventListener('online', syncNow);
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 5 * 60 * 1000);
  syncNow();
}
