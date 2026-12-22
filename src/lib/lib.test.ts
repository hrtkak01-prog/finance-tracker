import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonths, diffDays, dueOn, monthsBetween, ordinal, todayStr } from './dates';
import { balances, budgetFor, debtList, goalProgress, heldQty, holdings, monthStats, needsWantsSave, netWorth, occurrences, rebalanceSuggestion, totalEmi } from './derive';
import { insights } from './insights';
import { planNotifications } from './notify';
import { addTxn, deleteAccount, deleteCategory, moveBudget, payEmi, recordSalary, removeTxn } from './mutations';
import { exportBackup, migrate, parseBackup } from './persist';
import { adjustSplit } from './split';
import { amortByYear, cardMin, emiCalc, monthsLeft, orderByApr, orderByBalance, prepayEffect, principalPart, simulatePayoff, type Debt } from './finance';
import { fmt, fmtQty, fmtShort, groupDigits, parseAmount } from './money';
import { makeSample } from './sample';
import { emptyState } from './defaults';
import type { Trade } from './types';

test('money formatting uses Indian grouping and handles negatives', () => {
  assert.equal(groupDigits('1234567', true), '12,34,567');
  assert.equal(groupDigits('1234567', false), '1,234,567');
  assert.equal(fmt(123456), '₹1,23,456');
  assert.equal(fmt(-2500), '−₹2,500');
  assert.equal(fmt(1999.5, 'USD'), '$2,000');
  assert.equal(fmt(12.5), '₹12.50');
  assert.equal(fmt(1500, 'INR', { sign: true }), '+₹1,500');
  assert.equal(fmt(0.001), '₹0');
  assert.equal(fmtShort(409000), '₹4.09 L');
  assert.equal(fmtShort(25000000), '₹2.50 Cr');
  assert.equal(parseAmount('₹1,23,456.50'), 123456.5);
  assert.equal(parseAmount('1.2.3'), 1.23);
  assert.equal(parseAmount(''), 0);
  assert.equal(fmtQty(0.0120000), '0.012');
  assert.equal(fmtQty(25), '25');
});

test('date helpers', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-03', -15), '2024-12');
  assert.equal(monthsBetween('2026-12', '2028-02'), 14);
  assert.equal(dueOn('2026-02', 31), '2026-02-28');
  assert.equal(dueOn('2028-02', 30), '2028-02-29');
  assert.equal(diffDays('2026-12-25', '2026-12-20'), 5);
  assert.equal(diffDays('2027-01-02', '2026-12-31'), 2);
  assert.equal(ordinal(1), '1st');
  assert.equal(ordinal(12), '12th');
  assert.equal(ordinal(23), '23rd');
  assert.equal(todayStr(new Date(2026, 11, 20, 23, 59)), '2026-12-20');
});

test('EMI maths', () => {
  const emi = emiCalc(500000, 10, 60);
  assert.ok(Math.abs(emi - 10623.52) < 0.5, `got ${emi}`);
  assert.equal(emiCalc(12000, 0, 12), 1000);
  assert.equal(monthsLeft(500000, 10, emi), 60);
  assert.equal(monthsLeft(100000, 12, 500), 999);
  assert.equal(monthsLeft(0, 12, 500), 0);
  const rows = amortByYear(500000, 10, emi, 10);
  assert.equal(rows.length, 5);
  assert.ok(rows[4].balance < 1);
  const base = prepayEffect(500000, 10, emi, 0);
  const faster = prepayEffect(500000, 10, emi, 5000);
  assert.ok(faster.months < base.months && faster.interest < base.interest);
  assert.equal(principalPart(100000, 12, 1500), 500);
  assert.equal(principalPart(100, 12, 1500), 100);
  assert.equal(cardMin(0), 0);
  assert.equal(cardMin(50), 50);
  assert.equal(cardMin(24860), 1243);
});

