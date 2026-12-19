// Self-analysis: the day scored against the doctor you're building, today against your usual, best
// days against worst, what makes a good day, duty attendance, the questions each day raises (and
// the reasons that keep coming back), and twelve weeks side by side. Your own data only.
import { S, P, h, today, addDays, fmtDay, dur, plural, active, showName, day, stampDay, peekDay, savePriv, parseD, DOW } from '../core.js';
import { bar, haptic, toast, closeSheet } from '../ui.js';
import { ACT, INPUT, commit } from '../act.js';
import { SCREENS, goTo } from '../nav.js';
import { avg, pct, go, row, group, related, note, stats, bars, card, sec, mini } from './kit.js';
import { dayName } from './day.js';
import { countCard, shiftsCard, rotLine } from './duty.js';
import { pgUrl, pgLinked, internBalance } from '../pg27.js';
import { fx, score, scoreTone, PARTS, pastDays, ROWS, usualOf, bestWorst, weeks12, dutyLog, drivers, strength, showVal, questions, openQs, answerOf, answered, qaText, reasons, topReason, QL, PG_WHY, visible, f1, pctOf, SG } from '../analysis.js';

const ord = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const say = (t, key) => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, key);
const PART_GO = { duty: ['sa-duty', null], study: ['study', null], habits: ['gb', null], sleep: ['sleep', null], gym: ['gym', null], fuel: ['fuel', null], clean: ['floor', null], screen: ['screen', null], sink: ['gb', null] };
const PART_M = { duty: 'duty', study: 'study', habits: 'slips', sleep: 'sleep', gym: 'gym', fuel: 'protein', clean: 'floor', screen: 'screen', sink: 'sink' };
function dayNav(s, d, key) {
  const prev = addDays(d, -1), next = addDays(d, 1), t = today();
  const b = (x, lab, on) => on ? `<button class="btn sm" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify({ d: x }))}">${lab}</button>` : `<button class="btn sm" disabled>${lab}</button>`;
  return `<div class="btns" data-key="${key}">${b(prev, `‹ ${dayName(prev)}`, prev >= S.settings.start)}${next <= t ? b(next, `${next === t ? 'Today' : dayName(next)} ›`, true) : ''}</div>`;
}
// The score and what it's made of, each part a bar and a link to its own screen.
function partsCard(s, key) {
  if (!s) return say('Nothing to score yet for this day.', key);
  return card(`<div class="hstack"><span class="big num ${scoreTone(s.v)}">${s.v}<small class="muted" style="font-size:15px"> / 100${s.live ? ' so far' : ''}</small></span></div>
    <div class="sx-parts">${s.parts.map(x => `<button class="sx-p" ${go(...PART_GO[x.k])}><span>${x.i} ${x.n}</span><small class="muted">${x.txt}</small>${bar(x.v, x.v >= 0.9 ? '' : x.v >= 0.5 ? 'warn' : 'bad')}</button>`).join('')}</div>`, key);
}

/* ---------- a question and its answer ---------- */
// Tap the reasons that are true (as many as you like), add a line if you want.
export function qaBlock(d, q) {
  const a = answerOf(d, q.id) || { c: [] }, on = new Set(a.c || []), done = answered(a);
  return card(`<p class="small" style="margin:0 0 10px;line-height:1.45"><b>${h(q.i)} ${h(q.q)}</b>${done ? ' <span class="good-t">✓</span>' : ''}</p>
    <div class="chips flat draft" style="margin-bottom:10px">${q.c.map((c, i) => `<button class="chip${on.has(c) ? ' on' : ''}" data-act="qa-c" data-d="${d}" data-q="${h(q.id)}" data-i="${i}">${h(c)}</button>`).join('')}</div>
    <input class="in" data-in="qa-t" data-d="${d}" data-q="${h(q.id)}" value="${h(qaText(d, q.id))}" placeholder="In your own words (optional)" maxlength="300">`, `qa-${q.id}-${d}`);
}
ACT['qa-c'] = el => {
  const d = el.dataset.d, q = questions(d).find(x => x.id === el.dataset.q), c = q?.c[+el.dataset.i]; if (!c || d > today()) return;
  const r = day(d), cur = r.qa?.[q.id] || { c: [] }, set = new Set(cur.c || []);
  if (set.has(c)) set.delete(c); else set.add(c);
  r.qa = { ...(r.qa || {}), [q.id]: { ...cur, c: [...set], at: Date.now() } }; stampDay(d); haptic(); commit();
};
let qaT = null;
INPUT['qa-t'] = el => {
  const d = el.dataset.d, id = el.dataset.q, v = el.value.slice(0, 300); if (!d || d > today()) return;
  if (S.settings.privLocal) { P.qa = { ...(P.qa || {}) }; P.qa[d] = { ...(P.qa[d] || {}), [id]: v }; savePriv(); const r = day(d); r.qa = { ...(r.qa || {}), [id]: { ...(r.qa?.[id] || { c: [] }), at: Date.now() } }; }
  else { const r = day(d); r.qa = { ...(r.qa || {}), [id]: { ...(r.qa?.[id] || { c: [] }), t: v, at: Date.now() } }; }
  stampDay(d); clearTimeout(qaT); qaT = setTimeout(() => commit(), 700);
};

