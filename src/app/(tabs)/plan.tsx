import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { addMonths, longDate, monthKey, monthLabel } from '@/lib/dates';
import { BUCKETS, METHODS, SALARY_CAT } from '@/lib/defaults';
import { budgetFor, needsWantsSave, occurrences, rebalanceSuggestion, type Occurrence } from '@/lib/derive';
import { adjustSplit } from '@/lib/split';
import type { Method } from '@/lib/types';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { Btn, Card, Chip, ChipWrap, Donut, Empty, IconBadge, ListRow, Pill, ProgressBar, Screen, SectionHead, Segmented, StackedBar, T } from '@/ui/kit';
import { NotificationSettings } from '@/ui/NotificationSettings';
import { OccRow } from '@/ui/rows';
import { useTabParam } from '@/ui/params';
import { C, TONES, catTone } from '@/ui/theme';
import { tap, toast } from '@/ui/feedback';

type Tab = 'budget' | 'salary' | 'reminders';

export default function Plan() {
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useTabParam<Tab>(tabParam, ['budget', 'salary', 'reminders'], 'budget');
  const { s } = useStore();
  const tabs: { key: Tab; label: string }[] = [
    { key: 'budget', label: 'Budget' },
    ...(s.settings.modules.salary ? [{ key: 'salary' as Tab, label: 'Salary' }] : []),
    { key: 'reminders', label: 'Reminders' },
  ];
  const active = tabs.some((t) => t.key === tab) ? tab : 'budget';
  const fab = active === 'reminders' ? { label: 'Add reminder', onPress: () => router.push('/reminder') } : active === 'budget' ? { label: 'Add category', onPress: () => router.push('/category') } : undefined;
  return (
    <Screen title="Plan" subtitle="Budgets, salary split and reminders" header={<Segmented options={tabs} value={active} onChange={setTab} />} fab={fab}>
      {active === 'budget' ? <Budget /> : active === 'salary' ? <Salary /> : <Reminders />}
    </Screen>
  );
}

// ---------------------------------------------------------------- budget

