import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { durationLabel, ordinal, todayStr } from '@/lib/dates';
import { emiTitle, monthsLeft } from '@/lib/finance';
import { parseAmount } from '@/lib/money';
import { useStore } from '@/store';
import { Btn, Card, T } from '@/ui/kit';
import { AccountPicker, DateField, Field, FormScreen, MoneyInput, Stepper, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';


export default function LoanForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; pay?: string; prepay?: string; name?: string; principal?: string; apr?: string; emi?: string }>();
  const { s, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.loans.find((l) => l.id === id) : undefined;
  const bankish = s.accounts.filter((x) => x.kind !== 'asset' && x.kind !== 'card');

  const [name, setName] = useState(existing?.name ?? (p1(params.name) === 'New loan' ? '' : (p1(params.name) ?? '')));
  const [principal, setPrincipal] = useState(existing ? num(String(Math.round(existing.principal))) : p1(params.principal) ? num(p1(params.principal)!) : '');
  const [outstanding, setOutstanding] = useState(existing ? num(String(Math.round(existing.outstanding))) : '');
  const [apr, setApr] = useState(existing ? String(existing.apr) : (p1(params.apr) ?? ''));
  const [emi, setEmi] = useState(existing ? num(String(Math.round(existing.emi))) : p1(params.emi) ? num(p1(params.emi)!) : '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ?? 5);
  const [accountId, setAccountId] = useState(existing?.accountId ?? bankish[0]?.id ?? '');
  const [tried, setTried] = useState(false);

  // paying this month's EMI
  const [payDate, setPayDate] = useState(todayStr());
  const prepay = p1(params.prepay) ? Number(p1(params.prepay)) || 0 : 0;
  const [payAmount, setPayAmount] = useState(prepay > 0 ? num(String(Math.round(prepay))) : existing ? num(String(Math.round(Math.min(existing.emi, existing.outstanding * (1 + existing.apr / 1200))))) : '');
  const [payFrom, setPayFrom] = useState(existing?.accountId ?? bankish[0]?.id ?? '');

  const P = parseAmount(principal);
  const O = outstanding === '' ? P : parseAmount(outstanding);
  const E = parseAmount(emi);
  const R = Number(apr) || 0;
  const errors = {
    name: tried && !name.trim() ? 'Give the loan a name' : '',
    principal: tried && P <= 0 ? 'Enter the original loan amount' : '',
    emi: tried && E <= 0 ? 'Enter the monthly EMI' : '',
  };
  const left = P > 0 && E > 0 ? monthsLeft(O, R, E) : 0;

  const save = () => {
    setTried(true);
    if (!name.trim() || P <= 0 || E <= 0) return;
    a.saveLoan({ id: existing?.id, name: name.trim(), principal: P, outstanding: Math.max(0, O), apr: R, emi: E, dueDay, accountId: accountId || undefined });
    success();
    toast(existing ? 'Loan saved' : 'Loan added');
    closeForm();
  };

  const showPay = !!existing && existing.outstanding > 0.5;
  const payNow = () => {
    if (!existing || !payFrom) return;
    const amt = parseAmount(payAmount);
    if (amt <= 0) return;
    if (prepay > 0) a.prepayLoan(existing.id, payFrom, payDate, amt);
    else a.payEmi(existing.id, payFrom, payDate, amt);
    success();
    toast(prepay > 0 ? 'Part-payment recorded' : `${emiTitle(existing.name)} recorded`);
    closeForm();
  };

  const paySection = showPay && existing ? (
    <Card style={{ gap: 14 }} key="pay" tint={p1(params.pay) ? C.greenBg : undefined}>
      <T v="h2">{prepay > 0 ? 'Record a part-payment' : 'Record an EMI payment'}</T>
      <T v="small">{prepay > 0 ? 'All of it comes off what you owe. It is on top of your EMI, so this month\'s EMI still shows as due.' : 'Reduces what you owe by the principal part and adds the payment to your ledger.'}</T>
      <MoneyInput label="Amount paid" value={payAmount} onChangeText={setPayAmount} />
      <AccountPicker label="Paid from" value={payFrom} onChange={setPayFrom} kinds={['bank', 'savings', 'cash', 'wallet']} />
      <DateField label="Date" value={payDate} onChange={setPayDate} />
      <Btn label={prepay > 0 ? 'Record part-payment' : 'Record payment'} icon="check" onPress={payNow} disabled={!payFrom || parseAmount(payAmount) <= 0} />
    </Card>
  ) : null;

  return (
    <FormScreen
      title={existing ? existing.name : 'Add loan'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add loan'}
      footer={
        existing ? (
          <Btn
            label="Delete loan"
            kind="danger"
            onPress={() => confirmAction('Delete this loan?', 'Past EMI payments stay in your ledger.', () => { a.deleteLoan(existing.id); closeForm(); toast('Loan deleted'); })}
          />
        ) : undefined
      }>
      {p1(params.pay) ? paySection : null}
      <Field label="Loan name" value={name} onChangeText={setName} placeholder="e.g. Car loan" error={errors.name} autoFocus={!existing} />
      <MoneyInput label="Original loan amount" value={principal} onChangeText={setPrincipal} />
      {errors.principal ? <T v="small" color={C.danger}>{errors.principal}</T> : null}
      <MoneyInput label="Still to repay" value={outstanding} onChangeText={setOutstanding} hint="Leave empty if you have not repaid anything yet." />
      <Field label="Interest rate" value={apr} onChangeText={(t) => setApr(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" suffix="% a year" placeholder="0 for a no-cost EMI" />
      <MoneyInput label="Monthly EMI" value={emi} onChangeText={setEmi} />
      {errors.emi ? <T v="small" color={C.danger}>{errors.emi}</T> : null}
      <Card>
        <Stepper label="EMI due on day" value={dueDay} min={1} max={31} onChange={setDueDay} format={(n) => ordinal(n)} />
      </Card>
      <AccountPicker label="Usually paid from" value={accountId} onChange={setAccountId} kinds={['bank', 'savings', 'cash', 'wallet']} allowNone="Not sure" />
      {left > 0 ? (
        <Card tint={left >= 999 ? C.clayBg : C.greenBg}>
          <T v="small" color={left >= 999 ? C.clay : C.green}>
            {left >= 999 ? 'This EMI does not cover the interest, so the loan would never clear.' : `About ${left} EMIs left, which is ${durationLabel(left)}. Total still to pay ${money(Math.round(E * left))}.`}
          </T>
        </Card>
      ) : null}
      {!p1(params.pay) ? paySection : null}
    </FormScreen>
  );
}
