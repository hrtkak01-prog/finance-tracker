import { cardMin, emiCalc, orderByApr, prepayEffect, simulatePayoff, type Debt } from './finance';

/** Pure maths behind the EMI planner: what to pay first, what a part-payment does, and how to cut debt. */

const STALLED = 1200;

export type DebtRow = {
  debt: Debt;
  /** What goes out each month now: the EMI, or the minimum due on a card. */
  monthly: number;
  /** Months until it is cleared at today's payments. */
  months: number;
  /** Interest still to be paid at today's payments. */
  interest: number;
  /** True when the payment does not even cover the interest, so the balance never falls. */
  stalled: boolean;
  /** Interest that builds up in a month at the current balance. */
  monthlyInterest: number;
};

export function debtRow(d: Debt): DebtRow {
  const monthlyInterest = (d.balance * d.apr) / 1200;
  if (d.kind === 'card') {
    const r = simulatePayoff([d], [d.id], 0);
    return { debt: d, monthly: cardMin(d.balance), months: r.months, interest: r.interest, stalled: r.months >= 600, monthlyInterest };
  }
  const emi = Math.min(d.emi ?? 0, d.balance * (1 + d.apr / 1200));
  const r = prepayEffect(d.balance, d.apr, emi, 0);
  const stalled = emi <= 0 || r.months >= STALLED;
  return { debt: d, monthly: emi, months: stalled ? STALLED : r.months, interest: r.interest, stalled, monthlyInterest };
}

export type LumpResult = {
  /** How much of the amount actually goes in (never more than what is owed). */
  used: number;
  clears: boolean;
  /** Months left after the payment, keeping the same monthly payment. */
  months: number;
  monthsSaved: number;
  interest: number;
  /** Interest saved by keeping the payment the same and finishing sooner. */
  saved: number;
  /** Alternative for a loan: keep the end date and pay a smaller EMI. */
  lowerEmi?: { emi: number; drop: number; saved: number };
};

/** What a one-time part-payment does to one debt. */
export function lumpEffect(d: Debt, lump: number): LumpResult {
  const before = debtRow(d);
  const used = Math.max(0, Math.min(lump, d.balance));
  const rest = d.balance - used;
  if (rest <= 0.5) return { used, clears: true, months: 0, monthsSaved: before.stalled ? 0 : before.months, interest: 0, saved: before.interest };
  const after = debtRow({ ...d, balance: rest });
  const out: LumpResult = {
    used,
    clears: false,
    months: after.months,
    monthsSaved: before.stalled ? 0 : Math.max(0, before.months - after.months),
    interest: after.interest,
    saved: Math.max(0, before.interest - after.interest),
  };
  if (d.kind !== 'card' && !before.stalled && used > 0) {
    const emi = emiCalc(rest, d.apr, before.months);
    const sameEnd = prepayEffect(rest, d.apr, emi, 0);
    out.lowerEmi = { emi, drop: Math.max(0, before.monthly - emi), saved: Math.max(0, before.interest - sameEnd.interest) };
  }
  return out;
}

export type LumpShare = { id: string; name: string; amount: number; saved: number; monthsSaved: number; clears: boolean };

/**
 * Spreads a one-time amount over the debts that cost something, most expensive first. Interest-free debts
 * get nothing: paying them early saves no money. What is not used is returned as `left`.
 */
export function allocateLump(debts: Debt[], lump: number): { shares: LumpShare[]; left: number; saved: number } {
  const byId = Object.fromEntries(debts.map((d) => [d.id, d]));
  let left = Math.max(0, lump);
  const shares: LumpShare[] = [];
  for (const id of orderByApr(debts)) {
    const d = byId[id];
    if (left <= 0.5) break;
    if (d.apr <= 0 || d.balance <= 0.5) continue;
    const r = lumpEffect(d, left);
    if (r.used <= 0) continue;
    shares.push({ id, name: d.name, amount: r.used, saved: r.saved, monthsSaved: r.monthsSaved, clears: r.clears });
    left -= r.used;
  }
  return { shares, left: Math.max(0, left), saved: shares.reduce((a, x) => a + x.saved, 0) };
}

export type OrderTag = 'overdue' | 'costliest' | 'card' | 'ends-soon' | 'zero' | 'stalled';
export type OrderRow = DebtRow & { rank: number; tags: OrderTag[] };

/**
 * The order to put spare money on: anything overdue first, then the most expensive debt, with interest-free
 * ones last. This is the cheapest order, not the only sensible one.
 */