/* ---------- the hub ---------- */
SCREENS.self = {
  title: () => 'Self-analysis',
  render() {
    const t = today(), y = addDays(t, -1), s = score(t), sy = score(y), past = pastDays(30).map(d => ({ d, v: score(d)?.v })).filter(x => x.v != null);
    const a30 = avg(past.map(x => x.v)), best = past.slice().sort((a, b) => b.v - a.v)[0], rank = sy ? past.filter(x => x.v > sy.v).length + 1 : null;
    const qT = openQs(t), qY = openQs(y), W = dutyLog(30), R = reasons(90), rk = Object.entries(R).filter(([k]) => QL[k]).sort((a, b) => b[1].n - a[1].n)[0]; // only reasons this version knows (an old or newer answer is skipped)
    const hd = drivers('score'), top = hd?.ok.find(x => strength(x.eff) !== 'none');
    const line = sy && a30 != null ? `Yesterday scored <b class="${scoreTone(sy.v)}">${sy.v}</b>, ${past.length < 5 ? `${plural(past.length, 'finished day')} so far` : rank === 1 ? 'your best day of the month' : `${ord(rank)} best of ${past.length}`}. Your usual is ${Math.round(a30)}.` : 'Each finished day gets a score out of 100: duty, study, the caps, sleep, gym, fuel, the Floor and screens.';
    return `${stats([[s ? s.v : '–', 'today so far', scoreTone(s?.v)], [sy ? sy.v : '–', 'yesterday', scoreTone(sy?.v)], [a30 == null ? '–' : Math.round(a30), 'usual, 30 days'], [best ? best.v : '–', 'best, 30 days']])}
      ${say(line, 'sa-l')}
      ${qT.length || qY.length ? group('', [qT.length ? row({ id: 'sa-q', p: { d: t }, key: 'sa-qt', icon: '💬', title: `${plural(qT.length, 'question')} about today`, sub: h(qT[0].q) }) : '', qY.length ? row({ id: 'sa-q', p: { d: y }, key: 'sa-qy', icon: '💬', title: `${plural(qY.length, 'question')} about yesterday`, sub: h(qY[0].q) }) : ''], 'sa-qs') : ''}
      ${sec('Today so far')}${partsCard(s, 'sa-t')}
      ${group('Look at yourself', [
        row({ id: 'sa-day', p: { d: t }, key: 'sa-1', icon: '🪞', title: 'Today against your usual', sub: 'Every number, next to what\'s normal for you' }),
        row({ id: 'sa-score', key: 'sa-2', icon: '📊', title: 'Your score, 60 days', sub: 'Which part pulls it down most' }),
        bestWorst(30).need ? '' : row({ id: 'sa-best', key: 'sa-3', icon: '🏆', title: 'Best days vs worst days', sub: 'What your best days have that your worst don\'t' }),
        row({ id: 'ctx', p: { m: 'score' }, key: 'sa-4', icon: '🧩', title: 'What makes a good day', sub: top ? `${top.F.yes}: ${Math.round(top.a)} vs ${Math.round(top.b)}` : 'Sleep, duty, gym, screens, the night before…' }),
        row({ id: 'sa-duty', key: 'sa-5', icon: '🩺', title: 'Duty attendance', sub: W.rows.length ? `${W.rate == null ? 'No answers yet' : `${pct(W.rate)} attended`} · ${plural(W.missed, 'missed day')}, 30 days` : 'Plan duty in PG27 and answer after it', value: W.missed ? `<b class="bad-t">${W.missed}</b>` : '' }),
        row({ id: 'sa-why', key: 'sa-6', icon: '💬', title: 'Your reasons', sub: rk ? `${QL[rk[0]][1]}: ${topReason(rk[1]) ? `${h(topReason(rk[1])[0])} ×${topReason(rk[1])[1]}` : `${rk[1].n} answers`}` : 'Answer the day\'s questions and the patterns show here' }),
        row({ id: 'sa-trend', key: 'sa-7', icon: '📈', title: '12 weeks', sub: 'Score, duty, study, gym, sleep, fuel, screens, slips' }),
      ], 'sa-look')}
      ${group('Every habit, in depth', [
        ...active('habits').filter(visible).map(hb => row({ id: 'watch', p: { id: hb.id }, key: `sa-h-${hb.id}`, icon: h(hb.icon), title: h(showName(hb)), sub: 'Day, when, why, context, costs, gaps, progress, reduce' })),
        row({ id: 'study', key: 'sa-g-s', icon: '📚', title: 'NEET PG study' }), row({ id: 'gym', key: 'sa-g-g', icon: '🏋️', title: 'Gym' }), row({ id: 'fuel', key: 'sa-g-f', icon: '🍗', title: 'Fuel' }),
        row({ id: 'sleep', key: 'sa-g-sl', icon: '😴', title: 'Sleep' }), row({ id: 'floor', key: 'sa-g-fl', icon: '🧼', title: 'The Floor', sub: 'Each item has its own screen' }),
      ], 'sa-all')}
      ${note('The score counts duty double: a missed duty day can extend the internship. Study and the caps count one and a half; sleep, gym, fuel and the Floor one each; screens half. Only what applies to the day counts.')}`;
  },
};

