import { EMI_CAT, SALARY_CAT, defaultCategories, emptyState } from './defaults';
import { addMonths, dueOn, monthKey, pad } from './dates';
import { balances, occurrences, priceKey } from './derive';
import { emiTitle } from './finance';
import type { AppState, Loan, Reminder, Scheme, Trade, Txn } from './types';

/** Demo data so every screen has something on it. Dates are placed relative to `today`. */
export function makeSample(today: string): AppState {
  const cur = monthKey(today);
  const prev = addMonths(cur, -1);
  const prev2 = addMonths(cur, -2);
  const td = Number(today.slice(8, 10));

  const back = (off: number) => `${cur}-${pad(Math.max(1, td - off))}`;
  const onDay = (day: number): string | null => (day <= td ? `${cur}-${pad(day)}` : null);

  const s = emptyState(today);
  s.onboarded = true;
  s.since = `${cur}-01`;

  // ----- budgets
  const caps: Record<string, number> = {
    cat_groceries: 8000,
    cat_dining: 4000,
    cat_transport: 5000,
    cat_utilities: 4000,
    cat_shopping: 6000,
    cat_health: 2000,
    cat_entertainment: 2500,
    cat_travel: 5000,
    cat_home: 5000,
    cat_insurance: 3000,
    cat_education: 2500,
    [EMI_CAT]: 56000,
  };
  s.categories = defaultCategories().map((c) => ({ ...c, budget: caps[c.id] ?? 0 }));

  // ----- accounts (openings are worked out below so that today's balances come out as targets)
  s.accounts = [
    { id: 'acc_salary', name: 'Salary Account', kind: 'bank', opening: 0 },
    { id: 'acc_savings', name: 'Savings Account', kind: 'savings', opening: 0 },
    { id: 'acc_cash', name: 'Cash', kind: 'cash', opening: 0 },
    { id: 'acc_upi', name: 'UPI Wallet', kind: 'wallet', opening: 0 },
    { id: 'acc_rewards', name: 'Rewards Card', kind: 'card', opening: 0, limit: 150000, apr: 42, dueDay: 27, last4: '4417' },
    { id: 'acc_travel', name: 'Travel Card', kind: 'card', opening: 0, limit: 100000, apr: 39.6, dueDay: 3, last4: '9052' },
    { id: 'acc_assets', name: 'Property & vehicle', kind: 'asset', opening: 3650000 },
  ];

  // ----- loans (outstanding already reflects this month's payments)
  const loans: Loan[] = [
    { id: 'loan_personal', name: 'Personal loan', principal: 250000, outstanding: 142000, apr: 14.5, emi: 9800, dueDay: 5, accountId: 'acc_salary' },
    { id: 'loan_car', name: 'Car loan', principal: 650000, outstanding: 420000, apr: 9.2, emi: 14200, dueDay: 10, accountId: 'acc_salary' },
    { id: 'loan_home', name: 'Home loan', principal: 3500000, outstanding: 2850000, apr: 8.5, emi: 28500, dueDay: 7, accountId: 'acc_salary' },
    { id: 'loan_phone', name: 'Phone EMI', principal: 42000, outstanding: 21000, apr: 0, emi: 3500, dueDay: 15, accountId: 'acc_salary' },
  ];
  s.loans = loans;

  // ----- transactions
  const txns: Txn[] = [];
  let n = 0;
  const add = (t: Omit<Txn, 'id'> | null) => {
    if (t) txns.push({ id: `t_demo_${++n}`, ...t });
  };
  const exp = (date: string, amount: number, accountId: string, categoryId: string, note: string): Omit<Txn, 'id'> => ({ date, type: 'expense', amount, accountId, categoryId, note });

  // salary for the last three months
  for (const mk of [prev2, prev, cur]) {
    const date = mk === cur ? onDay(1) : `${mk}-01`;
    if (date) add({ date, type: 'income', amount: 150000, accountId: 'acc_salary', categoryId: SALARY_CAT, note: 'Salary' });
  }
  // EMIs paid in the last two months, and this month for every EMI date that has passed
  for (const mk of [prev2, prev, cur]) {
    for (const l of loans) {
      const date = mk === cur ? onDay(l.dueDay) : `${mk}-${pad(l.dueDay)}`;
      if (date) add({ date, type: 'expense', amount: l.emi, accountId: 'acc_salary', categoryId: EMI_CAT, note: emiTitle(l.name), loanId: l.id });
    }
  }
  // earlier months, in brief
  add(exp(`${prev}-04`, 7420, 'acc_salary', 'cat_groceries', 'Groceries'));
  add(exp(`${prev}-09`, 3150, 'acc_rewards', 'cat_dining', 'Dining out'));
  add(exp(`${prev}-12`, 5200, 'acc_rewards', 'cat_shopping', 'Shopping'));
  add(exp(`${prev}-18`, 2780, 'acc_salary', 'cat_utilities', 'Electricity and water'));
  add(exp(`${prev}-21`, 3600, 'acc_upi', 'cat_transport', 'Fuel'));
  add(exp(`${prev2}-10`, 6850, 'acc_salary', 'cat_groceries', 'Groceries'));
  add(exp(`${prev2}-17`, 4100, 'acc_rewards', 'cat_shopping', 'Shopping'));
  // instalments into schemes: the last two months, and this month once the day has passed
  const plan = (planId: string, amount: number, day: number, note: string, accountId = 'acc_salary') => {
    add({ date: `${prev2}-${pad(day)}`, type: 'plan', amount, accountId, note, planId });
    add({ date: `${prev}-${pad(day)}`, type: 'plan', amount, accountId, note, planId });
    add(onDay(day) ? { date: onDay(day)!, type: 'plan', amount, accountId, note, planId } : null);
  };
  plan('sch_nifty', 10000, 2, 'Nifty 50 SIP');
  plan('sch_rd', 5000, 8, 'Recurring deposit');
  plan('sch_ppf', 4000, 20, 'PPF');
  // money moved into a goal, which is not an expense
  add({ date: `${prev}-10`, type: 'plan', amount: 6000, accountId: 'acc_salary', note: 'Goa trip', planId: 'goal_goa' });
  add(onDay(10) ? { date: onDay(10)!, type: 'plan', amount: 6000, accountId: 'acc_salary', note: 'Goa trip', planId: 'goal_goa' } : null);
  // borrowed from people: one repaid in part, one with interest
  add({ date: `${prev}-20`, type: 'borrow', amount: 20000, accountId: 'acc_salary', note: 'Borrowed from Rohan (friend)', borrowId: 'bor_rohan' });
  add({ date: back(6), type: 'repay', amount: 5000, accountId: 'acc_upi', note: 'Repaid Rohan (friend)', borrowId: 'bor_rohan' });
  add({ date: `${prev2}-15`, type: 'borrow', amount: 30000, accountId: 'acc_salary', note: 'Borrowed from Suresh (family friend)', borrowId: 'bor_suresh' });
  add({ date: `${prev}-15`, type: 'transfer', amount: 20000, accountId: 'acc_salary', toAccountId: 'acc_savings', note: 'Monthly savings' });
  add({ date: `${prev}-25`, type: 'transfer', amount: 18000, accountId: 'acc_salary', toAccountId: 'acc_rewards', note: 'Card payment' });

  // this month
  add(exp(back(0), 640, 'acc_rewards', 'cat_dining', 'Zomato'));
  add(exp(back(1), 2840, 'acc_upi', 'cat_groceries', 'BigBasket'));
  add(exp(back(2), 420, 'acc_upi', 'cat_transport', 'Uber'));
  add(exp(back(3), 3799, 'acc_rewards', 'cat_shopping', 'Amazon'));
  add(exp(back(4), 2310, 'acc_salary', 'cat_utilities', 'Electricity bill'));
  add(exp(back(5), 780, 'acc_upi', 'cat_health', 'Pharmacy'));
  add(exp(back(6), 649, 'acc_rewards', 'cat_entertainment', 'Netflix'));
  add({ date: back(7), type: 'income', amount: 12000, accountId: 'acc_salary', categoryId: 'cat_freelance', note: 'Freelance project' });
  add(exp(back(8), 3150, 'acc_salary', 'cat_groceries', 'DMart'));
  add(exp(back(9), 1980, 'acc_travel', 'cat_dining', 'Dinner out'));
  add(exp(back(10), 3000, 'acc_upi', 'cat_transport', 'Fuel'));
  add({ date: back(11), type: 'income', amount: 1240, accountId: 'acc_savings', categoryId: 'cat_dividends', note: 'Dividend' });
  add(exp(back(12), 4500, 'acc_rewards', 'cat_shopping', 'Clothes'));
  add({ date: back(13), type: 'transfer', amount: 20000, accountId: 'acc_salary', toAccountId: 'acc_savings', note: 'Monthly savings' });
  add(exp(back(14), 2500, 'acc_salary', 'cat_home', 'Home maintenance'));
  add({ date: back(15), type: 'transfer', amount: 10000, accountId: 'acc_salary', toAccountId: 'acc_rewards', note: 'Card payment' });
  add(exp(back(16), 2199, 'acc_travel', 'cat_education', 'Online course'));
  add(exp(back(3), 220, 'acc_cash', 'cat_transport', 'Auto fare'));
  add(exp(back(5), 180, 'acc_cash', 'cat_dining', 'Tea and snacks'));
  s.txns = txns;

  // ----- targets for today's balances
  const eff = balances(s);
  const target: Record<string, number> = {
    acc_salary: 84320,
    acc_savings: 345000,
    acc_cash: 10540,
    acc_upi: 4780,
    acc_rewards: 24860,
    acc_travel: 2060,
  };
  s.accounts = s.accounts.map((a) => {
    const t = target[a.id];
    if (t === undefined) return a;
    // balances() above ran with every opening at zero, so eff is just the effect of transactions.
    return { ...a, opening: a.kind === 'card' ? Math.max(0, t + eff[a.id]) : t - eff[a.id] };
  });

  // ----- reminders
  const inDays = (k: number) => {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, td + k, 12);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const reminders: Reminder[] = [
    { id: 'rem_gym', title: 'Gym membership', amount: 1800, kind: 'bill', repeat: 'monthly', dueDay: 12 },
    { id: 'rem_net', title: 'Broadband', amount: 999, kind: 'bill', repeat: 'monthly', dueDay: 24 },
    { id: 'rem_ins', title: 'Health insurance premium', amount: 24500, kind: 'bill', repeat: 'once', dueDay: 1, date: inDays(16) },
  ];
  s.reminders = reminders;

  // ----- schemes and borrowings
  const schemes: Scheme[] = [
    { id: 'sch_nifty', name: 'Nifty 50 index fund SIP', kind: 'sip', monthly: 10000, dueDay: 2, accountId: 'acc_salary', opening: 120000, value: 168400, valueAt: today, expected: 12, started: `${addMonths(cur, -14)}-02` },
    { id: 'sch_rd', name: 'Recurring deposit', kind: 'rd', monthly: 5000, dueDay: 8, accountId: 'acc_salary', opening: 60000, expected: 7, started: `${addMonths(cur, -12)}-08` },
    { id: 'sch_ppf', name: 'PPF', kind: 'ppf', monthly: 4000, dueDay: 20, accountId: 'acc_salary', opening: 240000, value: 262000, valueAt: `${prev}-28`, expected: 7.1, started: `${addMonths(cur, -30)}-20` },
  ];
  // The typed values were taken at the dates below, so only instalments recorded after them are added on top.
  for (const sc of schemes) if (sc.value !== undefined && sc.valueAt) sc.valueMoved = txns.filter((t) => t.type === 'plan' && t.planId === sc.id && t.date <= sc.valueAt!).reduce((a, t) => a + t.amount, 0);
  s.schemes = schemes;
  s.borrowings = [
    { id: 'bor_rohan', who: 'Rohan (friend)', amount: 20000, rate: 0, date: `${prev}-20`, due: inDays(18), note: 'For the security deposit' },
    { id: 'bor_suresh', who: 'Suresh (family friend)', amount: 30000, rate: 12, date: `${prev2}-15`, due: `${addMonths(cur, 2)}-10` },
  ];

  // ----- goals
  s.goals = [
    { id: 'goal_emergency', name: 'Emergency fund', target: 500000, saved: 215000, deadline: addMonths(cur, 14), icon: 'shield', plan: 20000 },
    { id: 'goal_goa', name: 'Goa trip', target: 60000, saved: 38500, deadline: addMonths(cur, 4), icon: 'plane', plan: 6000 },
    { id: 'goal_laptop', name: 'New laptop', target: 90000, saved: 22000, deadline: addMonths(cur, 6), icon: 'laptop', plan: 8000 },
  ];

  // ----- stocks and crypto
  const trades: Trade[] = [];
  const buy = (asset: Trade['asset'], symbol: string, name: string, monthsAgo: number, qty: number, price: number, side: Trade['side'] = 'buy', fee = 0) =>
    trades.push({ id: `tr_demo_${trades.length + 1}`, asset, symbol, name, side, qty, price, fee, date: `${addMonths(cur, -monthsAgo)}-${pad(Math.min(td, 10))}` });
  buy('stock', 'RELIANCE', 'Reliance Industries', 9, 25, 2410);
  buy('stock', 'TCS', 'Tata Consultancy Services', 8, 10, 3520);
  buy('stock', 'INFY', 'Infosys', 7, 40, 1380);
  buy('stock', 'HDFCBANK', 'HDFC Bank', 6, 30, 1540);
  buy('stock', 'ITC', 'ITC', 5, 150, 410);
  buy('stock', 'NIFTYBEES', 'Nippon Nifty 50 BeES', 4, 200, 235);
  const fee = (qty: number, price: number) => Math.round(qty * price * 0.004);
  buy('crypto', 'BTC', 'Bitcoin', 8, 0.012, 5400000, 'buy', fee(0.012, 5400000));
  buy('crypto', 'BTC', 'Bitcoin', 3, 0.008, 6200000, 'buy', fee(0.008, 6200000));
  buy('crypto', 'ETH', 'Ethereum', 7, 0.5, 215000, 'buy', fee(0.5, 215000));
  buy('crypto', 'ETH', 'Ethereum', 2, 0.2, 260000, 'sell', fee(0.2, 260000));
  buy('crypto', 'SOL', 'Solana', 5, 6, 11500, 'buy', fee(6, 11500));
  buy('crypto', 'SOL', 'Solana', 1, 0.08, 0, 'reward');
  buy('crypto', 'USDT', 'Tether', 4, 500, 86, 'buy', fee(500, 86));
  s.trades = trades;

  const quote = (asset: Trade['asset'], sym: string, price: number) => (s.prices[priceKey(asset, sym)] = { price, at: today });
  quote('stock', 'RELIANCE', 2780);
  quote('stock', 'TCS', 3890);
  quote('stock', 'INFY', 1610);
  quote('stock', 'HDFCBANK', 1720);
  quote('stock', 'ITC', 465);
  quote('stock', 'NIFTYBEES', 262);
  quote('crypto', 'BTC', 7250000);
  quote('crypto', 'ETH', 285000);
  quote('crypto', 'SOL', 14200);
  quote('crypto', 'USDT', 87);

  // ----- salary plan and debt payoff
  s.salary = {
    amount: 150000,
    day: 1,
    accountId: 'acc_salary',
    split: { emi: 39, ess: 22, sav: 14, inv: 10, want: 8, buf: 7 },
    dest: { sav: 'acc_savings', buf: 'acc_rewards' },
  };
  s.strategy = 'avalanche';
  s.extraDebt = 10500;

  // Anything that fell due earlier this month was handled already.
  for (const o of occurrences(s, today, 0)) {
    if (o.due < today && !o.paid && o.due >= `${cur}-01`) s.paid[o.key] = true;
  }
  for (const r of reminders) {
    const due = dueOn(cur, r.dueDay);
    if (r.repeat === 'monthly' && due <= today) s.paid[`${r.id}:${cur}`] = true;
  }
  for (const a of s.accounts) {
    if (a.kind === 'card' && a.dueDay && dueOn(cur, a.dueDay) <= today) s.paid[`${a.id}:${cur}`] = true;
  }
  return s;
}
