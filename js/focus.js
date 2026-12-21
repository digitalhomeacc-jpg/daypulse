// Focus mode and the two-minute start: the to-do's timer starts (in its mini plan when there is one)
// and the one timer screen, the Cockpit, opens on it. "Just 2 minutes" shows a two-minute ring
// there: when it's up, stopping is fine, and keeping going is better.
import { today } from './core.js';
import { ACT, commit } from './act.js';
import { taskBy, liveTask, startTask, isDone, runner } from './tasks.js';

export function openFocus(key, two = false) {
  const d = today(); if (!key || !taskBy(d, key)) return;
  const lt = liveTask();
  if (lt?.key !== key) { if (isDone(d, key)) return; if (runner.run) runner.run(key, { quiet: true }); else startTask(key); commit(); }
  if (!liveTask() && !runner.info?.()) return;
  runner.cockpit?.({ two: !!two });
}
ACT['tk-focus'] = el => openFocus(el.dataset.k || liveTask()?.key);