/* ---------- one day against your usual ---------- */
SCREENS['sa-day'] = {
  title: p => { const d = p.d || today(); return d === today() ? 'Today vs your usual' : `${dayName(d)} vs your usual`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), s = score(d), db = peekDay(d)?.debrief, qs = questions(d);
    const rows = ROWS().map(([id, i, name, val, fmt, good, link]) => {
      const v = val(d), u = usualOf(val, d); if (v == null && u == null) return '';
      const diff = v != null && u != null ? v - u : null, tone = diff == null || Math.abs(diff) < 1e-9 || !good ? '' : (diff > 0) === (good > 0) ? 'good-t' : 'bad-t';
      const lk = link ? (link[0] === 'hday' ? ['hday', { ...link[1], d }] : link) : null;
      return row({ id: lk?.[0], p: lk?.[1], key: `sd-${id}`, icon: h(i), title: h(name), sub: u == null ? 'Not enough days for a usual yet' : `Usual ${fmt(u)}`, value: `<b class="num ${tone}">${v == null ? '–' : fmt(v)}</b>`, chev: !!lk });
    });
    return `${dayNav('sa-day', d, 'sd-nav')}
      ${partsCard(s, 'sd-s')}
      ${group('Against your usual', rows, 'sd-r')}
      ${db && (db.win || db.hard || db.first) ? `${sec('Night Debrief')}${card(`<div class="kv small">${db.win ? `<span class="muted">Win</span><span>${h(db.win)}</span>` : ''}${db.hard ? `<span class="muted">Hard</span><span>${h(db.hard)}</span>` : ''}${db.first ? `<span class="muted">Next move</span><span>${h(db.first)}</span>` : ''}</div>`, 'sd-db')}` : ''}
      ${qs.length ? `${sec('Questions this day raised')}${qs.map(q => qaBlock(d, q)).join('')}` : ''}
      ${note('Usual = the middle value of the 28 days before it that have one, so one wild day can\'t move it.')}
      ${related([['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['sa-best', null, '🏆', 'Best days vs worst days']])}`;
  },
};

