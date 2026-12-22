export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';

/** 'asset' is a manually valued holding such as a house, vehicle or gold. */
export type AccountKind = 'bank' | 'savings' | 'cash' | 'wallet' | 'card' | 'asset';

export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  /** Opening balance. For a credit card this is the amount currently owed. */
  opening: number;
  limit?: number;
  apr?: number;
  dueDay?: number;
  last4?: string;
  /** Date it was added. Due dates before this are not treated as overdue. */
  created?: string;
};

export type CategoryKind = 'need' | 'want' | 'income';

export type Category = {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  /** Index into the colour palette. */
  color: number;
  /** Monthly budget for expense categories. 0 means no budget. */
  budget: number;
};

/**
 * 'invest' moves money out of an account into shares or crypto.
 * 'plan' moves money out of an account into a scheme (SIP, RD, PPF...) or a goal. It is not an expense.
 * 'borrow' is money coming in that you owe back, and 'repay' is paying it back. Neither is income or an expense.
 */
export type TxnType = 'expense' | 'income' | 'transfer' | 'invest' | 'plan' | 'borrow' | 'repay';

export type Txn = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  type: TxnType;
  /** Always positive; the type decides the direction. */
  amount: number;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  /** Set when this transaction pays a loan EMI. */
  loanId?: string;
  /** Part of an EMI that reduced the loan balance, so deleting the payment can put it back. */
  loanPrincipal?: number;
  /** A part-payment made on top of the EMI. It does not count as that month's EMI. */
  loanPrepay?: boolean;
  /** For type 'plan': the scheme or goal the money went into. */
  planId?: string;
  /** Set on money borrowed, repaid, or interest paid for a borrowing. */
  borrowId?: string;
};

export type SchemeKind = 'sip' | 'rd' | 'ppf' | 'nps' | 'fd' | 'gold' | 'chit' | 'other';

/** A monthly investment plan or savings scheme: a mutual fund SIP, recurring deposit, PPF and so on. */
export type Scheme = {
  id: string;
  name: string;
  kind: SchemeKind;
  /** Planned amount each month. 0 for a scheme without a monthly instalment. */
  monthly: number;
  dueDay: number;
  /** Account the instalment usually comes from. */
  accountId?: string;
  /** Amount already put in before you started tracking it here. */
  opening: number;
  /** A value you typed in, as of `valueAt`. Instalments recorded after that are added on top. */
  value?: number;
  valueAt?: string;
  /** How much had been moved into the scheme when `value` was typed, so only newer instalments are added on top. */
  valueMoved?: number;
  /** Expected yearly return in percent. Only used for the growth estimate. */
  expected?: number;
  /** YYYY-MM-DD of the first instalment. */
  started: string;
  /** YYYY-MM after which no more instalments are due. */
  endMonth?: string;
  paused?: boolean;
  created?: string;
};

/** Money borrowed from a person or lender outside your cards and loans. */
export type Borrowing = {
  id: string;
  who: string;
  amount: number;
  /** Simple interest, percent a year. 0 for none. */
  rate: number;
  /** YYYY-MM-DD borrowed on. */
  date: string;
  /** YYYY-MM-DD to pay back by. */
  due?: string;
  note?: string;
  created?: string;
};

export type Loan = {
  id: string;
  name: string;
  principal: number;
  outstanding: number;
  apr: number;
  emi: number;
  dueDay: number;
  accountId?: string;
  created?: string;
};

export type ReminderKind = 'bill' | 'sip' | 'other';

export type Reminder = {
  id: string;
  title: string;
  amount: number;
  kind: ReminderKind;
  repeat: 'monthly' | 'once';
  dueDay: number;
  /** Used when repeat is 'once'. */
  date?: string;
  created?: string;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** YYYY-MM */
  deadline: string;
  icon: string;
  /** What you plan to put in each month. */
  plan: number;
};

export type AssetClass = 'stock' | 'crypto';

export type Trade = {
  id: string;
  asset: AssetClass;
  symbol: string;
  name: string;
  side: 'buy' | 'sell' | 'reward';
  qty: number;
  price: number;
  fee: number;
  date: string;
};

export type PriceInfo = { price: number; at: string };

export type BucketId = 'emi' | 'ess' | 'sav' | 'inv' | 'want' | 'buf';

export type SalaryConfig = {
  amount: number;
  day: number;
  accountId: string;
  split: Record<BucketId, number>;
  /** Where each bucket's money should be moved when salary is recorded. */
  dest: Partial<Record<BucketId, string>>;
};

export type Method = '50/30/20' | '60/20/20' | '70/20/10';
export type Strategy = 'avalanche' | 'snowball' | 'custom';

export type Settings = {
  currency: Currency;
  leadDays: 1 | 3 | 7;
  method: Method;
  hideBalances: boolean;
  appLock: boolean;
  notifications: boolean;
  modules: { emi: boolean; salary: boolean; goals: boolean; stocks: boolean; crypto: boolean; schemes: boolean };
};

export type AppState = {
  v: 1;
  onboarded: boolean;
  /** Date tracking began. Older due dates are not treated as overdue. */
  since: string;
  accounts: Account[];
  categories: Category[];
  txns: Txn[];
  loans: Loan[];
  reminders: Reminder[];
  goals: Goal[];
  schemes: Scheme[];
  borrowings: Borrowing[];
  trades: Trade[];
  prices: Record<string, PriceInfo>;
  /** Occurrence keys marked as paid. */
  paid: Record<string, true>;
  /** Reminder source ids that have alerts turned off. */
  muted: Record<string, true>;
  /** Per-month budget moves: monthKey -> categoryId -> delta. */
  budgetAdj: Record<string, Record<string, number>>;
  salary: SalaryConfig;
  strategy: Strategy;
  extraDebt: number;
  customOrder: string[];
  settings: Settings;
};
