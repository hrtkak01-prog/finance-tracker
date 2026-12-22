import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { EMI_CAT, SALARY_CAT } from '@/lib/defaults';
import { parseAmount } from '@/lib/money';
import type { CategoryKind } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, ChipWrap, Segmented, T } from '@/ui/kit';
import { Field, FormScreen, Label, MoneyInput, closeForm, useNum } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { p1 } from '@/ui/params';
import { C, TONES } from '@/ui/theme';

const ICONS = ['basket', 'food', 'car', 'bolt', 'bag', 'heart', 'film', 'plane', 'home', 'shield', 'book', 'bank', 'gift', 'coins', 'laptop', 'brief', 'target', 'calc'];

export default function CategoryForm() {
  const num = useNum();
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const { s, a } = useStore();
  const id = p1(idParam);
  const existing = id ? s.categories.find((c) => c.id === id) : undefined;
  const builtIn = id === EMI_CAT || id === SALARY_CAT;
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<CategoryKind>(existing?.kind ?? 'want');
  const [icon, setIcon] = useState(existing?.icon ?? 'gift');
  const [color, setColor] = useState(existing?.color ?? 2);
  const [budget, setBudget] = useState(existing?.budget ? num(existing.budget) : '');
  const [tried, setTried] = useState(false);
  const dupe = s.categories.some((c) => c.id !== id && c.name.trim().toLowerCase() === name.trim().toLowerCase());

  const save = () => {
    setTried(true);
    if (!name.trim() || dupe) return;
    a.saveCategory({ id: existing?.id, name: name.trim(), kind, icon, color, budget: kind === 'income' ? 0 : parseAmount(budget) });
    success();
    toast(existing ? 'Category saved' : 'Category added');
    closeForm();
  };

  return (
    <FormScreen
      title={existing ? 'Edit category' : 'New category'}
      onSave={save}
      footer={existing && !builtIn ? <Btn label="Delete category" kind="danger" onPress={() => confirmAction('Delete category?', 'Its transactions move to “Other”.', () => { a.deleteCategory(existing.id); closeForm(); toast('Category deleted'); })} /> : undefined}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Pets, School fees" autoFocus={!existing} error={tried && !name.trim() ? 'Give it a name' : dupe ? 'That name is already used' : ''} />
      {!builtIn ? <Segmented options={[{ key: 'need', label: 'Need' }, { key: 'want', label: 'Want' }, { key: 'income', label: 'Income' }]} value={kind} onChange={setKind} /> : null}
      {kind !== 'income' ? <T v="small">Needs and wants feed the 50/30/20 style split on the Plan screen.</T> : null}
      {kind !== 'income' ? <MoneyInput label="Monthly budget" value={budget} onChangeText={setBudget} hint="Optional" /> : null}
      <View>
        <Label>Icon</Label>
        <ChipWrap>
          {ICONS.map((i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={i} onPress={() => setIcon(i)} style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: icon === i ? TONES[color].fg : C.white, borderWidth: 1, borderColor: icon === i ? TONES[color].fg : C.line }}>
              <Icon name={i} color={icon === i ? C.white : C.ink} />
            </Pressable>
          ))}
        </ChipWrap>
      </View>
      <View>
        <Label>Colour</Label>
        <ChipWrap>
          {TONES.map((t, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Colour ${i + 1}`} onPress={() => setColor(i)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.bg, borderWidth: 3, borderColor: color === i ? t.fg : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: t.fg }} />
            </Pressable>
          ))}
        </ChipWrap>
      </View>
    </FormScreen>
  );
}
