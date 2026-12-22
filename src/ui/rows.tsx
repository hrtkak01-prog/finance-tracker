import { router } from 'expo-router';
import { relativeDays, shortDate } from '@/lib/dates';
import type { Occurrence } from '@/lib/derive';
import type { AppState, Txn } from '@/lib/types';
import { useStore } from '@/store';
import { ListRow, Pill } from './kit';
import { C, TONES, catTone, tone } from './theme';

export function describeTxn(s: AppState, t: Txn, perspective?: string) {
  const cat = s.categories.find((c) => c.id === t.categoryId);
  const from = s.accounts.find((a) => a.id === t.accountId)?.name ?? 'Deleted account';
  const to = s.accounts.find((a) => a.id === t.toAccountId);
  if (t.type === 'transfer') {
    const toCard = to?.kind === 'card';
    const incoming = perspective && t.toAccountId === perspective;
    return {
      title: t.note || (toCard ? `Payment to ${to?.name}` : 'Transfer'),
      sub: `${from} → ${to?.name ?? 'Deleted account'}`,
      icon: toCard ? 'card' : 'swap',
      tone: tone(2),
      sign: perspective ? (incoming ? 1 : -1) : 0,
    };
  }
  if (t.type === 'plan') {
    const sc = s.schemes.find((x) => x.id === t.planId);
    const g = s.goals.find((x) => x.id === t.planId);
    const name = sc?.name ?? g?.name ?? 'Deleted plan';
    return { title: t.note || `To ${name}`, sub: `${from} → ${name}`, icon: g?.icon ?? 'chart', tone: tone(4), sign: perspective ? -1 : 0 };
  }
  if (t.type === 'borrow' || t.type === 'repay') {
    const who = s.borrowings.find((b) => b.id === t.borrowId)?.who ?? 'someone';
    const inc = t.type === 'borrow';
    return { title: t.note || (inc ? `Borrowed from ${who}` : `Repaid ${who}`), sub: `${inc ? 'Borrowed' : 'Repayment'} · ${from}`, icon: inc ? 'down' : 'up', tone: tone(3), sign: perspective ? (inc ? 1 : -1) : 0 };
  }
  if (t.type === 'invest') return { title: t.note || 'Investment', sub: `Invested · ${from}`, icon: 'chart', tone: tone(2), sign: -1 };
  if (t.type === 'income') return { title: t.note || cat?.name || 'Income', sub: `${cat?.name ?? 'Income'} · ${from}`, icon: cat?.icon ?? 'down', tone: tone(0), sign: 1 };
  return { title: t.note || cat?.name || 'Expense', sub: `${cat?.name ?? 'Other'} · ${from}`, icon: cat?.icon ?? 'gift', tone: catTone(cat), sign: -1 };
}

export function TxnRow({ t, perspective, last, showDate }: { t: Txn; perspective?: string; last?: boolean; showDate?: boolean }) {
  const { s, money } = useStore();
  const d = describeTxn(s, t, perspective);
  const color = d.sign > 0 ? C.green : d.sign < 0 ? C.ink : C.blue;
  const text = d.sign === 0 ? money(t.amount) : (d.sign > 0 ? '+' : '−') + money(t.amount);
  return (
    <ListRow
      icon={d.icon}
      tone={d.tone}
      title={d.title}
      sub={showDate ? `${d.sub} · ${shortDate(t.date)}` : d.sub}
      right={text}
      rightColor={color}
      last={last}
      onPress={() => router.push(`/txn?id=${t.id}`)}
    />
  );
}

const KIND_TONE: Record<Occurrence['kind'], number> = { card: 3, emi: 5, bill: 1, sip: 2, salary: 0, other: 4 };
const KIND_ICON: Record<Occurrence['kind'], string> = { card: 'card', emi: 'bank', bill: 'bolt', sip: 'chart', salary: 'brief', other: 'bell' };

export function occTone(o: Occurrence) {
  return TONES[KIND_TONE[o.kind]];
}
export const occIcon = (o: Occurrence) => KIND_ICON[o.kind];

export function OccRow({ o, last, onPress }: { o: Occurrence; last?: boolean; onPress?: () => void }) {
  const { money } = useStore();
  const when = o.paid ? (o.income ? 'Received' : 'Paid') : o.overdue ? `Overdue · ${shortDate(o.due)}` : `${shortDate(o.due)} · ${relativeDays(o.days)}`;
  return (
    <ListRow
      icon={occIcon(o)}
      tone={occTone(o)}
      title={o.title}
      sub={o.kind === 'card' ? `${when} · minimum due` : when}
      right={money(o.amount)}
      rightColor={o.income ? C.green : o.overdue ? C.danger : C.ink}
      badge={o.overdue ? <Pill label="Overdue" tone={{ fg: C.danger, bg: C.dangerBg }} /> : o.paid ? <Pill label={o.income ? 'Received' : 'Paid'} tone={{ fg: C.green, bg: C.greenBg }} /> : undefined}
      last={last}
      onPress={onPress}
    />
  );
}
