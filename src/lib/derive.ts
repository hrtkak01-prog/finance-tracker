import { EMI_CAT, SALARY_CAT } from './defaults';
import { addMonths, diffDays, dueOn, monthKey, monthsBetween } from './dates';
import { cardMin, emiTitle, monthsLeft, type Debt } from './finance';
import type { Account, AccountKind, AppState, AssetClass, Borrowing, Category, Goal, PriceInfo, Scheme, Trade, Txn } from './types';

export const isLiquid = (k: AccountKind) => k === 'bank' || k === 'savings' || k === 'cash' || k === 'wallet';

/** Signed balance per account. A credit card is negative while you owe money on it. */
export function balances(s: Pick<AppState, 'accounts' | 'txns'>): Record<string, number> {
  const bal: Record<string, number> = {};
  for (const a of s.accounts) bal[a.id] = a.kind === 'card' ? -a.opening : a.opening;
  for (const t of s.txns) {
    if (bal[t.accountId] === undefined) continue;
    if (t.type === 'expense' || t.type === 'invest' || t.type === 'plan' || t.type === 'repay') bal[t.accountId] -= t.amount;
    else if (t.type === 'income' || t.type === 'borrow') bal[t.accountId] += t.amount;
    else if (t.type === 'transfer') {
      bal[t.accountId] -= t.amount;
      if (t.toAccountId && bal[t.toAccountId] !== undefined) bal[t.toAccountId] += t.amount;
    }
  }
  return bal;
}

export const owed = (signedBalance: number) => Math.max(0, -signedBalance);

export type MonthStats = {
  income: number;
  spent: number;
  invested: number;
  /** Moved into schemes and goals. Not an expense. */
  toPlans: number;
  byCat: Record<string, number>;
  incomeByCat: Record<string, number>;
};

export function monthStats(txns: Txn[], key: string): MonthStats {
  const st: MonthStats = { income: 0, spent: 0, invested: 0, toPlans: 0, byCat: {}, incomeByCat: {} };
  for (const t of txns) {
    if (monthKey(t.date) !== key) continue;
    if (t.type === 'income') {
      st.income += t.amount;
      const c = t.categoryId ?? '';
      st.incomeByCat[c] = (st.incomeByCat[c] ?? 0) + t.amount;
    } else if (t.type === 'expense') {
      st.spent += t.amount;
      const c = t.categoryId ?? 'cat_other';
      st.byCat[c] = (st.byCat[c] ?? 0) + t.amount;
    } else if (t.type === 'invest') st.invested += t.amount;
    else if (t.type === 'plan') st.toPlans += t.amount;
  }
  return st;
}

export type BudgetRow = {
  cat: Category;
  spent: number;
  cap: number;
  pct: number;
  status: 'none' | 'ok' | 'watch' | 'over';
};

export function budgetFor(s: AppState, key: string) {
  const stats = monthStats(s.txns, key);
  const adj = s.budgetAdj[key] ?? {};
  const rows: BudgetRow[] = [];
  for (const cat of s.categories) {
    if (cat.kind === 'income') continue;
    const cap = Math.max(0, cat.budget + (adj[cat.id] ?? 0));
    const spent = stats.byCat[cat.id] ?? 0;
    if (cap === 0 && spent === 0) continue;
    const pct = cap > 0 ? (spent / cap) * 100 : 0;
    // EMIs are fixed, so being at 100% of that line is normal rather than a warning.
    const status = cap === 0 ? 'none' : pct > 100 ? 'over' : pct >= 85 && cat.id !== EMI_CAT ? 'watch' : 'ok';
    rows.push({ cat, spent, cap, pct, status });
  }
  // Budgeted categories first (fullest at the top), then ones that only have spending.
  rows.sort((a, b) => (a.cap > 0 ? 0 : 1) - (b.cap > 0 ? 0 : 1) || b.pct - a.pct || b.spent - a.spent);
  const totalCap = rows.reduce((a, r) => a + r.cap, 0);
  const budgetedSpent = rows.reduce((a, r) => a + (r.cap > 0 ? r.spent : 0), 0);
  return { rows, totalCap, stats, budgetedSpent, left: totalCap - budgetedSpent };
}

/** A way to cover the most-overspent category from the category with the most unspent room. */
export function rebalanceSuggestion(rows: BudgetRow[]) {
  const over = rows.filter((r) => r.status === 'over').sort((a, b) => b.spent - b.cap - (a.spent - a.cap))[0];
  if (!over) return null;
  const need = Math.ceil(over.spent - over.cap);
  const donor = rows
    .filter((r) => r.cap > 0 && r.cat.id !== over.cat.id && r.cap - r.spent >= need)
    .sort((a, b) => b.cap - b.spent - (a.cap - a.spent))[0];
  if (!donor) return null;
  return { from: donor.cat, to: over.cat, amount: need };
}

