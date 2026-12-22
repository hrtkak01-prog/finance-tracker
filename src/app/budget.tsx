import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { monthKey, monthLabel } from '@/lib/dates';
import { monthStats } from '@/lib/derive';
import { parseAmount } from '@/lib/money';
import { useStore } from '@/store';
import { Card, IconBadge, T } from '@/ui/kit';
import { FormScreen, MoneyInput, closeForm, useNum } from '@/ui/forms';
import { success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { catTone } from '@/ui/theme';


export default function BudgetForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ cat?: string; month?: string }>();
  const { s, today, money, a } = useStore();
  const catId = p1(params.cat);
  const mk = p1(params.month) ?? monthKey(today);
  const stats = monthStats(s.txns, mk);
  const cats = s.categories.filter((c) => c.kind !== 'income' && (!catId || c.id === catId));
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(cats.map((c) => [c.id, c.budget ? num(c.budget) : ''])));

  const save = () => {
    for (const c of cats) {
      const n = parseAmount(vals[c.id] ?? '');
      if (n !== c.budget) a.setBudget(c.id, n);
    }
    success();
    toast('Budget saved');
    closeForm();
  };

  return (
    <FormScreen title={catId ? `${cats[0]?.name ?? 'Category'} budget` : 'Monthly budgets'} onSave={save}>
      <T v="small">
        A monthly limit for each category. It applies every month. {catId ? '' : 'Leave a category empty to not budget it.'}
      </T>
      {cats.map((c) => {
        const adj = s.budgetAdj[mk]?.[c.id] ?? 0;
        return (
          <Card key={c.id} style={{ gap: 12 }}>
            <IconRow name={c.name} icon={c.icon} color={c.color} sub={`${money(stats.byCat[c.id] ?? 0)} spent in ${monthLabel(mk, false)}`} />
            <MoneyInput label="Monthly limit" value={vals[c.id] ?? ''} onChangeText={(t) => setVals((v) => ({ ...v, [c.id]: t }))} autoFocus={!!catId} hint={adj ? `This month it is ${adj > 0 ? 'raised' : 'lowered'} by ${money(Math.abs(adj), { force: true })} from a budget move.` : undefined} />
          </Card>
        );
      })}
    </FormScreen>
  );
}

function IconRow({ name, icon, color, sub }: { name: string; icon: string; color: number; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconBadge name={icon} tone={catTone({ color })} />
      <View style={{ flex: 1 }}>
        <T v="h3">{name}</T>
        <T v="small">{sub}</T>
      </View>
    </View>
  );
}
