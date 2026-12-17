// Reading what Apple Shortcuts / Health exports send: numbers in many shapes ("9,800",
// "62 ms", "7.4 hr", lists joined by new lines) and sleep segments as two lists of dates.
import { iso, addDays, dayStart } from './core.js';

const clean = x => String(x).replace(/ | /g, ' ').replace(/\d{1,3}(?:,\d{2})*,\d{3}(?![\d,])|\d{1,3}(?:,\d{3})+(?![\d,])/g, m => m.replace(/,/g, '')).replace(/(\d),(\d)/g, '$1.$2'); // 1,00,000 and 1,234,567 are thousands; 7,4 is a decimal comma
// Every number in a value (a number, an array, or text with new lines / semicolons).
export function nums(v) {
  if (v == null || v === '') return [];
  if (typeof v === 'number') return Number.isFinite(v) ? [v] : [];
  if (Array.isArray(v)) return v.flatMap(nums);
  return String(v).split(/[\n;|]+/).map(s => parseFloat(clean(s).replace(/[^\d.\-]+/g, ' ').trim().split(' ')[0])).filter(Number.isFinite);
}
// mode: sum (steps, move…), avg (HRV, RHR, SpO2), last (weight, VO2 max), max
export function num(v, lo, hi, mode = 'last') {
  const a = nums(v); if (!a.length) return null;
  const x = mode === 'sum' ? a.reduce((p, q) => p + q, 0) : mode === 'avg' ? a.reduce((p, q) => p + q, 0) / a.length : mode === 'max' ? Math.max(...a) : a[a.length - 1];
  return x >= lo && x <= hi ? Math.round(x * 10) / 10 : null;
}
// "7.4", "444", "26640 s", "7 hr 24 min", "7:24" → hours
export function hours(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number') return raw > 1000 ? raw / 3600 : raw > 24 ? raw / 60 : raw;
  const s = clean(raw).toLowerCase().trim();
  const hm = s.match(/^(\d{1,2}):(\d{2})/); if (hm) return +hm[1] + +hm[2] / 60;
  const H = s.match(/([\d.]+)\s*h/), M = s.match(/([\d.]+)\s*m(?!s)/);
  if (H || M) return (H ? +H[1] : 0) + (M ? +M[1] / 60 : 0);
  const v = parseFloat(s); if (!Number.isFinite(v)) return null;
  if (/\bs(ec)?/.test(s) || v > 1000) return v / 3600;
  return v > 24 ? v / 60 : v;
}

