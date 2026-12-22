import { EMI_CAT, SALARY_CAT } from './defaults';
import { borrowStatus, nextUnpaid } from './derive';
import { emiTitle, principalPart } from './finance';
import { uid } from './id';
import type { AppState, BucketId, Borrowing, Txn } from './types';

/** Pure state changes. The store wraps these; keeping them pure makes them easy to test. */

export function addTxn(s: AppState, t: Txn, today: string): AppState {
  let paid = s.paid;
  // A transfer into a card that covers the minimum due counts as paying that month's bill.
  if (t.type === 'transfer' && t.toAccountId) {
    const card = s.accounts.find((a) => a.id === t.toAccountId && a.kind === 'card');
    if (card) {
      const occ = nextUnpaid(s, today, card.id);
      if (occ && t.amount >= occ.amount - 0.5) paid = { ...paid, [occ.key]: true };
    }
  }
  return { ...s, txns: [t, ...s.txns], paid };
}

export function updateTxn(s: AppState, id: string, patch: Partial<Omit<Txn, 'id'>>): AppState {
  return { ...s, txns: s.txns.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
}

export function removeTxn(s: AppState, id: string): AppState {
  const t = s.txns.find((x) => x.id === id);
  if (!t) return s;
  let loans = s.loans;
  if (t.loanId && t.loanPrincipal) {
    loans = loans.map((l) => (l.id === t.loanId ? { ...l, outstanding: Math.min(l.principal, l.outstanding + (t.loanPrincipal ?? 0)) } : l));
  }
  return { ...s, loans, txns: s.txns.filter((x) => x.id !== id) };
}

export function payEmi(s: AppState, loanId: string, accountId: string, date: string, amount?: number): AppState {
  const l = s.loans.find((x) => x.id === loanId);
  if (!l || l.outstanding <= 0) return s;
  const due = Math.min(l.emi, l.outstanding * (1 + l.apr / 1200));
  const pay = Math.round((amount ?? due) * 100) / 100;
  if (pay <= 0) return s;
  const pp = principalPart(l.outstanding, l.apr, pay);
  const txn: Txn = { id: uid('t'), date, type: 'expense', amount: pay, accountId, categoryId: EMI_CAT, note: emiTitle(l.name), loanId, loanPrincipal: pp };
  return {
    ...s,
    loans: s.loans.map((x) => (x.id === loanId ? { ...x, outstanding: Math.max(0, x.outstanding - pp) } : x)),
    txns: [txn, ...s.txns],
  };
}

/** A one-time part-payment on a loan: all of it comes off what you owe, and it is not this month's EMI. */
export function prepayLoan(s: AppState, loanId: string, accountId: string, date: string, amount: number): AppState {
  const l = s.loans.find((x) => x.id === loanId);
  if (!l || l.outstanding <= 0) return s;
  const pay = Math.round(Math.min(amount, l.outstanding) * 100) / 100;
  if (pay <= 0) return s;
  const txn: Txn = { id: uid('t'), date, type: 'expense', amount: pay, accountId, categoryId: EMI_CAT, note: `Part-payment · ${l.name}`, loanId, loanPrincipal: pay, loanPrepay: true };
  return {
    ...s,
    loans: s.loans.map((x) => (x.id === loanId ? { ...x, outstanding: Math.max(0, x.outstanding - pay) } : x)),
    txns: [txn, ...s.txns],
  };
}

/** Record the salary and move each bucket that has a destination account out of the salary account. */
export function recordSalary(s: AppState, date: string, today: string, amount = s.salary.amount): { state: AppState; moved: { bucket: BucketId; amount: number; to: string }[] } {
  const sal = s.salary;
  if (!sal.accountId || amount <= 0) return { state: s, moved: [] };
  let next: AppState = { ...s, txns: [{ id: uid('t'), date, type: 'income', amount, accountId: sal.accountId, categoryId: SALARY_CAT, note: 'Salary' }, ...s.txns] };
  const moved: { bucket: BucketId; amount: number; to: string }[] = [];
  const names: Record<BucketId, string> = { emi: 'EMIs', ess: 'Essentials', sav: 'Savings', inv: 'Investments', want: 'Lifestyle', buf: 'Extra debt payoff' };
  for (const b of ['sav', 'inv', 'buf', 'ess', 'want', 'emi'] as BucketId[]) {
    const to = sal.dest[b];
    const part = Math.round((amount * (sal.split[b] ?? 0)) / 100);
    if (!to || to === sal.accountId || part <= 0 || !s.accounts.some((a) => a.id === to)) continue;
    next = addTxn(next, { id: uid('t'), date, type: 'transfer', amount: part, accountId: sal.accountId, toAccountId: to, note: `Salary plan: ${names[b]}` }, today);
    moved.push({ bucket: b, amount: part, to });
  }
  return { state: next, moved };
}

export function deleteAccount(s: AppState, id: string): AppState {
  let next = s;
  for (const t of s.txns) if (t.accountId === id || t.toAccountId === id) next = removeTxn(next, t.id);
  const dest = { ...next.salary.dest };
  for (const k of Object.keys(dest) as BucketId[]) if (dest[k] === id) delete dest[k];
  return {
    ...next,
    accounts: next.accounts.filter((a) => a.id !== id),
    loans: next.loans.map((l) => (l.accountId === id ? { ...l, accountId: undefined } : l)),
    schemes: next.schemes.map((x) => (x.accountId === id ? { ...x, accountId: undefined } : x)),
    salary: { ...next.salary, accountId: next.salary.accountId === id ? '' : next.salary.accountId, dest },
  };
}

export function deleteLoan(s: AppState, id: string): AppState {
  return {
    ...s,
    loans: s.loans.filter((l) => l.id !== id),
    customOrder: s.customOrder.filter((x) => x !== id),
    txns: s.txns.map((t) => (t.loanId === id ? { ...t, loanId: undefined, loanPrincipal: undefined } : t)),
  };
}

export function deleteCategory(s: AppState, id: string): AppState {
  if (id === EMI_CAT || id === SALARY_CAT) return s;
  const adj: AppState['budgetAdj'] = {};
  for (const m of Object.keys(s.budgetAdj)) {
    const { [id]: _drop, ...rest } = s.budgetAdj[m];
    adj[m] = rest;
  }
  return {
    ...s,
    categories: s.categories.filter((c) => c.id !== id),
    budgetAdj: adj,
    txns: s.txns.map((t) => (t.categoryId === id ? { ...t, categoryId: t.type === 'income' ? 'cat_other_income' : 'cat_other' } : t)),
  };
}

/** Move budget for one month from one category to another. A negative amount reverses a move. */
export function moveBudget(s: AppState, month: string, from: string, to: string, amount: number): AppState {
  const cur = { ...(s.budgetAdj[month] ?? {}) };
  cur[from] = (cur[from] ?? 0) - amount;
  cur[to] = (cur[to] ?? 0) + amount;
  for (const k of Object.keys(cur)) if (Math.abs(cur[k]) < 0.005) delete cur[k];
  return { ...s, budgetAdj: { ...s.budgetAdj, [month]: cur } };
}

/** Deleting a goal also takes back money that was moved into it, so it returns to the account it came from. */
export function deleteGoalSafe(s: AppState, id: string): AppState {
  return { ...s, goals: s.goals.filter((g) => g.id !== id), txns: s.txns.filter((t) => !(t.type === 'plan' && t.planId === id)) };
}

export function deleteScheme(s: AppState, id: string): AppState {
  return { ...s, schemes: s.schemes.filter((x) => x.id !== id), txns: s.txns.filter((t) => !(t.type === 'plan' && t.planId === id)) };
}

/** Records a new borrowing and, when an account is given, the money arriving in it. */
export function addBorrowing(s: AppState, b: Borrowing, receiveInto?: string): AppState {
  let next: AppState = { ...s, borrowings: [...s.borrowings, b] };
  if (receiveInto && s.accounts.some((a) => a.id === receiveInto)) {
    next = { ...next, txns: [{ id: uid('t'), date: b.date, type: 'borrow', amount: b.amount, accountId: receiveInto, note: `Borrowed from ${b.who}`, borrowId: b.id }, ...next.txns] };
  }
  return next;
}

/** Pays back some of a borrowing. `interest` is extra paid for interest and is an expense. */
export function repayBorrowing(s: AppState, id: string, accountId: string, date: string, amount: number, interest = 0): AppState {
  const b = s.borrowings.find((x) => x.id === id);
  if (!b) return s;
  const left = borrowStatus(s.txns, b, date).outstanding;
  const pay = Math.min(Math.max(0, amount), left);
  const add: Txn[] = [];
  if (interest > 0) add.push({ id: uid('t'), date, type: 'expense', amount: interest, accountId, categoryId: 'cat_other', note: `Interest · ${b.who}`, borrowId: id });
  if (pay > 0) add.push({ id: uid('t'), date, type: 'repay', amount: pay, accountId, note: `Repaid ${b.who}`, borrowId: id });
  return add.length ? { ...s, txns: [...add, ...s.txns] } : s;
}

export function deleteBorrowing(s: AppState, id: string): AppState {
  return { ...s, borrowings: s.borrowings.filter((b) => b.id !== id), txns: s.txns.filter((t) => t.borrowId !== id) };
}
