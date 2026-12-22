import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { dueOn, monthKey, ordinal } from '@/lib/dates';
import { BUCKETS } from '@/lib/defaults';
import { parseAmount } from '@/lib/money';
import type { BucketId } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, T } from '@/ui/kit';
import { AccountPicker, DateField, FormScreen, MoneyInput, Stepper, closeForm, useNum } from '@/ui/forms';
import { success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const MOVABLE: BucketId[] = ['sav', 'inv', 'buf'];

export default function SalaryForm() {
  const num = useNum();
  const { record } = useLocalSearchParams<{ record?: string }>();
  const { s, today, money, a } = useStore();
  const sal = s.salary;
  const [amount, setAmount] = useState(sal.amount ? num(sal.amount) : '');
  const [day, setDay] = useState(sal.day);
  const [accountId, setAccountId] = useState(sal.accountId || s.accounts.find((x) => x.kind === 'bank')?.id || '');
  const [dest, setDest] = useState<Partial<Record<BucketId, string>>>(sal.dest);
  const recording = !!p1(record) && sal.amount > 0;
  const due = dueOn(monthKey(today), sal.day);
  const [date, setDate] = useState(due <= today ? due : today);
  const [recAmount, setRecAmount] = useState(sal.amount ? num(sal.amount) : '');
  const recAmt = parseAmount(recAmount);
  const already = s.txns.some((t) => t.type === 'income' && t.categoryId === 'cat_salary' && monthKey(t.date) === monthKey(date));

  const save = () => {
    const n = parseAmount(amount);
    if (n <= 0 || !accountId) return;
    a.setSalary({ amount: n, day, accountId, dest });
    success();
    toast('Salary saved');
    closeForm();
  };

  const doRecord = () => {
    if (!sal.accountId || recAmt <= 0) return;
    const moved = a.recordSalary(date, recAmt);
    success();
    toast(moved.length ? `Salary recorded and ${moved.length} ${moved.length === 1 ? 'transfer' : 'transfers'} made` : 'Salary recorded');
    closeForm();
  };

  const preview = BUCKETS.filter((b) => MOVABLE.includes(b.id) && dest[b.id] && dest[b.id] !== accountId).map((b) => ({ b, amt: Math.round((recAmt * (sal.split[b.id] ?? 0)) / 100) }));

  const recordCard = recording ? (
    <Card style={{ gap: 14 }} tint={C.greenBg} key="rec">
      <T v="h2">Record this month’s salary</T>
      <MoneyInput label="Amount received" value={recAmount} onChangeText={setRecAmount} />
      <DateField label="Credited on" value={date} onChange={setDate} />
      {already ? <T v="small" color={C.clay}>A salary is already recorded for this month. Recording again will add a second one.</T> : null}
      {preview.length ? (
        <View style={{ gap: 4 }}>
          <T v="label">Then moves</T>
          {preview.map(({ b, amt }) => (
            <T key={b.id} v="body">
              {money(amt, { force: true })} to {s.accounts.find((x) => x.id === dest[b.id])?.name} <T v="small">({b.name})</T>
            </T>
          ))}
        </View>
      ) : (
        <T v="small">Choose destination accounts below to have money moved for you.</T>
      )}
      <Btn label="Record salary" icon="check" onPress={doRecord} disabled={recAmt <= 0 || !sal.accountId} />
    </Card>
  ) : null;

  return (
    <FormScreen title={recording ? 'Record salary' : 'Salary'} onSave={save} saveLabel="Save salary settings" saveDisabled={parseAmount(amount) <= 0 || !accountId}>
      {recordCard}
      <MoneyInput label="Monthly take-home salary" value={amount} onChangeText={setAmount} autoFocus={!sal.amount && !recording} big />
      <Card>
        <Stepper label="Credited on day" value={day} min={1} max={31} onChange={setDay} format={(n) => ordinal(n)} sub="Reminders and the month view follow this day" />
      </Card>
      <AccountPicker label="Credited to" value={accountId} onChange={setAccountId} kinds={['bank', 'savings', 'cash', 'wallet']} />
      <T v="h2">After it lands, move money to</T>
      <T v="small">Optional. When you record a salary, these shares are moved out of the salary account for you. Other shares stay put.</T>
      {MOVABLE.map((id) => {
        const b = BUCKETS.find((x) => x.id === id)!;
        return (
          <AccountPicker
            key={id}
            label={`${b.name} (${sal.split[id] ?? 0}%)`}
            value={dest[id] ?? ''}
            onChange={(v) => setDest((d) => ({ ...d, [id]: v || undefined }))}
            exclude={accountId}
            kinds={id === 'buf' ? ['bank', 'savings', 'cash', 'wallet', 'card'] : ['bank', 'savings', 'cash', 'wallet']}
            allowNone="Don’t move"
          />
        );
      })}
      <T v="tiny">Change the percentages on the Plan screen, under Salary.</T>
    </FormScreen>
  );
}
