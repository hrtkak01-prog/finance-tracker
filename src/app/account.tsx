import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { balances, owed } from '@/lib/derive';
import { parseAmount } from '@/lib/money';
import type { AccountKind } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, T } from '@/ui/kit';
import { Field, FormScreen, Label, MoneyInput, Stepper, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const KINDS: { key: AccountKind; label: string; icon: string }[] = [
  { key: 'bank', label: 'Bank', icon: 'bank' },
  { key: 'savings', label: 'Savings', icon: 'coins' },
  { key: 'cash', label: 'Cash', icon: 'wallet' },
  { key: 'wallet', label: 'UPI / wallet', icon: 'wallet' },
  { key: 'card', label: 'Credit card', icon: 'card' },
  { key: 'asset', label: 'Property / gold', icon: 'home' },
];


export default function AccountForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { s, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.accounts.find((x) => x.id === id) : undefined;
  const bal = useMemo(() => balances(s), [s]);
  const startKind = existing?.kind ?? (KINDS.find((k) => k.key === p1(params.kind))?.key ?? 'bank');

  const [kind, setKind] = useState<AccountKind>(startKind);
  const [name, setName] = useState(existing?.name ?? '');
  const [opening, setOpening] = useState(existing ? num(String(existing.opening)) : '');
  const [limit, setLimit] = useState(existing?.limit ? num(String(existing.limit)) : '');
  const [apr, setApr] = useState(existing?.apr !== undefined ? String(existing.apr) : '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ?? 5);
  const [last4, setLast4] = useState(existing?.last4 ?? '');
  const [tried, setTried] = useState(false);

  const txnCount = existing ? s.txns.filter((t) => t.accountId === existing.id || t.toAccountId === existing.id).length : 0;
  const isCard = kind === 'card';
  const nameErr = tried && !name.trim() ? 'Give it a name' : '';
  const dupe = s.accounts.some((x) => x.id !== id && x.name.trim().toLowerCase() === name.trim().toLowerCase());

  const save = () => {
    setTried(true);
    if (!name.trim() || dupe) return;
    a.saveAccount({
      id: existing?.id,
      name: name.trim(),
      kind,
      opening: parseAmount(opening),
      limit: isCard ? parseAmount(limit) || undefined : undefined,
      apr: isCard && apr !== '' ? Number(apr) || 0 : undefined,
      dueDay: isCard ? dueDay : undefined,
      last4: isCard && last4 ? last4.slice(0, 4) : undefined,
    });
    success();
    toast(existing ? 'Account saved' : 'Account added');
    closeForm();
  };

  return (
    <FormScreen
      title={existing ? 'Edit account' : 'Add account'}
      onSave={save}
      footer={
        existing ? (
          <Btn
            label="Delete account"
            kind="danger"
            onPress={() =>
              confirmAction('Delete this account?', txnCount ? `Its ${txnCount} ${txnCount === 1 ? 'transaction' : 'transactions'} will be deleted too. This cannot be undone.` : 'This cannot be undone.', () => {
                a.deleteAccount(existing.id);
                closeForm();
                toast('Account deleted');
              })
            }
          />
        ) : undefined
      }>
      <View>
        <Label>Type</Label>
        <ChipWrap>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} icon={k.icon} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </ChipWrap>
      </View>
      <Field label="Name" value={name} onChangeText={setName} placeholder={isCard ? 'e.g. HDFC Regalia' : kind === 'asset' ? 'e.g. Flat in Pune' : 'e.g. Salary account'} error={nameErr || (dupe ? 'You already have an account with this name' : '')} autoFocus={!existing} />
      <MoneyInput
        label={isCard ? 'Amount you owe right now' : kind === 'asset' ? 'Current value' : existing ? 'Opening balance' : 'Balance right now'}
        value={opening}
        onChangeText={setOpening}
        hint={existing ? 'Balance before any transaction recorded in this app. Your current balance is shown below.' : isCard ? 'Enter 0 if you have no outstanding amount.' : undefined}
      />
      {existing ? (
        <Card>
          <T v="small">{isCard ? 'Owed now' : 'Current balance'}</T>
          <T v="h2" num>
            {money(isCard ? owed(bal[existing.id] ?? 0) : (bal[existing.id] ?? 0))}
          </T>
        </Card>
      ) : null}
      {isCard ? (
        <>
          <MoneyInput label="Credit limit" value={limit} onChangeText={setLimit} />
          <Field label="Interest rate (APR)" value={apr} onChangeText={(t) => setApr(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" suffix="% a year" placeholder="e.g. 42" hint="Used to rank which debt to repay first." />
          <Card>
            <Stepper label="Bill due on day" value={dueDay} min={1} max={31} onChange={setDueDay} format={(n) => `${n}`} sub="Day of the month the payment is due" />
          </Card>
          <Field label="Last 4 digits (optional)" value={last4} onChangeText={(t) => setLast4(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="1234" />
        </>
      ) : null}
      {kind === 'asset' ? <T v="small" color={C.muted}>Counts towards your net worth. Update the value whenever it changes.</T> : null}
    </FormScreen>
  );
}
