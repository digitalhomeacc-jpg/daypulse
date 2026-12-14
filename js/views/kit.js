// Building blocks for tab pages and screens: a tile that opens a screen, grouped list rows,
// day-by-day bar charts, a line chart, stat grids. Short words; numbers and pictures carry it.
import { h, today, addDays, parseD, DOW, fmtDay } from '../core.js';
import { ICON } from '../ui.js';

export const days = (n, end = today()) => [...Array(n)].map((_, i) => addDays(end, -(n - 1) + i));
export const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
export const f1 = x => x == null ? '–' : (Math.round(x * 10) / 10).toString();
export const pct = x => x == null ? '–' : `${Math.round(x * 100)}%`;

// data-* that push a screen when tapped.
export const go = (id, p) => `data-act="s" data-s="${id}"${p && Object.keys(p).length ? ` data-p="${h(JSON.stringify(p))}"` : ''}`;
const kOf = (id, p) => `${id}${p ? JSON.stringify(p).replace(/[^A-Za-z0-9]+/g, '') : ''}`;

// A summary tile: icon + title, one number, a small picture. The whole tile opens its screen.
// `act` replaces the screen with an action; `extra` is a small button inside (e.g. +250 ml).
// Tile numbers: "42h 10m" → "42h" (the screen has the detail); unit letters drawn small, like Health.
const big = v => { let t = String(v ?? '–').replace(/^(\d{2,})h \d+m$/, '$1h'); const n = t.replace(/<[^>]+>/g, '').length;
  return { html: t.replace(/(\d)([a-z]+)/g, '$1<em>$2</em>'), cls: n > 6 ? ' sm' : '' }; };
export function tile({ id, p, act, icon, title, value, unit = '', sub = '', viz = '', c = 'var(--accent)', wide = false, extra = '', tone = '' }) {
  const open = act ? `data-act="${act}"` : go(id, p), v = big(value);
  return `<div class="t2${wide ? ' wide' : ''}${tone ? ` ${tone}` : ''}" role="button" tabindex="0" data-key="t2-${kOf(id || act, p)}" ${open} style="--c:${c}">
    <span class="t2-h"><span class="t2-i">${icon}</span><span class="t2-t">${title}</span><span class="t2-c">${ICON.chev}</span></span>
    <span class="t2-b"><span class="t2-v"><b class="num${v.cls}">${v.html}</b>${unit ? `<i>${unit}</i>` : ''}${sub ? `<small>${sub}</small>` : ''}</span>${viz ? `<span class="t2-z">${viz}</span>` : ''}</span>${extra}</div>`;
}
export const tiles = (key, list) => `<div class="t2s" data-key="${key}">${list.filter(Boolean).join('')}</div>`;

// Grouped list (iOS inset grouped). A row opens a screen (id), runs an action (act), or is plain.
export function row({ id, p, act, data = '', icon = '', title, sub = '', value = '', chev, key, cls = '' }) {
  const open = id ? go(id, p) : act ? `data-act="${act}" ${data}` : '';
  const tag = open ? 'button' : 'div', arrow = chev ?? !!id;
  return `<${tag} class="row lrow${cls ? ` ${cls}` : ''}" data-key="${key || `r-${kOf(id || act || title, p)}`}" ${open}>${icon ? `<span class="em">${icon}</span>` : ''}
    <span class="grow"><div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}</span>${value ? `<span class="rv num">${value}</span>` : ''}${arrow ? `<span class="faint">${ICON.chev}</span>` : ''}</${tag}>`;
}
export const group = (title, rows, key = title) => { const r = rows.filter(Boolean); return r.length ? `${title ? `<div class="gh" data-key="gh-${kOf(key)}">${title}</div>` : ''}<div class="card flush lst" data-key="g-${kOf(key)}">${r.join('')}</div>` : ''; };
// Where to go next from a screen.
export const related = links => group('Related', links.filter(Boolean).map(([id, p, icon, title, sub]) => row({ id, p, icon, title, sub })), 'related');
export const note = t => t ? `<p class="fnote">${t}</p>` : '';

