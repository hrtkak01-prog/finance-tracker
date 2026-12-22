import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CURRENCIES } from '@/lib/money';
import type { Currency, Settings } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Card, Chip, ChipWrap, IconBadge, ListRow, Screen, SectionHead, T } from '@/ui/kit';
import { ToggleRow } from '@/ui/forms';
import { NotificationSettings } from '@/ui/NotificationSettings';
import { confirmAction, notice, success, toast } from '@/ui/feedback';
import { C, catTone } from '@/ui/theme';

const MODULES: { key: keyof Settings['modules']; title: string; sub: string; icon: string }[] = [
  { key: 'emi', title: 'Loans and EMI planner', sub: 'EMI reminders, affordability and prepayment', icon: 'bank' },
  { key: 'salary', title: 'Salary plan', sub: 'Salary credit, split and history', icon: 'brief' },
  { key: 'schemes', title: 'Schemes and SIPs', sub: 'Monthly investments, RDs, PPF and more', icon: 'repeat' },
  { key: 'goals', title: 'Savings goals', sub: 'Targets with monthly plans', icon: 'target' },
  { key: 'stocks', title: 'Stocks', sub: 'Holdings, average cost and profit', icon: 'chart' },
  { key: 'crypto', title: 'Crypto ledger', sub: 'Buys, sells, rewards and realised profit', icon: 'btc' },
];

export default function Customise() {
  const { s, a } = useStore();
  const insets = useSafeAreaInsets();
  const st = s.settings;

  const toggleLock = async (on: boolean) => {
    if (!on) {
      a.setSettings({ appLock: false });
      return;
    }
    if (Platform.OS === 'web') {
      notice('App lock needs the full phone app', 'Face ID and passcode lock are not available in the Home Screen web version. Use your phone’s own lock screen to keep it private.');
      return;
    }
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = has && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) {
        notice('Set up a screen lock first', 'Turn on Face ID, a fingerprint or a passcode in your phone’s Settings, then come back.');
        return;
      }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to turn on app lock' });
      if (r.success) {
        a.setSettings({ appLock: true });
        toast('App lock is on');
      }
    } catch {
      notice('Could not turn on app lock', 'Your phone did not allow it. Try again.');
    }
  };

  const expenseCats = s.categories.filter((c) => c.kind !== 'income');

  return (
    <Screen
      title="Customise"
      subtitle="Make the app fit how you use money"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={20} />
        </Pressable>
      }>
      <SectionHead title="What to show" />
      <Card style={{ paddingVertical: 4 }}>
        {MODULES.map((m, i) => (
          <ToggleRow key={m.key} icon={m.icon} title={m.title} sub={m.sub} value={st.modules[m.key]} onChange={(v) => a.setModule(m.key, v)} last={i === MODULES.length - 1} />
        ))}
      </Card>
      <T v="tiny">Turning something off hides it. Your data is kept.</T>

      <SectionHead title="Currency" />
      <ChipWrap>
        {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
          <Chip key={c} label={`${CURRENCIES[c].sym}  ${c}`} selected={st.currency === c} onPress={() => a.setSettings({ currency: c })} />
        ))}
      </ChipWrap>
      <T v="tiny">Changes the symbol and digit grouping only. Amounts are not converted.</T>

      <SectionHead title="Reminders" />
      <Card style={{ paddingVertical: 4 }}>
        <NotificationSettings />
      </Card>

      <SectionHead title="Privacy" />
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow icon="lock" title="Lock the app" sub="Ask for Face ID, fingerprint or passcode when opening" value={st.appLock} onChange={toggleLock} />
        <ToggleRow icon="eyeoff" title="Hide balances" sub="Show •••• instead of amounts on screen" value={st.hideBalances} onChange={(v) => a.setSettings({ hideBalances: v })} last />
      </Card>

      <SectionHead title="Categories" action="Add" onAction={() => router.push('/category')} />
      <T v="small">Tap a category to rename it or change its icon. Needs and wants decide how spending is split on the Plan screen.</T>
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {expenseCats.map((c, i) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i < expenseCats.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/category?id=${c.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <IconBadge name={c.icon} tone={catTone(c)} size={34} />
              <T v="h3" style={{ flex: 1 }} numberOfLines={1}>
                {c.name}
              </T>
            </Pressable>
            <Chip label="Need" selected={c.kind === 'need'} onPress={() => a.saveCategory({ ...c, kind: 'need' })} />
            <Chip label="Want" selected={c.kind === 'want'} onPress={() => a.saveCategory({ ...c, kind: 'want' })} />
          </View>
        ))}
      </Card>

      <SectionHead title="Your data" />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        <ListRow icon="share" tone={{ fg: C.blue, bg: C.blueBg }} title="Backup and restore" sub="Save a copy or move to a new phone" onPress={() => router.push('/data')} />
        <ListRow
          icon="star"
          tone={{ fg: C.purple, bg: C.purpleBg }}
          title="Load sample data"
          sub="Fill the app with example accounts and loans"
          onPress={() => confirmAction('Replace your data with sample data?', 'Everything you have entered will be replaced by made-up examples. Back up first if you want to keep it.', () => { a.loadSample(); success(); toast('Sample data loaded'); router.replace('/'); }, 'Load sample')}
        />
        <ListRow
          icon="trash"
          tone={{ fg: C.danger, bg: C.dangerBg }}
          title="Erase everything"
          sub="Start again with an empty app"
          last
          onPress={() => confirmAction('Erase all your data?', 'Accounts, transactions, loans, goals and settings are deleted from this phone. This cannot be undone.', () => { a.resetAll(); toast('All data erased'); router.replace('/'); }, 'Erase')}
        />
      </Card>

      <T v="tiny" style={{ textAlign: 'center', marginTop: 8, paddingBottom: insets.bottom }}>
        Finance Tracker · your data stays on this phone
      </T>
    </Screen>
  );
}