export function needsWantsSave(s: AppState, key: string) {
  const st = monthStats(s.txns, key);
  let needs = 0;
  let wants = 0;
  for (const cat of s.categories) {
    const v = st.byCat[cat.id] ?? 0;
    if (cat.kind === 'need') needs += v;
    else if (cat.kind === 'want') wants += v;
  }
  const unknown = st.spent - needs - wants;
  if (unknown > 0) wants += unknown;
  const save = Math.max(0, st.income - st.spent);
  return { needs, wants, save, income: st.income };
}

// ---------- investments ----------

export const priceKey = (asset: AssetClass, symbol: string) => `${asset}:${symbol.toUpperCase()}`;

export type Holding = {
  asset: AssetClass;
  symbol: string;
  name: string;
  qty: number;
  cost: number;
  avg: number;
  price: number;
  value: number;
  pl: number;
  plPct: number;
  hasPrice: boolean;
};

export function holdings(trades: Trade[], prices: Record<string, PriceInfo>, asset: AssetClass) {
  const per: Record<string, { name: string; qty: number; cost: number; last: number }> = {};
  let realised = 0;
  const list = trades
    .map((t, i) => ({ t, i }))
    .filter((x) => x.t.asset === asset)
    .sort((a, b) => (a.t.date < b.t.date ? -1 : a.t.date > b.t.date ? 1 : a.i - b.i))
    .map((x) => x.t);
  for (const t of list) {
    const sym = t.symbol.toUpperCase();
    const h = (per[sym] ??= { name: t.name || sym, qty: 0, cost: 0, last: t.price });
    h.last = t.price || h.last;
    if (t.name) h.name = t.name;
    const gross = t.qty * t.price;
    if (t.side === 'buy') {
      h.qty += t.qty;
      h.cost += gross + t.fee;
    } else if (t.side === 'sell') {
      const q = Math.min(t.qty, h.qty);
      const avg = h.qty > 0 ? h.cost / h.qty : 0;
      const removed = avg * q;
      realised += q * t.price - t.fee - removed;
      h.cost -= removed;
      h.qty -= q;
    } else {
      h.qty += t.qty;
    }
  }
  const rows: Holding[] = [];
  for (const sym of Object.keys(per)) {
    const h = per[sym];
    if (h.qty < 1e-9) continue;
    const quoted = prices[priceKey(asset, sym)];
    const price = quoted?.price ?? h.last;
    const value = h.qty * price;
    const pl = value - h.cost;
    rows.push({ asset, symbol: sym, name: h.name, qty: h.qty, cost: h.cost, avg: h.cost / h.qty, price, value, pl, plPct: h.cost > 0 ? (pl / h.cost) * 100 : 0, hasPrice: !!quoted });
  }
  rows.sort((a, b) => b.value - a.value);
  const value = rows.reduce((a, r) => a + r.value, 0);
  const cost = rows.reduce((a, r) => a + r.cost, 0);
  return { rows, value, cost, pl: value - cost, realised };
}

/** Quantity currently held, for validating a sale. */
export function heldQty(trades: Trade[], asset: AssetClass, symbol: string, ignoreId?: string) {
  const h = holdings(trades.filter((t) => t.id !== ignoreId), {}, asset).rows.find((r) => r.symbol === symbol.toUpperCase());
  return h?.qty ?? 0;
}

// ---------- schemes, plans and borrowings ----------

/** Money moved from accounts into one scheme or goal. */
export const movedInto = (txns: Txn[], planId: string, after?: string) =>
  txns.reduce((a, t) => (t.type === 'plan' && t.planId === planId && (!after || t.date > after) ? a + t.amount : a), 0);

export type SchemeStatus = {
  invested: number;
  value: number;
  gain: number;
  gainPct: number;
  /** True when a value was typed in; otherwise value is just what was invested. */
  valued: boolean;
  count: number;
};

