// Leaderboard. A racer who finishes 1st, 2nd or 3rd gets 3, 2 or 1 points under the name they typed on the phone.
// Earned points stay in this browser (the big screen). A family pack can add starting scores, kept apart
// so that loading the pack again never adds them twice.
export const POINTS = [3, 2, 1];

const KEY = 'jr-scores';
const id = (name) => name.trim().toLowerCase();
let start = [];
let earned = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) return s; } catch {} return []; })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(earned)); } catch {} };

export function setStart(list) { start = list; }
export function addPoints(name, pts) {
  const e = earned.find((x) => id(x.name) === id(name));
  if (e) e.pts += pts; else earned.push({ name, pts });
  save();
}
export function board() {
  const rows = start.map((x) => ({ ...x }));
  for (const e of earned) {
    const r = rows.find((x) => id(x.name) === id(e.name));
    if (r) r.pts += e.pts; else rows.push({ ...e });
  }
  return rows.sort((a, b) => b.pts - a.pts);
}
export function resetScores() { earned = []; save(); }