/* ---------- the score over time ---------- */
SCREENS['sa-score'] = {
  title: () => 'Your score',
  render() {
    const t = today(), L = [...Array(60)].map((_, i) => addDays(t, -59 + i)), v = L.map(d => score(d)?.v ?? null), past = pastDays(30), parts = {};
    for (const d of past) for (const x of score(d)?.parts || []) (parts[x.k] = parts[x.k] || []).push(x.v);
    const pr = PARTS.filter(([k]) => parts[k]?.length).map(([k, i, n]) => ({ k, i, n, v: avg(parts[k]), days: parts[k].length })).sort((a, b) => a.v - b.v);
    const wd = [0, 1, 2, 3, 4, 5, 6].map(i => { const x = past.filter(d => parseD(d).getDay() === i).map(d => score(d)?.v).filter(y => y != null); return x.length ? Math.round(avg(x)) : null; });
    const wk = [1, 2, 3, 4, 5, 6, 0].map(i => wd[i]), lo = pr[0];
    return `${sec('60 days', 'ss60', 'out of 100')}${card(bars(v, { goal: 75, dayList: L, color: 'var(--accent)', max: 100, tip: y => `${y} / 100`, open: i => v[i] != null ? ['sa-day', { d: L[i] }] : null }), 'ss-b')}
      ${lo ? say(`The part that pulls your days down most: <b>${lo.i} ${lo.n}</b>, ${pct(lo.v)} on average over ${plural(lo.days, 'day')}.`, 'ss-lo') : ''}
      ${group('Each part, 30 days', pr.map(x => row({ id: 'ctx', p: { m: PART_M[x.k] }, key: `sp-${x.k}`, icon: x.i, title: x.n, sub: `${bar(x.v, x.v >= 0.8 ? '' : x.v >= 0.5 ? 'warn' : 'bad')}`, value: pct(x.v) })), 'ss-p')}
      ${past.length >= 14 ? `${sec('By weekday')}${card(bars(wk, { color: 'var(--accent)', max: 100, hi: wk.indexOf(Math.min(...wk.filter(y => y != null))), label: i => ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][i], tip: y => `${y} on average` }) + `<div class="ch-x" style="--n:7">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div>`, 'ss-w')}` : ''}
      ${note('75 and up is a strong day. Tap a bar for that day against your usual; tap a part for what moves it.')}`;
  },
};

/* ---------- best days vs worst days ---------- */
SCREENS['sa-best'] = {
  title: () => 'Best vs worst days',
  render() {
    const B = bestWorst(30); if (B.need) return say(`Needs ${plural(B.need, 'more finished day')} with a score.`, 'sb-n');
    const big = B.rows.filter(r => Math.abs(r.eff) >= 0.5).slice(0, 3);
    const line = big.length ? `On your best days: ${big.map(r => `${r.name.toLowerCase()} <b>${r.fmt(r.a)}</b> (vs ${r.fmt(r.b)})`).join(', ')}.` : 'Your best and worst days look alike on most counts so far.';
    const dr = (list, key) => list.map(x => row({ id: 'sa-day', p: { d: x.d }, key: `${key}-${x.d}`, title: dayName(x.d), value: `<b class="${scoreTone(x.s)}">${x.s}</b>` }));
    return `${stats([[Math.round(avg(B.best.map(x => x.s))), `your best ${B.k}`, 'good-t'], [Math.round(avg(B.worst.map(x => x.s))), `your worst ${B.k}`, 'bad-t'], [B.days, 'days scored']])}
      ${say(line, 'sb-l')}
      ${group('Best vs worst', B.rows.slice(0, 12).map(r => row({ id: r.go?.[0] === 'hday' ? 'watch' : r.go?.[0], p: r.go?.[0] === 'hday' ? { id: r.go[1].id } : r.go?.[1], key: `sbr-${r.id}`, icon: h(r.i), title: h(r.name), sub: `Best: ${r.fmt(r.a)} · worst: ${r.fmt(r.b)}`, value: strength(r.eff) === 'none' ? '<small class="muted">same</small>' : `<small class="${r.eff > 0 ? 'good-t' : 'bad-t'}">${strength(r.eff)}</small>`, chev: !!r.go })), 'sb-r')}
      ${group(`Your best ${B.k}`, dr(B.best, 'sbb'), 'sb-b')}
      ${group(`Your worst ${B.k}`, dr(B.worst, 'sbw'), 'sb-w')}
      ${note('From your last 30 finished days. "Strong" means the gap is large next to how much that number usually moves.')}
      ${related([['ctx', { m: 'score' }, '🧩', 'What makes a good day'], ['sa-score', null, '📊', 'Your score, 60 days']])}`;
  },
};

