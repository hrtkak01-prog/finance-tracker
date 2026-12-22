import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SCHEME_KINDS } from '@/lib/defaults';
import { addMonths, monthKey, monthsBetween, ordinal, shortDate, todayStr } from '@/lib/dates';
import { movedInto, schemeStatus } from '@/lib/derive';
import { futureValue } from '@/lib/finance';
import { parseAmount } from '@/lib/money';
import type { SchemeKind } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, ListRow, SectionHead, T } from '@/ui/kit';
import { AccountPicker, DateField, Field, FormScreen, Label, MoneyInput, Stepper, ToggleRow, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C, tone } from '@/ui/theme';

export default function SchemeForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; pay?: string }>();
  const { s, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.schemes.find((x) => x.id === id) : undefined;
  const st = existing ? schemeStatus(s, existing) : null;
  const bankish = s.accounts.filter((x) => x.kind === 'bank' || x.kind === 'savings' || x.kind === 'cash' || x.kind === 'wallet');

  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<SchemeKind>(existing?.kind ?? 'sip');
  const [monthly, setMonthly] = useState(existing ? num(String(existing.monthly)) : '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ?? 5);
  const [accountId, setAccountId] = useState(existing?.accountId ?? bankish[0]?.id ?? '');
  const [opening, setOpening] = useState(existing && existing.opening ? num(String(existing.opening)) : '');
  const [value, setValue] = useState(existing && st?.valued ? num(String(Math.round(st.value))) : '');
  const [expected, setExpected] = useState(existing?.expected !== undefined ? String(existing.expected) : '');
  const [started, setStarted] = useState(existing?.started ?? todayStr());
  const [hasEnd, setHasEnd] = useState(!!existing?.endMonth);
  const [months, setMonths] = useState(existing?.endMonth ? Math.max(1, monthsBetween(monthKey(existing.started), existing.endMonth) + 1) : 60);
  const [paused, setPaused] = useState(!!existing?.paused);
  const [tried, setTried] = useState(false);

  // recording an instalment
  const [payAmount, setPayAmount] = useState(existing && existing.monthly > 0 ? num(String(existing.monthly)) : '');
  const [payFrom, setPayFrom] = useState(existing?.accountId ?? bankish[0]?.id ?? '');
  const [payDate, setPayDate] = useState(todayStr());

  const M = parseAmount(monthly);
  const O = parseAmount(opening);
  const E = Number(expected) || 0;
  const typedValue = value.trim() !== '';
  const V = parseAmount(value);

  const save = () => {
    setTried(true);
    if (!name.trim()) return;
    let valueAt = existing?.valueAt;
    let valueMoved = existing?.valueMoved;
    if (typedValue && (!existing || !st?.valued || Math.round(st.value) !== Math.round(V))) {
      valueAt = todayStr();
      valueMoved = existing ? movedInto(s.txns, existing.id) : 0;
    }
    a.saveScheme({
      id: existing?.id,
      name: name.trim(),
      kind,
      monthly: M,
      dueDay,
      accountId: accountId || undefined,
      opening: O,
      value: typedValue ? V : undefined,
      valueAt: typedValue ? valueAt : undefined,
      valueMoved: typedValue ? valueMoved : undefined,
      expected: expected.trim() === '' ? undefined : E,
      started,
      endMonth: hasEnd ? addMonths(monthKey(started), months - 1) : undefined,
      paused,
    });
    success();
    toast(existing ? 'Scheme saved' : 'Scheme added');
    closeForm();
  };

  const record = () => {
    if (!existing || !payFrom) return;
    const amt = parseAmount(payAmount);
    if (amt <= 0) return;
    a.addTxn({ date: payDate, type: 'plan', amount: amt, accountId: payFrom, planId: existing.id, note: existing.name });
    success();
    toast(`${money(amt, { force: true })} moved into ${existing.name}`);
    closeForm();
  };

  const invested = st ? st.invested : O;
  const current = st ? st.value : O;
  const grows = M > 0 && E > 0;
  const history = existing ? s.txns.filter((t) => t.type === 'plan' && t.planId === existing.id).sort((x, y) => (x.date < y.date ? 1 : -1)) : [];

  const paySection = existing ? (
    <Card style={{ gap: 14 }} key="pay" tint={p1(params.pay) ? C.greenBg : undefined}>
      <T v="h2">Record an instalment</T>
      <T v="small">Moves the money out of your account into this scheme. It is not an expense, and the scheme’s value goes up by the same amount.</T>
      <MoneyInput label="Amount" value={payAmount} onChangeText={setPayAmount} autoFocus={!!p1(params.pay)} />
      <AccountPicker label="Paid from" value={payFrom} onChange={setPayFrom} kinds={['bank', 'savings', 'cash', 'wallet']} />
      <DateField label="Date" value={payDate} onChange={setPayDate} />
      <Btn label="Record instalment" icon="check" onPress={record} disabled={!payFrom || parseAmount(payAmount) <= 0} />
    </Card>
  ) : null;

  return (
    <FormScreen
      title={existing ? existing.name : 'Add scheme'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add scheme'}
      footer={
        existing ? (
          <Btn
            label="Delete scheme"
            kind="danger"
            onPress={() =>
              confirmAction(
                'Delete this scheme?',
                history.length ? `The ${history.length} ${history.length === 1 ? 'instalment' : 'instalments'} you recorded (${money(history.reduce((x, t) => x + t.amount, 0), { force: true })}) go back to the accounts they came from.` : 'Nothing has been recorded in it.',
                () => {
                  a.deleteScheme(existing.id);
                  closeForm();
                  toast('Scheme deleted');
                },
              )
            }
          />
        ) : undefined
      }>
      {p1(params.pay) ? paySection : null}
      <Field label="Scheme name" value={name} onChangeText={setName} placeholder="e.g. Nifty 50 index fund SIP" autoFocus={!existing} error={tried && !name.trim() ? 'Give it a name' : ''} />
      <View>
        <Label>Type</Label>
        <ChipWrap>
          {SCHEME_KINDS.map((k) => (
            <Chip key={k.key} label={k.label} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </ChipWrap>
      </View>
      <MoneyInput label="Amount each month" value={monthly} onChangeText={setMonthly} hint="Leave empty for a scheme with no monthly instalment." />
      {M > 0 ? (
        <Card>
          <Stepper label="Instalment due on day" value={dueDay} min={1} max={31} onChange={setDueDay} format={(n) => ordinal(n)} />
        </Card>
      ) : null}
      {M > 0 ? <AccountPicker label="Usually paid from" value={accountId} onChange={setAccountId} kinds={['bank', 'savings', 'cash', 'wallet']} allowNone="Not sure" /> : null}
      {M > 0 ? <DateField label="First instalment" value={started} onChange={setStarted} /> : null}
      <MoneyInput label="Already put in before this app" value={opening} onChangeText={setOpening} hint="What you invested earlier. Instalments you record here are added to it." />
      <MoneyInput label="Value today (optional)" value={value} onChangeText={setValue} hint={st?.valued ? `Last set ${existing?.valueAt ? shortDate(existing.valueAt) : 'earlier'}. Instalments after that are added on top.` : 'Copy it from your statement or app. Leave empty to use what you put in.'} />
      {typedValue && invested > 0 && Math.round(V) !== Math.round(invested) ? (
        <T v="small" color={V >= invested ? C.green : C.danger}>
          {V >= invested ? 'Gain' : 'Loss'} of {money(Math.abs(V - invested), { force: true })} on {money(invested, { force: true })} put in.
        </T>
      ) : null}
      <Field label="Expected return" value={expected} onChangeText={(t) => setExpected(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" suffix="% a year" placeholder="Optional, e.g. 12" />
      {grows ? (
        <Card tint={C.blueBg} style={{ gap: 4 }}>
          <T v="h3" color={C.blue}>
            If it grows {E}% a year
          </T>
          <T v="small" color={C.blue}>
            About {money(Math.round(futureValue(current, M, E, 60)), { force: true })} in 5 years and {money(Math.round(futureValue(current, M, E, 120)), { force: true })} in 10, putting in {money(M, { force: true })} a month. Only an estimate. Real returns go up and down.
          </T>
        </Card>
      ) : null}
      {M > 0 ? (
        <Card style={{ paddingVertical: 4 }}>
          <ToggleRow title="Stops after a set time" sub="For example a 5 year recurring deposit" value={hasEnd} onChange={setHasEnd} last={!hasEnd} />
          {hasEnd ? (
            <View style={{ paddingVertical: 8 }}>
              <Stepper label="Runs for" value={months} min={1} max={600} step={6} onChange={setMonths} format={(n) => (n % 12 === 0 ? `${n / 12} ${n / 12 === 1 ? 'year' : 'years'}` : `${n} months`)} />
            </View>
          ) : null}
        </Card>
      ) : null}
      {existing ? (
        <Card style={{ paddingVertical: 4 }}>
          <ToggleRow title="Paused" sub="No reminders while paused" value={paused} onChange={setPaused} last />
        </Card>
      ) : null}
      {!p1(params.pay) ? paySection : null}
      {existing && history.length ? (
        <>
          <SectionHead title="Instalments recorded" />
          <Card pad={false} style={{ paddingHorizontal: 16 }}>
            {history.slice(0, 6).map((t, i, arr) => (
              <ListRow key={t.id} icon="chart" tone={tone(2)} title={shortDate(t.date)} sub={s.accounts.find((x) => x.id === t.accountId)?.name ?? 'Deleted account'} right={money(t.amount)} last={i === arr.length - 1} onPress={() => router.push(`/txn?id=${t.id}`)} />
            ))}
          </Card>
          {history.length > 6 ? <T v="tiny">Showing the latest 6 of {history.length}. The rest are in your Ledger.</T> : null}
        </>
      ) : null}
    </FormScreen>
  );
}
