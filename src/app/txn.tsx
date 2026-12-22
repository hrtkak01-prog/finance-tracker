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
import { AccountPicker, CategoryPicker, DateField, Field, FormScreen, Label, MoneyInput, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const TYPES: { key: TxnType; label: string }[] = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'plan', label: 'To plan' },
];
// Older entries may be plain "invest" (shares and crypto); keep them editable.
const TYPES_WITH_INVEST = [...TYPES, { key: 'invest' as TxnType, label: 'Invest' }];

export default function TxnForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; type?: string; to?: string; plan?: string }>();
  const { s, today, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.txns.find((t) => t.id === id) : undefined;
  const bal = useMemo(() => balances(s), [s]);

  const spendable = s.accounts.filter((x) => x.kind !== 'asset');
  const money_ = s.accounts.filter((x) => x.kind !== 'asset' && x.kind !== 'card');
  const lastAccount = s.txns[0]?.accountId;
  const defaultFrom = (spendable.find((x) => x.id === lastAccount) ?? money_[0] ?? spendable[0])?.id ?? '';
  const initialType = (existing?.type ?? (TYPES.some((t) => t.key === p1(params.type)) ? (p1(params.type) as TxnType) : p1(params.to) ? 'transfer' : p1(params.plan) ? 'plan' : 'expense')) as TxnType;

  const [type, setType] = useState<TxnType>(initialType);
  const [amount, setAmount] = useState(existing ? num(existing.amount) : '');
  const [accountId, setAccountId] = useState(existing?.accountId ?? (p1(params.to) ? (money_[0]?.id ?? '') : defaultFrom));
  const [toId, setToId] = useState(existing?.toAccountId ?? p1(params.to) ?? '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [planId, setPlanId] = useState(existing?.planId ?? p1(params.plan) ?? '');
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

  if (existing && (existing.type === 'borrow' || existing.type === 'repay')) {
    const who = s.borrowings.find((b) => b.id === existing.borrowId)?.who;
    return (
      <FormScreen title={existing.type === 'borrow' ? 'Money borrowed' : 'Repayment'}>
        <Card style={{ gap: 6 }}>
          <T v="h2">{existing.note || (existing.type === 'borrow' ? 'Borrowed' : 'Repaid')}</T>
          <T v="small">
            {money(existing.amount)} on {existing.date}.{who ? ` Part of what you owe ${who}.` : ''} {existing.type === 'repay' ? 'Deleting it puts the amount back on what you owe.' : 'Deleting it only removes the money from your account; the debt stays until you delete the borrowing in Credit.'}
          </T>
        </Card>
        {existing.borrowId && who ? <Btn label="Open borrowing" kind="outline" onPress={() => router.replace(`/borrow?id=${existing.borrowId}`)} /> : null}
        <Btn label="Delete this entry" kind="danger" onPress={() => confirmAction('Delete this entry?', 'This cannot be undone.', () => { a.deleteTxn(existing.id); closeForm(); toast('Deleted'); })} />
      </FormScreen>
    );
  }

  const amt = parseAmount(amount);
  const cat = categoryId || (type === 'expense' ? 'cat_other' : type === 'income' ? 'cat_other_income' : undefined);
  const toAcc = s.accounts.find((x) => x.id === toId);
  const toCardOwed = toAcc?.kind === 'card' ? owed(bal[toAcc.id] ?? 0) : 0;
  const plans = [
    ...s.schemes.map((x) => ({ id: x.id, name: x.name, icon: 'chart', kind: 'scheme' as const, monthly: x.monthly, accountId: x.accountId })),
    ...s.goals.map((x) => ({ id: x.id, name: x.name, icon: x.icon, kind: 'goal' as const, monthly: x.plan, accountId: undefined as string | undefined })),
  ];
  const plan = plans.find((x) => x.id === planId);
  const choosePlan = (id: string) => {
    setPlanId(id);
    const p = plans.find((x) => x.id === id);
    if (p && !existing) {
      if (!amount && p.monthly > 0) setAmount(num(p.monthly));
      if (p.accountId && money_.some((x) => x.id === p.accountId)) setAccountId(p.accountId);
    }
  };
  const problem = amt <= 0 ? 'Enter an amount' : !accountId ? 'Choose an account' : type === 'transfer' && !toId ? 'Choose where it goes' : type === 'transfer' && toId === accountId ? 'Pick two different accounts' : type === 'plan' && !plan ? 'Choose the plan it goes into' : '';

  const save = () => {
    setTried(true);
    if (problem) return;
    const base = { date, type, amount: amt, accountId, note: note.trim(), categoryId: type === 'expense' || type === 'income' ? cat : undefined, toAccountId: type === 'transfer' ? toId : undefined, planId: type === 'plan' ? planId : undefined };
    if (existing) {
      a.updateTxn(existing.id, { ...base, categoryId: base.categoryId, toAccountId: base.toAccountId });
      toast('Saved');
    } else {
      const before = toAcc?.kind === 'card' ? nextUnpaid(s, today, toAcc.id) : undefined;
      a.addTxn(base);
      toast(type === 'plan' && plan ? `${money(amt, { force: true })} moved to ${plan.name}` : before && amt >= before.amount - 0.5 ? `${toAcc?.name} bill marked paid` : 'Transaction added');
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
      <Segmented options={existing?.type === 'invest' ? TYPES_WITH_INVEST : TYPES} value={type} onChange={(t) => { setType(t); setCategoryId(''); }} />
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

      <AccountPicker label={type === 'income' ? 'Paid into' : type === 'transfer' || type === 'plan' ? 'From' : type === 'invest' ? 'Paid from' : 'Paid with'} value={accountId} onChange={setAccountId} kinds={type === 'income' || type === 'transfer' || type === 'invest' || type === 'plan' ? ['bank', 'savings', 'cash', 'wallet'] : ['bank', 'savings', 'cash', 'wallet', 'card']} />
      {type === 'plan' ? (
        <View style={{ gap: 10 }}>
          <Card tint={C.purpleBg}>
            <T v="small" color={C.purple}>
              Moving money into a plan is not an expense. It leaves your cash on hand but stays part of your net worth.
            </T>
          </Card>
          <View>
            <Label>Into which plan</Label>
            {plans.length ? (
              <ChipWrap>
                {plans.map((p) => (
                  <Chip key={p.id} label={p.name} icon={p.icon} selected={planId === p.id} onPress={() => choosePlan(p.id)} />
                ))}
              </ChipWrap>
            ) : (
              <Card style={{ gap: 10 }}>
                <T v="small">You have no schemes or goals yet. Add one and money can be moved into it.</T>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Btn label="Add a scheme" small kind="soft" icon="chart" onPress={() => router.replace('/scheme')} />
                  <Btn label="Add a goal" small kind="soft" icon="target" onPress={() => router.replace('/goal')} />
                </View>
              </Card>
            )}
          </View>
        </View>
      ) : null}
      {type === 'transfer' ? <AccountPicker label="To" value={toId} onChange={setToId} exclude={accountId} kinds={['bank', 'savings', 'cash', 'wallet', 'card']} /> : null}
      {type === 'expense' ? <CategoryPicker value={cat} onChange={setCategoryId} kinds={['need', 'want']} /> : null}
      {type === 'income' ? <CategoryPicker value={cat} onChange={setCategoryId} kinds={['income']} /> : null}
      <Field label="Note" value={note} onChangeText={setNote} placeholder={type === 'invest' ? 'e.g. Nifty 50 SIP' : type === 'plan' ? 'e.g. March instalment' : 'Optional'} />
      <DateField label="Date" value={date} onChange={setDate} />
    </FormScreen>
  );
}