/* ---------- the day's questions ---------- */
SCREENS['sa-q'] = {
  title: p => { const d = p.d || today(); return d === today() ? 'About today' : `About ${dayName(d)}`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), qs = questions(d), open = qs.filter(q => !answered(answerOf(d, q.id))).length;
    return `${dayNav('sa-q', d, 'sq-nav')}
      ${qs.length ? say(open ? `${plural(open, 'question')} from what the day's numbers show. Tap what's true; it takes a minute.` : 'All answered. They add up under Your reasons.', 'sq-l') : say('Nothing stood out. A steady day raises no questions.', 'sq-0')}
      ${qs.map(q => qaBlock(d, q)).join('')}
      ${note('Never about the private habit. The words you type stay on this phone while "private notes" is on in Settings.')}
      ${related([['sa-why', null, '💬', 'Your reasons'], ['sa-day', { d }, '🪞', `${dayName(d)} against your usual`]])}`;
  },
};

/* ---------- the reasons that keep coming back ---------- */
SCREENS['sa-why'] = {
  title: () => 'Your reasons',
  render() {
    const R = reasons(90), ks = Object.keys(QL).filter(k => R[k]);
    if (!ks.length) return `${say('Each day raises a few questions from its own numbers: a missed duty, a short night, a habit over cap. Answer them (a tap is enough) and the reasons that keep coming back show up here.', 'sw-e')}${related([['sa-q', { d: today() }, '💬', 'Questions about today']])}`;
    return `${group('90 days', ks.map(k => { const top = Object.entries(R[k].c).sort((a, b) => b[1] - a[1]).slice(0, 3); return row({ id: 'sa-reason', p: { k }, key: `sw-${k}`, icon: QL[k][0], title: QL[k][1], sub: top.length ? top.map(([c, n]) => `${h(c)} ×${n}`).join(' · ') : 'Only your own words so far', value: plural(R[k].n, 'day') }); }), 'sw-l')}
      ${note('The reason that keeps coming back is the one to plan for. Write its fix as a rule under the habit\'s Reduce screen, or as the plan for a trigger.')}`;
  },
};
SCREENS['sa-reason'] = {
  title: p => QL[p.k]?.[1] || 'Reasons',
  render(p) {
    const R = reasons(90)[p.k]; if (!R) return '<div class="empty">No answers yet.</div>';
    const list = Object.entries(R.c).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...list.map(x => x[1])), stealth = S.settings.stealth;
    const hbs = Object.entries(R.hb || {}).map(([id, n]) => [active('habits').find(x => x.id === id), n]).filter(([x]) => visible(x));
    return `${list.length ? card(`<div class="bars">${list.map(([c, n]) => `<div class="r"><span>${h(c)}</span><div class="pbar"><i style="transform:scaleX(${(n / max).toFixed(3)})"></i></div><b class="num">${n}</b></div>`).join('')}</div>`, 'sr-b') : ''}
      ${hbs.length ? group('Which habit', hbs.map(([x, n]) => row({ id: 'watch', p: { id: x.id }, key: `srh-${x.id}`, icon: h(x.icon), title: h(showName(x)), value: n })), 'sr-h') : ''}
      ${group('The days', R.days.map(d => { const ids = Object.keys(peekDay(d)?.qa || {}).filter(id => id.split(':')[0] === p.k); const c = ids.flatMap(id => answerOf(d, id)?.c || []), t = ids.map(id => qaText(d, id)).filter(Boolean).join(' · '); return row({ id: 'sa-day', p: { d }, key: `srd-${d}`, title: dayName(d), sub: [c.map(h).join(', '), t ? (stealth ? '“•••” (open the day to read)' : `“${h(t)}”`) : ''].filter(Boolean).join(' — ') }); }), 'sr-d')}
      ${related([['sa-why', null, '💬', 'All your reasons']])}`;
  },
};

