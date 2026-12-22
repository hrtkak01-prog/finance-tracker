import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { addMonths, dueOn, durationLabel, monthKey, monthLabel, ordinal, relativeDays, shortDate } from '@/lib/dates';
import { balances, borrowStatus, borrowedTotal, cardInfo, debtList, owed, shortfall, totalEmi, occurrences } from '@/lib/derive';
import { amortByYear, emiCalc, monthsLeft, orderByApr, orderByBalance, prepayEffect, simulatePayoff } from '@/lib/finance';
import type { Strategy } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Card, Chip, ChipWrap, Empty, Gauge, IconBadge, Pill, ProgressBar, Screen, Segmented, SectionHead, T } from '@/ui/kit';
import { MoneyInput, Stepper, useNum } from '@/ui/forms';
import { MyEmis } from '@/ui/MyEmis';
import { OccRow } from '@/ui/rows';
import { useTabParam } from '@/ui/params';
import { C, R, S, TONES } from '@/ui/theme';
import { parseAmount, fmt } from '@/lib/money';

type Tab = 'overview' | 'priority' | 'emi';
const CARD_BG = ['#0B5D4B', '#1F2A44', '#6A44A8', '#8A3B12'];

export default function Credit() {
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useTabParam<Tab>(tabParam, ['overview', 'priority', 'emi'], 'overview');
  const { s } = useStore();
  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'priority', label: 'Repay first' },
    ...(s.settings.modules.emi ? [{ key: 'emi' as Tab, label: 'EMI planner' }] : []),
  ];
  return (
    <Screen title="Credit" subtitle="Cards, loans, borrowing and how to clear them" header={<Segmented options={tabs} value={tab} onChange={setTab} />} fab={tab === 'overview' ? { label: 'Add card or loan', onPress: () => router.push('/loan') } : undefined}>
      {tab === 'overview' ? <Overview /> : tab === 'priority' ? <Priority /> : <EmiPlanner />}
    </Screen>
  );
}

// ---------------------------------------------------------------- overview

