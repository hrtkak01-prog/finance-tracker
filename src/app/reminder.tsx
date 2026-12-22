import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { addDays, ordinal, todayStr } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import type { ReminderKind } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, Segmented, T } from '@/ui/kit';
import { DateField, Field, FormScreen, Label, MoneyInput, Stepper, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';

const KINDS: { key: ReminderKind; label: string; icon: string }[] = [
  { key: 'bill', label: 'Bill', icon: 'bolt' },
  { key: 'sip', label: 'SIP / investment', icon: 'chart' },
  { key: 'other', label: 'Other', icon: 'bell' },
];

export default function ReminderForm() {
  const num = useNum();
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const { s, a } = useStore();
  const id = p1(idParam);
  const existing = id ? s.reminders.find((r) => r.id === id) : undefined;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [amount, setAmount] = useState(existing ? num(String(existing.amount)) : '');
  const [kind, setKind] = useState<ReminderKind>(existing?.kind ?? 'bill');
  const [repeat, setRepeat] = useState<'monthly' | 'once'>(existing?.repeat ?? 'monthly');
  const [dueDay, setDueDay] = useState(existing?.dueDay ?? 5);
  const [date, setDate] = useState(existing?.date ?? addDays(todayStr(), 7));
  const [tried, setTried] = useState(false);

  const save = () => {
    setTried(true);
    if (!title.trim()) return;
    a.saveReminder({ id: existing?.id, title: title.trim(), amount: parseAmount(amount), kind, repeat, dueDay: repeat === 'monthly' ? dueDay : Number(date.slice(8, 10)), date: repeat === 'once' ? date : undefined });
    success();
    toast(existing ? 'Reminder saved' : 'Reminder added');
    closeForm();
  };

  return (
    <FormScreen
      title={existing ? 'Edit reminder' : 'Add reminder'}
      onSave={save}
      footer={existing ? <Btn label="Delete reminder" kind="danger" onPress={() => confirmAction('Delete reminder?', 'It stops appearing and no alerts are sent.', () => { a.deleteReminder(existing.id); closeForm(); toast('Reminder deleted'); })} /> : undefined}>
      <Field label="What is it for?" value={title} onChangeText={setTitle} placeholder="e.g. Broadband, Netflix, Insurance premium" autoFocus={!existing} error={tried && !title.trim() ? 'Give it a name' : ''} />
      <MoneyInput label="Amount" value={amount} onChangeText={setAmount} hint="Optional. Leave empty if it changes every time." />
      <View>
        <Label>Type</Label>
        <ChipWrap>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} icon={k.icon} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </ChipWrap>
      </View>
      <Segmented options={[{ key: 'monthly', label: 'Every month' }, { key: 'once', label: 'Just once' }]} value={repeat} onChange={setRepeat} />
      {repeat === 'monthly' ? (
        <Card>
          <Stepper label="Due on day" value={dueDay} min={1} max={31} onChange={setDueDay} format={(n) => ordinal(n)} sub={dueDay > 28 ? 'In shorter months it falls on the last day' : undefined} />
        </Card>
      ) : (
        <DateField label="Due date" value={date} onChange={setDate} />
      )}
      <T v="tiny">Turn on phone reminders from the Reminders tab to get a notification before the due date.</T>
    </FormScreen>
  );
}
