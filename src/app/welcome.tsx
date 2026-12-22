import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CURRENCIES } from '@/lib/money';
import type { Currency } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Chip, ChipWrap, IconBadge, T } from '@/ui/kit';
import { C, TONES } from '@/ui/theme';

const POINTS = [
  { icon: 'list', tone: 0, title: 'Every transaction tracked', body: 'Expenses, income and transfers across your bank, cash, wallets and cards.' },
  { icon: 'card', tone: 3, title: 'Debt under control', body: 'Card dues, EMIs, and the cheapest order to repay everything.' },
  { icon: 'bell', tone: 1, title: 'Never miss a due date', body: 'Reminders for bills, EMIs, cards and SIPs before they fall due.' },
  { icon: 'trend', tone: 2, title: 'Savings and investments', body: 'Goals, stocks and a crypto ledger with average cost and profit.' },
];

export default function Welcome() {
  const { s, a } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, gap: 22 }}>
      <View style={{ gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="wallet" size={32} color={C.white} />
        </View>
        <T v="hero" accessibilityRole="header">
          Your money, in one place
        </T>
        <T v="body" color={C.muted}>
          Built around how you earn, spend, borrow and save.
        </T>
      </View>
      <View style={{ gap: 14 }}>
        {POINTS.map((p) => (
          <View key={p.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <IconBadge name={p.icon} tone={TONES[p.tone]} size={44} />
            <View style={{ flex: 1 }}>
              <T v="h3">{p.title}</T>
              <T v="small">{p.body}</T>
            </View>
          </View>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <T v="label">Currency</T>
        <ChipWrap>
          {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
            <Chip key={c} label={`${CURRENCIES[c].sym}  ${c}`} selected={s.settings.currency === c} onPress={() => a.setSettings({ currency: c })} />
          ))}
        </ChipWrap>
      </View>
      <View style={{ gap: 10 }}>
        <Btn label="Start with my own data" onPress={a.startFresh} full />
        <Btn label="Look around with sample data" kind="outline" onPress={a.loadSample} full />
        <T v="tiny" style={{ textAlign: 'center' }}>
          No sign-up. Everything stays on this phone.
        </T>
      </View>
    </ScrollView>
  );
}
