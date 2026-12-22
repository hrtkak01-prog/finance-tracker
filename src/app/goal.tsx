import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addMonths, monthKey, monthLabel, monthsBetween } from '@/lib/dates';
import { goalProgress } from '@/lib/derive';
import { parseAmount } from '@/lib/money';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Card, Chip, ChipWrap, T } from '@/ui/kit';
import { Field, FormScreen, Label, MoneyInput, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C } from '@/ui/theme';

const ICONS = ['shield', 'plane', 'laptop', 'home', 'car', 'gift', 'heart', 'book', 'target', 'coins'];

export default function GoalForm() {
  const num = useNum();
  const params = useLocalSearchParams<{ id?: string; add?: string }>();
  const { s, today, money, a } = useStore();
  const id = p1(params.id);
  const existing = id ? s.goals.find((g) => g.id === id) : undefined;
  const mk = monthKey(today);

  const [name, setName] = useState(existing?.name ?? '');
  const [target, setTarget] = useState(existing ? num(String(existing.target)) : '');
  const [saved, setSaved] = useState(existing ? num(String(existing.saved)) : '');
  const [deadline, setDeadline] = useState(existing?.deadline ?? addMonths(mk, 12));
  const [icon, setIcon] = useState(existing?.icon ?? 'target');
  const [plan, setPlan] = useState(existing ? num(String(existing.plan)) : '');
  const [tried, setTried] = useState(false);
  const [addAmt, setAddAmt] = useState('');

  const T_ = parseAmount(target);
  const S_ = parseAmount(saved);
  const months = Math.max(1, monthsBetween(mk, deadline));
  const need = Math.max(0, T_ - S_) / months;

  const save = () => {
    setTried(true);
    if (!name.trim() || T_ <= 0) return;
    a.saveGoal({ id: existing?.id, name: name.trim(), target: T_, saved: S_, deadline, icon, plan: plan === '' ? Math.ceil(need) : parseAmount(plan) });
    success();
    toast(existing ? 'Goal saved' : 'Goal added');
    closeForm();
  };

  const addMoney = (sign: 1 | -1) => {
    if (!existing) return;
    const n = parseAmount(addAmt);
    if (n <= 0) return;
    a.addToGoal(existing.id, sign * n);
    success();
    toast(sign > 0 ? `Added ${money(n, { force: true })}` : `Took out ${money(n, { force: true })}`);
    closeForm();
  };

  const p = existing ? goalProgress(existing, mk) : null;
  const addSection = existing ? (
    <Card style={{ gap: 12 }} tint={p1(params.add) ? C.greenBg : undefined} key="add">
      <T v="h2">Add money</T>
      <T v="small">
        {money(existing.saved)} saved of {money(existing.target)}.{p && !p.done ? ` ${money(p.left)} to go.` : ''}
      </T>
      <MoneyInput label="Amount" value={addAmt} onChangeText={setAddAmt} autoFocus={!!p1(params.add)} />
      <ChipWrap>
        {[1000, 5000, 10000].map((n) => (
          <Chip key={n} label={`+${money(n, { force: true })}`} onPress={() => setAddAmt(num(String(parseAmount(addAmt) + n)))} />
        ))}
      </ChipWrap>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn label="Add" icon="plus" onPress={() => addMoney(1)} disabled={parseAmount(addAmt) <= 0} full />
        </View>
        <Btn label="Take out" kind="outline" onPress={() => addMoney(-1)} disabled={parseAmount(addAmt) <= 0} />
      </View>
    </Card>
  ) : null;

  return (
    <FormScreen
      title={existing ? existing.name : 'Add goal'}
      onSave={save}
      saveLabel={existing ? 'Save changes' : 'Add goal'}
      footer={existing ? <Btn label="Delete goal" kind="danger" onPress={() => confirmAction('Delete goal?', 'The saved amount stays in your savings account. Only the goal is removed.', () => { a.deleteGoal(existing.id); closeForm(); toast('Goal deleted'); })} /> : undefined}>
      {p1(params.add) ? addSection : null}
      <Field label="Goal" value={name} onChangeText={setName} placeholder="e.g. Emergency fund, Goa trip" autoFocus={!existing && !p1(params.add)} error={tried && !name.trim() ? 'Give it a name' : ''} />
      <MoneyInput label="Target amount" value={target} onChangeText={setTarget} />
      {tried && T_ <= 0 ? <T v="small" color={C.danger}>Enter how much you want to save</T> : null}
      <MoneyInput label="Saved so far" value={saved} onChangeText={setSaved} />
      <View>
        <Label>Reach it by</Label>
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Earlier" onPress={() => setDeadline(addMonths(deadline, -1) <= mk ? addMonths(mk, 1) : addMonths(deadline, -1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevl" />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <T v="h2">{monthLabel(deadline)}</T>
            <T v="small">{months} {months === 1 ? 'month' : 'months'} from now</T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Later" onPress={() => setDeadline(addMonths(deadline, 1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chev" />
          </Pressable>
        </Card>
      </View>
      {T_ > 0 ? (
        <Card tint={C.purpleBg}>
          <T v="small" color={C.purple}>
            Saving {money(Math.ceil(need), { force: true })} a month gets you there on time.
          </T>
        </Card>
      ) : null}
      <MoneyInput label="Planned each month" value={plan} onChangeText={setPlan} hint={T_ > 0 ? `Leave empty to use ${money(Math.ceil(need), { force: true })}.` : undefined} />
      <View>
        <Label>Icon</Label>
        <ChipWrap>
          {ICONS.map((i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={i} onPress={() => setIcon(i)} style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: icon === i ? C.purple : C.white, borderWidth: 1, borderColor: icon === i ? C.purple : C.line }}>
              <Icon name={i} color={icon === i ? C.white : C.ink} />
            </Pressable>
          ))}
        </ChipWrap>
      </View>
      {!p1(params.add) ? addSection : null}
    </FormScreen>
  );
}
