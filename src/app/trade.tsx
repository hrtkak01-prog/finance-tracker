import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { todayStr } from '@/lib/dates';
import { heldQty, holdings } from '@/lib/derive';
import { fmtQty, parseAmount } from '@/lib/money';
import type { AssetClass, Trade } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, Segmented, T } from '@/ui/kit';
import { AccountPicker, DateField, Field, FormScreen, MoneyInput, ToggleRow, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const clean = (t: string) => t.replace(/[^0-9.]/g, '');

export default function TradeForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; asset?: string; symbol?: string }>();
  const { s, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.trades.find((t) => t.id === id) : undefined;
  const [asset, setAsset] = useState<AssetClass>(existing?.asset ?? (p1(params.asset) === 'crypto' ? 'crypto' : 'stock'));
  const [side, setSide] = useState<Trade['side']>(existing?.side ?? 'buy');
  const [symbol, setSymbol] = useState(existing?.symbol ?? p1(params.symbol) ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [qty, setQty] = useState(existing ? String(existing.qty) : '');
  const [price, setPrice] = useState(existing ? num(String(existing.price)) : '');
  const [fee, setFee] = useState(existing && existing.fee ? num(String(existing.fee)) : '');
  const [date, setDate] = useState(existing?.date ?? todayStr());
  const [record, setRecord] = useState(!existing);
  const [accountId, setAccountId] = useState(s.accounts.find((x) => x.kind === 'bank' || x.kind === 'savings')?.id ?? '');
  const [tried, setTried] = useState(false);

  const sym = symbol.trim().toUpperCase();
  const q = Number(clean(qty)) || 0;
  const px = side === 'reward' ? 0 : parseAmount(price);
  const f = parseAmount(fee);
  const known = useMemo(() => holdings(s.trades, s.prices, asset).rows, [s.trades, s.prices, asset]);
  const held = sym ? heldQty(s.trades, asset, sym, existing?.id) : 0;
  const gross = q * px;
  const autoFee = Math.round(gross * 0.004);

  const problem = !sym ? 'Enter the symbol' : q <= 0 ? 'Enter how many' : side !== 'reward' && px <= 0 ? 'Enter the price' : side === 'sell' && q > held + 1e-9 ? `You only hold ${fmtQty(held)} ${sym}` : '';
  const sides: { key: Trade['side']; label: string }[] = asset === 'crypto' ? [{ key: 'buy', label: 'Buy' }, { key: 'sell', label: 'Sell' }, { key: 'reward', label: 'Reward' }] : [{ key: 'buy', label: 'Buy' }, { key: 'sell', label: 'Sell' }];

  const save = () => {
    setTried(true);
    if (problem) return;
    if (existing) a.deleteTrade(existing.id);
    a.addTrade({ asset, symbol: sym, name: name.trim() || known.find((r) => r.symbol === sym)?.name || sym, side, qty: q, price: px, fee: f, date });
    if (!existing && record && side === 'buy' && accountId && gross + f > 0) {
      a.addTxn({ date, type: 'invest', amount: Math.round((gross + f) * 100) / 100, accountId, note: `Bought ${fmtQty(q)} ${sym}` });
    }
    success();
    toast(existing ? 'Trade saved' : 'Trade added');
    closeForm();
  };

  return (
    <FormScreen
      title={existing ? 'Edit trade' : 'Add trade'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add trade'}
      footer={existing ? <Btn label="Delete trade" kind="danger" onPress={() => confirmAction('Delete trade?', 'Holdings and profit are recalculated without it.', () => { a.deleteTrade(existing.id); closeForm(); toast('Trade deleted'); })} /> : undefined}>
      {!existing ? <Segmented options={[{ key: 'stock', label: 'Stock' }, { key: 'crypto', label: 'Crypto' }]} value={asset} onChange={(v) => { setAsset(v); if (v === 'stock' && side === 'reward') setSide('buy'); }} /> : null}
      <Segmented options={sides} value={side} onChange={setSide} />
      <Field label={asset === 'crypto' ? 'Coin symbol' : 'Stock symbol'} value={symbol} onChangeText={(t) => setSymbol(t.replace(/[^A-Za-z0-9&-]/g, '').toUpperCase())} placeholder={asset === 'crypto' ? 'BTC' : 'RELIANCE'} autoCapitalize="characters" autoFocus={!existing && !p1(params.symbol)} />
      {known.length > 0 && !symbol ? (
        <View style={{ gap: 6 }}>
          <T v="small">Your holdings</T>
          <ChipWrap>
            {known.slice(0, 8).map((r) => (
              <Chip key={r.symbol} label={r.symbol} onPress={() => { setSymbol(r.symbol); setName(r.name); }} />
            ))}
          </ChipWrap>
        </View>
      ) : null}
      <Field label="Name (optional)" value={name} onChangeText={setName} placeholder={asset === 'crypto' ? 'Bitcoin' : 'Reliance Industries'} />
      <Field label={side === 'reward' ? 'Quantity received' : 'Quantity'} value={qty} onChangeText={(t) => setQty(clean(t))} keyboardType="decimal-pad" placeholder={asset === 'crypto' ? '0.005' : '10'} />
      {side !== 'reward' ? <MoneyInput label="Price per unit" value={price} onChangeText={setPrice} /> : <T v="small">A reward costs nothing, so it lowers your average cost.</T>}
      {side !== 'reward' ? (
        <View>
          <MoneyInput label="Fees and charges (optional)" value={fee} onChangeText={setFee} />
          {asset === 'crypto' && gross > 0 && !fee ? (
            <View style={{ marginTop: 8, flexDirection: 'row' }}>
              <Chip label={`Use 0.4% = ${money(autoFee, { force: true })}`} onPress={() => setFee(num(String(autoFee)))} />
            </View>
          ) : null}
        </View>
      ) : null}
      <DateField label="Date" value={date} onChange={setDate} />
      {gross > 0 ? (
        <Card>
          <T v="small">{side === 'sell' ? 'You receive about' : 'Total cost'}</T>
          <T v="h2" num>
            {money(side === 'sell' ? gross - f : gross + f, { force: true })}
          </T>
        </Card>
      ) : null}
      {tried && problem ? <T v="small" color={C.danger}>{problem}</T> : null}
      {!existing && side === 'buy' && s.accounts.length > 0 ? (
        <Card style={{ gap: 8 }}>
          <ToggleRow title="Take it out of an account" sub="Adds an investment to your ledger so balances stay right" value={record} onChange={setRecord} last />
          {record ? <AccountPicker label="Paid from" value={accountId} onChange={setAccountId} kinds={['bank', 'savings', 'cash', 'wallet']} /> : null}
        </Card>
      ) : null}
      {side === 'sell' ? <T v="tiny">Sale proceeds are not added to an account automatically. Record them as income or a transfer if you want your balances to reflect it.</T> : null}
    </FormScreen>
  );
}
