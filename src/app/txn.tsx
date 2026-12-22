import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { todayStr } from '@/lib/dates';
import { balances, nextUnpaid, owed } from '@/lib/derive';
import { cardMin } from '@/lib/finance';
import { parseAmount } from '@/lib/money';
import type { TxnType } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, Empty, Segmented, T } from '@/ui/kit';
import { AccountPicker, CategoryPicker, DateField, Field, FormScreen, MoneyInput, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const TYPES: { key: TxnType; label: string }[] = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'invest', label: 'Invest' },
];

export default function TxnForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; type?: string; to?: string }>();
  const { s, today, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.txns.find((t) => t.id === id) : undefined;
  const bal = useMemo(() => balances(s), [s]);

  const spendable = s.accounts.filter((x) => x.kind !== 'asset');
  const money_ = s.accounts.filter((x) => x.kind !== 'asset' && x.kind !== 'card');
  const lastAccount = s.txns[0]?.accountId;
  const defaultFrom = (spendable.find((x) => x.id === lastAccount) ?? money_[0] ?? spendable[0])?.id ?? '';
  const initialType = (existing?.type ?? (TYPES.some((t) => t.key === p1(params.type)) ? (p1(params.type) as TxnType) : p1(params.to) ? 'transfer' : 'expense')) as TxnType;

  const [type, setType] = useState<TxnType>(initialType);
  const [amount, setAmount] = useState(existing ? num(existing.amount) : '');
  const [accountId, setAccountId] = useState(existing?.accountId ?? (p1(params.to) ? (money_[0]?.id ?? '') : defaultFrom));
  const [toId, setToId] = useState(existing?.toAccountId ?? p1(params.to) ?? '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [date, setDate] = useState(existing?.date ?? todayStr());
  const [tried, setTried] = useState(false);

  if (!s.accounts.length) {
    return (
      <FormScreen title="Add transaction">
        <Empty icon="wallet" title="Add an account first" body="Transactions live inside an account, such as your bank, cash or a credit card." action="Add account" onAction={() => router.replace('/account')} />
      </FormScreen>
    );
  }

  if (existing?.loanId) {
    return (
      <FormScreen title="EMI payment">
        <Card style={{ gap: 6 }}>
          <T v="h2">{existing.note}</T>
          <T v="small">
            {money(existing.amount)} paid on {existing.date}. Deleting this payment puts the amount back on the loan balance, so you can record it again correctly.
          </T>
        </Card>
        <Btn
          label="Delete this payment"
          kind="danger"
          onPress={() => confirmAction('Delete EMI payment?', 'The loan balance goes back up by the part that was principal.', () => { a.deleteTxn(existing.id); closeForm(); toast('Payment deleted'); })}
        />
      </FormScreen>
    );
  }

  const amt = parseAmount(amount);
  const cat = categoryId || (type === 'expense' ? 'cat_other' : type === 'income' ? 'cat_other_income' : undefined);
  const toAcc = s.accounts.find((x) => x.id === toId);
  const toCardOwed = toAcc?.kind === 'card' ? owed(bal[toAcc.id] ?? 0) : 0;
  const problem = amt <= 0 ? 'Enter an amount' : !accountId ? 'Choose an account' : type === 'transfer' && !toId ? 'Choose where it goes' : type === 'transfer' && toId === accountId ? 'Pick two different accounts' : '';

  const save = () => {
    setTried(true);
    if (problem) return;
    const base = { date, type, amount: amt, accountId, note: note.trim(), categoryId: type === 'expense' || type === 'income' ? cat : undefined, toAccountId: type === 'transfer' ? toId : undefined };
    if (existing) {
      a.updateTxn(existing.id, { ...base, categoryId: base.categoryId, toAccountId: base.toAccountId });
      toast('Saved');
    } else {
      const before = toAcc?.kind === 'card' ? nextUnpaid(s, today, toAcc.id) : undefined;
      a.addTxn(base);
      toast(before && amt >= before.amount - 0.5 ? `${toAcc?.name} bill marked paid` : 'Transaction added');
    }
    success();
    closeForm();
  };

  return (
    <FormScreen
      title={existing ? 'Edit transaction' : 'Add transaction'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add'}
      footer={
        existing ? (
          <Btn label="Delete" kind="danger" onPress={() => confirmAction('Delete transaction?', 'This cannot be undone.', () => { a.deleteTxn(existing.id); closeForm(); toast('Deleted'); })} />
        ) : undefined
      }>
      <Segmented options={TYPES} value={type} onChange={(t) => { setType(t); setCategoryId(''); }} />
      <MoneyInput label="Amount" value={amount} onChangeText={setAmount} autoFocus={!existing} big />
      {tried && problem ? <T v="small" color={C.danger}>{problem}</T> : null}

      {type === 'transfer' && toCardOwed > 0 ? (
        <View style={{ gap: 6 }}>
          <T v="small">Paying {toAcc?.name}</T>
          <ChipWrap>
            <Chip label={`Minimum ${money(cardMin(toCardOwed), { force: true })}`} onPress={() => setAmount(num(cardMin(toCardOwed)))} />
            <Chip label={`Full ${money(Math.round(toCardOwed), { force: true })}`} onPress={() => setAmount(num(Math.round(toCardOwed)))} />
          </ChipWrap>
        </View>
      ) : null}

      <AccountPicker label={type === 'income' ? 'Paid into' : type === 'transfer' ? 'From' : type === 'invest' ? 'Paid from' : 'Paid with'} value={accountId} onChange={setAccountId} kinds={type === 'income' || type === 'transfer' || type === 'invest' ? ['bank', 'savings', 'cash', 'wallet'] : ['bank', 'savings', 'cash', 'wallet', 'card']} />
      {type === 'transfer' ? <AccountPicker label="To" value={toId} onChange={setToId} exclude={accountId} kinds={['bank', 'savings', 'cash', 'wallet', 'card']} /> : null}
      {type === 'expense' ? <CategoryPicker value={cat} onChange={setCategoryId} kinds={['need', 'want']} /> : null}
      {type === 'income' ? <CategoryPicker value={cat} onChange={setCategoryId} kinds={['income']} /> : null}
      <Field label="Note" value={note} onChangeText={setNote} placeholder={type === 'invest' ? 'e.g. Nifty 50 SIP' : 'Optional'} />
      <DateField label="Date" value={date} onChange={setDate} />
    </FormScreen>
  );
}
