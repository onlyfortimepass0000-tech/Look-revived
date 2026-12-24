// In-memory fake of the daily-ledger sheet (same layout as the real MASTER tab) that runs the real src/ledger.gs.
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync(new URL('../src/ledger.gs', import.meta.url), 'utf8');
const HEAD = ['', 'PARTICULAR', 'PARTICULAR2', 'SUYOG(SY)', 'VICKY(VP)', 'PRAMOD(PJ)', 'RAINA(RV)', 'AMRUTA(AP)', 'SANITIZE', 'SERVICE', '', 'GPAY/CC', 'CASH', 'TIPS', 'TIPS', 'BALANCE NAME', 'PH NO', 'BALANCE'];
const slot = i => { const m = 630 + Math.floor(i / 2) * 30, h = Math.floor(m / 60); return (h % 12 || 12) + '.' + String(m % 60).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
function mkTab(name) { const g = [HEAD.slice()]; for (let i = 0; i < 42; i++) { const r = Array(18).fill(''); r[0] = i === 0 ? '10:30 AM' : slot(i); r[9] = 0; r[13] = 0; r[14] = 0; g.push(r); } return { name, g, notes: {} }; }
class Rng { constructor(t, r1, c1, r, c) { Object.assign(this, { t, r1, c1, r, c }); }
  getValues() { return Array.from({ length: this.r }, (_, i) => Array.from({ length: this.c }, (_, j) => (this.t.g[this.r1 - 1 + i] || [])[this.c1 - 1 + j] ?? '')); }
  getNotes() { return Array.from({ length: this.r }, (_, i) => [this.t.notes[this.r1 + i + ':' + this.c1] || '']); }
  setValue(v) { (this.t.g[this.r1 - 1] ||= Array(18).fill(''))[this.c1 - 1] = v; return this; }
  clearContent() { return this.setValue(''); } setNote(n) { this.t.notes[this.r1 + ':' + this.c1] = n; } clearNote() { delete this.t.notes[this.r1 + ':' + this.c1]; } }
export function makeSheet(names) {
const tabs = names.map(mkTab);
const ctxToday = { v: '2026-12-12' };
const sheetObj = t => ({ getName: () => t.name, copyTo: () => { const n = mkTab('Copy of ' + t.name); tabs.push(n); return { setName: nm => { n.name = nm; return sheetObj(n); } }; }, getLastColumn: () => 18, getRange: (r, c, rr = 1, cc = 1) => new Rng(t, r, c, rr, cc) });
const SA = { getActiveSpreadsheet: () => ({ getSheets: () => tabs.map(sheetObj), setActiveSheet: () => { }, moveActiveSheet: () => { }, getSheetByName: n => { const t = tabs.find(x => x.name === n); return t && sheetObj(t); } }) };
const ctx = { Utilities: { formatDate: () => ctxToday.v }, SpreadsheetApp: SA, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) }, ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 1 } } };
vm.createContext(ctx); vm.runInContext(src, ctx);
  return { tabs, ctx, today: ctxToday };
}