test('debt payoff: avalanche never pays more interest than snowball, extra helps', () => {
  const debts: Debt[] = [
    { id: 'a', name: 'Card', balance: 80000, apr: 42, kind: 'card' },
    { id: 'b', name: 'Personal', balance: 140000, apr: 14.5, kind: 'loan', emi: 9800 },
    { id: 'c', name: 'Car', balance: 400000, apr: 9.2, kind: 'loan', emi: 14200 },
    { id: 'd', name: 'Phone', balance: 20000, apr: 0, kind: 'loan', emi: 3500 },
  ];
  const av = simulatePayoff(debts, orderByApr(debts), 10000);
  const sn = simulatePayoff(debts, orderByBalance(debts), 10000);
  assert.ok(av.interest <= sn.interest + 1);
  const none = simulatePayoff(debts, orderByApr(debts), 0);
  assert.ok(av.months < none.months && av.interest < none.interest);
  assert.equal(Object.keys(av.cleared).length, 4);
  assert.deepEqual(orderByApr(debts), ['a', 'b', 'c', 'd']);
  assert.deepEqual(orderByBalance(debts), ['d', 'a', 'b', 'c']);
  assert.equal(simulatePayoff([], [], 0).months, 0);
});

test('holdings use average cost, realise profit on sells and count rewards at zero cost', () => {
  const t = (side: Trade['side'], qty: number, price: number, fee = 0, date = '2026-01-01'): Trade => ({ id: `${side}${qty}${price}${date}`, asset: 'crypto', symbol: 'ETH', name: 'Ethereum', side, qty, price, fee, date });
  const trades = [t('buy', 1, 100, 0, '2026-01-01'), t('buy', 1, 200, 0, '2026-01-02'), t('sell', 1, 300, 10, '2026-01-03'), t('reward', 0.5, 0, 0, '2026-01-04')];
  const h = holdings(trades, {}, 'crypto');
  assert.equal(h.rows.length, 1);
  const eth = h.rows[0];
  assert.equal(eth.qty, 1.5);
  assert.equal(eth.cost, 150); // 300 paid, 150 sold off at avg 150
  assert.equal(h.realised, 300 - 10 - 150);
  assert.equal(eth.price, 300); // a free reward does not reset the last known price
  const priced = holdings(trades, { 'crypto:ETH': { price: 400, at: '2026-01-05' } }, 'crypto');
  assert.equal(priced.rows[0].value, 600);
  assert.equal(priced.rows[0].pl, 450);
  assert.equal(heldQty(trades, 'crypto', 'eth'), 1.5);
  assert.equal(holdings(trades, {}, 'stock').rows.length, 0);
  // selling more than you hold cannot make quantity negative
  const over = holdings([t('buy', 1, 100), t('sell', 5, 120)], {}, 'crypto');
  assert.equal(over.rows.length, 0);
});

test('balances treat cards as debt and transfers into a card as payments', () => {
  const s = emptyState('2026-12-01');
  s.accounts = [
    { id: 'b', name: 'Bank', kind: 'bank', opening: 1000 },
    { id: 'c', name: 'Card', kind: 'card', opening: 400, limit: 5000 },
  ];
  s.txns = [
    { id: '1', date: '2026-12-01', type: 'expense', amount: 100, accountId: 'c', categoryId: 'cat_dining', note: '' },
    { id: '2', date: '2026-12-02', type: 'transfer', amount: 300, accountId: 'b', toAccountId: 'c', note: '' },
    { id: '3', date: '2026-12-03', type: 'income', amount: 50, accountId: 'b', note: '' },
    { id: '4', date: '2026-12-03', type: 'invest', amount: 150, accountId: 'b', note: '' },
  ];
  const b = balances(s);
  assert.equal(b.b, 1000 - 300 + 50 - 150);
  assert.equal(b.c, -400 - 100 + 300);
  const nw = netWorth(s);
  assert.equal(nw.cardDebt, 200);
  assert.equal(nw.net, 600 - 200);
});

test('goal progress', () => {
  const g = goalProgress({ id: 'g', name: 'Trip', target: 60000, saved: 30000, deadline: '2027-04', icon: 'plane', plan: 6000 }, '2026-12');
  assert.equal(g.months, 4);
  assert.equal(g.need, 7500);
  assert.equal(g.pct, 50);
  assert.equal(g.onTrack, false);
  const late = goalProgress({ id: 'g', name: 'Old', target: 1000, saved: 100, deadline: '2026-01', icon: 'plane', plan: 0 }, '2026-12');
  assert.equal(late.months, 1);
});

