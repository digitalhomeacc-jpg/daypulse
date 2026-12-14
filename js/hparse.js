// Reading what Apple Shortcuts / Health exports send: numbers in many shapes ("9,800",
// "62 ms", "7.4 hr", lists joined by new lines) and sleep segments as two lists of dates.
import { iso, addDays, dayStart } from './core.js';

const clean = x => String(x).replace(/ | /g, ' ').replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2');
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
const MONS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const ISO_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g;
const MED_RE = /(\d{1,2})[\s\-/.]+([A-Za-z]{3})[A-Za-z]*\.?[\s\-/.,]+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/gi;
const US_RE = /([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/gi;
const NUM_RE = /(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4}),?\s*(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/gi;
const h24 = (hh, ap) => { hh = +hh; if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; } return hh; };
export function whens(text) {
  const s = String(text || '').replace(/ | /g, ' ');
  const a = s.match(ISO_RE); if (a?.length) return a.map(Date.parse);
  let out = [...s.matchAll(MED_RE)].map(m => { const mi = MONS.indexOf(m[2].slice(0, 3).toLowerCase()); return mi < 0 ? NaN : new Date(+m[3], mi, +m[1], h24(m[4], m[6]), +m[5]).getTime(); });
  if (out.length) return out;
  out = [...s.matchAll(US_RE)].map(m => { const mi = MONS.indexOf(m[1].slice(0, 3).toLowerCase()); return mi < 0 ? NaN : new Date(+m[3], mi, +m[2], h24(m[4], m[6]), +m[5]).getTime(); });
  if (out.length) return out;
  // 12/12/2026 03:10 — India writes the day first.
  return [...s.matchAll(NUM_RE)].map(m => { let y = +m[3]; if (y < 100) y += 2000; const dayFirst = +m[2] <= 12 || +m[1] > 12; const D = dayFirst ? +m[1] : +m[2], Mo = dayFirst ? +m[2] : +m[1]; return new Date(y, Mo - 1, D, h24(m[4], m[6]), +m[5]).getTime(); });
}
// Start and end lists → per calendar day: minutes asleep as segments, and the night total
// (6 pm the day before → 6 pm, filed under the day you woke up), like Apple Health and PG27.
export function sleepDays(ss, se, at = Date.now()) {
  const A = whens(ss), B = whens(se);
  if (!A.length || A.length !== B.length) return null;
  const iv = A.map((a, i) => [a, Math.min(B[i], at)]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a && a > at - 30 * 864e5).sort((x, y) => x[0] - y[0]);
  if (!iv.length) return null;
  const merged = [];
  for (const x of iv) { const l = merged[merged.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else merged.push([...x]); }
  const out = {}, first = iso(new Date(merged[0][0])), last = iso(new Date(at));
  for (let d = addDays(first, 1); d <= last; d = addDays(d, 1)) {
    const d0 = dayStart(d), d1 = dayStart(addDays(d, 1)), n0 = d0 - 6 * 36e5, n1 = Math.min(d0 + 18 * 36e5, at);
    const segs = merged.map(([a, b]) => [Math.max(a, d0), Math.min(b, d1)]).filter(([a, b]) => b > a).map(([a, b]) => [Math.round((a - d0) / 6e4), Math.round((b - d0) / 6e4)]);
    const night = Math.round(merged.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, n1) - Math.max(a, n0)), 0) / 6e4);
    // When you fell asleep and woke, and in how many parts (awake gaps split a night).
    const inN = merged.filter(([a, b]) => b > n0 && a < n1);
    out[d] = { segs, night, complete: n0 >= iv[0][0], bed: inN.length ? Math.max(inN[0][0], n0) : null, wake: inN.length ? Math.min(inN[inN.length - 1][1], n1) : null, parts: inN.length,
      iv: inN.map(([a, b]) => [Math.max(a, n0), Math.min(b, n1)]) };
  }
  return out;
}