export function schemeStatus(s: Pick<AppState, 'txns'>, sc: Scheme): SchemeStatus {
  const moved = movedInto(s.txns, sc.id);
  const invested = sc.opening + moved;
  const valued = sc.value !== undefined;
  // Money moved in after the value was typed is new. Prefer the amount-moved snapshot (it also covers
  // instalments recorded the same day); fall back to dates for values saved without one.
  const after = sc.valueMoved !== undefined ? moved - sc.valueMoved : movedInto(s.txns, sc.id, sc.valueAt ?? '9999-12-31');
  const value = valued ? sc.value! + after : invested;
  const gain = value - invested;
  const count = s.txns.filter((t) => t.type === 'plan' && t.planId === sc.id).length;
  return { invested, value, gain, gainPct: invested > 0 ? (gain / invested) * 100 : 0, valued, count };
}

export function schemeTotals(s: AppState) {
  let invested = 0;
  let value = 0;
  let monthly = 0;
  for (const sc of s.schemes) {
    const st = schemeStatus(s, sc);
    invested += st.invested;
    value += st.value;
    if (!sc.paused) monthly += sc.monthly;
  }
  return { invested, value, gain: value - invested, monthly };
}

/** Goals with money that was moved in from accounts added to what was saved by hand. */
export function effectiveGoals(s: Pick<AppState, 'goals' | 'txns'>): Goal[] {
  return s.goals.map((g) => ({ ...g, saved: g.saved + movedInto(s.txns, g.id) }));
}

export type BorrowStatus = {
  repaid: number;
  outstanding: number;
  /** Simple interest earned so far on what was left owing, less interest already paid. */
  interestDue: number;
  interestPaid: number;
  totalToReturn: number;
  overdue: boolean;
  /** Days until it is due. Negative when late. Undefined without a due date. */
  days?: number;
};

export function borrowStatus(txns: Txn[], b: Borrowing, today: string): BorrowStatus {
  const repays = txns.filter((t) => t.type === 'repay' && t.borrowId === b.id).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  const repaid = repays.reduce((a, t) => a + t.amount, 0);
  const interestPaid = txns.filter((t) => t.type === 'expense' && t.borrowId === b.id).reduce((a, t) => a + t.amount, 0);
  const outstanding = Math.max(0, b.amount - repaid);
  let accrued = 0;
  if (b.rate > 0) {
    let principal = b.amount;
    let from = b.date;
    for (const r of repays) {
      accrued += (principal * b.rate * Math.max(0, diffDays(r.date, from))) / 36500;
      principal = Math.max(0, principal - r.amount);
      from = r.date > from ? r.date : from;
    }
    accrued += (principal * b.rate * Math.max(0, diffDays(today, from))) / 36500;
  }
  const interestDue = Math.max(0, accrued - interestPaid);
  const days = b.due ? diffDays(b.due, today) : undefined;
  return { repaid, outstanding, interestDue, interestPaid, totalToReturn: outstanding + (outstanding > 0.5 ? interestDue : 0), overdue: outstanding > 0.5 && days !== undefined && days < 0, days };
}

export const borrowedTotal = (s: Pick<AppState, 'borrowings' | 'txns'>, today: string) => s.borrowings.reduce((a, b) => a + borrowStatus(s.txns, b, today).outstanding, 0);

/** Spendable money (bank, cash and wallets) kept apart from savings accounts. */
export function cashPosition(s: Pick<AppState, 'accounts'>, bal: Record<string, number>) {
  let cash = 0;
  let savings = 0;
  for (const a of s.accounts) {
    const b = bal[a.id] ?? 0;
    if (a.kind === 'bank' || a.kind === 'cash' || a.kind === 'wallet') cash += b;
    else if (a.kind === 'savings') savings += b;
  }
  return { cash, savings };
}

// ---------- net worth ----------

export function netWorth(s: AppState, today: string = s.since) {
  const bal = balances(s);
  let liquid = 0;
  let other = 0;
  let cardDebt = 0;
  for (const a of s.accounts) {
    const b = bal[a.id] ?? 0;
    if (a.kind === 'card') cardDebt += owed(b);
    else if (a.kind === 'asset') other += b;
    else liquid += b;
  }
  const { cash, savings } = cashPosition(s, bal);
  const stocks = holdings(s.trades, s.prices, 'stock').value;
  const crypto = holdings(s.trades, s.prices, 'crypto').value;
  const schemes = schemeTotals(s).value;
  const goalPots = s.goals.reduce((a, g) => a + movedInto(s.txns, g.id), 0);
  const plans = schemes + goalPots;
  const loanDebt = s.loans.reduce((a, l) => a + l.outstanding, 0);
  const borrowDebt = borrowedTotal(s, today);
  const assets = liquid + other + stocks + crypto + plans;
  const debt = cardDebt + loanDebt + borrowDebt;
  return { liquid, cash, savings, other, stocks, crypto, plans, assets, cardDebt, loanDebt, borrowDebt, debt, net: assets - debt, bal };
}