for (const today of ['2026-12-20', '2026-12-01', '2026-12-03', '2027-01-31', '2028-03-15', '2026-02-28']) {
  test(`sample data is coherent on ${today}`, () => {
    const s = makeSample(today);
    const bal = balances(s);
    assert.ok(Math.abs(bal.acc_salary - 84320) < 0.01);
    assert.ok(Math.abs(bal.acc_savings - 345000) < 0.01);
    assert.ok(Math.abs(bal.acc_rewards + 24860) < 0.01);
    assert.ok(s.txns.every((t) => t.date <= today), 'no transaction in the future');
    assert.ok(s.txns.every((t) => t.amount > 0));
    assert.ok(s.txns.every((t) => bal[t.accountId] !== undefined && (!t.toAccountId || bal[t.toAccountId] !== undefined)));
    const split = Object.values(s.salary.split).reduce((a, b) => a + b, 0);
    assert.equal(split, 100);

    const occ = occurrences(s, today);
    assert.equal(occ.filter((o) => o.overdue).length, 0, 'nothing overdue in a fresh sample');
    assert.ok(occ.some((o) => !o.paid && o.days >= 0), 'something upcoming');
    assert.ok(occ.every((o) => o.days <= 45));
    // each occurrence key is unique
    assert.equal(new Set(occ.map((o) => o.key)).size, occ.length);

    const nw = netWorth(s);
    assert.ok(nw.stocks > 0 && nw.crypto > 0 && nw.debt > 0 && nw.net > 0);
    const nws = needsWantsSave(s, today.slice(0, 7));
    assert.ok(nws.needs > 0 && nws.income > 0);
    const stats = monthStats(s.txns, addMonths(today.slice(0, 7), -1));
    assert.ok(stats.income === 150000);
  });
}

test('sample budget has an over-spent category and a workable rebalance', () => {
  const s = makeSample('2026-12-20');
  const b = budgetFor(s, '2026-12');
  const shopping = b.rows.find((r) => r.cat.id === 'cat_shopping')!;
  assert.equal(shopping.status, 'over');
  assert.ok(b.rows.some((r) => r.status === 'watch'), 'one category near its cap');
  const sug = rebalanceSuggestion(b.rows);
  assert.ok(sug);
  assert.equal(sug.to.id, 'cat_shopping');
  assert.ok(sug.amount >= shopping.spent - shopping.cap);
  // applying the suggestion removes the overspend
  s.budgetAdj['2026-12'] = { [sug.from.id]: -sug.amount, [sug.to.id]: sug.amount };
  const after = budgetFor(s, '2026-12');
  assert.notEqual(after.rows.find((r) => r.cat.id === 'cat_shopping')!.status, 'over');
  assert.equal(after.totalCap, b.totalCap);
});

test('reminders: overdue appears only after tracking started, paid items go quiet, month ends are clamped', () => {
  const s = emptyState('2026-12-01');
  s.reminders = [{ id: 'r', title: 'Rent', amount: 20000, kind: 'bill', repeat: 'monthly', dueDay: 31 }];
  let occ = occurrences(s, '2026-12-20');
  assert.ok(occ.find((o) => o.due === '2026-12-31'));
  assert.ok(occ.find((o) => o.due === '2027-01-31'), 'January is within the 45-day horizon');
  assert.ok(occ.find((o) => o.due === '2027-02-28') === undefined, 'February is beyond it');
  // before tracking started: not overdue
  assert.equal(occ.filter((o) => o.overdue).length, 0);
  occ = occurrences(s, '2027-02-10');
  const jan = occ.find((o) => o.due === '2027-01-31')!;
  assert.ok(jan.overdue && jan.days === -10);
  s.paid[jan.key] = true;
  occ = occurrences(s, '2027-02-10');
  assert.equal(occ.find((o) => o.due === '2027-01-31'), undefined, 'last month, already paid: gone');
  assert.ok(occ.find((o) => o.due === '2027-02-28'));
  // muted reminders still appear but without an alert
  s.muted.r = true;
  assert.ok(occurrences(s, '2027-02-10').every((o) => !o.alert));
});

