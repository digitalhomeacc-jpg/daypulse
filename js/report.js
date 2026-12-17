// The weekly report: one A4 page (or two) of the last 7 days, as a PDF to keep or send. Built from the
// same numbers as the rest of the app; the private habit and anything named like it stay out.
// In DoctorMe the iPhone paginates it and opens the share sheet; in a browser it prints.
import { S, today, addDays, fmtDay, dur, protein, water, h, peekDay } from './core.js';
import { paint } from './ledger.js';
import { sleepHours, pgDay } from './pg27.js';
import { tasksOn, isDone, timerOf, stepsSrc } from './tasks.js';
import { setsOn } from './body.js';
import { score } from './analysis.js';
import { studyWeek } from './coach.js';
import { isPriv, saved } from './ai.js';

function dayRow(d) {
  // Skipped to-dos ("not today") are neither done nor open: left out of the count.
  const P = paint(d), sl = sleepHours(d), sk = peekDay(d)?.c || {}, T = tasksOn(d).filter(x => x.kind !== 'rep' && !timerOf(x.it)?.vault && !isPriv(x.name) && !sk[`x:${x.key}`]);
  return { d, sc: score(d)?.v ?? null, st: P.totals.study || 0, sl: sl ? Math.round(sl.h * 60) : null, gym: setsOn(d), gm: P.totals.gym || 0,
    steps: stepsSrc(d).v || 0, p: Math.round(protein(d)), w: water(d), ok: T.filter(x => isDone(d, x.key)).length, n: T.length, un: P.unmapped || 0, duty: pgDay(d)?.duty?.mins || P.totals.duty || 0 };
}
// zero: a real 0 counts (a day score of 0); otherwise 0 means not measured.
const avg = (L, k, zero = false) => { const v = L.map(x => x[k]).filter(x => x != null && (zero || x > 0)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export function weekReport(end = today()) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6)), R = days.map(dayRow), W = studyWeek(end);
  const st = R.reduce((a, x) => a + x.st, 0), maxSt = Math.max(60, ...R.map(x => x.st));
  const sl = avg(R, 'sl'), steps = avg(R, 'steps'), p = avg(R, 'p'), sc = avg(R, 'sc', true), ok = R.reduce((a, x) => a + x.ok, 0), n = R.reduce((a, x) => a + x.n, 0);
  const gymDays = R.filter(x => x.gym || x.gm >= 20).length, sets = R.reduce((a, x) => a + x.gym, 0), duty = R.reduce((a, x) => a + x.duty, 0);
  const best = R.filter(x => x.sc != null).sort((a, b) => b.sc - a.sc)[0], worst = R.filter(x => x.sc != null).sort((a, b) => a.sc - b.sc)[0];
  const goalP = +S.settings.proteinGoal || 140, goalSl = (+S.settings.sleepGoal || 7.5) * 60;
  const tile = (k, v, s) => `<td class="t"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s || ''}</div></td>`;
  const review = saved(end, 'week')?.text;
  const lines = [];
  if (best && worst && best.d !== worst.d) lines.push(`Best day ${fmtDay(best.d)} (score ${best.sc}); hardest ${fmtDay(worst.d)} (${worst.sc}).`);
  if (sl) lines.push(`Sleep averaged ${dur(Math.round(sl))}${sl < goalSl - 20 ? `, ${dur(Math.round(goalSl - sl))} under your ${dur(goalSl)} goal` : ''}.`);
  lines.push(`Study ${dur(st)} against a weekly goal of ${dur(W.goal)}${st >= W.goal ? ': goal met' : ''}.`);
  if (p) lines.push(`Protein averaged ${Math.round(p)} g of ${goalP} g.`);
  const unacc = R.reduce((a, x) => a + x.un, 0); if (unacc >= 120) lines.push(`${dur(unacc)} awake wasn't accounted for across the week.`);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DayPulse week ${days[0]}</title><style>
    body { font: 11pt -apple-system, Helvetica, Arial, sans-serif; color: #111; margin: 0; }
    h1 { font-size: 20pt; margin: 0 0 2pt; } .sub { color: #666; margin: 0 0 14pt; }
    table { border-collapse: collapse; width: 100%; } .tiles td.t { border: 1px solid #ddd; padding: 8pt; width: 25%; vertical-align: top; }
    .k { color: #666; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .5pt; } .v { font-size: 16pt; font-weight: 700; margin: 2pt 0; } .s { color: #666; font-size: 9pt; }
    h2 { font-size: 12pt; margin: 18pt 0 6pt; } .days th { text-align: left; font-size: 8.5pt; color: #666; border-bottom: 1px solid #ccc; padding: 4pt; }
    .days td { padding: 5pt 4pt; border-bottom: 1px solid #eee; font-size: 10pt; } .bar { background: #4cc9c0; height: 8pt; border-radius: 2pt; }
    .num { text-align: right; } p { margin: 4pt 0; line-height: 1.45; } .foot { color: #888; font-size: 8.5pt; margin-top: 18pt; }
  </style></head><body>
  <h1>Your week</h1><p class="sub">${fmtDay(days[0])} – ${fmtDay(days[6])} · DayPulse</p>
  <table class="tiles"><tr>${tile('Study', dur(st), `goal ${dur(W.goal)}`)}${tile('Sleep', sl ? dur(Math.round(sl)) : '–', 'a night, from your Watch')}${tile('Gym', `${gymDays} days`, `${sets} sets`)}${tile('Day score', sc != null ? Math.round(sc) : '–', 'average')}</tr>
  <tr>${tile('Steps', steps ? Math.round(steps).toLocaleString('en-IN') : '–', 'a day')}${tile('Protein', p ? `${Math.round(p)} g` : '–', `a day · goal ${goalP} g`)}${tile('To-dos', n ? `${ok}/${n}` : '–', n ? `${Math.round(ok / n * 100)}% done` : '')}${tile('Duty', duty ? dur(duty) : '–', 'in hospital')}</tr></table>
  <h2>Day by day</h2>
  <table class="days"><tr><th>Day</th><th>Study</th><th></th><th class="num">Sleep</th><th class="num">Gym</th><th class="num">Steps</th><th class="num">Protein</th><th class="num">To-dos</th><th class="num">Score</th></tr>
  ${R.map(x => `<tr><td>${fmtDay(x.d)}</td><td>${dur(x.st)}</td><td style="width:22%"><div class="bar" style="width:${Math.round(x.st / maxSt * 100)}%"></div></td><td class="num">${x.sl ? dur(x.sl) : '–'}</td><td class="num">${x.gym ? `${x.gym} sets` : x.gm ? dur(x.gm) : '–'}</td><td class="num">${x.steps ? x.steps.toLocaleString('en-IN') : '–'}</td><td class="num">${x.p || '–'}</td><td class="num">${x.n ? `${x.ok}/${x.n}` : '–'}</td><td class="num">${x.sc ?? '–'}</td></tr>`).join('')}</table>
  <h2>What the week says</h2>${lines.map(l => `<p>${h(l)}</p>`).join('')}
  ${review ? `<h2>Coach</h2>${review.split(/\n+/).map(l => `<p>${h(l)}</p>`).join('')}` : ''}
  <p class="foot">Made by DayPulse on ${fmtDay(today())}.</p></body></html>`;
  return { html, name: `DayPulse week ${days[0]}.pdf` };
}

export function shareReport(end = today()) {
  const { html, name } = weekReport(end), H = window.webkit?.messageHandlers?.dm;
  if (H) { try { H.postMessage({ t: 'pdf', d: { html, name } }); return true; } catch { /* fall through */ } }
  const w = window.open('', '_blank'); if (!w) return false;
  w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300); return true;
}
