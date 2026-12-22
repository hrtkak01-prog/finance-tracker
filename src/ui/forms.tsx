import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MONTHS_LONG, WEEKDAYS, addMonths, dayLabel, daysInMonth, monthKey, monthLabel, pad, todayStr } from '@/lib/dates';
import { CURRENCIES, groupDigits } from '@/lib/money';
import type { AccountKind, Category } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from './Icon';
import { Btn, Chip, ChipWrap, T } from './kit';
import { C, R, S, catTone } from './theme';
import { tap } from './feedback';

/** Back out of a form, falling back to the home tab when there is nothing to go back to. */
export function closeForm() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function FormScreen({
  title,
  onSave,
  saveLabel = 'Save',
  saveDisabled,
  children,
  footer,
}: {
  title: string;
  onSave?: () => void;
  saveLabel?: string;
  saveDisabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: Math.max(insets.top, 14), paddingHorizontal: S.lg, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={closeForm} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 64 }}>
          <Text style={{ fontSize: 16, color: C.muted, fontWeight: '600' }}>Cancel</Text>
        </Pressable>
        <T v="h2" style={{ flex: 1, textAlign: 'center' }} numberOfLines={1} accessibilityRole="header">
          {title}
        </T>
        <View style={{ width: 64 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: Math.max(insets.bottom, S.lg), gap: 10, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
        {footer}
        {onSave ? <Btn label={saveLabel} onPress={onSave} disabled={saveDisabled} full /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <T v="label" style={{ marginBottom: 6 }}>
      {children}
    </T>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  suffix,
  multiline,
  autoFocus,
  autoCapitalize = 'sentences',
  hint,
  error,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  suffix?: string;
  multiline?: boolean;
  autoFocus?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  hint?: string;
  error?: string;
}) {
  return (
    <View>
      <Label>{label}</Label>
      <View style={[styles.input, error ? { borderColor: C.danger } : null]}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={C.faint}
          keyboardType={keyboardType}
          multiline={multiline}
          autoFocus={autoFocus}
          autoCapitalize={autoCapitalize}
          style={[{ flex: 1, minWidth: 0, fontSize: 16, color: C.ink, paddingVertical: 0, minHeight: multiline ? 64 : undefined, textAlignVertical: multiline ? 'top' : 'center' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {suffix ? <T v="small">{suffix}</T> : null}
      </View>
      {error ? (
        <T v="small" color={C.danger} style={{ marginTop: 4 }}>
          {error}
        </T>
      ) : hint ? (
        <T v="small" style={{ marginTop: 4 }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

/** Keep digits and one dot, and show the integer part with thousands separators. */
export function formatTyped(raw: string, indian: boolean): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const dot = cleaned.indexOf('.');
  const intPart = (dot < 0 ? cleaned : cleaned.slice(0, dot)).replace(/^0+(?=\d)/, '');
  const frac = dot < 0 ? '' : '.' + cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return groupDigits(intPart, indian) + frac;
}

/** Format a number the way the amount fields show it, for the current currency. */
export function useNum() {
  const { s } = useStore();
  const indian = CURRENCIES[s.settings.currency].indian;
  return (n: number | string) => formatTyped(typeof n === 'number' ? String(Math.round(n * 100) / 100) : n, indian);
}

export function MoneyInput({ label, value, onChangeText, autoFocus, hint, big }: { label: string; value: string; onChangeText: (t: string) => void; autoFocus?: boolean; hint?: string; big?: boolean }) {
  const { s } = useStore();
  const cur = CURRENCIES[s.settings.currency];
  return (
    <View>
      <Label>{label}</Label>
      <View style={[styles.input, big && { height: 72 }]}>
        <Text style={{ fontSize: big ? 30 : 18, color: C.muted, fontWeight: '600' }}>{cur.sym}</Text>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(t) => onChangeText(formatTyped(t, cur.indian))}
          placeholder="0"
          placeholderTextColor={C.faint}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          style={[{ flex: 1, minWidth: 0, fontSize: big ? 34 : 18, fontWeight: big ? '700' : '600', color: C.ink, paddingVertical: 0, fontVariant: ['tabular-nums'] }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
      </View>
      {hint ? (
        <T v="small" style={{ marginTop: 4 }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = Infinity,
  format = (n: number) => String(n),
  sub,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (n: number) => string;
  sub?: string;
}) {
  const set = (n: number) => {
    tap();
    onChange(Math.min(max, Math.max(min, Math.round(n * 1000) / 1000)));
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T v="small">{label}</T>
        <T v="h2" num>
          {format(value)}
        </T>
        {sub ? <T v="tiny">{sub}</T> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} onPress={() => set(value - step)} style={styles.stepBtn}>
        <Icon name="minus" size={18} stroke={2} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} onPress={() => set(value + step)} style={styles.stepBtn}>
        <Icon name="plus" size={18} stroke={2} />
      </Pressable>
    </View>
  );
}

export function ToggleRow({ title, sub, value, onChange, icon, last }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void; icon?: string; last?: boolean }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      {icon ? <Icon name={icon} size={20} color={C.muted} /> : null}
      <View style={{ flex: 1 }}>
        <T v="h3">{title}</T>
        {sub ? <T v="small">{sub}</T> : null}
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={(v) => { tap(); onChange(v); }} trackColor={{ true: C.green, false: C.inkBg }} thumbColor={C.white} ios_backgroundColor={C.inkBg} />
    </View>
  );
}

// ---------- pickers ----------

export function AccountPicker({
  label,
  value,
  onChange,
  kinds,
  exclude,
  allowNone,
}: {
  label: string;
  value: string | undefined;
  onChange: (id: string) => void;
  kinds?: AccountKind[];
  exclude?: string;
  allowNone?: string;
}) {
  const { s } = useStore();
  const list = s.accounts.filter((a) => (!kinds || kinds.includes(a.kind)) && a.id !== exclude);
  return (
    <View>
      <Label>{label}</Label>
      {list.length === 0 && !allowNone ? (
        <T v="small">No accounts yet. Add one from the Ledger screen first.</T>
      ) : (
        <ChipWrap>
          {allowNone ? <Chip label={allowNone} selected={!value} onPress={() => onChange('')} /> : null}
          {list.map((a) => (
            <Chip key={a.id} label={a.name} selected={value === a.id} onPress={() => onChange(a.id)} icon={a.kind === 'card' ? 'card' : a.kind === 'cash' ? 'coins' : a.kind === 'wallet' ? 'wallet' : a.kind === 'asset' ? 'home' : 'bank'} />
          ))}
        </ChipWrap>
      )}
    </View>
  );
}

export function CategoryPicker({ label = 'Category', value, onChange, kinds }: { label?: string; value: string | undefined; onChange: (id: string) => void; kinds: Category['kind'][] }) {
  const { s } = useStore();
  const list = s.categories.filter((c) => kinds.includes(c.kind));
  return (
    <View>
      <Label>{label}</Label>
      <ChipWrap>
        {list.map((c) => (
          <Chip key={c.id} label={c.name} icon={c.icon} selected={value === c.id} tone={catTone(c)} onPress={() => onChange(c.id)} />
        ))}
      </ChipWrap>
    </View>
  );
}

// ---------- date ----------

export function DateField({ label, value, onChange, maxToday }: { label: string; value: string; onChange: (d: string) => void; maxToday?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mk, setMk] = useState(monthKey(value));
  const today = todayStr();
  const [y, m] = mk.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = daysInMonth(y, m);
  const cells = useMemo(() => {
    const out: (number | null)[] = Array.from({ length: first }, () => null);
    for (let d = 1; d <= days; d++) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [first, days]);
  const pick = (d: string) => {
    tap();
    onChange(d);
    setOpen(false);
  };
  return (
    <View>
      <Label>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${dayLabel(value)}`}
        onPress={() => {
          setMk(monthKey(value));
          setOpen((o) => !o);
        }}
        style={[styles.input, { justifyContent: 'space-between' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="cal" size={18} color={C.muted} />
          <Text style={{ fontSize: 16, color: C.ink }}>
            {dayLabel(value)} {value.slice(0, 4)}
            {value === today ? '  ·  Today' : ''}
          </Text>
        </View>
        <Icon name={open ? 'chevd' : 'chev'} size={16} color={C.faint} />
      </Pressable>
      {open ? (
        <View style={[styles.cal]}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            <Chip label="Today" onPress={() => pick(today)} selected={value === today} />
            <Chip
              label="Yesterday"
              onPress={() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                pick(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMk(addMonths(mk, -1))} style={styles.calNav}>
              <Icon name="chevl" size={18} />
            </Pressable>
            <T v="h3">{monthLabel(mk)}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMk(addMonths(mk, 1))} style={styles.calNav}>
              <Icon name="chev" size={18} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((w) => (
              <View key={w} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                <T v="tiny">{w[0]}</T>
              </View>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            <View key={r} style={{ flexDirection: 'row' }}>
              {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                if (!d) return <View key={i} style={{ flex: 1, height: 40 }} />;
                const ds = `${mk}-${pad(d)}`;
                const sel = ds === value;
                const blocked = !!maxToday && ds > today;
                return (
                  <Pressable
                    key={i}
                    disabled={blocked}
                    accessibilityRole="button"
                    accessibilityLabel={`${d} ${MONTHS_LONG[m - 1]}`}
                    accessibilityState={{ selected: sel, disabled: blocked }}
                    onPress={() => pick(ds)}
                    style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? C.green : 'transparent', borderWidth: ds === today && !sel ? 1.5 : 0, borderColor: C.green, opacity: blocked ? 0.3 : 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: sel ? '700' : '500', color: sel ? C.white : C.ink }}>{d}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: R.md, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  cal: { marginTop: 8, backgroundColor: C.white, borderRadius: R.md, borderWidth: 1, borderColor: C.line, padding: 12 },
  calNav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
