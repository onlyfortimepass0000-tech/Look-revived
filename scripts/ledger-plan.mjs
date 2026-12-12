// Prints the Sheets batchUpdate requests for step N of a scripted scenario (used to replay the real script's writes onto a real test tab).
import { makeSheet } from './ledger-harness.mjs';
const SHEET_ID = 999000111, DATE = '2026-12-28';
const B = o => ({ id: 'T1', date: DATE, start: 630, name: 'Aarav Shah', phone: '9820012345', svc: 'HC', staff: 'Vicky', collected: 340, disp: 60, paid: 340, method: 'upi', due: 0, ...o });
const steps = [
  ['put', B()],
  ['put', B({ id: 'T2', name: 'Meera K', svc: 'TH', staff: 'Raina', collected: 80, disp: 0, paid: 80, method: 'cash' })],
  ['put', B({ id: 'T3', name: 'Zed Khan', svc: 'HW & COL', staff: 'Pramod', collected: 1000, disp: 60, paid: 1100, method: 'upi' })],
  ['put', B({ staff: 'Pramod', collected: 700, disp: 120, paid: 500, due: 200, method: 'cash' })],
  ['put', B({ staff: 'Pramod', collected: 700, disp: 120, paid: 700, due: 0, method: 'cash' })],
  ['del', B({ id: 'T2' })],
  ['del', B()],
  ['del', B({ id: 'T3' })],
];
const n = +process.argv[2];
const { tabs, ctx } = makeSheet(['28/12 (MON)']); const T = tabs[0];
let before;
for (let i = 0; i < n; i++) { before = JSON.parse(JSON.stringify({ g: T.g, notes: T.notes })); const r = ctx.doPost({ postData: { contents: JSON.stringify({ v: 3, items: [{ op: steps[i][0], b: steps[i][1] }] }) } }).s; if (i === n - 1) console.error(steps[i][0], steps[i][1].id, '->', r); }
const reqs = [];
for (let r = 0; r < T.g.length; r++) for (let c = 0; c < 18; c++) {
  const a = before.g[r][c], b = T.g[r][c];
  if (a !== b && ![9, 13, 14].includes(c)) { const v = b === '' ? {} : typeof b === 'number' ? { userEnteredValue: { numberValue: b } } : { userEnteredValue: { stringValue: String(b) } }; reqs.push({ updateCells: { start: { sheetId: SHEET_ID, rowIndex: r, columnIndex: c }, rows: [{ values: [v] }], fields: 'userEnteredValue' } }); }
}
for (const k of new Set([...Object.keys(before.notes), ...Object.keys(T.notes)])) if (before.notes[k] !== T.notes[k]) { const [row, col] = k.split(':').map(Number); reqs.push({ updateCells: { start: { sheetId: SHEET_ID, rowIndex: row - 1, columnIndex: col - 1 }, rows: [{ values: [T.notes[k] ? { note: T.notes[k] } : {}] }], fields: 'note' } }); }
console.log(JSON.stringify(reqs));
console.error('grid now:', JSON.stringify(T.g.slice(1, 6).map((r, i) => [i + 2, r[1], r[3], r[4], r[5], r[6], r[7], r[8], r[11], r[12], r[15], r[16], r[17]])));