/* ---------- sleep segments ---------- */
// A copy of PG27's reader (neetpg-2027/js/views/health.js: numOrder, parseWhen, listWhens,
// sleepByDay), line for line, so both apps turn the same Health Shortcut delivery into the same
// nights. Change one, change the other.
const MONS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DAY_FIRST = (() => { try { const p = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'numeric' }).formatToParts(new Date(2026, 10, 20)); return p.findIndex(x => x.type === 'day') < p.findIndex(x => x.type === 'month'); } catch { return true; } })();
const NUM_RE = /(?<!\d)(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s*(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/i;
export function numOrder(text, at) {
  const all = [...String(text || '').replace(/ | /g, ' ').matchAll(new RegExp(NUM_RE.source, 'gi'))];
  if (!all.length) return DAY_FIRST;
  if (all.some(x => +x[1] > 12)) return true;
  if (all.some(x => +x[2] > 12)) return false;
  if (Number.isFinite(at)) {
    const near = df => all.filter(x => { const t = parseWhen(x[0], df); return t <= at + 864e5 && t >= at - 40 * 864e5; }).length;
    const d = near(true), m = near(false);
    if (d !== m) return d > m;
  }
  return DAY_FIRST;
}
export function parseWhen(s, order) {
  s = String(s || '').trim().replace(/ | /g, ' ');
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return Date.parse(s);
  // 2026-12-17 07:30(:00), with a space: the phone's local time.
  const y4 = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/); if (y4) return new Date(+y4[1], +y4[2] - 1, +y4[3], +y4[4], +y4[5]).getTime();
  const n = s.match(NUM_RE);
  if (n) {
    let [, a, b, y, hh, mm, ap] = n; a = +a; b = +b; y = +y; if (y < 100) y += 2000;
    const dayFirst = a > 12 ? true : b > 12 ? false : order ?? DAY_FIRST;
    const day = dayFirst ? a : b, mon = dayFirst ? b : a;
    hh = +hh; if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return new Date(y, mon - 1, day, hh, +mm).getTime();
  }
  const m = s.match(/(\d{1,2})[\s\-/.]+([A-Za-z]{3})[A-Za-z]*\.?[\s\-/.,]+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?m\.?)?/i)
    || s.match(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?m\.?)?/i);
  if (!m) return NaN;
  let [, a, b, y, hh, mm, ap] = m;
  const [day, mon] = /\d/.test(a) ? [+a, b] : [+b, a];
  const mi = MONS.indexOf(mon.slice(0, 3).toLowerCase()); if (mi < 0) return NaN;
  hh = +hh; if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
  return new Date(+y, mi, day, hh, +mm).getTime();
}
const YMD_RE = /\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?/g;
const ISO_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g;
const MED_RE = /\d{1,2}[\s\-/.]+[A-Za-z]{3}[A-Za-z]*\.?[\s\-/.,]+\d{4},?\s+(?:at\s+)?\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?|[A-Za-z]{3}[A-Za-z]*\.?\s+\d{1,2},?\s+\d{4},?\s+(?:at\s+)?\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?/gi;
export function listWhens(s, order) {
  s = String(s || '').replace(/ | /g, ' ');
  const iso = s.match(ISO_RE);
  const ymd = iso && iso.length ? null : s.match(YMD_RE);
  const parts = iso && iso.length ? iso : ymd && ymd.length ? ymd : (s.match(MED_RE) || s.match(new RegExp(NUM_RE.source, 'gi')) || []);
  return { list: parts.map(x => parseWhen(x, order)), found: parts.length };
}
// Start and end lists → per calendar day: minutes asleep as segments, and the night total (6 pm the
// day before → 6 pm, filed under the day you woke up), as the Health app's Sleep counts it.
// Overlapping samples are merged so nothing counts twice; one bad sample refuses the delivery.
// Also: when you fell asleep and woke, in how many parts, and the asleep intervals of each night.
export function sleepDays(ss, se, at = Date.now()) {
  const order = numOrder(`${ss || ''} ${se || ''}`, at);
  const A = listWhens(ss, order), B = listWhens(se, order);
  if (!A.found || A.found !== B.found) return null;
  const iv = [];
  for (let i = 0; i < A.found; i++) {
    const a = A.list[i], b = Math.min(B.list[i], at);
    if (!Number.isFinite(a) || !Number.isFinite(b) || B.list[i] < a || a > at + 36e5 || a < at - 60 * 864e5) return null;
    if (b > a) iv.push([a, b]);
  }
  if (!iv.length) return null;
  iv.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const x of iv) { const l = merged[merged.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else merged.push([...x]); }
  const runDay = iso(new Date(at)), first = iso(new Date(merged[0][0])), out = {};
  for (let d = [addDays(first, 1), addDays(runDay, -1)].sort()[0]; d <= runDay; d = addDays(d, 1)) {
    const d0 = dayStart(d), d1 = dayStart(addDays(d, 1)), n0 = d0 - 6 * 36e5, n1 = Math.min(d0 + 18 * 36e5, at);
    const segs = merged.map(([a, b]) => [Math.max(a, d0), Math.min(b, d1)]).filter(([a, b]) => b > a).map(([a, b]) => [Math.round((a - d0) / 6e4), Math.round((b - d0) / 6e4)]);
    const night = Math.round(merged.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, n1) - Math.max(a, n0)), 0) / 6e4);
    const inN = merged.filter(([a, b]) => b > n0 && a < n1);
    out[d] = { segs, mins: segs.reduce((t, [a, b]) => t + b - a, 0), night, complete: n0 >= iv[0][0], bed: inN.length ? Math.max(inN[0][0], n0) : null, wake: inN.length ? Math.min(inN[inN.length - 1][1], n1) : null, parts: inN.length,
      iv: inN.map(([a, b]) => [Math.max(a, n0), Math.min(b, n1)]) };
  }
  // How far back the delivery reaches (the Shortcut's window), for the "look back 14 days" check.
  Object.defineProperty(out, 'span', { value: (at - merged[0][0]) / 864e5 });
  return out;
}
