import type { AppState, BucketId, Category, SchemeKind } from './types';

export const SALARY_CAT = 'cat_salary';
export const EMI_CAT = 'cat_emi';

const c = (id: string, name: string, kind: Category['kind'], icon: string, color: number): Category => ({ id, name, kind, icon, color, budget: 0 });

export const defaultCategories = (): Category[] => [
  c('cat_groceries', 'Groceries', 'need', 'basket', 0),
  c('cat_dining', 'Dining', 'want', 'food', 1),
  c('cat_transport', 'Transport', 'need', 'car', 2),
  c('cat_utilities', 'Utilities', 'need', 'bolt', 3),
  c('cat_shopping', 'Shopping', 'want', 'bag', 4),
  c('cat_health', 'Health', 'need', 'heart', 1),
  c('cat_entertainment', 'Entertainment', 'want', 'film', 4),
  c('cat_travel', 'Travel', 'want', 'plane', 2),
  c('cat_home', 'Home', 'need', 'home', 3),
  c('cat_insurance', 'Insurance', 'need', 'shield', 0),
  c('cat_education', 'Education', 'need', 'book', 2),
  c(EMI_CAT, 'EMI & loans', 'need', 'bank', 5),
  c('cat_other', 'Other', 'want', 'gift', 5),
  c(SALARY_CAT, 'Salary', 'income', 'brief', 0),
  c('cat_freelance', 'Freelance', 'income', 'laptop', 0),
  c('cat_dividends', 'Dividends', 'income', 'coins', 0),
  c('cat_interest', 'Interest', 'income', 'coins', 0),
  c('cat_other_income', 'Other income', 'income', 'gift', 0),
];

export const BUCKETS: { id: BucketId; name: string; short: string; icon: string; color: string; bg: string }[] = [
  { id: 'emi', name: 'EMIs & loans', short: 'EMIs', icon: 'bank', color: '#15201B', bg: '#E8E5DB' },
  { id: 'ess', name: 'Essentials & bills', short: 'bills', icon: 'basket', color: '#0B5D4B', bg: '#DCEFE7' },
  { id: 'sav', name: 'Savings goals', short: 'goals', icon: 'target', color: '#6A44A8', bg: '#EAE2F6' },
  { id: 'inv', name: 'Invest (SIP)', short: 'invest', icon: 'chart', color: '#2753A3', bg: '#DEE7F7' },
  { id: 'want', name: 'Lifestyle', short: 'lifestyle', icon: 'bag', color: '#B4491A', bg: '#FBE6DA' },
  { id: 'buf', name: 'Extra debt payoff', short: 'debt', icon: 'fire', color: '#8A5A00', bg: '#F7EBC9' },
];

export const METHODS = {
  '50/30/20': [50, 30, 20],
  '60/20/20': [60, 20, 20],
  '70/20/10': [70, 20, 10],
} as const;

export const emptyState = (today: string): AppState => ({
  v: 1,
  onboarded: false,
  since: today,
  accounts: [],
  categories: defaultCategories(),
  txns: [],
  loans: [],
  reminders: [],
  goals: [],
  schemes: [],
  borrowings: [],
  trades: [],
  prices: {},
  paid: {},
  muted: {},
  budgetAdj: {},
  salary: { amount: 0, day: 1, accountId: '', split: { emi: 35, ess: 25, sav: 15, inv: 10, want: 10, buf: 5 }, dest: {} },
  strategy: 'avalanche',
  extraDebt: 0,
  customOrder: [],
  settings: {
    currency: 'INR',
    leadDays: 3,
    method: '50/30/20',
    hideBalances: false,
    appLock: false,
    notifications: false,
    modules: { emi: true, salary: true, goals: true, stocks: true, crypto: true, schemes: true },
  },
});

export const SCHEME_KINDS: { key: SchemeKind; label: string; short: string }[] = [
  { key: 'sip', label: 'Mutual fund SIP', short: 'SIP' },
  { key: 'rd', label: 'Recurring deposit', short: 'RD' },
  { key: 'ppf', label: 'PPF', short: 'PPF' },
  { key: 'nps', label: 'NPS', short: 'NPS' },
  { key: 'fd', label: 'Fixed deposit', short: 'FD' },
  { key: 'gold', label: 'Gold scheme', short: 'Gold' },
  { key: 'chit', label: 'Chit fund', short: 'Chit' },
  { key: 'other', label: 'Other', short: 'Scheme' },
];