test('card and loan reminders follow the balance', () => {
  const s = emptyState('2026-12-01');
  s.accounts = [{ id: 'c', name: 'Card', kind: 'card', opening: 20000, limit: 100000, dueDay: 25 }];
  s.loans = [{ id: 'l', name: 'Car', principal: 100000, outstanding: 50000, apr: 10, emi: 5000, dueDay: 8, accountId: undefined }];
  let occ = occurrences(s, '2026-12-20');
  const card = occ.find((o) => o.source === 'card')!;
  assert.equal(card.amount, 1000);
  assert.equal(card.due, '2026-12-25');
  assert.equal(card.total, 20000);
  // this December's EMI was never recorded, so it shows as overdue and January's is next
  assert.equal(occ.find((o) => o.source === 'loan' && o.overdue)!.due, '2026-12-08');
  assert.equal(occ.find((o) => o.source === 'loan' && o.days >= 0)!.due, '2027-01-08');
  // paying the card off removes its future bills
  s.txns = [{ id: 'p', date: '2026-12-21', type: 'transfer', amount: 20000, accountId: 'x', toAccountId: 'c', note: '' }];
  s.accounts.push({ id: 'x', name: 'Bank', kind: 'bank', opening: 50000 });
  occ = occurrences(s, '2026-12-22');
  assert.equal(occ.filter((o) => o.source === 'card' && !o.paid).length, 0);
  // an EMI transaction marks that month's instalment as paid
  s.txns.push({ id: 'e', date: '2026-12-08', type: 'expense', amount: 5000, accountId: 'x', note: '', loanId: 'l' });
  occ = occurrences(s, '2026-12-09');
  assert.equal(occ.find((o) => o.source === 'loan' && o.due === '2026-12-08')!.paid, true);
});

// ---------- mutations and persistence ----------

test('paying an EMI reduces the loan and deleting the payment puts it back', () => {
  const s = makeSample('2026-12-20');
  const loan = s.loans.find((l) => l.id === 'loan_personal')!;
  const after = payEmi(s, loan.id, 'acc_salary', '2026-12-20');
  const l2 = after.loans.find((l) => l.id === loan.id)!;
  const pp = loan.emi - (loan.outstanding * loan.apr) / 1200;
  assert.ok(Math.abs(loan.outstanding - l2.outstanding - pp) < 0.01);
  const t = after.txns[0];
  assert.equal(t.loanId, loan.id);
  assert.equal(t.amount, loan.emi);
  const undone = removeTxn(after, t.id);
  assert.ok(Math.abs(undone.loans.find((l) => l.id === loan.id)!.outstanding - loan.outstanding) < 0.01);
  // the final EMI never overpays
  const nearly = { ...s, loans: s.loans.map((l) => (l.id === loan.id ? { ...l, outstanding: 5000 } : l)) };
  const fin = payEmi(nearly, loan.id, 'acc_salary', '2026-12-20');
  assert.equal(fin.loans.find((l) => l.id === loan.id)!.outstanding, 0);
  assert.ok(fin.txns[0].amount < loan.emi);
});

test('paying a card from another account marks the bill paid only when it covers the minimum', () => {
  const s = emptyState('2026-12-01');
  s.accounts = [
    { id: 'b', name: 'Bank', kind: 'bank', opening: 100000 },
    { id: 'c', name: 'Card', kind: 'card', opening: 20000, dueDay: 25, limit: 50000 },
  ];
  const mk = (amount: number) => ({ id: 'x' + amount, date: '2026-12-10', type: 'transfer' as const, amount, accountId: 'b', toAccountId: 'c', note: '' });
  const small = addTxn(s, mk(500), '2026-12-10');
  assert.equal(Object.keys(small.paid).length, 0);
  const enough = addTxn(s, mk(1000), '2026-12-10');
  assert.equal(enough.paid['c:2026-12'], true);
  assert.equal(occurrences(enough, '2026-12-10').find((o) => o.source === 'card')!.paid, true);
});

