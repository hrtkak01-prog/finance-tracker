import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { longDate } from '@/lib/dates';
import { holdings, priceKey } from '@/lib/derive';
import { fmtQty, parseAmount } from '@/lib/money';
import type { AssetClass } from '@/lib/types';
import { useStore } from '@/store';
import { Card, T } from '@/ui/kit';
import { FormScreen, MoneyInput, closeForm } from '@/ui/forms';
import { success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';

export default function PriceForm() {
  const params = useLocalSearchParams<{ asset?: string; symbol?: string }>();
  const { s, money, a } = useStore();
  const asset: AssetClass = p1(params.asset) === 'crypto' ? 'crypto' : 'stock';
  const symbol = (p1(params.symbol) ?? '').toUpperCase();
  const h = holdings(s.trades, s.prices, asset).rows.find((r) => r.symbol === symbol);
  const quoted = s.prices[priceKey(asset, symbol)];
  const [price, setPrice] = useState(quoted ? String(quoted.price) : h ? String(h.price) : '');
  const p = parseAmount(price);

  return (
    <FormScreen
      title={`${symbol} price`}
      saveLabel="Update price"
      saveDisabled={p <= 0}
      onSave={() => {
        a.setPrice(asset, symbol, p);
        success();
        toast('Price updated');
        closeForm();
      }}>
      <Card style={{ gap: 4 }}>
        <T v="h2">{h?.name ?? symbol}</T>
        {h ? (
          <T v="small">
            You hold {fmtQty(h.qty)} at an average {money(h.avg)}.{quoted ? ` Price last set on ${longDate(quoted.at)}.` : ' You have not set a price yet, so the last trade price is used.'}
          </T>
        ) : null}
      </Card>
      <MoneyInput label="Current price per unit" value={price} onChangeText={setPrice} autoFocus big />
      {h && p > 0 ? (
        <Card>
          <T v="small">Your holding would be worth</T>
          <T v="h2" num>
            {money(h.qty * p)}
          </T>
          <T v="small" num>
            {money(h.qty * p - h.cost, { sign: true })} against what you paid
          </T>
        </Card>
      ) : null}
    </FormScreen>
  );
}