export function cardInfo(a: Account, signedBalance: number) {
  const o = owed(signedBalance);
  const limit = a.limit ?? 0;
  return { owed: o, limit, util: limit > 0 ? (o / limit) * 100 : 0, min: cardMin(o) };
}

// ---------- goals ----------

export function goalProgress(g: Goal, todayKey: string) {
  const months = Math.max(1, monthsBetween(todayKey, g.deadline));
  const left = Math.max(0, g.target - g.saved);
  const need = left / months;
  return { months, left, need, pct: g.target > 0 ? Math.min(100, (g.saved / g.target) * 100) : 0, done: g.saved >= g.target, onTrack: g.plan >= need - 1 };
}

// ---------- reminders ----------

export type Occurrence = {
  key: string;
  refId: string;
  source: 'card' | 'loan' | 'reminder' | 'salary' | 'scheme' | 'borrow';
  kind: 'card' | 'emi' | 'bill' | 'sip' | 'other' | 'salary';
  title: string;
  amount: number;
  due: string;
  days: number;
  paid: boolean;
  overdue: boolean;
  alert: boolean;
  income: boolean;
  /** Card total owed, or EMIs left, for the subtitle. */
  total?: number;
  left?: number;
};

export function occurrences(s: AppState, today: string, horizon = 45): Occurrence[] {
  const out: Occurrence[] = [];
  const bal = balances(s);
  const m0 = monthKey(today);
  // Due dates from before tracking began, or before the item was added, are not "overdue": the person
  // may well have paid them before the app knew about them.
  const push = (o: Omit<Occurrence, 'days' | 'overdue' | 'alert'>, created?: string) => {
    const days = diffDays(o.due, today);
    const floor = created && created > s.since ? created : s.since;
    if (o.due < floor && !o.paid) return;
    if (days < 0) {
      // Unpaid items stay (as overdue) for 45 days. Paid ones stay only for the current month, to show them ticked off.
      if (days < -45 || (o.paid && monthKey(o.due) !== m0)) return;
    } else if (days > horizon) return;
    out.push({ ...o, days, overdue: days < 0 && !o.paid, alert: !s.muted[o.refId] });
  };

  for (const a of s.accounts) {
    if (a.kind !== 'card' || !a.dueDay) continue;
    const o = owed(bal[a.id] ?? 0);
    for (let m = -1; m <= 2; m++) {
      const mk = addMonths(m0, m);
      const key = `${a.id}:${mk}`;
      const paid = !!s.paid[key];
      if (o <= 0 && !paid) continue;
      push({ key, refId: a.id, source: 'card', kind: 'card', title: a.name, amount: cardMin(o), due: dueOn(mk, a.dueDay), paid, income: false, total: o }, a.created);
    }
  }

  for (const l of s.loans) {
    for (let m = -1; m <= 2; m++) {
      const mk = addMonths(m0, m);
      const key = `${l.id}:${mk}`;
      const paid = !!s.paid[key] || s.txns.some((t) => t.loanId === l.id && !t.loanPrepay && monthKey(t.date) === mk);
      if (l.outstanding <= 0.5 && !paid) continue;
      const amount = Math.min(l.emi, l.outstanding * (1 + l.apr / 1200)) || l.emi;
      push({ key, refId: l.id, source: 'loan', kind: 'emi', title: emiTitle(l.name), amount, due: dueOn(mk, l.dueDay), paid, income: false, left: monthsLeft(l.outstanding, l.apr, l.emi) }, l.created);
    }
  }

  for (const r of s.reminders) {
    if (r.repeat === 'once') {
      if (!r.date) continue;
      const key = `${r.id}:${r.date}`;
      push({ key, refId: r.id, source: 'reminder', kind: r.kind, title: r.title, amount: r.amount, due: r.date, paid: !!s.paid[key], income: false }, r.created);
      continue;
    }
    for (let m = -1; m <= 2; m++) {
      const mk = addMonths(m0, m);
      const key = `${r.id}:${mk}`;
      push({ key, refId: r.id, source: 'reminder', kind: r.kind, title: r.title, amount: r.amount, due: dueOn(mk, r.dueDay), paid: !!s.paid[key], income: false }, r.created);
    }
  }

  for (const sc of s.schemes) {
    if (sc.paused || sc.monthly <= 0) continue;
    for (let m = -1; m <= 2; m++) {
      const mk = addMonths(m0, m);
      if (mk < monthKey(sc.started) || (sc.endMonth && mk > sc.endMonth)) continue;
      const key = `${sc.id}:${mk}`;
      const paid = !!s.paid[key] || s.txns.some((t) => t.type === 'plan' && t.planId === sc.id && monthKey(t.date) === mk);
      push({ key, refId: sc.id, source: 'scheme', kind: 'sip', title: sc.name, amount: sc.monthly, due: dueOn(mk, sc.dueDay), paid, income: false }, sc.created);
    }
  }

  for (const b of s.borrowings) {
    if (!b.due) continue;
    const st = borrowStatus(s.txns, b, today);
    if (st.outstanding <= 0.5) continue;
    push({ key: `${b.id}:${b.due}`, refId: b.id, source: 'borrow', kind: 'other', title: `Repay ${b.who}`, amount: st.outstanding, due: b.due, paid: false, income: false }, b.created);
  }

  if (s.salary.amount > 0) {
    for (let m = -1; m <= 2; m++) {
      const mk = addMonths(m0, m);
      const key = `salary:${mk}`;
      const paid = !!s.paid[key] || s.txns.some((t) => t.type === 'income' && t.categoryId === SALARY_CAT && monthKey(t.date) === mk);
      push({ key, refId: 'salary', source: 'salary', kind: 'salary', title: 'Salary credit', amount: s.salary.amount, due: dueOn(mk, s.salary.day), paid, income: true });
    }
  }

  out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title)));
  return out;
}

