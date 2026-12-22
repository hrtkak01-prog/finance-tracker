import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';
import { emptyState } from '@/lib/defaults';
import { todayStr } from '@/lib/dates';
import { uid } from '@/lib/id';
import { fmt as fmtMoney, fmtShort as fmtShortMoney } from '@/lib/money';
import * as M from '@/lib/mutations';
import { STORAGE_KEY, exportBackup, migrate, parseBackup, serialize } from '@/lib/persist';
import { makeSample } from '@/lib/sample';
import type { Account, AppState, AssetClass, BucketId, Borrowing, Category, Goal, Loan, Reminder, SalaryConfig, Scheme, Settings, Strategy, Trade, Txn } from '@/lib/types';
import { priceKey } from '@/lib/derive';

type WithoutId<T> = Omit<T, 'id'> & { id?: string };

export type Store = {
  s: AppState;
  ready: boolean;
  today: string;
  /** Format an amount. Respects the hide-balances setting unless `force` is set. */
  money: (n: number, o?: { sign?: boolean; force?: boolean; decimals?: number }) => string;
  moneyShort: (n: number, force?: boolean) => string;
  a: {
    addTxn: (t: Omit<Txn, 'id'>) => string;
    updateTxn: (id: string, patch: Partial<Omit<Txn, 'id'>>) => void;
    deleteTxn: (id: string) => void;
    saveAccount: (a: WithoutId<Account>) => string;
    deleteAccount: (id: string) => void;
    saveLoan: (l: WithoutId<Loan>) => string;
    deleteLoan: (id: string) => void;
    payEmi: (loanId: string, accountId: string, date: string, amount?: number) => void;
    prepayLoan: (loanId: string, accountId: string, date: string, amount: number) => void;
    saveReminder: (r: WithoutId<Reminder>) => string;
    deleteReminder: (id: string) => void;
    setPaid: (key: string, paid: boolean) => void;
    toggleMute: (refId: string) => void;
    saveGoal: (g: WithoutId<Goal>) => string;
    deleteGoal: (id: string) => void;
    addToGoal: (id: string, amount: number) => void;
    saveScheme: (x: WithoutId<Scheme>) => string;
    deleteScheme: (id: string) => void;
    /** Adds a borrowing. With an account, the money is also recorded as arriving in it. */
    addBorrowing: (b: Omit<Borrowing, 'id'>, receiveInto?: string) => string;
    updateBorrowing: (id: string, patch: Partial<Omit<Borrowing, 'id' | 'amount'>>) => void;
    repayBorrowing: (id: string, accountId: string, date: string, amount: number, interest?: number) => void;
    deleteBorrowing: (id: string) => void;
    addTrade: (t: Omit<Trade, 'id'>) => void;
    deleteTrade: (id: string) => void;
    setPrice: (asset: AssetClass, symbol: string, price: number) => void;
    setPrices: (updates: { asset: AssetClass; symbol: string; price: number }[]) => void;
    saveCategory: (c: WithoutId<Category>) => string;
    deleteCategory: (id: string) => void;
    setBudget: (catId: string, amount: number) => void;
    moveBudget: (month: string, from: string, to: string, amount: number) => void;
    setSalary: (patch: Partial<SalaryConfig>) => void;
    recordSalary: (date: string, amount?: number) => { bucket: BucketId; amount: number; to: string }[];
    setSettings: (patch: Partial<Settings>) => void;
    setModule: (k: keyof Settings['modules'], on: boolean) => void;
    setStrategy: (v: Strategy) => void;
    setExtraDebt: (v: number) => void;
    setCustomOrder: (ids: string[]) => void;
    startFresh: () => void;
    loadSample: () => void;
    resetAll: () => void;
    exportData: () => string;
    importData: (text: string) => { ok: true } | { ok: false; error: string };
  };
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<AppState>(() => emptyState(todayStr()));
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState(todayStr());
  const latest = useRef(s);
  const todayRef = useRef(today);
  const loaded = useRef(false);

  // Actions read these from event handlers, so they only need to be current after each commit.
  useEffect(() => {
    latest.current = s;
    todayRef.current = today;
  }, [s, today]);

  // Load what was saved on this phone.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (alive && raw) setS(migrate(JSON.parse(raw), todayStr()));
      } catch {
        // A damaged save should not stop the app opening; start empty.
      }
      if (alive) {
        loaded.current = true;
        setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Save shortly after every change, and straight away when the app goes to the background.
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, serialize(s)).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [s, ready]);

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'inactive') {
        if (loaded.current) AsyncStorage.setItem(STORAGE_KEY, serialize(latest.current)).catch(() => {});
      }
      if (st === 'active') setToday(todayStr());
    });
    return () => sub.remove();
  }, []);

  const cur = s.settings.currency;
  const hide = s.settings.hideBalances;
  const money = useCallback<Store['money']>(
    (n, o) => (hide && !o?.force ? '••••' : fmtMoney(n, cur, { sign: o?.sign, decimals: o?.decimals })),
    [cur, hide],
  );
  const moneyShort = useCallback<Store['moneyShort']>((n, force) => (hide && !force ? '••••' : fmtShortMoney(n, cur)), [cur, hide]);

  const a = useMemo<Store['a']>(() => {
    const set = (fn: (p: AppState) => AppState) => setS((p) => fn(p));
    const upsert = <T extends { id: string }>(list: T[], item: T): T[] => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);
    return {
      addTxn: (t) => {
        const id = uid('t');
        set((p) => M.addTxn(p, { ...t, id }, todayRef.current));
        return id;
      },
      updateTxn: (id, patch) => set((p) => M.updateTxn(p, id, patch)),
      deleteTxn: (id) => set((p) => M.removeTxn(p, id)),
      saveAccount: (acc) => {
        const id = acc.id ?? uid('acc');
        set((p) => ({ ...p, accounts: upsert(p.accounts, { ...acc, id, created: acc.created ?? p.accounts.find((x) => x.id === id)?.created ?? todayRef.current }) }));
        return id;
      },
      deleteAccount: (id) => set((p) => M.deleteAccount(p, id)),
      saveLoan: (l) => {
        const id = l.id ?? uid('loan');
        set((p) => ({ ...p, loans: upsert(p.loans, { ...l, id, created: l.created ?? p.loans.find((x) => x.id === id)?.created ?? todayRef.current }) }));
        return id;
      },
      deleteLoan: (id) => set((p) => M.deleteLoan(p, id)),
      payEmi: (loanId, accountId, date, amount) => set((p) => M.payEmi(p, loanId, accountId, date, amount)),
      prepayLoan: (loanId, accountId, date, amount) => set((p) => M.prepayLoan(p, loanId, accountId, date, amount)),
      saveReminder: (r) => {
        const id = r.id ?? uid('rem');
        set((p) => ({ ...p, reminders: upsert(p.reminders, { ...r, id, created: r.created ?? p.reminders.find((x) => x.id === id)?.created ?? todayRef.current }) }));
        return id;
      },
      deleteReminder: (id) => set((p) => ({ ...p, reminders: p.reminders.filter((r) => r.id !== id) })),
      setPaid: (key, paid) =>
        set((p) => {
          const next = { ...p.paid };
          if (paid) next[key] = true;
          else delete next[key];
          return { ...p, paid: next };
        }),
      toggleMute: (refId) =>
        set((p) => {
          const next = { ...p.muted };
          if (next[refId]) delete next[refId];
          else next[refId] = true;
          return { ...p, muted: next };
        }),
      saveGoal: (g) => {
        const id = g.id ?? uid('goal');
        set((p) => ({ ...p, goals: upsert(p.goals, { ...g, id }) }));
        return id;
      },
      deleteGoal: (id) => set((p) => M.deleteGoalSafe(p, id)),
      addToGoal: (id, amount) => set((p) => ({ ...p, goals: p.goals.map((g) => (g.id === id ? { ...g, saved: Math.max(0, g.saved + amount) } : g)) })),
      saveScheme: (x) => {
        const id = x.id ?? uid('sch');
        set((p) => ({ ...p, schemes: upsert(p.schemes, { ...x, id, created: x.created ?? p.schemes.find((y) => y.id === id)?.created ?? todayRef.current }) }));
        return id;
      },
      deleteScheme: (id) => set((p) => M.deleteScheme(p, id)),
      addBorrowing: (b, receiveInto) => {
        const id = uid('bor');
        set((p) => M.addBorrowing(p, { ...b, id, created: todayRef.current }, receiveInto));
        return id;
      },
      updateBorrowing: (id, patch) => set((p) => ({ ...p, borrowings: p.borrowings.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
      repayBorrowing: (id, accountId, date, amount, interest) => set((p) => M.repayBorrowing(p, id, accountId, date, amount, interest)),
      deleteBorrowing: (id) => set((p) => M.deleteBorrowing(p, id)),
      addTrade: (t) => set((p) => ({ ...p, trades: [...p.trades, { ...t, symbol: t.symbol.toUpperCase(), id: uid('tr') }] })),
      deleteTrade: (id) => set((p) => ({ ...p, trades: p.trades.filter((t) => t.id !== id) })),
      setPrice: (asset, symbol, price) => set((p) => ({ ...p, prices: { ...p.prices, [priceKey(asset, symbol)]: { price, at: todayRef.current } } })),
      setPrices: (updates) =>
        set((p) => {
          const prices = { ...p.prices };
          for (const u of updates) prices[priceKey(u.asset, u.symbol)] = { price: u.price, at: todayRef.current };
          return { ...p, prices };
        }),
      saveCategory: (c) => {
        const id = c.id ?? uid('cat');
        set((p) => ({ ...p, categories: upsert(p.categories, { ...c, id }) }));
        return id;
      },
      deleteCategory: (id) => set((p) => M.deleteCategory(p, id)),
      setBudget: (catId, amount) => set((p) => ({ ...p, categories: p.categories.map((c) => (c.id === catId ? { ...c, budget: Math.max(0, amount) } : c)) })),
      moveBudget: (month, from, to, amount) => set((p) => M.moveBudget(p, month, from, to, amount)),
      setSalary: (patch) => set((p) => ({ ...p, salary: { ...p.salary, ...patch } })),
      recordSalary: (date, amount) => {
        const r = M.recordSalary(latest.current, date, todayRef.current, amount);
        setS((p) => M.recordSalary(p, date, todayRef.current, amount).state);
        return r.moved;
      },
      setSettings: (patch) => set((p) => ({ ...p, settings: { ...p.settings, ...patch } })),
      setModule: (k, on) => set((p) => ({ ...p, settings: { ...p.settings, modules: { ...p.settings.modules, [k]: on } } })),
      setStrategy: (v) => set((p) => ({ ...p, strategy: v })),
      setExtraDebt: (v) => set((p) => ({ ...p, extraDebt: Math.max(0, v) })),
      setCustomOrder: (ids) => set((p) => ({ ...p, customOrder: ids })),
      startFresh: () => set((p) => ({ ...p, onboarded: true })),
      loadSample: () => {
        const keep = latest.current.settings;
        const sample = makeSample(todayRef.current);
        setS({ ...sample, settings: { ...sample.settings, currency: keep.currency, appLock: keep.appLock, notifications: keep.notifications, hideBalances: keep.hideBalances } });
      },
      resetAll: () => {
        const e = emptyState(todayRef.current);
        e.onboarded = true;
        e.settings = { ...e.settings, currency: latest.current.settings.currency };
        setS(e);
      },
      exportData: () => exportBackup(latest.current),
      importData: (text) => {
        const r = parseBackup(text, todayRef.current);
        if (!r.ok) return r;
        setS(r.state);
        return { ok: true };
      },
    };
  }, []);

  const value = useMemo<Store>(() => ({ s, ready, today, money, moneyShort, a }), [s, ready, today, money, moneyShort, a]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