function Budget() {
  const { s, today, money, a } = useStore();
  const [mk, setMk] = useState(monthKey(today));
  const [undo, setUndo] = useState<{ from: string; to: string; amount: number; label: string } | null>(null);
  const bud = useMemo(() => budgetFor(s, mk), [s, mk]);
  const sug = useMemo(() => rebalanceSuggestion(bud.rows), [bud.rows]);
  const nws = useMemo(() => needsWantsSave(s, mk), [s, mk]);
  const method = s.settings.method;
  const [needT, wantT, saveT] = METHODS[method];
  const base = nws.income > 0 ? nws.income : s.salary.amount;
  const share = (n: number) => (base > 0 ? Math.round((n / base) * 100) : 0);
  const spentPct = bud.totalCap > 0 ? (bud.budgetedSpent / bud.totalCap) * 100 : 0;
  const hasBudget = bud.totalCap > 0;

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMk(addMonths(mk, -1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevl" />
        </Pressable>
        <T v="h2">{monthLabel(mk)}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMk(addMonths(mk, 1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chev" />
        </Pressable>
      </View>

      {hasBudget ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Donut parts={[{ value: Math.min(bud.budgetedSpent, bud.totalCap), color: spentPct > 100 ? C.danger : C.clay }, { value: Math.max(0, bud.totalCap - bud.budgetedSpent), color: C.inkBg }]} size={128} stroke={18}>
            <T v="h2" num>
              {Math.round(spentPct)}%
            </T>
            <T v="tiny">used</T>
          </Donut>
          <View style={{ flex: 1, gap: 8 }}>
            <View>
              <T v="tiny">Budget</T>
              <T v="h3" num>
                {money(bud.totalCap)}
              </T>
            </View>
            <View>
              <T v="tiny">Spent</T>
              <T v="h3" num color={C.clay}>
                {money(bud.budgetedSpent)}
              </T>
            </View>
            <View>
              <T v="tiny">{bud.left >= 0 ? 'Left' : 'Over by'}</T>
              <T v="h3" num color={bud.left >= 0 ? C.green : C.danger}>
                {money(Math.abs(bud.left))}
              </T>
            </View>
          </View>
        </Card>
      ) : (
        <Empty icon="pie" title="No budgets set yet" body="Give each category a monthly limit and we track what is left. Tap a category below to set one." />
      )}

      {sug ? (
        <Card tint={C.goldBg} style={{ gap: 10 }}>
          <T v="h3" color={C.gold}>
            Cover {sug.to.name} from {sug.from.name}?
          </T>
          <T v="small" color={C.gold}>
            {sug.to.name} is over by {money(sug.amount)}. {sug.from.name} still has room, so move {money(sug.amount)} across for {monthLabel(mk, false)} only.
          </T>
          <View style={{ flexDirection: 'row' }}>
            <Btn
              label="Move it"
              small
              onPress={() => {
                a.moveBudget(mk, sug.from.id, sug.to.id, sug.amount);
                setUndo({ from: sug.from.id, to: sug.to.id, amount: sug.amount, label: `${money(sug.amount)} from ${sug.from.name} to ${sug.to.name}` });
                tap();
              }}
            />
          </View>
        </Card>
      ) : null}
      {undo ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="h3">Moved {undo.label}</T>
          </View>
          <Btn
            label="Undo"
            small
            kind="outline"
            onPress={() => {
              a.moveBudget(mk, undo.from, undo.to, -undo.amount);
              setUndo(null);
              toast('Budget move undone');
            }}
          />
        </Card>
      ) : null}

      <SectionHead title="By category" />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {bud.rows.length === 0 ? (
          <View style={{ paddingVertical: 14 }}>
            <T v="small">Nothing spent and no budgets for this month.</T>
          </View>
        ) : (
          bud.rows.map((r, i) => {
            const tone = catTone(r.cat);
            const color = r.status === 'over' ? C.danger : r.status === 'watch' ? C.gold : tone.fg;
            return (
              <Pressable key={r.cat.id} accessibilityRole="button" onPress={() => router.push(`/budget?cat=${r.cat.id}&month=${mk}`)} style={{ paddingVertical: 12, gap: 8, borderBottomWidth: i < bud.rows.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <IconBadge name={r.cat.icon} tone={tone} size={36} />
                  <View style={{ flex: 1 }}>
                    <T v="h3">{r.cat.name}</T>
                    <T v="small" num color={r.status === 'over' ? C.danger : C.muted}>
                      {r.cap > 0 ? `${money(r.spent)} of ${money(r.cap)}` : `${money(r.spent)} · no budget`}
                    </T>
                  </View>
                  {r.status === 'over' ? <Pill label={`Over ${money(r.spent - r.cap)}`} tone={{ fg: C.danger, bg: C.dangerBg }} /> : r.cap > 0 ? <T v="small">{money(r.cap - r.spent)} left</T> : <Icon name="chev" size={16} color={C.faint} />}
                </View>
                {r.cap > 0 ? <ProgressBar pct={r.pct} color={color} /> : null}
              </Pressable>
            );
          })
        )}
      </Card>
      <Btn label="Set budgets for all categories" kind="outline" icon="sliders" onPress={() => router.push(`/budget?month=${mk}`)} />

      <SectionHead title="Needs, wants and savings" />
      <ChipWrap>
        {(Object.keys(METHODS) as Method[]).map((m) => (
          <Chip key={m} label={m} selected={method === m} onPress={() => a.setSettings({ method: m })} />
        ))}
      </ChipWrap>
      <Card style={{ gap: 14 }}>
        {base <= 0 ? (
          <T v="small">Record some income, or set your salary, to see how your money splits.</T>
        ) : (
          <>
            <Split label="Needs" sub="Groceries, bills, EMIs, health" value={nws.needs} pctNow={share(nws.needs)} target={needT} color={C.green} bad={share(nws.needs) > needT} />
            <Split label="Wants" sub="Dining, shopping, fun, travel" value={nws.wants} pctNow={share(nws.wants)} target={wantT} color={C.purple} bad={share(nws.wants) > wantT} />
            <Split label="Savings" sub="What is left of income" value={nws.save} pctNow={share(nws.save)} target={saveT} color={C.blue} bad={share(nws.save) < saveT} low />
            <T v="tiny">Shares are of {nws.income > 0 ? 'income received this month' : 'your salary'} ({money(base)}).</T>
          </>
        )}
      </Card>
    </>
  );
}

function Split({ label, sub, value, pctNow, target, color, bad, low }: { label: string; sub: string; value: number; pctNow: number; target: number; color: string; bad: boolean; low?: boolean }) {
  const { money } = useStore();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="h3">{label}</T>
        <T v="h3" num color={bad ? C.danger : C.ink}>
          {pctNow}% <T v="small">of {target}% target</T>
        </T>
      </View>
      <ProgressBar pct={(pctNow / Math.max(1, target)) * 100} color={bad ? C.danger : color} />
      <T v="tiny">
        {money(value)} · {sub}
        {bad ? (low ? ' · below target' : ' · above target') : ''}
      </T>
    </View>
  );
}

// ---------------------------------------------------------------- salary

function Salary() {
  const { s, today, money, a } = useStore();
  const sal = s.salary;
  const occ = occurrences(s, today, 40).find((o) => o.source === 'salary' && !o.paid);
  const history = s.txns.filter((t) => t.type === 'income' && t.categoryId === SALARY_CAT).sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 6);
  const total = BUCKETS.reduce((x, b) => x + (sal.split[b.id] ?? 0), 0);

  if (sal.amount <= 0) {
    return <Empty icon="brief" title="Set up your salary" body="Tell us your monthly salary and credit day. Each time it lands, one tap records it and moves money to savings, debt payoff and more." action="Set salary" onAction={() => router.push('/salary')} />;
  }
  return (
    <>
      <Card tint={C.ink} style={{ gap: 6 }}>
        <T v="label" color="#B7C2BC">
          Monthly salary
        </T>
        <T v="hero" color={C.white} num>
          {money(sal.amount)}
        </T>
        <T v="small" color="#B7C2BC">
          Credited on day {sal.day} to {s.accounts.find((x) => x.id === sal.accountId)?.name ?? 'no account chosen'}
        </T>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          {occ && occ.days <= 0 ? <Btn label="Record this month" small kind="soft" icon="check" onPress={() => router.push('/salary?record=1')} /> : null}
          <Btn label="Edit" small kind="soft" icon="edit" onPress={() => router.push('/salary')} />
        </View>
        {occ && occ.days > 0 ? (
          <T v="small" color="#9ED8C0">
            Next credit {longDate(occ.due)}
          </T>
        ) : null}
      </Card>

      <SectionHead title="Where each salary goes" />
      <Card style={{ gap: 14 }}>
        <StackedBar parts={BUCKETS.map((b) => ({ value: sal.split[b.id] ?? 0, color: b.color }))} height={14} />
        {BUCKETS.map((b) => {
          const pct = sal.split[b.id] ?? 0;
          return (
            <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: b.color }} />
              <View style={{ flex: 1 }}>
                <T v="h3">{b.name}</T>
                <T v="small" num>
                  {money(Math.round((sal.amount * pct) / 100))} a month
                </T>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Less ${b.name}`} onPress={() => { tap(); a.setSalary({ split: adjustSplit(sal.split, b.id, -1) }); }} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: C.bg }}>
                <Icon name="minus" size={16} stroke={2} />
              </Pressable>
              <T v="h3" num style={{ width: 46, textAlign: 'center' }}>
                {pct}%
              </T>
              <Pressable accessibilityRole="button" accessibilityLabel={`More ${b.name}`} onPress={() => { tap(); a.setSalary({ split: adjustSplit(sal.split, b.id, 1) }); }} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: C.bg }}>
                <Icon name="plus" size={16} stroke={2} />
              </Pressable>
            </View>
          );
        })}
        <T v="tiny">
          Total {total}%. Raising one share lowers the biggest other one so the total stays at 100%.
        </T>
      </Card>

      <SectionHead title="Salary history" />
      {history.length ? (
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          {history.map((t, i) => (
            <ListRow key={t.id} icon="brief" tone={TONES[0]} title={monthLabel(monthKey(t.date))} sub={`Credited ${longDate(t.date)}`} right={money(t.amount)} rightColor={C.green} last={i === history.length - 1} onPress={() => router.push(`/txn?id=${t.id}`)} />
          ))}
        </Card>
      ) : (
        <Card>
          <T v="small">No salary recorded yet.</T>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------- reminders

function Reminders() {
  const { s, today, a } = useStore();
  const [open, setOpen] = useState<string>('');
  const list = useMemo(() => occurrences(s, today, 30), [s, today]);
  const overdue = list.filter((o) => o.overdue);
  const week = list.filter((o) => !o.paid && !o.overdue && o.days <= 7);
  const later = list.filter((o) => !o.paid && !o.overdue && o.days > 7);
  const done = list.filter((o) => o.paid);

  const actions = (o: Occurrence) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 14, paddingTop: 2 }}>
      {!o.paid && o.source === 'loan' ? <Btn label="Pay EMI" small icon="check" onPress={() => router.push(`/loan?id=${o.refId}&pay=1`)} /> : null}
      {!o.paid && o.source === 'card' ? <Btn label="Pay card" small icon="card" onPress={() => router.push(`/txn?type=transfer&to=${o.refId}`)} /> : null}
      {!o.paid && o.source === 'salary' ? <Btn label="Record salary" small icon="check" onPress={() => router.push('/salary?record=1')} /> : null}
      {!o.paid && o.source === 'scheme' ? <Btn label="Record instalment" small icon="check" onPress={() => router.push(`/scheme?id=${o.refId}&pay=1`)} /> : null}
      {!o.paid && o.source === 'borrow' ? <Btn label="Repay" small icon="check" onPress={() => router.push(`/borrow?id=${o.refId}&pay=1`)} /> : null}
      {!o.paid && (o.source === 'reminder' || o.source === 'card' || o.source === 'scheme') ? <Btn label="Mark paid" small kind={o.source === 'reminder' ? 'primary' : 'outline'} icon="check" onPress={() => a.setPaid(o.key, true)} /> : null}
      {o.paid && o.source !== 'loan' && o.source !== 'salary' && o.source !== 'borrow' && (o.source !== 'scheme' || s.paid[o.key]) ? <Btn label="Undo paid" small kind="outline" onPress={() => a.setPaid(o.key, false)} /> : null}
      <Btn label={o.alert ? 'Alerts on' : 'Alerts off'} small kind="outline" icon="bell" onPress={() => a.toggleMute(o.refId)} />
      {o.source === 'reminder' ? <Btn label="Edit" small kind="outline" icon="edit" onPress={() => router.push(`/reminder?id=${o.refId}`)} /> : null}
      {o.source === 'loan' ? <Btn label="Edit loan" small kind="outline" icon="edit" onPress={() => router.push(`/loan?id=${o.refId}`)} /> : null}
      {o.source === 'scheme' ? <Btn label="Edit scheme" small kind="outline" icon="edit" onPress={() => router.push(`/scheme?id=${o.refId}`)} /> : null}
      {o.source === 'borrow' ? <Btn label="Open" small kind="outline" icon="edit" onPress={() => router.push(`/borrow?id=${o.refId}`)} /> : null}
    </View>
  );

  const group = (title: string, items: Occurrence[], tint?: string) =>
    items.length ? (
      <View style={{ gap: 6 }} key={title}>
        <T v="label" color={tint}>
          {title}
        </T>
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          {items.map((o, i) => (
            <View key={o.key}>
              <OccRow o={o} last={i === items.length - 1 && open !== o.key} onPress={() => setOpen(open === o.key ? '' : o.key)} />
              {open === o.key ? actions(o) : null}
            </View>
          ))}
        </Card>
      </View>
    ) : null;

  return (
    <>
      <Card>
        <NotificationSettings />
      </Card>
      {list.length === 0 ? (
        <Empty icon="bell" title="Nothing to remind you about" body="Add your bills and subscriptions. Card dues, loan EMIs, scheme instalments, money to pay back and salary show up here automatically once you add them." action="Add a reminder" onAction={() => router.push('/reminder')} />
      ) : (
        <>
          {group('Overdue', overdue, C.danger)}
          {group('This week', week)}
          {group('Coming up', later)}
          {group('Done this month', done)}
        </>
      )}
      <T v="tiny">
        Tap a reminder for actions. Paying an EMI or a card from the app marks it done automatically.{s.reminders.length === 0 ? '' : ` ${s.reminders.length} custom ${s.reminders.length === 1 ? 'reminder' : 'reminders'} set.`}
      </T>
    </>
  );
}