function Overview() {
  const { s, today, money } = useStore();
  const bal = useMemo(() => balances(s), [s]);
  const cards = s.accounts.filter((a) => a.kind === 'card');
  const cardDebt = cards.reduce((x, a) => x + owed(bal[a.id] ?? 0), 0);
  const limit = cards.reduce((x, a) => x + (a.limit ?? 0), 0);
  const loanDebt = s.loans.reduce((x, l) => x + l.outstanding, 0);
  const borrowDebt = borrowedTotal(s, today);
  const flow = shortfall(s, today, 30);
  const upcoming = occurrences(s, today, 30).filter((o) => !o.paid && !o.income && (o.source === 'card' || o.source === 'loan' || o.source === 'borrow')).slice(0, 6);
  const owing = s.borrowings.map((b) => ({ b, st: borrowStatus(s.txns, b, today) })).sort((x, y) => Number(y.st.outstanding > 0.5) - Number(x.st.outstanding > 0.5) || (x.b.due ?? '9999') .localeCompare(y.b.due ?? '9999'));

  if (!cards.length && !s.loans.length && !s.borrowings.length) {
    return (
      <>
        <Empty icon="card" title="No cards or loans yet" body="Add your credit cards and loans to see utilisation, minimum dues, EMI schedules and the best order to repay them." action="Add a loan" onAction={() => router.push('/loan')} />
        <Btn label="Add a credit card" kind="outline" icon="card" onPress={() => router.push('/account?kind=card')} />
        <Btn label="Record money I borrowed" kind="outline" icon="user" onPress={() => router.push('/borrow')} />
      </>
    );
  }
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Card balance" value={money(cardDebt)} sub={limit > 0 ? `${Math.round((cardDebt / limit) * 100)}% of ${money(limit)}` : undefined} />
        <StatTile label="Loans left" value={money(loanDebt)} sub={`${s.loans.length} ${s.loans.length === 1 ? 'loan' : 'loans'} · ${money(totalEmi(s))}/mo${s.salary.amount > 0 ? ` (${Math.round((totalEmi(s) / s.salary.amount) * 100)}% of salary)` : ''}`} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Borrowed" value={money(borrowDebt)} sub={owing.filter((x) => x.st.outstanding > 0.5).length ? `from ${owing.filter((x) => x.st.outstanding > 0.5).length} ${owing.filter((x) => x.st.outstanding > 0.5).length === 1 ? 'person' : 'people'}` : 'Nobody to repay'} />
        <StatTile label="Total debt" value={money(cardDebt + loanDebt + borrowDebt)} />
      </View>

      {flow.short > 0 ? (
        <Card tint={C.clayBg} style={{ gap: 8 }}>
          <T v="h3" color={C.clay}>
            You may need to borrow {money(Math.ceil(flow.afterSavings > 0 ? flow.afterSavings : flow.short))}
          </T>
          <T v="small" color={C.clay}>
            Cash on hand {money(flow.cash)} against {money(flow.dues)} due in the next 30 days{flow.income > 0 ? ` (${money(flow.income)} of income still to come)` : ''}. You would run short{flow.shortDate ? ` around ${shortDate(flow.shortDate)}` : ''} by {money(Math.ceil(flow.short))}.{' '}
            {flow.afterSavings <= 0 ? `Your savings accounts (${money(flow.savings)}) could cover it instead.` : flow.savings > 0 ? `Savings of ${money(flow.savings)} would still leave ${money(Math.ceil(flow.afterSavings))} short.` : ''}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn label="Record borrowing" small icon="down" onPress={() => router.push(`/borrow?need=${Math.ceil(flow.afterSavings > 0 ? flow.afterSavings : flow.short)}`)} />
            <Btn label="See what is due" small kind="outline" onPress={() => router.push('/plan?tab=reminders')} />
          </View>
        </Card>
      ) : flow.dues > 0 ? (
        <Card tint={C.greenBg}>
          <T v="small" color={C.green}>
            Cash on hand covers the {money(flow.dues)} due in the next 30 days. {money(Math.max(0, flow.end))} would be left. No borrowing needed.
          </T>
        </Card>
      ) : null}

      <SectionHead title="Credit cards" action="Add card" onAction={() => router.push('/account?kind=card')} />
      {cards.length === 0 ? (
        <Card>
          <T v="small">No credit cards added.</T>
        </Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.lg }} contentContainerStyle={{ gap: 12, paddingHorizontal: S.lg }}>
          {cards.map((a, i) => {
            const info = cardInfo(a, bal[a.id] ?? 0);
            const due = a.dueDay ? dueOn(monthKey(today) + '', a.dueDay) : null;
            const nextDue = due && due < today ? dueOn(addMonths(monthKey(today), 1), a.dueDay ?? 1) : due;
            const util = Math.min(100, info.util);
            return (
              <View key={a.id} style={{ width: 300, borderRadius: R.xl, padding: 18, gap: 12, backgroundColor: CARD_BG[i % CARD_BG.length] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T v="h3" color={C.white}>
                    {a.name}
                  </T>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${a.name}`} onPress={() => router.push(`/account?id=${a.id}`)} hitSlop={10}>
                    <Icon name="edit" size={18} color="#D6E4DD" />
                  </Pressable>
                </View>
                <T v="tiny" color="#D6E4DD">
                  {a.last4 ? `•••• ${a.last4}` : 'Credit card'}
                  {a.apr ? `  ·  ${a.apr}% APR` : ''}
                </T>
                <View>
                  <T v="tiny" color="#D6E4DD">
                    Owed
                  </T>
                  <T v="title" color={C.white} num>
                    {money(info.owed)}
                  </T>
                </View>
                {info.limit > 0 ? (
                  <View style={{ gap: 6 }}>
                    <ProgressBar pct={util} color={util > 70 ? '#F2B49A' : util > 30 ? '#F2D28A' : '#9ED8C0'} track="rgba(255,255,255,0.22)" />
                    <T v="tiny" color="#D6E4DD">
                      {Math.round(info.util)}% of {money(info.limit)} used
                    </T>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T v="tiny" color="#D6E4DD">
                    {info.owed > 0 && nextDue ? `Min ${money(info.min)} by ${shortDate(nextDue)}` : info.owed > 0 ? `Min ${money(info.min)}` : 'Nothing to pay'}
                  </T>
                  {info.owed > 0 ? <Btn label="Pay" small kind="soft" onPress={() => router.push(`/txn?type=transfer&to=${a.id}`)} /> : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      <SectionHead title="Loans" action="Add loan" onAction={() => router.push('/loan')} />
      {s.loans.length === 0 ? (
        <Card>
          <T v="small">No loans added.</T>
        </Card>
      ) : (
        s.loans.map((l) => {
          const paidPct = l.principal > 0 ? (1 - l.outstanding / l.principal) * 100 : 0;
          const left = monthsLeft(l.outstanding, l.apr, l.emi);
          return (
            <Card key={l.id} style={{ gap: 10 }} onPress={() => router.push(`/loan?id=${l.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconBadge name="bank" tone={TONES[5]} />
                <View style={{ flex: 1 }}>
                  <T v="h3">{l.name}</T>
                  <T v="small">
                    {l.apr}% · {money(l.emi)}/mo · {ordinal(l.dueDay)}
                  </T>
                </View>
                <T v="h3" num>
                  {money(l.outstanding)}
                </T>
              </View>
              <ProgressBar pct={paidPct} color={C.green} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="tiny">{Math.round(paidPct)}% repaid</T>
                <T v="tiny">{l.outstanding <= 0.5 ? 'Fully repaid' : left >= 999 ? 'EMI does not cover interest' : `${left} EMIs left · ${durationLabel(left)}`}</T>
              </View>
            </Card>
          );
        })
      )}

      <SectionHead title="Borrowed from people" action="Add" onAction={() => router.push('/borrow')} />
      {owing.length === 0 ? (
        <Card style={{ gap: 10 }}>
          <T v="small">Money you borrowed from friends, family or lenders. Track who, how much, interest and when to pay back.</T>
          <View style={{ flexDirection: 'row' }}>
            <Btn label="Record borrowed money" icon="plus" small kind="soft" onPress={() => router.push('/borrow')} />
          </View>
        </Card>
      ) : (
        owing.map(({ b, st }) => {
          const done = st.outstanding <= 0.5;
          return (
            <Card key={b.id} style={{ gap: 10 }} onPress={() => router.push(`/borrow?id=${b.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconBadge name="user" tone={TONES[3]} />
                <View style={{ flex: 1 }}>
                  <T v="h3">{b.who}</T>
                  <T v="small">
                    {money(b.amount)} on {shortDate(b.date)}
                    {b.rate > 0 ? ` · ${b.rate}% a year` : ''}
                  </T>
                </View>
                {done ? <Pill label="Repaid" tone={{ fg: C.green, bg: C.greenBg }} /> : st.overdue ? <Pill label="Overdue" tone={{ fg: C.danger, bg: C.dangerBg }} /> : null}
                <T v="h3" num>
                  {done ? money(0) : money(st.outstanding)}
                </T>
              </View>
              <ProgressBar pct={b.amount > 0 ? (st.repaid / b.amount) * 100 : 0} color={C.green} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <T v="tiny" style={{ flex: 1 }}>
                  {done ? 'Fully repaid' : b.due ? (st.overdue ? `Overdue since ${shortDate(b.due)}` : `Pay back by ${shortDate(b.due)} · ${relativeDays(st.days ?? 0)}`) : 'No pay-back date'}
                  {!done && st.interestDue > 0.5 ? ` · interest so far ${money(Math.round(st.interestDue))}` : ''}
                </T>
                {!done ? <Btn label="Repay" small kind="soft" onPress={() => router.push(`/borrow?id=${b.id}&pay=1`)} /> : null}
              </View>
            </Card>
          );
        })
      )}

      {upcoming.length ? (
        <>
          <SectionHead title="Due in the next 30 days" />
          <Card pad={false} style={{ paddingHorizontal: 16 }}>
            {upcoming.map((o, i) => (
              <OccRow key={o.key} o={o} last={i === upcoming.length - 1} onPress={() => router.push('/plan?tab=reminders')} />
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card style={{ flex: 1, gap: 2 }}>
      <T v="small">{label}</T>
      <T v="h2" num adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </T>
      {sub ? <T v="tiny">{sub}</T> : null}
    </Card>
  );
}

// ---------------------------------------------------------------- repay first

function Priority() {
  const { s, today, money, a } = useStore();
  const debts = useMemo(() => debtList(s, undefined, today), [s, today]);
  const mk = monthKey(today);
  const extra = s.extraDebt;
  const strategy = s.strategy;

  const order = useMemo(() => {
    if (strategy === 'avalanche') return orderByApr(debts);
    if (strategy === 'snowball') return orderByBalance(debts);
    const known = s.customOrder.filter((id) => debts.some((d) => d.id === id));
    return [...known, ...debts.map((d) => d.id).filter((id) => !known.includes(id))];
  }, [debts, strategy, s.customOrder]);

  const plan = useMemo(() => simulatePayoff(debts, order, extra), [debts, order, extra]);
  const noExtra = useMemo(() => simulatePayoff(debts, order, 0), [debts, order]);
  const aval = useMemo(() => simulatePayoff(debts, orderByApr(debts), extra), [debts, extra]);
  const snow = useMemo(() => simulatePayoff(debts, orderByBalance(debts), extra), [debts, extra]);

  if (!debts.length) return <Empty icon="shield" title="You have no debt to repay" body="Add a card balance or a loan and this screen works out the cheapest order to clear them." action="Add a loan" onAction={() => router.push('/loan')} />;

  const suggest = Math.round((s.salary.amount * (s.salary.split.buf ?? 0)) / 100);
  const move = (id: string, dir: -1 | 1) => {
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = order.slice();
    [next[i], next[j]] = [next[j], next[i]];
    a.setCustomOrder(next);
  };
  const byId = Object.fromEntries(debts.map((d) => [d.id, d]));

  return (
    <>
      <Segmented<Strategy>
        options={[
          { key: 'avalanche', label: 'Highest rate' },
          { key: 'snowball', label: 'Smallest first' },
          { key: 'custom', label: 'My order' },
        ]}
        value={strategy}
        onChange={(v) => {
          if (v === 'custom' && !s.customOrder.length) a.setCustomOrder(order);
          a.setStrategy(v);
        }}
      />
      <T v="small">
        {strategy === 'avalanche' ? 'Pays the most expensive debt first. Cheapest overall.' : strategy === 'snowball' ? 'Clears the smallest balance first. Quick wins keep you going.' : 'You decide the order with the arrows below.'}
      </T>

      <Card style={{ gap: 14 }}>
        <Stepper label="Extra payment each month" value={extra} step={500} min={0} max={1000000} format={(n) => money(n, { force: true })} onChange={a.setExtraDebt} sub="On top of all minimum payments" />
        {suggest > 0 && suggest !== extra ? (
          <View style={{ flexDirection: 'row' }}>
            <Btn label={`Use ${money(suggest, { force: true })} from salary plan`} small kind="soft" onPress={() => a.setExtraDebt(suggest)} />
          </View>
        ) : null}
      </Card>

      <Card tint={C.ink} style={{ gap: 4 }}>
        <T v="label" color="#B7C2BC">
          Debt free by
        </T>
        <T v="hero" color={C.white}>
          {plan.months >= 600 ? 'Not in 50 years' : monthLabel(addMonths(mk, plan.months))}
        </T>
        <T v="small" color="#B7C2BC">
          {durationLabel(plan.months)} from now · {money(plan.interest)} total interest
        </T>
        {extra > 0 && noExtra.interest - plan.interest > 1 ? (
          <T v="h3" color="#9ED8C0" style={{ marginTop: 6 }}>
            Saves {money(noExtra.interest - plan.interest)} and {durationLabel(noExtra.months - plan.months)} versus paying no extra
          </T>
        ) : null}
      </Card>

      {strategy !== 'avalanche' && aval.interest < plan.interest - 1 ? (
        <Card tint={C.goldBg}>
          <T v="small" color={C.gold}>
            Paying the highest rate first would cost {money(plan.interest - aval.interest)} less in interest.
          </T>
        </Card>
      ) : strategy === 'avalanche' && snow.interest - aval.interest > 1 ? (
        <Card tint={C.greenBg}>
          <T v="small" color={C.green}>
            This order saves {money(snow.interest - aval.interest)} compared with clearing the smallest balance first.
          </T>
        </Card>
      ) : null}

      <SectionHead title="Pay in this order" />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {order.map((id, i) => {
          const d = byId[id];
          if (!d) return null;
          const clearedAt = plan.cleared[id];
          return (
            <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i < order.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: i === 0 ? C.green : C.inkBg, alignItems: 'center', justifyContent: 'center' }}>
                <T v="h3" color={i === 0 ? C.white : C.ink}>
                  {i + 1}
                </T>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="h3">{d.name}</T>
                <T v="small">
                  {money(d.balance)} at {d.apr}%{clearedAt ? ` · clear by ${monthLabel(addMonths(mk, clearedAt), false)}` : ''}
                </T>
                {i === 0 && extra > 0 ? <Pill label={`Gets your extra ${money(extra)}`} tone={{ fg: C.green, bg: C.greenBg }} /> : null}
              </View>
              {strategy === 'custom' ? (
                <View style={{ flexDirection: 'row' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Move ${d.name} up`} disabled={i === 0} onPress={() => move(id, -1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: i === 0 ? 0.25 : 1 }}>
                    <Icon name="arrowup" stroke={2} />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Move ${d.name} down`} disabled={i === order.length - 1} onPress={() => move(id, 1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: i === order.length - 1 ? 0.25 : 1 }}>
                    <Icon name="arrowdown" stroke={2} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
      <T v="tiny" style={{ textAlign: 'center' }}>
        Estimate. Assumes you pay every minimum on time and that rates stay the same.
      </T>
    </>
  );
}

// ---------------------------------------------------------------- EMI planner

const PRESETS = [
  { label: 'Home', amount: 5000000, apr: 8.5, months: 240 },
  { label: 'Car', amount: 800000, apr: 9.2, months: 60 },
  { label: 'Personal', amount: 300000, apr: 14, months: 36 },
  { label: 'Phone', amount: 60000, apr: 0, months: 12 },
];

function EmiPlanner() {
  const [mode, setMode] = useState<'mine' | 'new'>('mine');
  return (
    <>
      <Segmented<'mine' | 'new'>
        options={[
          { key: 'mine', label: 'My EMIs' },
          { key: 'new', label: 'Check a new loan' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'mine' ? <MyEmis onNewLoan={() => setMode('new')} /> : <NewLoan />}
    </>
  );
}

function NewLoan() {
  const { s, money } = useStore();
  const num = useNum();
  const [amount, setAmount] = useState(() => num(800000));
  const [apr, setApr] = useState(9.2);
  const [months, setMonths] = useState(60);
  const [extra, setExtra] = useState(0);
  const [incomeText, setIncomeText] = useState('');
  const P = parseAmount(amount);
  const emi = emiCalc(P, apr, months);
  const total = emi * months;
  const interest = Math.max(0, total - P);
  const existing = totalEmi(s);
  const income = s.salary.amount > 0 ? s.salary.amount : parseAmount(incomeText);
  const share = income > 0 ? ((existing + emi) / income) * 100 : 0;
  const verdict = share <= 40 ? { t: 'Comfortable', c: C.green, bg: C.greenBg, d: 'Your total EMIs stay at or below 40% of income, which most lenders see as healthy.' } : share <= 50 ? { t: 'Stretching', c: C.gold, bg: C.goldBg, d: 'Between 40% and 50%. Doable, but leaves little room for surprises.' } : { t: 'Too heavy', c: C.clay, bg: C.clayBg, d: 'Above 50% of income. Consider a smaller amount, a longer tenure or a bigger down payment.' };
  const base = useMemo(() => prepayEffect(P, apr, emi, 0), [P, apr, emi]);
  const withExtra = useMemo(() => prepayEffect(P, apr, emi, extra), [P, apr, emi, extra]);
  const years = useMemo(() => amortByYear(P, apr, emi, 6), [P, apr, emi]);

  return (
    <>
      <ChipWrap>
        {PRESETS.map((p) => (
          <Chip
            key={p.label}
            label={p.label}
            selected={parseAmount(amount) === p.amount && apr === p.apr && months === p.months}
            onPress={() => {
              setAmount(num(p.amount));
              setApr(p.apr);
              setMonths(p.months);
            }}
          />
        ))}
      </ChipWrap>
      <Card style={{ gap: 16 }}>
        <MoneyInput label="Loan amount" value={amount} onChangeText={setAmount} />
        <Stepper label="Interest rate" value={apr} step={0.25} min={0} max={48} format={(n) => `${n.toFixed(2)}% a year`} onChange={setApr} />
        <Stepper label="Tenure" value={months} step={6} min={6} max={360} format={durationLabel} onChange={setMonths} />
      </Card>

      <Card tint={C.ink} style={{ gap: 6 }}>
        <T v="label" color="#B7C2BC">
          Monthly EMI
        </T>
        <T v="hero" color={C.white} num>
          {money(Math.round(emi))}
        </T>
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 6 }}>
          <View>
            <T v="tiny" color="#B7C2BC">
              Total interest
            </T>
            <T v="h3" color="#F2B49A" num>
              {money(Math.round(interest))}
            </T>
          </View>
          <View>
            <T v="tiny" color="#B7C2BC">
              Total payable
            </T>
            <T v="h3" color={C.white} num>
              {money(Math.round(total))}
            </T>
          </View>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <T v="h2">Can you afford it?</T>
        {s.salary.amount <= 0 ? <MoneyInput label="Monthly take-home" value={incomeText} onChangeText={setIncomeText} hint="Set your salary in Plan to skip this." /> : null}
        {income > 0 ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T v="hero" num color={verdict.c}>
                {Math.round(share)}%
              </T>
              <Pill label={verdict.t} tone={{ fg: verdict.c, bg: verdict.bg }} />
            </View>
            <Gauge pct={share} marks={[{ at: 40, label: '40%' }, { at: 50, label: '50%' }]} />
            <T v="small">
              {money(existing)} existing EMIs + {money(Math.round(emi))} new = {money(Math.round(existing + emi))} of {money(income)} income. {verdict.d}
            </T>
          </>
        ) : (
          <T v="small">Enter your monthly take-home to see how heavy this EMI would be.</T>
        )}
      </Card>

      <Card style={{ gap: 12 }}>
        <T v="h2">Prepayment</T>
        <Stepper label="Extra each month" value={extra} step={1000} min={0} max={500000} format={(n) => money(n, { force: true })} onChange={setExtra} />
        {extra > 0 ? (
          <T v="body" color={C.green}>
            Clears {durationLabel(base.months - withExtra.months)} sooner and saves {money(Math.round(base.interest - withExtra.interest))} in interest.
          </T>
        ) : (
          <T v="small">Add a monthly amount to see how much interest it saves.</T>
        )}
      </Card>

      <SectionHead title="Year by year" />
      <Card pad={false} style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        <View style={{ flexDirection: 'row', paddingVertical: 8 }}>
          {['Year', 'Principal', 'Interest', 'Balance'].map((h, i) => (
            <T key={h} v="label" style={{ flex: i === 0 ? 0.6 : 1, textAlign: i === 0 ? 'left' : 'right' }}>
              {h}
            </T>
          ))}
        </View>
        {years.map((y) => (
          <View key={y.year} style={{ flexDirection: 'row', paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line }}>
            <T v="body" style={{ flex: 0.6 }}>
              {y.year}
            </T>
            <T v="body" num style={{ flex: 1, textAlign: 'right' }}>
              {fmt(Math.round(y.principal), s.settings.currency)}
            </T>
            <T v="body" num style={{ flex: 1, textAlign: 'right' }} color={C.clay}>
              {fmt(Math.round(y.interest), s.settings.currency)}
            </T>
            <T v="body" num style={{ flex: 1, textAlign: 'right' }}>
              {fmt(Math.round(y.balance), s.settings.currency)}
            </T>
          </View>
        ))}
      </Card>
      {months > 72 ? <T v="tiny">Showing the first 6 years of {durationLabel(months)}.</T> : null}
      <Btn label="Save as a loan" icon="plus" kind="soft" onPress={() => router.push(`/loan?name=${encodeURIComponent('New loan')}&principal=${Math.round(P)}&apr=${apr}&emi=${Math.round(emi)}`)} />
    </>
  );
}