export function recommendOrder(debts: Debt[], overdueIds: string[] = []): OrderRow[] {
  const apr = orderByApr(debts);
  const ranked = [...overdueIds.filter((id) => debts.some((d) => d.id === id)), ...apr.filter((id) => !overdueIds.includes(id))];
  const byId = Object.fromEntries(debts.map((d) => [d.id, d]));
  const topApr = Math.max(0, ...debts.map((d) => d.apr));
  return ranked.map((id, i) => {
    const row = debtRow(byId[id]);
    const tags: OrderTag[] = [];
    if (overdueIds.includes(id)) tags.push('overdue');
    if (row.debt.kind === 'card') tags.push('card');
    if (row.debt.apr > 0 && row.debt.apr === topApr && !tags.includes('overdue')) tags.push('costliest');
    if (row.debt.apr === 0) tags.push('zero');
    if (row.stalled) tags.push('stalled');
    if (!row.stalled && row.debt.kind === 'loan' && row.months > 0 && row.months <= 6) tags.push('ends-soon');
    return { ...row, rank: i + 1, tags };
  });
}

export type Suggestion = {
  id: string;
  tone: 'good' | 'warn' | 'info';
  title: string;
  body: string;
  /** Debt to open in the part-payment calculator, and an amount to try. */
  focusId?: string;
  amount?: number;
};

export type SuggestionInput = {
  debts: Debt[];
  /** Monthly take-home. 0 when not set. */
  income: number;
  /** Money in savings accounts. */
  savings: number;
  /** Extra the person already plans to pay every month. */
  extra: number;
  overdueIds?: string[];
};