/* ---------- twelve weeks side by side ---------- */
SCREENS['sa-trend'] = {
  title: () => '12 weeks',
  render() {
    const W = weeks12(), cur = W[W.length - 1], old = W[W.length - 5];
    const M = [
      ['score', '⭐', 'Day score', w => w.score, v => String(Math.round(v)), 1, ['sa-score', null]],
      ['duty', '🩺', 'Duty attended', w => w.duty, pctOf, 1, ['sa-duty', null]],
      ['study', '📚', 'Study, the week', w => w.study, dur, 1, ['study', null]],
      ['gym', '🏋️', 'Gym days', w => w.gym, v => String(Math.round(v)), 1, ['gym', null]],
      ['sleep', '😴', 'Sleep a night', w => w.sleep, v => dur(v * 60), 1, ['sleep', null]],
      ['protein', '🍗', 'Protein a day', w => w.protein, v => `${Math.round(v)} g`, 1, ['fuel', null]],
      ['floor', '🧼', 'The Floor', w => w.floor, pctOf, 1, ['floor', null]],
      ['screen', '📱', 'Screens a day', w => w.screen, dur, -1, ['screen', null]],
      ['slips', '🎯', 'Slips a day', w => w.slips, f1, -1, ['caps', null]],
      ['weight', '⚖️', 'Weight', w => w.weight, v => `${f1(v)} kg`, 1, ['weight', null]],
    ];
    const rows = M.map(([k, i, n, val, fmt, good, link]) => {
      const vals = W.map(val), a = cur && cur.n ? val(cur) : null, b = old && old.n ? val(old) : null; if (vals.every(v => v == null)) return '';
      const tone = a == null || b == null || Math.abs(a - b) < 1e-9 ? '' : (a > b) === (good > 0) ? 'good-t' : 'bad-t';
      return row({ id: link[0], p: link[1], key: `st-${k}`, icon: i, title: n, sub: `${mini(vals.map(v => v == null ? 0 : v), good > 0 ? 'var(--accent)' : 'var(--bad)')} ${b == null ? '' : `4 weeks ago ${fmt(b)}`}`, value: `<b class="num ${tone}">${a == null ? '–' : fmt(a)}</b>` });
    });
    return `${say('This week (so far, finished days only) in bold, four weeks ago beside it, and twelve weeks of bars. Green is the right way.', 'st-l')}
      ${group('', rows, 'st-r')}
      ${related([['hours', null, '⏱️', 'Your week, hour by hour'], ['consistency', null, '🗓️', 'Consistency']])}`;
  },
};

