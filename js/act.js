// Tap and input handlers, registered by each view; main.js routes every event here.
import { save } from './core.js';
export const ACT = {}, INPUT = {}, CHANGE = {};
export const app = { render() {}, go() {} };
export const commit = () => { save(); app.render(); };