/** The first unpaid occurrence for a source, used to mark a card bill paid after a payment. */
export function nextUnpaid(s: AppState, today: string, refId: string) {
  return occurrences(s, today, 62).find((o) => o.refId === refId && !o.paid);
}

// ---------- debts ----------

/** Everything you owe, in the shape the payoff planner wants. */
export function debtList(s: AppState, bal = balances(s), today?: string): Debt[] {
  const out: Debt[] = [];
  for (const a of s.accounts) {
    if (a.kind !== 'card') continue;
    const o = owed(bal[a.id] ?? 0);
    if (o > 0.5) out.push({ id: a.id, name: a.name, balance: o, apr: a.apr ?? 0, kind: 'card' });
  }
  for (const l of s.loans) if (l.outstanding > 0.5) out.push({ id: l.id, name: l.name, balance: l.outstanding, apr: l.apr, kind: 'loan', emi: l.emi });
  for (const b of s.borrowings) {
    const st = borrowStatus(s.txns, b, today ?? b.date);
    if (st.outstanding <= 0.5) continue;
    // No fixed instalments, so assume it is cleared evenly by the due date, or over a year without one.
    const months = b.due && today ? Math.max(1, monthsBetween(monthKey(today), monthKey(b.due))) : 12;
    out.push({ id: b.id, name: `${b.who} (borrowed)`, balance: st.outstanding, apr: b.rate, kind: 'borrow', emi: Math.ceil(st.outstanding / months) });
  }
  return out;
}

export const totalEmi = (s: AppState) => s.loans.filter((l) => l.outstanding > 0.5).reduce((a, l) => a + l.emi, 0);

// ---------- cash flow check ----------

export type Shortfall = {
  cash: number;
  savings: number;
  /** Unpaid bills, EMIs, card dues, instalments and repayments in the window. */
  dues: number;
  /** Salary and other income still expected in the window. */
  income: number;
  /** Cash after everything in the window has gone out and come in. */
  end: number;
  /** The most you would be short at the lowest point. 0 when cash always covers it. */
  short: number;
  shortDate?: string;
  /** What is still short even after using savings. */
  afterSavings: number;
};

/** Walks the next `days` days of dues and income against cash on hand to see if borrowing may be needed. */
export function shortfall(s: AppState, today: string, days = 30): Shortfall {
  const bal = balances(s);
  const { cash, savings } = cashPosition(s, bal);
  const events = occurrences(s, today, days)
    .filter((o) => !o.paid && o.days <= days)
    .map((o) => ({ date: o.overdue ? today : o.due, delta: o.income ? o.amount : -o.amount }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.delta - a.delta));
  let run = cash;
  let low = cash;
  let shortDate: string | undefined;
  let dues = 0;
  let income = 0;
  for (const e of events) {
    run += e.delta;
    if (e.delta < 0) dues -= e.delta;
    else income += e.delta;
    if (run < low) {
      low = run;
      if (run < 0 && !shortDate) shortDate = e.date;
    }
  }
  const short = Math.max(0, -low);
  return { cash, savings, dues, income, end: run, short, shortDate, afterSavings: Math.max(0, short - Math.max(0, savings)) };
}