const months = (n: number) => (n >= 24 ? `${Math.floor(n / 12)} yr${n % 12 ? ` ${n % 12} mo` : ''}` : `${n} mo`);
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** Plain-language ways to bring debt down, each worked out from the person's own numbers. */
export function suggestions(input: SuggestionInput, money: (n: number) => string): Suggestion[] {
  const { debts, income, savings, extra, overdueIds = [] } = input;
  const out: Suggestion[] = [];
  const rows = debts.filter((d) => d.balance > 0.5).map(debtRow);
  if (!rows.length) return out;

  for (const id of overdueIds) {
    const r = rows.find((x) => x.debt.id === id);
    if (r) out.push({ id: `overdue-${id}`, tone: 'warn', title: `${r.debt.name} is overdue`, body: `You owe ${money(r.debt.balance)}. Settle or agree a new date first, even a part-payment helps, before putting spare money anywhere else.`, focusId: id });
  }

  const stalled = rows.find((r) => r.stalled && r.debt.kind !== 'card');
  if (stalled) out.push({ id: `stalled-${stalled.debt.id}`, tone: 'warn', title: `${stalled.debt.name} is not going down`, body: `Its EMI of ${money(stalled.monthly)} is less than the ${money(Math.round(stalled.monthlyInterest))} interest added every month. Check the EMI and rate you entered, or pay extra.`, focusId: stalled.debt.id });

  // costly cards: the minimum due keeps you in debt for years
  const card = rows.filter((r) => r.debt.kind === 'card' && r.debt.apr >= 18).sort((a, b) => b.debt.apr - a.debt.apr)[0];
  if (card) {
    const full = card.debt.balance;
    const monthlyClear = roundTo(full / 6, 500);
    const plan = simulatePayoff([card.debt], [card.debt.id], Math.max(0, monthlyClear - card.monthly));
    out.push({
      id: `card-${card.debt.id}`,
      tone: 'warn',
      title: `Do not pay only the minimum on ${card.debt.name}`,
      body: `At ${card.debt.apr}% it adds about ${money(Math.round(card.monthlyInterest))} interest a month. Paying only the minimum (about ${money(card.monthly)} a month) takes ${months(card.months)} and costs ${money(Math.round(card.interest))} in interest. Paying about ${money(monthlyClear)} a month clears it in ${months(plan.months)} and cuts the interest to ${money(Math.round(plan.interest))}.`,
      focusId: card.debt.id,
      amount: Math.round(full),
    });
  }

  // using savings on the costliest debt
  const costly = rows.filter((r) => r.debt.apr >= 18 && r.debt.balance > 0.5).sort((a, b) => b.debt.apr - a.debt.apr)[0];
  if (costly && savings >= 10000) {
    const use = Math.min(costly.debt.balance, Math.round(savings / 2 / 1000) * 1000 || savings / 2);
    const e = lumpEffect(costly.debt, use);
    if (e.saved > 500) out.push({ id: `savings-${costly.debt.id}`, tone: 'info', title: 'Part of your savings could clear costly debt', body: `Savings earn far less than the ${costly.debt.apr}% you pay on ${costly.debt.name}. Using ${money(use)} of the ${money(savings)} in your savings accounts would save about ${money(Math.round(e.saved))} in interest. Keep enough aside for emergencies first.`, focusId: costly.debt.id, amount: use });
  }

  // a cheaper rate
  const loanRows = rows.filter((r) => r.debt.kind === 'loan' && !r.stalled && r.debt.apr >= 11 && r.months > 12).sort((a, b) => b.interest - a.interest);
  const refi = loanRows[0];
  if (refi) {
    const cheaper = prepayEffect(refi.debt.balance, refi.debt.apr - 2, refi.monthly, 0);
    const saved = refi.interest - cheaper.interest;
    if (saved > 2000) out.push({ id: `rate-${refi.debt.id}`, tone: 'info', title: `Ask for a lower rate on ${refi.debt.name}`, body: `At ${refi.debt.apr}% you will still pay ${money(Math.round(refi.interest))} in interest. A rate just 2 points lower (${refi.debt.apr - 2}%) with the same EMI saves about ${money(Math.round(saved))} and finishes ${months(refi.months - cheaper.months)} sooner. Ask your lender, or compare a balance transfer, and check the fees first.`, focusId: refi.debt.id });
  }

  // a small regular top-up on the loan with the most interest left
  const big = rows.filter((r) => r.debt.kind === 'loan' && !r.stalled && r.debt.apr > 0 && r.months > 24).sort((a, b) => b.interest - a.interest)[0];
  if (big) {
    const topUp = roundTo(big.monthly * 0.1, 500);
    const e = prepayEffect(big.debt.balance, big.debt.apr, big.monthly, topUp);
    const saved = big.interest - e.interest;
    if (saved > 1000 && extra < topUp) out.push({ id: `topup-${big.debt.id}`, tone: 'good', title: `Round up the ${big.debt.name} EMI`, body: `Paying ${money(topUp)} more each month (about 10% on top of the EMI) finishes ${months(big.months - e.months)} sooner and saves about ${money(Math.round(saved))} in interest.` });
  }

  // a quick win: a loan that is nearly done frees up its EMI
  const quick = rows.filter((r) => r.debt.kind === 'loan' && !r.stalled && r.months > 0 && r.months <= 12 && r.debt.balance <= Math.max(...rows.map((x) => x.debt.balance)) / 2).sort((a, b) => a.debt.balance - b.debt.balance)[0];
  if (quick && rows.length > 1) out.push({ id: `quick-${quick.debt.id}`, tone: 'good', title: `A quick win: ${quick.debt.name}`, body: `Only ${months(quick.months)} left. Clearing it needs ${money(Math.round(quick.debt.balance))} and frees ${money(Math.round(quick.monthly))} every month to put on the next debt${quick.debt.apr === 0 ? '. It costs no interest, so do this only when cash is comfortable' : ''}.`, focusId: quick.debt.id, amount: Math.round(quick.debt.balance) });

  // how heavy EMIs are against income
  const emiTotal = rows.filter((r) => r.debt.kind === 'loan').reduce((a, r) => a + r.monthly, 0);
  if (income > 0 && emiTotal > 0) {
    const share = (emiTotal / income) * 100;
    if (share > 50) out.push({ id: 'burden', tone: 'warn', title: `EMIs take ${Math.round(share)}% of your income`, body: `Above half is too heavy. Avoid any new loan, and put every extra rupee on debt until it comes below 40%. That is ${money(Math.round(emiTotal - income * 0.4))} less in EMIs each month.` });
    else if (share > 40) out.push({ id: 'burden', tone: 'warn', title: `EMIs take ${Math.round(share)}% of your income`, body: `Doable, but one surprise bill can hurt. Getting under 40% means about ${money(Math.round(emiTotal - income * 0.4))} less in EMIs each month, which closing a loan can do.` });
    else out.push({ id: 'burden', tone: 'good', title: `EMIs take ${Math.round(share)}% of your income`, body: 'That is in the healthy range, so you have room to pay extra without strain.' });
  }

  if (extra <= 0) out.push({ id: 'extra', tone: 'info', title: 'Pick a fixed extra amount every month', body: 'Even a small amount on top of the EMIs, paid on salary day, shortens every loan. Set it in "Extra money" above to see the effect.' });

  return out;
}
