import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { MONTHS_LONG, dayLabel, monthKey, relativeDays, shortDate } from '@/lib/dates';
import { budgetFor, monthStats, netWorth, occurrences, shortfall } from '@/lib/derive';
import { BUCKETS } from '@/lib/defaults';
import { insights } from '@/lib/insights';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Card, Empty, IconBadge, ListRow, ProgressBar, Screen, SectionHead, StackedBar, T } from '@/ui/kit';
import { OccRow, TxnRow } from '@/ui/rows';
import { C, R, TONES, tone } from '@/ui/theme';
import { tap } from '@/ui/feedback';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { s, today, money, moneyShort, a } = useStore();
  const mk = monthKey(today);
  const nw = netWorth(s, today);
  const flow = shortfall(s, today, 30);
  const stats = monthStats(s.txns, mk);
  const bud = budgetFor(s, mk);
  const occ = occurrences(s, today, 21);
  const upcoming = occ.filter((o) => !o.paid && !o.income && (o.overdue || o.days <= 14)).slice(0, 5);
  const salaryOcc = occ.find((o) => o.source === 'salary' && !o.paid);
  const tips = insights(s, today, (n) => money(n, { force: true }));
  const recent = [...s.txns].sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0)).slice(0, 5);
  const needsSetup = s.accounts.length === 0;
  const hide = s.settings.hideBalances;
  const spentPct = stats.income > 0 ? Math.round((stats.spent / stats.income) * 100) : 0;
  const watch = bud.rows.filter((r) => r.status === 'over' || r.status === 'watch').slice(0, 3);
  const m = s.settings.modules;

  return (
    <Screen
      title={greeting()}
      subtitle={dayLabel(today)}
      right={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <RoundBtn icon={hide ? 'eyeoff' : 'eye'} label={hide ? 'Show balances' : 'Hide balances'} onPress={() => a.setSettings({ hideBalances: !hide })} />
          <RoundBtn icon="sliders" label="Customise" onPress={() => router.push('/customise')} />
        </View>
      }
      fab={{ label: 'Add transaction', onPress: () => router.push('/txn') }}>
      {needsSetup ? (
        <Card style={{ gap: 4 }}>
          <T v="h2">Let’s set up your money</T>
          <T v="small">Four quick steps and everything else fills in on its own.</T>
          <View style={{ marginTop: 8 }}>
            <ListRow icon="wallet" tone={TONES[0]} title="Add your accounts" sub="Bank, cash, UPI wallet and credit cards" onPress={() => router.push('/account')} />
            <ListRow icon="brief" tone={TONES[2]} title="Set your salary" sub="Amount, credit day and how to split it" onPress={() => router.push('/salary')} />
            <ListRow icon="bank" tone={TONES[3]} title="Add loans and EMIs" sub="So reminders and payoff planning work" onPress={() => router.push('/loan')} />
            <ListRow icon="plus" tone={TONES[1]} title="Record your first expense" sub="Or income, or a transfer" onPress={() => router.push('/txn')} last />
          </View>
        </Card>
      ) : null}

      <Card tint={C.ink} style={{ gap: 14 }}>
        <View style={{ gap: 2 }}>
          <T v="label" color="#B7C2BC">
            Cash on hand
          </T>
          <T v="hero" color={C.white} num accessibilityLabel={`Cash on hand ${hide ? 'hidden' : money(nw.cash)}`}>
            {money(nw.cash)}
          </T>
          <T v="small" color="#B7C2BC">
            Bank, cash and wallets. Ready to spend.
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              In savings accounts
            </T>
            <T v="h3" color={C.white} num>
              {moneyShort(nw.savings)}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              After the next 30 days
            </T>
            <T v="h3" color={flow.end < 0 ? '#F2B49A' : C.white} num>
              {moneyShort(flow.end)}
            </T>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              Net worth
            </T>
            <T v="h3" color={C.white} num accessibilityLabel={`Net worth ${hide ? 'hidden' : money(nw.net)}`}>
              {moneyShort(nw.net)}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              Assets
            </T>
            <T v="h3" color={C.white} num>
              {moneyShort(nw.assets)}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              Debts
            </T>
            <T v="h3" color="#F2B49A" num>
              {moneyShort(nw.debt)}
            </T>
          </View>
        </View>
      </Card>

      {!needsSetup && flow.short > 0 ? (
        <Card tint={C.clayBg} style={{ gap: 8 }}>
          <T v="h3" color={C.clay}>
            You may be {money(Math.ceil(flow.short))} short{flow.shortDate ? ` by ${shortDate(flow.shortDate)}` : ''}
          </T>
          <T v="small" color={C.clay}>
            Bills, EMIs and dues in the next 30 days come to {money(flow.dues)}
            {flow.income > 0 ? `, with ${money(flow.income)} of income still to arrive` : ''}.{' '}
            {flow.afterSavings <= 0 ? `Your savings accounts (${money(flow.savings)}) could cover it, or you can borrow.` : flow.savings > 0 ? `Even with your savings you would be ${money(Math.ceil(flow.afterSavings))} short.` : 'You may need to borrow.'}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn label={`Borrow ${moneyShort(Math.ceil(flow.afterSavings > 0 ? flow.afterSavings : flow.short), true)}`} small icon="down" onPress={() => router.push(`/borrow?need=${Math.ceil(flow.afterSavings > 0 ? flow.afterSavings : flow.short)}`)} />
            <Btn label="See what is due" small kind="outline" onPress={() => router.push('/plan?tab=reminders')} />
          </View>
        </Card>
      ) : null}

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="h2">{MONTHS_LONG[Number(mk.slice(5)) - 1]}</T>
          <T v="small">{stats.income > 0 ? `${spentPct}% of income spent` : 'No income recorded yet'}</T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Stat label="Income" value={money(stats.income)} color={C.green} />
          <Stat label="Spent" value={money(stats.spent)} color={C.clay} />
          <Stat label="Saved" value={money(stats.income - stats.spent)} color={stats.income - stats.spent >= 0 ? C.ink : C.danger} />
        </View>
        {stats.income > 0 ? <ProgressBar pct={spentPct} color={spentPct > 100 ? C.danger : C.clay} /> : null}
        {stats.toPlans > 0 ? <T v="tiny">Also moved {money(stats.toPlans)} into schemes and goals. That is not counted as spending.</T> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Quick icon="up" label="Expense" tone={TONES[1]} onPress={() => router.push('/txn?type=expense')} />
        <Quick icon="down" label="Income" tone={TONES[0]} onPress={() => router.push('/txn?type=income')} />
        <Quick icon="swap" label="Transfer" tone={TONES[2]} onPress={() => router.push('/txn?type=transfer')} />
        <Quick icon="target" label="To plan" tone={TONES[4]} onPress={() => router.push('/txn?type=plan')} />
      </View>

      <SectionHead title="Coming up" action={upcoming.length ? 'See all' : undefined} onAction={() => router.push('/plan?tab=reminders')} />
      {upcoming.length ? (
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          {upcoming.map((o, i) => (
            <OccRow key={o.key} o={o} last={i === upcoming.length - 1} onPress={() => router.push('/plan?tab=reminders')} />
          ))}
        </Card>
      ) : (
        <Card>
          <T v="small">{s.loans.length || s.reminders.length || s.accounts.some((x) => x.kind === 'card') ? 'Nothing due in the next two weeks.' : 'Add a bill, EMI or card and its due dates show up here.'}</T>
          {!s.reminders.length && !s.loans.length ? (
            <View style={{ marginTop: 10, flexDirection: 'row' }}>
              <Btn label="Add a reminder" icon="bell" small kind="soft" onPress={() => router.push('/reminder')} />
            </View>
          ) : null}
        </Card>
      )}

      {m.salary && s.salary.amount > 0 ? (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge name="brief" tone={TONES[0]} />
            <View style={{ flex: 1 }}>
              <T v="h3">Salary {money(s.salary.amount)}</T>
              <T v="small">{salaryOcc ? (salaryOcc.days <= 0 ? 'Due to be credited — record it' : `Next credit ${relativeDays(salaryOcc.days)}`) : 'Recorded for this month'}</T>
            </View>
            {salaryOcc && salaryOcc.days <= 0 ? <Btn label="Record" small onPress={() => router.push('/salary?record=1')} /> : <Pressable onPress={() => router.push('/plan?tab=salary')} hitSlop={10}><Icon name="chev" color={C.faint} /></Pressable>}
          </View>
          <StackedBar parts={BUCKETS.map((b) => ({ value: s.salary.split[b.id] ?? 0, color: b.color }))} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {BUCKETS.filter((b) => (s.salary.split[b.id] ?? 0) > 0).map((b) => (
              <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: b.color }} />
                <T v="tiny">
                  {b.short} {s.salary.split[b.id]}%
                </T>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {bud.totalCap > 0 ? (
        <>
          <SectionHead title="Budget" action="Open" onAction={() => router.push('/plan?tab=budget')} />
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T v="small">{bud.left >= 0 ? 'Left to spend' : 'Over by'}</T>
              <T v="h2" num color={bud.left >= 0 ? C.ink : C.danger}>
                {money(Math.abs(bud.left))}
              </T>
            </View>
            {watch.length ? (
              watch.map((r) => (
                <View key={r.cat.id} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T v="h3">{r.cat.name}</T>
                    <T v="small" num color={r.status === 'over' ? C.danger : C.muted}>
                      {money(r.spent)} of {money(r.cap)}
                    </T>
                  </View>
                  <ProgressBar pct={r.pct} color={r.status === 'over' ? C.danger : C.gold} />
                </View>
              ))
            ) : (
              <T v="small">Every category is within budget so far.</T>
            )}
          </Card>
        </>
      ) : null}

      {tips.length ? (
        <>
          <SectionHead title="Worth a look" />
          {tips.map((t) => (
            <Card key={t.id} style={{ gap: 6 }} onPress={t.href ? () => router.push(t.href as never) : undefined}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <IconBadge name={t.icon} tone={tone(t.tone)} size={36} />
                <View style={{ flex: 1, gap: 3 }}>
                  <T v="h3">{t.title}</T>
                  <T v="small">{t.body}</T>
                  {t.cta ? (
                    <T v="h3" color={C.green} style={{ marginTop: 4 }}>
                      {t.cta} ›
                    </T>
                  ) : null}
                </View>
              </View>
            </Card>
          ))}
        </>
      ) : null}

      <SectionHead title="Recent" action={recent.length ? 'Ledger' : undefined} onAction={() => router.push('/ledger')} />
      {recent.length ? (
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          {recent.map((t, i) => (
            <TxnRow key={t.id} t={t} last={i === recent.length - 1} showDate />
          ))}
        </Card>
      ) : (
        <Empty icon="list" title="No transactions yet" body="Tap the + button to record an expense, income or transfer." action="Add transaction" onAction={() => router.push('/txn')} />
      )}
    </Screen>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T v="tiny">{label}</T>
      <T v="h3" num color={color} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </T>
    </View>
  );
}

function Quick({ icon, label, tone: t, onPress }: { icon: string; label: string; tone: { fg: string; bg: string }; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 12, borderRadius: R.lg, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.8 : 1 })}>
      <IconBadge name={icon} tone={t} size={40} />
      <T v="small" color={C.ink} style={{ fontWeight: '600' }}>
        {label}
      </T>
    </Pressable>
  );
}

function RoundBtn({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} />
    </Pressable>
  );
}