test('recording salary credits the account and moves buckets with a destination', () => {
  const s = makeSample('2026-12-20');
  const { state, moved } = recordSalary(s, '2026-12-20', '2026-12-20');
  assert.deepEqual(moved.map((m) => m.bucket).sort(), ['buf', 'sav']);
  assert.equal(moved.find((m) => m.bucket === 'sav')!.amount, 21000);
  assert.equal(moved.find((m) => m.bucket === 'buf')!.amount, 10500);
  const before = balances(s);
  const afterBal = balances(state);
  assert.equal(afterBal.acc_salary - before.acc_salary, 150000 - 21000 - 10500);
  assert.equal(afterBal.acc_savings - before.acc_savings, 21000);
  assert.equal(afterBal.acc_rewards - before.acc_rewards, 10500);
  assert.equal(recordSalary(emptyState('2026-12-01'), '2026-12-01', '2026-12-01').moved.length, 0);
});

test('deleting accounts, categories and moving budget keep data consistent', () => {
  const s = makeSample('2026-12-20');
  const n = s.txns.length;
  const d = deleteAccount(s, 'acc_upi');
  assert.ok(d.txns.length < n && d.txns.every((t) => t.accountId !== 'acc_upi' && t.toAccountId !== 'acc_upi'));
  const sal = deleteAccount(s, 'acc_salary');
  assert.equal(sal.salary.accountId, '');
  assert.ok(sal.loans.every((l) => l.accountId === undefined));
  // EMI payments went with the account, so the loan balances are restored
  assert.ok(sal.loans.find((l) => l.id === 'loan_home')!.outstanding >= s.loans.find((l) => l.id === 'loan_home')!.outstanding);

  const c = deleteCategory(s, 'cat_dining');
  assert.ok(c.txns.every((t) => t.categoryId !== 'cat_dining'));
  assert.ok(c.txns.some((t) => t.categoryId === 'cat_other'));
  assert.equal(deleteCategory(s, 'cat_emi').categories.length, s.categories.length, 'built-in EMI category stays');

  const m = moveBudget(s, '2026-12', 'cat_travel', 'cat_shopping', 2500);
  assert.equal(m.budgetAdj['2026-12'].cat_travel, -2500);
  const back = moveBudget(m, '2026-12', 'cat_travel', 'cat_shopping', -2500);
  assert.deepEqual(back.budgetAdj['2026-12'], {});
});

test('backup round trip and tolerance of older or damaged data', () => {
  const s = makeSample('2026-12-20');
  const parsed = parseBackup(exportBackup(s), '2026-12-20');
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.state.txns, s.txns);
  assert.deepEqual(parsed.state.salary, s.salary);
  assert.equal(parseBackup('nope', '2026-12-20').ok, false);
  assert.equal(parseBackup('{"hello":1}', '2026-12-20').ok, false);
  // an old save missing newer fields still loads
  const old = migrate({ accounts: [], txns: [], settings: { currency: 'USD' }, salary: { amount: 5 } }, '2026-12-20');
  assert.equal(old.settings.currency, 'USD');
  assert.equal(old.settings.modules.crypto, true);
  assert.equal(old.salary.split.emi, 35);
  assert.equal(old.categories.length > 10, true);
  assert.equal(migrate('garbage', '2026-12-20').accounts.length, 0);
});


test('insights come from real numbers and stay short', () => {
  const s = makeSample('2026-12-20');
  const list = insights(s, '2026-12-20', (n) => `₹${Math.round(n)}`, 10);
  const ids = list.map((i) => i.id);
  assert.ok(ids.includes('apr'), 'high APR card flagged');
  assert.ok(ids.includes('over-cat_shopping'));
  assert.ok(list.every((i) => i.title && i.body));
  assert.equal(insights(s, '2026-12-20', String).length <= 3, true);
  assert.deepEqual(insights(emptyState('2026-12-01'), '2026-12-01', String), []);
  const d = debtList(s);
  assert.equal(d.filter((x) => x.kind === 'card').length, 2);
  assert.equal(d.filter((x) => x.kind === 'loan').length, 4);
  assert.equal(totalEmi(s), 56000);
});