/* ---------- duty attendance ---------- */
SCREENS['sa-duty'] = {
  title: () => 'Duty attendance',
  render() {
    const W = dutyLog(90), D = drivers('duty'), bad = D?.ok.filter(s => s.eff < 0 && strength(s.eff) !== 'none') || [], R = reasons(90).duty;
    if (!pgLinked() && !W.rows.length) return card('<p class="small" style="margin:0 0 10px">Duty comes from PG27: plan it there and answer after it.</p><button class="btn sm primary" data-act="s-cloud">Open Settings → Cloud & PG27</button>', 'du-e');
    const L = W.rows.filter(r => r.d <= today()).slice(-42);
    const ctx = r => { const x = fx(r.d), y = fx(addDays(r.d, -1)), bits = []; if (x.sleep != null) bits.push(`${dur(x.sleep * 60)} sleep`); if (x.late >= 30) bits.push(`up ${dur(x.late)} late`); if (y.over) bits.push('over a cap the day before'); if (y.screen >= 120) bits.push(`${dur(y.screen)} screens the day before`); const a = answerOf(r.d, 'duty'); if (a?.c?.length) bits.push(`“${a.c.join(', ')}”`); else if (r.why) bits.push(`PG27: ${PG_WHY[r.why] || r.why}`); return bits.join(' · '); };
    const B = internBalance(), bf = B ? (B.limit ? Math.min(1, B.leaves / B.limit) : B.leaves ? 1 : 0) : 0;
    const lvTxt = B ? (B.leave0 ? `${B.leave0} before + ${B.postLeave} since (counted as present up to ${B.limit}). ` : B.leaves ? `Counted as present up to ${B.limit}. ` : '') : '';
    const mBreak = B?.missed0 ? ` (${B.missed0} before + ${B.postMissed} since)` : '';
    const extTxt = B ? (B.over
      ? B.missed && B.leaveOver
        ? `<b class="bad-t">+${plural(B.over, 'day')} extension</b> (${plural(B.missed, 'missed day')}${mBreak} + ${plural(B.leaveOver, 'extra leave')} over ${B.limit}): ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}.`
        : B.missed
          ? `<b class="bad-t">+${plural(B.over, 'day')} extension</b> from ${plural(B.missed, 'missed day')}${mBreak} (ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}). ${plural(B.left, 'allowed leave')} left.`
          : `<b class="bad-t">+${plural(B.over, 'day')} extension</b> (${plural(B.leaveOver, 'leave')} over ${B.limit}): ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}.`
      : `<b>${plural(B.left, 'allowed leave')} left</b>. No missed days.`) : '';
    const bal = B ? card(`<div class="ib ${B.over ? 'bad' : B.left <= 3 ? 'warn' : 'good'}"><div class="ib-n"><b class="num">${B.leaves}</b><span> of ${B.limit} allowed leaves</span>${B.end && !B.end0 ? `<span class="ib-end">🎓 ends ${fmtDay(B.end)}</span>` : ''}</div>
      <div class="ib-bar"><i style="width:${(bf * 100).toFixed(1)}%"></i>${B.leave0 && B.limit ? `<i class="b0" style="width:${(Math.min(1, B.leave0 / B.limit) * 100).toFixed(1)}%"></i>` : ''}</div>
      <p class="small" style="margin:8px 0 0">${lvTxt}${extTxt}${B.finishBy && B.end ? ` ${B.end <= B.finishBy ? `${plural(Math.round((parseD(B.finishBy) - parseD(B.end)) / 864e5), 'day')} to spare before ${fmtDay(B.finishBy)}.` : `<b class="bad-t">Past your ${fmtDay(B.finishBy)} cut-off.</b>`}` : ''}</p></div>`, 'du-ib') : '';
    return `${countCard()}${bal}${shiftsCard()}${stats([[W.rate == null ? '–' : pct(W.rate), 'attended, 90 days', W.rate >= 0.95 ? 'good-t' : W.rate < 0.85 ? 'bad-t' : 'warn-t'], [W.in, 'on duty'], [W.missed, 'missed', W.missed ? 'bad-t' : ''], [W.streak, 'in a row now']])}
      ${W.missed ? say(`<b class="bad-t">${plural(W.missed, 'missed day')}</b> in 90 days. Each one can extend the internship, so this screen is about the evening before as much as the morning.`, 'du-w') : W.in ? say('No missed duty in 90 days. Keep the evenings before duty the way they are.', 'du-g') : ''}
      ${W.open ? card(`<p class="small" style="margin:0">${plural(W.open, 'duty day')} still without an answer. <a class="link small" href="${pgUrl()}">Answer in PG27 ›</a></p>`, 'du-o') : ''}
      ${L.length ? `${sec('Duty days', 'dud', `last ${L.length}`)}${card(`<div class="du-cells">${L.map(r => `<i class="a-${r.a || 'open'}" title="${fmtDay(r.d)}" ${go('sa-day', { d: r.d })}></i>`).join('')}</div><div class="du-l"><span><i class="a-in"></i>On duty</span><span><i class="a-missed"></i>Missed</span><span><i class="a-leave"></i>Leave</span><span><i class="a-open"></i>No answer</span></div>`, 'du-b')}` : ''}
      ${W.miss.length ? group('The days you missed', W.miss.slice().reverse().map(r => row({ id: 'sa-day', p: { d: r.d }, key: `dm-${r.d}`, icon: '✕', title: dayName(r.d), sub: ctx(r) || 'Tap to see the day' })), 'du-m') : ''}
      ${bad.length ? group('What comes before a missed day', bad.map(s => row({ id: 'factor', p: { m: 'duty', f: s.F.id }, key: `dd-${s.F.id}`, icon: s.F.i, title: s.F.n, sub: `${s.F.yes}: ${pctOf(s.a)} attended · ${s.F.no.toLowerCase()}: ${pctOf(s.b)}` })), 'du-f') : ''}
      ${R ? group('Your reasons', Object.entries(R.c).sort((a, b) => b[1] - a[1]).map(([c, n]) => row({ id: 'sa-reason', p: { k: 'duty' }, key: `dr-${c}`, title: h(c), value: n })), 'du-r') : ''}
      ${note(`Attendance = days on duty out of days answered "on duty" or "missed" in PG27. Leave doesn't count against you. Sleep under ${f1(SG() - 1)} h the night before is the commonest thing to watch.`)}
      ${related([['rot', null, '🗂️', 'Rotations', rotLine() || 'Your postings and dates'], ['ctx', { m: 'duty' }, '🧩', 'Everything against attendance'], ['sa-why', null, '💬', 'Your reasons']])}`;
  },
};
// From the Night Debrief: straight to the day's questions.
ACT['db-qs'] = el => { closeSheet(); goTo('insights', 'sa-q', { d: el.dataset.d || today() }); };
export const _s = { DOW, toast };
