import { emptyState } from './defaults';
import type { AppState } from './types';

export const STORAGE_KEY = 'fin.v1';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
const obj = <T extends object>(v: unknown, fallback: T): T => (isObj(v) ? (v as T) : fallback);

/** Merge saved data onto the defaults so older saves keep working when fields are added. */
export function migrate(raw: unknown, today: string): AppState {
  const base = emptyState(today);
  if (!isObj(raw)) return base;
  const settings = obj<Partial<AppState['settings']>>(raw.settings, {});
  const salary = obj<Partial<AppState['salary']>>(raw.salary, {});
  return {
    ...base,
    onboarded: raw.onboarded === true,
    since: typeof raw.since === 'string' ? raw.since : today,
    accounts: arr(raw.accounts, base.accounts),
    categories: arr(raw.categories, base.categories),
    txns: arr(raw.txns, base.txns),
    loans: arr(raw.loans, base.loans),
    reminders: arr(raw.reminders, base.reminders),
    goals: arr(raw.goals, base.goals),
    schemes: arr(raw.schemes, base.schemes),
    borrowings: arr(raw.borrowings, base.borrowings),
    trades: arr(raw.trades, base.trades),
    prices: obj(raw.prices, base.prices),
    paid: obj(raw.paid, base.paid),
    muted: obj(raw.muted, base.muted),
    budgetAdj: obj(raw.budgetAdj, base.budgetAdj),
    salary: { ...base.salary, ...salary, split: { ...base.salary.split, ...obj(salary.split, {}) }, dest: obj(salary.dest, {}) },
    strategy: raw.strategy === 'snowball' || raw.strategy === 'custom' ? raw.strategy : 'avalanche',
    extraDebt: typeof raw.extraDebt === 'number' ? raw.extraDebt : 0,
    customOrder: arr(raw.customOrder, []),
    settings: {
      ...base.settings,
      ...settings,
      modules: { ...base.settings.modules, ...obj(settings.modules, {}) },
    },
  };
}

export function serialize(s: AppState): string {
  return JSON.stringify(s);
}

export function exportBackup(s: AppState, now = new Date()): string {
  return JSON.stringify({ app: 'finance-tracker', version: 1, exportedAt: now.toISOString(), data: s }, null, 2);
}

/** Accepts an export from exportBackup, or a bare saved state. Returns an error message for anything else. */
export function parseBackup(text: string, today: string): { ok: true; state: AppState } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That is not valid backup text.' };
  }
  const data = isObj(raw) && isObj(raw.data) ? raw.data : raw;
  if (!isObj(data) || !Array.isArray(data.accounts) || !Array.isArray(data.txns)) {
    return { ok: false, error: 'That does not look like a backup from this app.' };
  }
  const state = migrate(data, today);
  state.onboarded = true;
  return { ok: true, state };
}
