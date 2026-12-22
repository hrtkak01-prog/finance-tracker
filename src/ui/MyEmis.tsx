import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { addMonths, durationLabel, monthKey, monthLabel, shortDate } from '@/lib/dates';
import { borrowStatus, debtList, shortfall } from '@/lib/derive';
import { allocateLump, debtRow, lumpEffect, recommendOrder, suggestions, type OrderRow, type OrderTag } from '@/lib/emiplan';
import { orderByApr, simulatePayoff } from '@/lib/finance';
import { parseAmount } from '@/lib/money';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, Empty, Gauge, Pill, SectionHead, T, useScrollTo } from '@/ui/kit';
import { MoneyInput, Stepper, useNum } from '@/ui/forms';
import { C } from '@/ui/theme';

const QUICK = [10000, 25000, 50000, 100000];

/** The EMI planner for what you already owe: what to pay first, how to part-pay, and how to cut the debt. */
export function MyEmis({ onNewLoan }: { onNewLoan: () => void }) {
  const { s, today, money, a } = useStore();
  const num = useNum();
  const debts = useMemo(() => debtList(s, undefined, today), [s, today]);
  const overdueIds = useMemo(() => s.borrowings.filter((b) => borrowStatus(s.txns, b, today).overdue).map((b) => b.id), [s, today]);
  const order = useMemo(() => recommendOrder(debts, overdueIds), [debts, overdueIds]);
  const extra = s.extraDebt;
  const mk = monthKey(today);
  const income = s.salary.amount;

  const [lumpText, setLumpText] = useState('');
  const [partText, setPartText] = useState('');
  const [focusPick, setFocusPick] = useState('');
  const scrollTo = useScrollTo();
  const calcY = useRef(0);
  const focusId = order.some((o) => o.debt.id === focusPick) ? focusPick : (order.find((o) => o.debt.apr > 0) ?? order[0])?.debt.id;
  const focus = order.find((o) => o.debt.id === focusId);

  const avalanche = useMemo(() => orderByApr(debts), [debts]);
  const asIs = useMemo(() => simulatePayoff(debts, avalanche, 0), [debts, avalanche]);
  const withExtra = useMemo(() => simulatePayoff(debts, avalanche, extra), [debts, avalanche, extra]);
  const lump = parseAmount(lumpText);
  const split = useMemo(() => allocateLump(debts, lump), [debts, lump]);
  const flow = useMemo(() => shortfall(s, today, 30), [s, today]);
  const tips = useMemo(() => suggestions({ debts, income, savings: flow.savings, extra, overdueIds }, (n) => money(n, { force: true })), [debts, income, flow.savings, extra, overdueIds, money]);

  if (!debts.length) {
    return (
      <>
        <Empty icon="shield" title="No EMIs or card dues yet" body="Add your loans and credit cards and this planner shows which to pay first, what a part-payment saves, and how to clear them sooner." action="Add a loan" onAction={() => router.push('/loan')} />
        <Btn label="Check a new loan instead" kind="outline" icon="calc" onPress={onNewLoan} />
      </>
    );
  }

  const rows = order;
  // Money borrowed from people has no EMI, so it is kept out of the monthly figures.
  const paid = rows.filter((r) => r.debt.kind !== 'borrow');
  const hasBorrowed = rows.some((r) => r.debt.kind === 'borrow');
  const monthlyOut = paid.reduce((x, r) => x + r.monthly, 0);
  const owed = rows.reduce((x, r) => x + r.debt.balance, 0);
  const interestLeft = paid.reduce((x, r) => x + r.interest, 0);
  const emiTotal = rows.filter((r) => r.debt.kind === 'loan').reduce((x, r) => x + r.monthly, 0);
  const share = income > 0 ? (emiTotal / income) * 100 : 0;
  const when = (m: number) => (m >= 600 ? 'not in 50 years' : monthLabel(addMonths(mk, m)));
  const suggestSalary = Math.round((income * (s.salary.split.buf ?? 0)) / 100);

  const part = parseAmount(partText);
  const effect = focus && part > 0 ? lumpEffect(focus.debt, part) : undefined;
  const pick = (id: string, amount?: number) => {
    setFocusPick(id);
    if (amount !== undefined) setPartText(num(String(Math.round(amount))));
    scrollTo(calcY.current);
  };
  const label = (r: OrderRow) => (r.debt.kind === 'borrow' ? r.debt.name.replace(/ \(borrowed\)$/, '') : r.debt.name);
  const borrowLine = (r: OrderRow) => {
    const b = s.borrowings.find((x) => x.id === r.debt.id);
    if (!b) return '';
    const st = borrowStatus(s.txns, b, today);
    return `${b.due ? `${st.overdue ? 'Overdue since' : 'Pay back by'} ${shortDate(b.due)}` : 'No pay-back date'}${st.interestDue > 0.5 ? ` · interest so far ${money(Math.round(st.interestDue))}` : ''}`;
  };

  const why = (r: OrderRow): string[] => {
    const lines: string[] = [];
    const t = (x: OrderTag) => r.tags.includes(x);
    if (t('overdue')) lines.push('Overdue. Settle this first, even part of it.');
    if (t('stalled')) lines.push('The payment does not cover the interest, so the balance is not falling.');
    else if (t('costliest')) lines.push(`Your most expensive debt: about ${money(Math.round(r.monthlyInterest))} of interest every month. Money here saves the most.`);
    else if (r.debt.apr > 0) lines.push(`Costs about ${money(Math.round(r.monthlyInterest))} in interest every month.`);
    if (t('zero') && !t('overdue')) lines.push('No interest, so there is no rush to pay it early. Just never miss the EMI.');
    if (t('ends-soon')) lines.push(`Ends in ${durationLabel(r.months)}. Closing it frees ${money(Math.round(r.monthly))} a month.`);
    if (t('card') && !t('stalled')) lines.push('Pay the full statement when you can. Minimum only keeps interest running.');
    return lines.slice(0, 3);
  };

  const first = rows.find((r) => r.debt.apr > 0 && !r.tags.includes('overdue')) ?? rows[0];
  const second = rows.find((r) => r.debt.id !== first.debt.id && r.debt.apr > 0);
  const tipTone = { good: { fg: C.green, bg: C.greenBg }, warn: { fg: C.clay, bg: C.clayBg }, info: { fg: C.blue, bg: C.blueBg } } as const;

  return (
    <>
      <Card tint={C.ink} style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T v="label" color="#B7C2BC">
            You pay towards debt each month
          </T>
          <T v="hero" color={C.white} num>
            {money(Math.round(monthlyOut))}
          </T>
          <T v="small" color="#B7C2BC">
            {paid.length ? `${paid.length} ${paid.length === 1 ? 'loan or card' : 'loans and cards'}: EMIs${paid.some((r) => r.debt.kind === 'card') ? ' and card minimums' : ''}` : 'No EMIs or card minimums'}
            {hasBorrowed ? `. Money borrowed from people is extra, paid by its date.` : ''}
          </T>
        </View>
        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              Still owed
            </T>
            <T v="h3" color={C.white} num>
              {money(Math.round(owed))}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="tiny" color="#B7C2BC">
              Interest to come
            </T>
            <T v="h3" color="#F2B49A" num>
              {money(Math.round(interestLeft))}
            </T>
          </View>
          <View style={{ flex: 1.1 }}>
            <T v="tiny" color="#B7C2BC">
              Debt free
            </T>
            <T v="h3" color={C.white}>
              {when(asIs.months)}
            </T>
          </View>
        </View>
      </Card>

      {income > 0 && emiTotal > 0 ? (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T v="h3">EMIs against your salary</T>
            <Pill label={share <= 40 ? 'Comfortable' : share <= 50 ? 'Stretching' : 'Too heavy'} tone={share <= 40 ? { fg: C.green, bg: C.greenBg } : share <= 50 ? { fg: C.gold, bg: C.goldBg } : { fg: C.clay, bg: C.clayBg }} />
          </View>
          <Gauge pct={share} marks={[{ at: 40, label: '40%' }, { at: 50, label: '50%' }]} />
          <T v="small">
            {money(Math.round(emiTotal))} of EMIs is {Math.round(share)}% of your {money(income)} salary.
          </T>
        </Card>
      ) : null}

      <SectionHead title="Pay in this order" />
      <T v="small">Put spare money on number 1. Keep paying every EMI and minimum on time. Tap Part-pay to try an amount below.</T>
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {rows.map((r, i) => {
          const lines = why(r);
          const selected = r.debt.id === focusId;
          return (
            <View key={r.debt.id} style={{ paddingVertical: 14, gap: 8, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: i === 0 ? C.green : C.inkBg, alignItems: 'center', justifyContent: 'center' }}>
                  <T v="h3" color={i === 0 ? C.white : C.ink}>
                    {r.rank}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <T v="h3">{label(r)}</T>
                    {r.debt.kind === 'card' ? <Pill label="Card" tone={{ fg: C.gold, bg: C.goldBg }} /> : r.debt.kind === 'borrow' ? <Pill label="Borrowed" tone={{ fg: C.clay, bg: C.clayBg }} /> : null}
                  </View>
                  <T v="small">
                    {money(Math.round(r.debt.balance))} at {r.debt.apr}%
                  </T>
                  <T v="small">
                    {r.debt.kind === 'borrow' ? borrowLine(r) : r.stalled ? `${money(Math.round(r.monthly))} a month, not enough` : `${money(Math.round(r.monthly))} a month · ${durationLabel(r.months)} left · ${money(Math.round(r.interest))} interest to come`}
                  </T>
                </View>
              </View>
              {lines.map((l) => (
                <T key={l} v="small" color={C.green} style={{ marginLeft: 44 }}>
                  {l}
                </T>
              ))}
              <View style={{ flexDirection: 'row', marginLeft: 44, gap: 8 }}>
                <Btn label={selected ? 'Selected below' : 'Part-pay'} small kind={selected ? 'dark' : 'soft'} onPress={() => pick(r.debt.id)} />
              </View>
            </View>
          );
        })}
      </Card>

      <SectionHead title="Your extra money" />
      <Card style={{ gap: 14 }}>
        <Stepper label="Extra every month" value={extra} step={500} min={0} max={1000000} format={(n) => money(n, { force: true })} onChange={a.setExtraDebt} sub="On top of all EMIs and minimums. Also used in Repay first." />
        {suggestSalary > 0 && suggestSalary !== extra ? (
          <View style={{ flexDirection: 'row' }}>
            <Btn label={`Use ${money(suggestSalary, { force: true })} from salary plan`} small kind="soft" onPress={() => a.setExtraDebt(suggestSalary)} />
          </View>
        ) : null}
        {extra > 0 ? (
          <T v="body" color={C.green}>
            Debt free {when(withExtra.months)}, {durationLabel(Math.max(0, asIs.months - withExtra.months))} sooner, and {money(Math.max(0, Math.round(asIs.interest - withExtra.interest)))} less interest.
          </T>
        ) : (
          <T v="small">Choose an amount to see how much sooner you are debt free.</T>
        )}
        <MoneyInput label="A lump sum I can pay now" value={lumpText} onChangeText={setLumpText} hint="A bonus, refund or savings you could put on debt." />
        {lump > 0 ? (
          split.shares.length ? (
            <View style={{ gap: 8 }}>
              <T v="h3">Best way to use {money(lump, { force: true })}</T>
              {split.shares.map((x) => (
                <View key={x.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
                  <T v="body" num style={{ minWidth: 86 }}>
                    {money(Math.round(x.amount))}
                  </T>
                  <T v="small" style={{ flex: 1 }}>
                    on {x.name}
                    {x.clears ? ', clears it' : ''}. Saves about {money(Math.round(x.saved))}
                    {x.monthsSaved > 0 ? ` and ${durationLabel(x.monthsSaved)}` : ''}.
                  </T>
                </View>
              ))}
              <T v="body" color={C.green}>
                Interest saved in total: about {money(Math.round(split.saved))}
              </T>
              {split.left > 0.5 ? <T v="small">{money(Math.round(split.left))} is left. Your other debts cost no interest, so keep it as cash or put it in savings.</T> : null}
            </View>
          ) : (
            <T v="small">None of your debts charge interest, so paying early saves no money. Keep the cash.</T>
          )
        ) : null}
      </Card>

      {first && first.monthly > 0 ? (
        <>
          <SectionHead title="Your plan, step by step" />
          <Card style={{ gap: 12 }}>
            <Step n={1} text={`Pay every EMI and card minimum on time: ${money(Math.round(monthlyOut))} a month${hasBorrowed ? ', and pay back the people you borrowed from by their dates' : ''}.`} />
            {extra > 0 ? (
              <>
                <Step n={2} text={`Put your extra ${money(extra)} on ${label(first)}${withExtra.cleared[first.debt.id] ? `. It is cleared by ${monthLabel(addMonths(mk, withExtra.cleared[first.debt.id]), false)}.` : '.'}`} />
                {second ? <Step n={3} text={`Then add what you were paying on ${label(first)} to ${label(second)}${withExtra.cleared[second.debt.id] ? `, cleared by ${monthLabel(addMonths(mk, withExtra.cleared[second.debt.id]), false)}.` : '.'}`} /> : null}
                <Step n={second ? 4 : 3} text={`Keep going and you are debt free ${when(withExtra.months)}.`} />
              </>
            ) : (
              <>
                <Step n={2} text={`Choose an extra amount above. It goes on ${label(first)} first.`} />
                <Step n={3} text="When one debt is cleared, its payment moves to the next one, so each one clears faster than the last." />
              </>
            )}
          </Card>
        </>
      ) : null}

      {focus ? (
        <View style={{ gap: 16 }} onLayout={(e) => (calcY.current = e.nativeEvent.layout.y)}>
          <SectionHead title="Part-payment calculator" />
          <Card style={{ gap: 14 }}>
            <ChipWrap>
              {rows.map((r) => (
                <Chip key={r.debt.id} label={label(r)} selected={r.debt.id === focusId} onPress={() => pick(r.debt.id)} />
              ))}
            </ChipWrap>
            <MoneyInput label={`Amount to pay on ${label(focus)}`} value={partText} onChangeText={setPartText} hint={`You owe ${money(Math.round(focus.debt.balance), { force: true })}.`} />
            <ChipWrap>
              {QUICK.filter((q) => q < focus.debt.balance).map((q) => (
                <Chip key={q} label={money(q, { force: true })} selected={part === q} onPress={() => setPartText(num(String(q)))} />
              ))}
              <Chip label={`All ${money(Math.round(focus.debt.balance), { force: true })}`} selected={Math.round(part) === Math.round(focus.debt.balance)} onPress={() => setPartText(num(String(Math.round(focus.debt.balance))))} />
            </ChipWrap>
            {effect ? <PartResult focus={focus} effect={effect} part={part} /> : <T v="small">Enter an amount to see what it saves.</T>}
            {effect ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {focus.debt.kind === 'loan' ? <Btn label="Record this part-payment" small icon="check" onPress={() => router.push(`/loan?id=${focus.debt.id}&pay=1&prepay=${Math.round(effect.used)}`)} /> : null}
                {focus.debt.kind === 'card' ? <Btn label="Pay this card" small icon="check" onPress={() => router.push(`/txn?type=transfer&to=${focus.debt.id}`)} /> : null}
                {focus.debt.kind === 'borrow' ? <Btn label="Record a repayment" small icon="check" onPress={() => router.push(`/borrow?id=${focus.debt.id}&pay=1`)} /> : null}
              </View>
            ) : null}
            {focus.debt.kind === 'loan' || focus.debt.kind === 'card' ? <T v="tiny">Some lenders charge a fee for part-payments on fixed-rate loans. Floating-rate loans usually do not. Check with your lender before you pay.</T> : null}
          </Card>
        </View>
      ) : null}

      {tips.length ? (
        <>
          <SectionHead title="How to reduce your debt" />
          {tips.map((t) => (
            <Card key={t.id} tint={tipTone[t.tone].bg} style={{ gap: 6 }}>
              <T v="h3" color={tipTone[t.tone].fg}>
                {t.title}
              </T>
              <T v="small" color={tipTone[t.tone].fg}>
                {t.body}
              </T>
              {t.focusId ? (
                <View style={{ flexDirection: 'row', marginTop: 4 }}>
                  <Btn label="Try it in the calculator" small kind="outline" onPress={() => pick(t.focusId!, t.amount)} />
                </View>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      <T v="tiny" style={{ textAlign: 'center' }}>
        Estimates from the balances, rates and EMIs you entered. Your lender’s statement is the final word.
      </T>
      <Btn label="Check a new loan instead" kind="outline" icon="calc" onPress={onNewLoan} />
    </>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.inkBg, alignItems: 'center', justifyContent: 'center' }}>
        <T v="small" color={C.ink} style={{ fontWeight: '700' }}>
          {n}
        </T>
      </View>
      <T v="body" style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

function PartResult({ focus, effect, part }: { focus: OrderRow; effect: ReturnType<typeof lumpEffect>; part: number }) {
  const { money } = useStore();
  const d = focus.debt;
  const m = (n: number) => money(Math.round(n), { force: true });
  const row = debtRow(d);
  const capped = part > d.balance + 0.5;
  return (
    <View style={{ gap: 10 }}>
      {capped ? <T v="small">You owe {m(d.balance)}, so {m(effect.used)} is the most that can go in.</T> : null}
      {effect.clears ? (
        <Card tint={C.greenBg} style={{ gap: 4 }}>
          <T v="h3" color={C.green}>
            This clears {d.kind === 'borrow' ? d.name.replace(/ \(borrowed\)$/, '') : d.name}
          </T>
          <T v="small" color={C.green}>
            {d.kind === 'borrow' ? 'You would owe them nothing, and no more interest builds up.' : `${d.apr > 0 ? `You save about ${m(effect.saved)} in interest` : 'No interest on it, so nothing is saved in interest'}, and ${m(row.monthly)} a month is free for your next debt.`}
          </T>
        </Card>
      ) : d.kind === 'borrow' ? (
        <Card tint={C.greenBg} style={{ gap: 4 }}>
          <T v="h3" color={C.green}>
            You would still owe {m(d.balance - effect.used)}
          </T>
          <T v="small" color={C.green}>
            {d.apr > 0 ? 'Less interest builds up on the smaller balance. Paying part early also shows good faith if you need more time for the rest.' : 'It costs no interest, but paying part early shows good faith if you need more time for the rest.'}
          </T>
        </Card>
      ) : d.kind === 'card' ? (
        <Card tint={C.greenBg} style={{ gap: 4 }}>
          <T v="h3" color={C.green}>
            Balance falls to {m(d.balance - effect.used)}
          </T>
          <T v="small" color={C.green}>
            On the minimum payments it clears in {durationLabel(effect.months)} instead of {durationLabel(row.months)}, saving about {m(effect.saved)} in interest. Paying more than the minimum each month clears it faster still.
          </T>
        </Card>
      ) : d.apr === 0 ? (
        <Card tint={C.goldBg} style={{ gap: 4 }}>
          <T v="h3" color={C.gold}>
            No interest to save
          </T>
          <T v="small" color={C.gold}>
            {d.name} costs no interest, so paying early does not save money. It would finish {durationLabel(effect.monthsSaved)} sooner. Use the money on a debt that charges interest.
          </T>
        </Card>
      ) : (
        <>
          <Card tint={C.greenBg} style={{ gap: 4 }}>
            <T v="h3" color={C.green}>
              Keep the EMI, finish sooner
            </T>
            <T v="small" color={C.green}>
              {durationLabel(row.months)} left becomes {durationLabel(effect.months)}, {durationLabel(effect.monthsSaved)} sooner. Saves about {m(effect.saved)} in interest.
            </T>
          </Card>
          {effect.lowerEmi ? (
            <Card tint={C.blueBg} style={{ gap: 4 }}>
              <T v="h3" color={C.blue}>
                Or lower the EMI, same end date
              </T>
              <T v="small" color={C.blue}>
                EMI falls from {m(row.monthly)} to {m(effect.lowerEmi.emi)}, {m(effect.lowerEmi.drop)} less each month. Saves about {m(effect.lowerEmi.saved)} in interest. Saves less than keeping the EMI, but eases your monthly budget.
              </T>
            </Card>
          ) : null}
          <T v="tiny">Most lenders shorten the tenure unless you ask for a lower EMI. Tell them which you want when you pay.</T>
        </>
      )}
    </View>
  );
}
