import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { relativeDays, shortDate, todayStr } from '@/lib/dates';
import { borrowStatus } from '@/lib/derive';
import { parseAmount } from '@/lib/money';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, ListRow, ProgressBar, SectionHead, T } from '@/ui/kit';
import { AccountPicker, DateField, Field, FormScreen, MoneyInput, ToggleRow, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C, tone } from '@/ui/theme';

export default function BorrowForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; pay?: string; need?: string }>();
  const { s, today, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.borrowings.find((b) => b.id === id) : undefined;
  const st = existing ? borrowStatus(s.txns, existing, today) : null;
  const bankish = s.accounts.filter((x) => x.kind === 'bank' || x.kind === 'savings' || x.kind === 'cash' || x.kind === 'wallet');

  const [who, setWho] = useState(existing?.who ?? '');
  const [amount, setAmount] = useState(p1(params.need) ? num(p1(params.need)!) : '');
  const [rate, setRate] = useState(existing && existing.rate ? String(existing.rate) : '');
  const [date, setDate] = useState(existing?.date ?? todayStr());
  const [hasDue, setHasDue] = useState(existing ? !!existing.due : false);
  const [due, setDue] = useState(existing?.due ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [into, setInto] = useState(bankish.find((x) => x.kind === 'bank')?.id ?? bankish[0]?.id ?? '');
  const [tried, setTried] = useState(false);

  // paying back
  const [payAmount, setPayAmount] = useState(st && st.outstanding > 0 ? num(String(Math.round(st.outstanding))) : '');
  const [payInterest, setPayInterest] = useState('');
  const [payFrom, setPayFrom] = useState(bankish.find((x) => x.kind === 'bank')?.id ?? bankish[0]?.id ?? '');
  const [payDate, setPayDate] = useState(todayStr());

  const A = parseAmount(amount);
  const R = Number(rate) || 0;
  const dueDate = hasDue ? due || todayStr() : undefined;
  const errors = { who: tried && !who.trim() ? 'Who did you borrow from?' : '', amount: tried && !existing && A <= 0 ? 'Enter the amount' : '' };

  const save = () => {
    setTried(true);
    if (!who.trim() || (!existing && A <= 0)) return;
    if (existing) {
      a.updateBorrowing(existing.id, { who: who.trim(), rate: R, date, due: dueDate, note: note.trim() || undefined });
      toast('Saved');
    } else {
      a.addBorrowing({ who: who.trim(), amount: A, rate: R, date, due: dueDate, note: note.trim() || undefined }, into || undefined);
      toast(into ? `${money(A, { force: true })} added to your account` : 'Borrowing added');
    }
    success();
    closeForm();
  };

  const repay = () => {
    if (!existing || !payFrom) return;
    const amt = parseAmount(payAmount);
    const int = parseAmount(payInterest);
    if (amt <= 0 && int <= 0) return;
    a.repayBorrowing(existing.id, payFrom, payDate, amt, int);
    success();
    toast(`Repayment recorded`);
    closeForm();
  };

  const history = existing ? s.txns.filter((t) => t.borrowId === existing.id).sort((x, y) => (x.date < y.date ? 1 : -1)) : [];
  const open = !!st && st.outstanding > 0.5;

  const paySection =
    existing && st ? (
      <Card key="pay" style={{ gap: 14 }} tint={p1(params.pay) ? C.greenBg : undefined}>
        <T v="h2">{open ? 'Record a repayment' : 'Fully repaid'}</T>
        {open ? (
          <>
            <T v="small">
              You still owe {money(st.outstanding)}
              {st.interestDue > 0.5 ? `, plus about ${money(Math.round(st.interestDue))} interest so far` : ''}. Repaying reduces what you owe. Interest you pay is recorded as an expense.
            </T>
            <MoneyInput label="Paid towards what you borrowed" value={payAmount} onChangeText={setPayAmount} autoFocus={!!p1(params.pay)} />
            <ChipWrap>
              <Chip label={`All ${money(Math.round(st.outstanding), { force: true })}`} onPress={() => setPayAmount(num(String(Math.round(st.outstanding))))} />
              <Chip label="Half" onPress={() => setPayAmount(num(String(Math.round(st.outstanding / 2))))} />
            </ChipWrap>
            {existing.rate > 0 ? <MoneyInput label="Interest paid with it (optional)" value={payInterest} onChangeText={setPayInterest} hint={st.interestDue > 0.5 ? `About ${money(Math.round(st.interestDue), { force: true })} has built up.` : undefined} /> : null}
            <AccountPicker label="Paid from" value={payFrom} onChange={setPayFrom} kinds={['bank', 'savings', 'cash', 'wallet']} />
            <DateField label="Date" value={payDate} onChange={setPayDate} />
            <Btn label="Record repayment" icon="check" onPress={repay} disabled={!payFrom || (parseAmount(payAmount) <= 0 && parseAmount(payInterest) <= 0)} />
          </>
        ) : (
          <T v="small">Nothing left to pay back.</T>
        )}
      </Card>
    ) : null;

  return (
    <FormScreen
      title={existing ? existing.who : 'Borrowed money'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add'}
      footer={
        existing ? (
          <Btn
            label="Delete this borrowing"
            kind="danger"
            onPress={() =>
              confirmAction('Delete this borrowing?', 'It also removes the money received, repayments and interest entries linked to it from your accounts and ledger.', () => {
                a.deleteBorrowing(existing.id);
                closeForm();
                toast('Deleted');
              })
            }
          />
        ) : undefined
      }>
      {p1(params.pay) ? paySection : null}
      {existing && st ? (
        <Card tint={C.ink} style={{ gap: 6 }}>
          <T v="label" color="#B7C2BC">
            Still to pay back
          </T>
          <T v="hero" color={C.white} num>
            {money(st.outstanding)}
          </T>
          <ProgressBar pct={existing.amount > 0 ? (st.repaid / existing.amount) * 100 : 0} color="#9ED8C0" track="rgba(255,255,255,0.2)" />
          <T v="small" color="#B7C2BC">
            {money(existing.amount)} borrowed {shortDate(existing.date)} · {money(st.repaid)} repaid
            {st.interestDue > 0.5 ? ` · about ${money(Math.round(st.interestDue))} interest so far` : ''}
          </T>
          {st.days !== undefined && open ? (
            <T v="h3" color={st.overdue ? '#F2B49A' : '#9ED8C0'}>
              {st.overdue ? `Overdue since ${shortDate(existing.due!)}` : `Due ${shortDate(existing.due!)} · ${relativeDays(st.days)}`}
            </T>
          ) : null}
        </Card>
      ) : null}
      <Field label="Borrowed from" value={who} onChangeText={setWho} placeholder="e.g. Rohan, a friend, a lender" autoFocus={!existing && !p1(params.need)} error={errors.who} />
      {!existing ? (
        <>
          <MoneyInput label="Amount borrowed" value={amount} onChangeText={setAmount} autoFocus={!!p1(params.need)} />
          {errors.amount ? <T v="small" color={C.danger}>{errors.amount}</T> : null}
        </>
      ) : null}
      <Field label="Interest" value={rate} onChangeText={(t) => setRate(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" suffix="% a year" placeholder="0 if none. Simple interest." />
      <DateField label="Borrowed on" value={date} onChange={setDate} />
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow title="Has a pay-back date" sub="You get a reminder before it" value={hasDue} onChange={(v) => { setHasDue(v); if (v && !due) setDue(todayStr()); }} last={!hasDue} />
        {hasDue ? (
          <View style={{ paddingBottom: 8 }}>
            <DateField label="Pay back by" value={due || todayStr()} onChange={setDue} />
          </View>
        ) : null}
      </Card>
      {!existing ? (
        <View style={{ gap: 6 }}>
          <AccountPicker label="Money received into" value={into} onChange={setInto} kinds={['bank', 'savings', 'cash', 'wallet']} allowNone="Not added to an account" />
          <T v="tiny">It adds to that account’s balance and to what you owe, so your net worth does not change. It is not counted as income.</T>
        </View>
      ) : null}
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional, e.g. for the deposit" />
      {!p1(params.pay) ? paySection : null}
      {history.length ? (
        <>
          <SectionHead title="History" />
          <Card pad={false} style={{ paddingHorizontal: 16 }}>
            {history.map((t, i, arr) => (
              <ListRow
                key={t.id}
                icon={t.type === 'borrow' ? 'down' : t.type === 'repay' ? 'up' : 'coins'}
                tone={tone(3)}
                title={t.type === 'borrow' ? 'Money received' : t.type === 'repay' ? 'Repaid' : 'Interest paid'}
                sub={`${shortDate(t.date)} · ${s.accounts.find((x) => x.id === t.accountId)?.name ?? 'Deleted account'}`}
                right={money(t.amount)}
                last={i === arr.length - 1}
                onPress={() => router.push(`/txn?id=${t.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}
    </FormScreen>
  );
}
