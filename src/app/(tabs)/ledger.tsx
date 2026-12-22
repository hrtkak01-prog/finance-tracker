import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { addMonths, dayLabel, monthKey, monthLabel } from '@/lib/dates';
import { balances, owed } from '@/lib/derive';
import type { Account, TxnType } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Card, Chip, ChipRow, Empty, Screen, T } from '@/ui/kit';
import { TxnRow, describeTxn } from '@/ui/rows';
import { C, R, S } from '@/ui/theme';

const PAGE = 50;
type Period = 'this' | 'last' | 'all';
const KIND_ICON: Record<Account['kind'], string> = { bank: 'bank', savings: 'coins', cash: 'wallet', wallet: 'wallet', card: 'card', asset: 'home' };

export default function Ledger() {
  const { s, today, money } = useStore();
  const [acct, setAcct] = useState<string>('');
  const [type, setType] = useState<TxnType | ''>('');
  const [period, setPeriod] = useState<Period>('this');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const bal = useMemo(() => balances(s), [s]);
  const mk = monthKey(today);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return s.txns
      .filter((t) => {
        if (acct && t.accountId !== acct && t.toAccountId !== acct) return false;
        if (type && t.type !== type && !(type === 'borrow' && t.type === 'repay')) return false;
        if (period === 'this' && monthKey(t.date) !== mk) return false;
        if (period === 'last' && monthKey(t.date) !== addMonths(mk, -1)) return false;
        if (needle) {
          const d = describeTxn(s, t, acct || undefined);
          if (!(d.title + ' ' + d.sub + ' ' + t.note).toLowerCase().includes(needle)) return false;
        }
        return true;
      })
      .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : x.id < y.id ? 1 : -1));
  }, [s, acct, type, period, q, mk]);

  const totals = useMemo(() => {
    let inc = 0;
    let out = 0;
    for (const t of list) {
      if (t.type === 'income') inc += t.amount;
      else if (t.type === 'expense') out += t.amount;
    }
    return { inc, out };
  }, [list]);

  const shown = list.slice(0, limit);
  const groups: { date: string; items: typeof shown }[] = [];
  for (const t of shown) {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  const selected = s.accounts.find((a) => a.id === acct);

  return (
    <Screen title="Ledger" subtitle={period === 'all' ? 'All time' : monthLabel(period === 'this' ? mk : addMonths(mk, -1))} fab={{ label: 'Add transaction', onPress: () => router.push('/txn') }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.lg }} contentContainerStyle={{ gap: 10, paddingHorizontal: S.lg }}>
        <Tile label="All accounts" value={money(s.accounts.filter((a) => a.kind !== 'card' && a.kind !== 'asset').reduce((x, a) => x + (bal[a.id] ?? 0), 0) - s.accounts.filter((a) => a.kind === 'card').reduce((x, a) => x + owed(bal[a.id] ?? 0), 0))} icon="list" on={!acct} onPress={() => setAcct('')} />
        {s.accounts.map((a) => (
          <Tile
            key={a.id}
            label={a.name}
            value={money(a.kind === 'card' ? owed(bal[a.id] ?? 0) : (bal[a.id] ?? 0))}
            note={a.kind === 'card' ? 'owed' : undefined}
            icon={KIND_ICON[a.kind]}
            on={acct === a.id}
            onPress={() => setAcct(acct === a.id ? '' : a.id)}
          />
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Add account" onPress={() => router.push('/account')} style={[styles.tile, { borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', minWidth: 110 }]}>
          <Icon name="plus" color={C.green} />
          <T v="small" color={C.green} style={{ fontWeight: '600' }}>
            Add account
          </T>
        </Pressable>
      </ScrollView>

      {selected ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="h3">{selected.name}</T>
          <Btn label="Edit account" icon="edit" small kind="outline" onPress={() => router.push(`/account?id=${selected.id}`)} />
        </View>
      ) : null}

      <View style={styles.search}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput
          accessibilityLabel="Search transactions"
          value={q}
          onChangeText={(t) => {
            setQ(t);
            setLimit(PAGE);
          }}
          placeholder="Search notes, categories, accounts"
          placeholderTextColor={C.faint}
          style={{ flex: 1, minWidth: 0, fontSize: 16, color: C.ink, paddingVertical: 0 }}
        />
        {q ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQ('')} hitSlop={10}>
            <Icon name="x" size={16} color={C.muted} />
          </Pressable>
        ) : null}
      </View>

      <ChipRow>
        <Chip label="This month" selected={period === 'this'} onPress={() => setPeriod('this')} />
        <Chip label="Last month" selected={period === 'last'} onPress={() => setPeriod('last')} />
        <Chip label="All time" selected={period === 'all'} onPress={() => setPeriod('all')} />
        <View style={{ width: 8 }} />
        <Chip label="All types" selected={!type} onPress={() => setType('')} />
        <Chip label="Expenses" selected={type === 'expense'} onPress={() => setType('expense')} />
        <Chip label="Income" selected={type === 'income'} onPress={() => setType('income')} />
        <Chip label="Transfers" selected={type === 'transfer'} onPress={() => setType('transfer')} />
        <Chip label="To plans" selected={type === 'plan'} onPress={() => setType('plan')} />
        <Chip label="Borrowing" selected={type === 'borrow'} onPress={() => setType('borrow')} />
        {s.txns.some((t) => t.type === 'invest') ? <Chip label="Invested" selected={type === 'invest'} onPress={() => setType('invest')} /> : null}
      </ChipRow>

      {list.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <T v="small">
            {list.length} {list.length === 1 ? 'transaction' : 'transactions'}
          </T>
          <T v="small" color={C.green} num>
            In {money(totals.inc)}
          </T>
          <T v="small" color={C.clay} num>
            Out {money(totals.out)}
          </T>
        </View>
      ) : null}

      {s.txns.length === 0 ? (
        <Empty icon="list" title="Your ledger is empty" body={s.accounts.length ? 'Record your first transaction and it will show up here, grouped by day.' : 'Start by adding an account, such as your bank, cash or a credit card.'} action={s.accounts.length ? 'Add transaction' : 'Add account'} onAction={() => router.push(s.accounts.length ? '/txn' : '/account')} />
      ) : list.length === 0 ? (
        <Empty icon="search" title="Nothing matches" body="Try another month, type or search word." action="Clear filters" onAction={() => { setQ(''); setType(''); setAcct(''); setPeriod('all'); }} />
      ) : (
        groups.map((g) => (
          <View key={g.date} style={{ gap: 6 }}>
            <T v="label">{g.date === today ? 'Today' : dayLabel(g.date)}</T>
            <Card pad={false} style={{ paddingHorizontal: 16 }}>
              {g.items.map((t, i) => (
                <TxnRow key={t.id} t={t} perspective={acct || undefined} last={i === g.items.length - 1} />
              ))}
            </Card>
          </View>
        ))
      )}
      {list.length > limit ? <Btn label={`Show ${Math.min(PAGE, list.length - limit)} more`} kind="outline" onPress={() => setLimit(limit + PAGE)} /> : null}
    </Screen>
  );
}

function Tile({ label, value, note, icon, on, onPress }: { label: string; value: string; note?: string; icon: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.tile, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
      <Icon name={icon} size={18} color={on ? C.white : C.muted} />
      <T v="small" color={on ? '#B7C2BC' : C.muted} numberOfLines={1}>
        {label}
      </T>
      <T v="h3" num color={on ? C.white : C.ink} numberOfLines={1}>
        {value}
        {note ? <T v="tiny" color={on ? '#B7C2BC' : C.muted}>{`  ${note}`}</T> : null}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { width: 150, padding: 14, gap: 4, borderRadius: R.lg, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  search: { height: 48, borderRadius: R.md, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
