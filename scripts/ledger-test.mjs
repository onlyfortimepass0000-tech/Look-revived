// Runs src/ledger.gs against the in-memory daily-ledger fake.
import assert from 'node:assert/strict';
import { makeSheet } from './ledger-harness.mjs';
const { tabs, ctx, today } = makeSheet(['MASTER ', '11/12 (FRI)', '12/12 (SAT)']);
const post = items => ctx.doPost({ postData: { contents: JSON.stringify({ v: 3, items }) } }).s;
const B = (o) => ({ id: 'LR-1', date: '2026-12-12', start: 630, name: 'Aarav Shah', phone: '9820012345', svc: 'HC', staff: 'Vicky', collected: 340, disp: 60, paid: 340, method: 'upi', due: 0, ...o });
const T = tabs[2], cell = (r, c) => T.g[r - 1][c];
assert.equal(ctx.lrTabName('2026-12-12'), '12/12 (SAT)'); assert.equal(ctx.lrTabName('2026-12-01'), '1/12 (TUE)');
assert.equal(ctx.lrMin('7.30-45 PM'), 19 * 60 + 30); assert.equal(ctx.lrMin('2;30PM'), 870); assert.equal(ctx.lrMin(0.4375), 630); assert.equal(ctx.lrMin('12.00 PM'), 720);
// 1. a haircut at 10:30 lands in row 2 (first 10:30 slot)
assert.match(post([{ op: 'put', b: B() }]), /^ok 1/);
assert.equal(cell(2, 1), 'Aarav Shah - HC - VP'); assert.equal(cell(2, 4), 280); assert.equal(cell(2, 8), 60); assert.equal(cell(2, 11), 340); assert.equal(cell(2, 12), '');
assert.equal(cell(2, 9), 0, 'formula column J untouched'); assert.equal(T.notes['2:2'].startsWith('LR:LR-1'), true);
// 2. a second booking at the same time takes row 3; a third goes to the next free row (row 4, the 11.00 slot)
post([{ op: 'put', b: B({ id: 'LR-2', name: 'Meera', staff: 'Raina', svc: 'TH', collected: 80, disp: 0, paid: 80, method: 'cash' }) }]);
assert.equal(cell(3, 1), 'Meera - TH - RV'); assert.equal(cell(3, 6), 80); assert.equal(cell(3, 12), 80); assert.equal(cell(3, 11), '');
post([{ op: 'put', b: B({ id: 'LR-3', name: 'Zed', start: 630 }) }]); assert.equal(cell(4, 1), 'Zed - HC - VP');
// 3. re-collect with a different amount/stylist/method updates the SAME row and clears the old cells
post([{ op: 'put', b: B({ staff: 'Pramod', collected: 700, disp: 120, paid: 500, due: 200, method: 'cash' }) }]);
assert.equal(cell(2, 4), '', 'old stylist cell cleared'); assert.equal(cell(2, 5), 580); assert.equal(cell(2, 8), 120); assert.equal(cell(2, 11), ''); assert.equal(cell(2, 12), 500);
assert.equal(cell(2, 15), 'Aarav Shah'); assert.equal(cell(2, 16), '9820012345'); assert.equal(cell(2, 17), 200); assert.equal(cell(2, 1), 'Aarav Shah - HC - PJ');
// 4. paying the balance (re-collect with due 0) clears the balance cells
post([{ op: 'put', b: B({ staff: 'Pramod', collected: 700, disp: 120, paid: 700, due: 0, method: 'cash' }) }]); assert.equal(cell(2, 17), ''); assert.equal(cell(2, 15), '');
// 5. undo (del) clears only this booking's row and its note
assert.match(post([{ op: 'del', b: B() }]), /^ok/); assert.equal(cell(2, 1), ''); assert.equal(cell(2, 5), ''); assert.equal(cell(2, 12), ''); assert.equal(T.notes['2:2'], undefined); assert.equal(cell(3, 1), 'Meera - TH - RV', 'neighbour untouched');
// 6. a booking at 2pm goes to the 2.00 PM rows; a row someone typed by hand is never overwritten
// a row someone typed by hand is never overwritten
const r2 = T.g.findIndex((r, i) => i > 0 && r[0] === '2.00 PM'); T.g[r2][1] = 'typed by hand';
post([{ op: 'put', b: B({ id: 'LR-4', start: 840, name: 'Late' }) }]); assert.equal(T.g[r2][1], 'typed by hand'); assert.equal(T.g[r2 + 1][1], 'Late - HC - VP');
// 7. errors: unknown stylist, no stylist, missing day tab (Monday), full-day safety
assert.match(post([{ op: 'put', b: B({ id: 'x', staff: 'Nobody' }) }]), /^err:.*not a stylist column/);
assert.match(post([{ op: 'put', b: B({ id: 'x', staff: null }) }]), /^err:.*no stylist/);
const nTabs = tabs.length; assert.match(post([{ op: 'test', b: B({ id: 'x', date: '2026-12-14' }) }]), /^ok 1/); assert.equal(tabs.length, nTabs, 'a test never creates a tab');
assert.match(post([{ op: 'del', b: B({ id: 'x', date: '2026-12-14' }) }]), /^ok/); assert.equal(tabs.length, nTabs, 'a delete never creates a tab');
assert.match(post([{ op: 'put', b: B({ id: 'mon', date: '2026-12-14', name: 'Monday' }) }]), /^ok 1/); assert.equal(tabs.length, nTabs + 1, 'a missing day gets a new tab from MASTER'); assert.equal(tabs[tabs.length - 1].name, '14/12 (MON)'); assert.ok(tabs[tabs.length - 1].g.some(r => r[1] === 'Monday - HC - VP'));
// 7b. planned (confirmed) booking: only the name goes on the page; Done fills the money into the SAME row; coins are noted
post([{ op: 'put', b: B({ id: 'PL-1', start: 900, name: 'Planned P', collected: 0, disp: 0, paid: 0, due: 0, planned: true }) }]);
const pr = T.g.findIndex(r => r[1] === 'Planned P - HC - VP'); assert.ok(pr > 0, 'planned name placed'); assert.equal(T.g[pr][4], '', 'no money yet'); assert.equal(T.g[pr][8], '');
post([{ op: 'put', b: B({ id: 'PL-1', start: 900, name: 'Planned P', coins: 100 }) }]); assert.equal(T.g[pr][1], 'Planned P - HC - VP (coins 100)', 'same row, coins noted'); assert.ok(T.g[pr][4] > 0, 'money filled');
post([{ op: 'put', b: B({ id: 'PL-1', start: 900, name: 'Planned P', collected: 0, disp: 0, paid: 0, due: 0, planned: true }) }]); assert.equal(T.g[pr][1], 'Planned P - HC - VP'); assert.equal(T.g[pr][4], '', 'undo back to planned clears the money');
post([{ op: 'del', b: B({ id: 'PL-1' }) }]); assert.equal(T.g[pr][1], '', 'cancelled -> removed');
// 8. deleting something never placed is fine; a test op writes nothing
assert.match(post([{ op: 'del', b: B({ id: 'never' }) }]), /^ok/);
const before = JSON.stringify(T.g); assert.match(post([{ op: 'test', b: B({ id: 'LR-T' }) }]), /^ok 1/); assert.equal(JSON.stringify(T.g), before);
// 9. a name that starts with = cannot become a formula
post([{ op: 'put', b: B({ id: 'LR-5', start: 1200, name: '=HYPERLINK("x")' }) }]); assert.ok(!T.g.some(r => String(r[1]).startsWith('=')));
// 10. the ledger fills up -> clear error instead of overwriting
for (let i = 0; i < 45; i++) post([{ op: 'put', b: B({ id: 'F' + i, start: 700, name: 'F' + i }) }]);
assert.match(post([{ op: 'put', b: B({ id: 'F99', start: 700 }) }]), /no free row/);
console.log('ledger.gs: all checks passed');

// opening the sheet makes today's page when it is missing (once only)
const before2 = tabs.length; today.v = '2027-01-05'; ctx.onOpen(); assert.equal(tabs.length, before2 + 1); assert.ok(tabs.some(x => x.name === '5/1 (TUE)')); ctx.onOpen(); assert.equal(tabs.length, before2 + 1);
console.log('ledger.gs: open-today check passed');
