/** "Car loan" -> "Car loan EMI", but "Phone EMI" stays as it is. */
export const emiTitle = (name: string) => (/\bemi\b/i.test(name) ? name : `${name} EMI`);

/** Equated monthly instalment. Handles a 0% loan. */
export function emiCalc(principal: number, aprPct: number, months: number): number {
  if (months <= 0) return 0;
  const r = aprPct / 1200;
  if (r === 0) return principal / months;
  const g = Math.pow(1 + r, months);
  return (principal * r * g) / (g - 1);
}

/** How many EMIs are left to clear a balance. 999 means the EMI does not cover the interest. */
export function monthsLeft(balance: number, aprPct: number, emi: number): number {
  if (balance <= 0) return 0;
  if (emi <= 0) return 999;
  const r = aprPct / 1200;
  if (r === 0) return Math.ceil(balance / emi - 0.1);
  const x = 1 - (r * balance) / emi;
  if (x <= 0) return 999;
  return Math.ceil(-Math.log(x) / Math.log(1 + r) - 0.1);
}

export type YearRow = { year: number; principal: number; interest: number; balance: number };

/** Year-by-year split of principal and interest for a loan paid with a fixed EMI. */
export function amortByYear(principal: number, aprPct: number, emi: number, maxYears = 5): YearRow[] {
  const r = aprPct / 1200;
  const rows: YearRow[] = [];
  let bal = principal;
  for (let y = 1; y <= maxYears && bal > 0.5; y++) {
    let pp = 0;
    let ip = 0;
    for (let m = 0; m < 12 && bal > 0.5; m++) {
      const i = bal * r;
      let p = emi - i;
      if (p > bal) p = bal;
      bal -= p;
      pp += p;
      ip += i;
    }
    rows.push({ year: y, principal: pp, interest: ip, balance: Math.max(0, bal) });
  }
  return rows;
}

/** Effect of paying a fixed extra amount every month on a standard EMI loan. */
export function prepayEffect(principal: number, aprPct: number, emi: number, extra: number) {
  const r = aprPct / 1200;
  let bal = principal;
  let months = 0;
  let interest = 0;
  while (bal > 0.5 && months < 1200) {
    months++;
    const i = bal * r;
    interest += i;
    let p = emi + extra - i;
    if (p <= 0) return { months: 1200, interest };
    if (p > bal) p = bal;
    bal -= p;
  }
  return { months, interest };
}

/** Minimum due on a card: 5% of the balance, never more than the balance. */
export function cardMin(owed: number): number {
  if (owed <= 0) return 0;
  return Math.min(owed, Math.max(Math.round(owed * 0.05), 100));
}

export type Debt = { id: string; name: string; balance: number; apr: number; kind: 'card' | 'loan' | 'borrow'; emi?: number };

const minPay = (d: Debt, b: number) => (d.kind === 'card' ? cardMin(b) : Math.min(d.emi ?? 0, b));

export type PayoffResult = { months: number; interest: number; cleared: Record<string, number> };

/**
 * Month-by-month payoff. Every month you pay all minimums plus `extra`; money freed up
 * when a debt is cleared rolls into the next debt in `order`.
 */
export function simulatePayoff(debts: Debt[], order: string[], extra: number): PayoffResult {
  const ds = debts.filter((d) => d.balance > 0.5).map((d) => ({ ...d, b: d.balance }));
  const byId: Record<string, (typeof ds)[number]> = {};
  ds.forEach((d) => (byId[d.id] = d));
  const ranked = order.map((id) => byId[id]).filter(Boolean);
  ds.forEach((d) => {
    if (!ranked.includes(d)) ranked.push(d);
  });
  const budget = ds.reduce((a, d) => a + minPay(d, d.b), 0) + extra;
  const cleared: Record<string, number> = {};
  let month = 0;
  let interest = 0;
  while (ds.some((d) => d.b > 0.5) && month < 600) {
    month++;
    for (const d of ds) {
      if (d.b > 0) {
        const i = (d.b * d.apr) / 1200;
        d.b += i;
        interest += i;
      }
    }
    let pool = budget;
    for (const d of ds) {
      if (d.b > 0) {
        const p = Math.min(d.b, minPay(d, d.b));
        d.b -= p;
        pool -= p;
      }
    }
    for (const d of ranked) {
      if (pool <= 0) break;
      if (d.b > 0) {
        const p = Math.min(d.b, pool);
        d.b -= p;
        pool -= p;
      }
    }
    for (const d of ds) {
      if (d.b <= 0.5) {
        if (!cleared[d.id]) cleared[d.id] = month;
        d.b = 0;
      }
    }
  }
  return { months: month, interest, cleared };
}

export const orderByApr = (debts: Debt[]) => debts.slice().sort((a, b) => b.apr - a.apr || a.balance - b.balance).map((d) => d.id);
export const orderByBalance = (debts: Debt[]) => debts.slice().sort((a, b) => a.balance - b.balance).map((d) => d.id);

/** Principal portion of an EMI payment. */
export function principalPart(outstanding: number, aprPct: number, payment: number): number {
  const interest = (outstanding * aprPct) / 1200;
  return Math.max(0, Math.min(outstanding, payment - interest));
}

/**
 * What a monthly investment could grow to. Instalments go in at the start of each month and the
 * yearly rate compounds monthly. An estimate only; real returns vary.
 */
export function futureValue(current: number, monthly: number, aprPct: number, months: number): number {
  const r = aprPct / 1200;
  if (months <= 0) return current;
  if (r === 0) return current + monthly * months;
  const g = Math.pow(1 + r, months);
  return current * g + monthly * ((g - 1) / r) * (1 + r);
}