// Big stat grid: [[value, label, tone?], …]
export const stats = list => `<div class="stats4 n${list.length}">${list.map(([v, l, tone]) => `<div><b class="num${tone ? ` ${tone}` : ''}">${v}</b><small>${l}</small></div>`).join('')}</div>`;

// Bars for a run of days. vals: numbers (null = no data that day). goal: a dashed line.
// over: a value above the goal turns red (for caps); hi: the index to highlight (today).
export function bars(vals, { goal = null, over = false, color = 'var(--c, var(--accent))', ht = 130, dayList = null, fmt = v => v, hi = vals.length - 1, max = null } = {}) {
  const top = Math.max(max ?? 0, goal || 0, ...vals.map(v => v || 0)) || 1;
  const n = vals.length, every = n > 14 ? 7 : n > 7 ? 2 : 1;
  const lab = i => { if (!dayList) return ''; const d = dayList[i]; return n <= 7 ? DOW[parseD(d).getDay()][0] : i % every === (n - 1) % every ? `${parseD(d).getDate()}` : ''; };
  return `<div class="ch" style="--ht:${ht}px;--n:${n}"><div class="ch-p">${goal ? `<em style="bottom:${(goal / top * 100).toFixed(1)}%"><span>${fmt(goal)}</span></em>` : ''}
    ${vals.map((v, i) => `<i class="${v == null ? 'nd' : ''}${over && goal != null && v > goal ? ' over' : ''}${i === hi ? ' hi' : ''}" style="height:${v == null ? 0 : Math.max(v ? 3 : 1.5, v / top * 100).toFixed(1)}%;--bc:${color}"></i>`).join('')}</div>
    ${dayList ? `<div class="ch-x">${vals.map((_, i) => `<span>${lab(i)}</span>`).join('')}</div>` : ''}</div>`;
}
// Seven little bars for a tile.
export const mini = (vals, color = 'var(--c)') => { const m = Math.max(1, ...vals.map(v => v || 0)); return `<span class="mini">${vals.map(v => `<i style="height:${v ? Math.max(12, v / m * 100) : 6}%;${v ? `background:${color}` : ''}"></i>`).join('')}</span>`; };

// A line through the days that have a value.
export function line(vals, { ht = 120, color = 'var(--accent)', pad = 0.5, fmt = v => v } = {}) {
  const pts = vals.map((v, i) => [i, v]).filter(p => p[1] != null);
  if (pts.length < 2) return '<div class="empty">A few more days and the trend shows here.</div>';
  const vs = pts.map(p => p[1]), lo = Math.min(...vs) - pad, hi = Math.max(...vs) + pad, W = 320, H = ht, n = vals.length;
  const x = i => 6 + i * (W - 12) / Math.max(1, n - 1), y = v => 10 + (hi - v) / (hi - lo || 1) * (H - 24);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  return `<div class="lc"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><path d="${path}L${x(pts[pts.length - 1][0]).toFixed(1)},${H}L${x(pts[0][0]).toFixed(1)},${H}Z" fill="${color}" opacity=".14"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
    <div class="lc-y"><span>${fmt(Math.round(hi - pad))}</span><span>${fmt(Math.round(lo + pad))}</span></div></div>`;
}
export const xrange = list => `<div class="ticks"><span>${fmtDay(list[0])}</span><span>Today</span></div>`;
// Two numbers side by side as bars: [[label, value, sub], [label, value, sub]].
export function versus(a, b, fmt = f1) {
  const m = Math.max(a[1] || 0, b[1] || 0) || 1;
  const one = ([l, v, s], cls) => `<div class="vs-r"><span class="vs-l">${l}</span><span class="vs-b"><i class="${cls}" style="width:${Math.max(3, (v || 0) / m * 100).toFixed(1)}%"></i></span><b class="num">${fmt(v)}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  return `<div class="vs">${one(a, 'a')}${one(b, 'b')}</div>`;
}
export const card = (inner, key, cls = '') => `<div class="card${cls ? ` ${cls}` : ''}" data-key="${key}">${inner}</div>`;
export const sec = (t, key = t, end = '') => `<div class="gh" data-key="gh-${kOf(key)}">${t}${end ? `<span class="end">${end}</span>` : ''}</div>`;