test('salary split always stays at 100 percent', () => {
  let split = { emi: 39, ess: 22, sav: 14, inv: 10, want: 8, buf: 7 };
  const total = (x: typeof split) => Object.values(x).reduce((a, b) => a + b, 0);
  for (let i = 0; i < 40; i++) split = adjustSplit(split, 'inv', 1);
  assert.equal(total(split), 100);
  assert.ok(Object.values(split).every((v) => v >= 0));
  assert.equal(split.inv, 50);
  for (let i = 0; i < 80; i++) split = adjustSplit(split, 'inv', -1);
  assert.equal(total(split), 100);
  assert.equal(split.inv, 0);
  assert.ok(Object.values(split).every((v) => v >= 0));
  // cannot push past 100 or below 0
  const full = adjustSplit({ emi: 100, ess: 0, sav: 0, inv: 0, want: 0, buf: 0 }, 'emi', 5);
  assert.equal(full.emi, 100);
  const none = adjustSplit({ emi: 100, ess: 0, sav: 0, inv: 0, want: 0, buf: 0 }, 'ess', -5);
  assert.equal(total(none), 100);
});

test('notification plan: lead-day and due-day alerts, skips paid, muted and past', () => {
  const s = makeSample('2026-12-20');
  s.settings.notifications = true;
  s.settings.leadDays = 3;
  const now = new Date(2026, 11, 20, 8, 0, 0);
  const money = (n: number) => `Rs${Math.round(n)}`;
  const plan = planNotifications(s, '2026-12-20', now, money);
  const hour = (d: Date) => d.getHours();
  assert.ok(plan.length > 5);
  assert.ok(plan.every((p) => p.at.getTime() > now.getTime() && hour(p.at) === 9), 'future, at 9am');
  assert.ok(plan.every((p, i) => i === 0 || plan[i - 1].at <= p.at), 'sorted by time');
  const net = plan.filter((p) => p.title.startsWith('Broadband'));
  assert.equal(net.length, 4, 'two bills in range (24 Dec and 24 Jan), each with an early and a due-day alert');
  assert.ok(net.some((p) => p.title === 'Broadband due in 3 days' && p.at.getDate() === 21));
  assert.ok(net.some((p) => p.title === 'Broadband due today' && p.at.getDate() === 24));
  assert.equal(new Set(plan.map((p) => p.id)).size, plan.length, 'ids are unique');
  // an alert whose lead time has already passed is skipped, the due-day one stays
  const late = planNotifications(s, '2026-12-23', new Date(2026, 11, 23, 8), money).filter((p) => p.title.startsWith('Broadband'));
  assert.ok(late.some((p) => p.title === 'Broadband due today') && !late.some((p) => p.title.includes('in 3 days') && p.at.getMonth() === 11));
  // muted and paid
  s.muted.rem_net = true;
  assert.equal(planNotifications(s, '2026-12-20', now, money).filter((p) => p.title.startsWith('Broadband')).length, 0);
  s.settings.notifications = false;
  assert.equal(planNotifications(s, '2026-12-20', now, money).length, 0);
  // iOS only keeps 64 pending notifications
  s.settings.notifications = true;
  s.muted = {};
  assert.ok(planNotifications(s, '2026-12-20', now, money, 4).length === 4);
});

test('a loan or reminder added mid-month does not show earlier due dates as overdue', () => {
  const s = emptyState('2026-12-01');
  s.loans = [{ id: 'l', name: 'Bike', principal: 100000, outstanding: 90000, apr: 12, emi: 4000, dueDay: 5, created: '2026-12-20' }];
  s.reminders = [{ id: 'r', title: 'Gym', amount: 1500, kind: 'bill', repeat: 'monthly', dueDay: 8, created: '2026-12-20' }];
  const occ = occurrences(s, '2026-12-20');
  assert.equal(occ.filter((o) => o.overdue).length, 0);
  assert.ok(occ.some((o) => o.source === 'loan' && o.due === '2027-01-05'));
  assert.ok(occ.some((o) => o.source === 'reminder' && o.due === '2027-01-08'));
  // the same items without a creation date fall back to when tracking began, so a missed EMI is flagged
  s.loans[0].created = undefined;
  assert.ok(occurrences(s, '2026-12-20').some((o) => o.source === 'loan' && o.overdue && o.due === '2026-12-05'));
});
