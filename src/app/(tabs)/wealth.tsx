import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { monthKey, monthLabel, ordinal, relativeDays, shortDate } from '@/lib/dates';
import { balances, effectiveGoals, goalProgress, holdings, occurrences, schemeStatus, schemeTotals, type Holding } from '@/lib/derive';
import { SCHEME_KINDS } from '@/lib/defaults';
import { fmtQty } from '@/lib/money';
import { fetchCryptoPrices } from '@/lib/prices';
import type { AssetClass } from '@/lib/types';
import { useStore } from '@/store';
import { Btn, Card, Chip, ChipWrap, Donut, Empty, IconBadge, ListRow, Pill, ProgressBar, Screen, SectionHead, Segmented, T } from '@/ui/kit';
import { toast } from '@/ui/feedback';
import { useTabParam } from '@/ui/params';
import { C, CHART, tone, TONES } from '@/ui/theme';

type Tab = 'schemes' | 'goals' | 'stocks' | 'crypto';


export default function Wealth() {
  const { s } = useStore();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const m = s.settings.modules;
  const tabs = ([m.schemes && { key: 'schemes', label: 'Schemes' }, m.goals && { key: 'goals', label: 'Goals' }, m.stocks && { key: 'stocks', label: 'Stocks' }, m.crypto && { key: 'crypto', label: 'Crypto' }].filter(Boolean) as { key: Tab; label: string }[]);
  const [tab, setTab] = useTabParam<Tab>(tabParam, ['schemes', 'goals', 'stocks', 'crypto'], tabs[0]?.key ?? 'goals');
  const active = tabs.some((t) => t.key === tab) ? tab : (tabs[0]?.key ?? 'goals');
  const fab =
    active === 'schemes'
      ? { label: 'Add scheme', onPress: () => router.push('/scheme') }
      : active === 'goals'
        ? { label: 'Add goal', onPress: () => router.push('/goal') }
        : { label: 'Add trade', onPress: () => router.push(`/trade?asset=${active === 'stocks' ? 'stock' : 'crypto'}`) };
  return (
    <Screen title="Wealth" subtitle="Schemes, goals and investments" header={tabs.length > 1 ? <Segmented options={tabs} value={active} onChange={setTab} /> : undefined} fab={tabs.length ? fab : undefined}>
      {active === 'schemes' ? <Schemes /> : active === 'goals' ? <Goals /> : <Portfolio asset={active === 'stocks' ? 'stock' : 'crypto'} />}
    </Screen>
  );
}

// ---------------------------------------------------------------- schemes

function Schemes() {
  const { s, today, money } = useStore();
  const tot = useMemo(() => schemeTotals(s), [s]);
  const occ = useMemo(() => occurrences(s, today, 45).filter((o) => o.source === 'scheme'), [s, today]);

  if (!s.schemes.length) {
    return (
      <Empty
        icon="repeat"
        title="Add your monthly investments"
        body="Track SIPs, recurring deposits, PPF, NPS and other schemes. Each one reminds you on its day, and money you move into it stays part of your net worth."
        action="Add a scheme"
        onAction={() => router.push('/scheme')}
      />
    );
  }
  return (
    <>
      <Card tint={C.ink} style={{ gap: 6 }}>
        <T v="label" color="#B7C2BC">
          Value of all schemes
        </T>
        <T v="hero" color={C.white} num>
          {money(tot.value)}
        </T>
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 4 }}>
          <View>
            <T v="tiny" color="#B7C2BC">
              Put in
            </T>
            <T v="h3" color={C.white} num>
              {money(tot.invested)}
            </T>
          </View>
          <View>
            <T v="tiny" color="#B7C2BC">
              Gain
            </T>
            <T v="h3" num color={tot.gain >= 0 ? '#9ED8C0' : '#F2B49A'}>
              {money(tot.gain, { sign: true })}
              {tot.invested > 0 ? ` (${((tot.gain / tot.invested) * 100).toFixed(1)}%)` : ''}
            </T>
          </View>
          <View>
            <T v="tiny" color="#B7C2BC">
              Each month
            </T>
            <T v="h3" color={C.white} num>
              {money(tot.monthly)}
            </T>
          </View>
        </View>
      </Card>

      {s.schemes.map((sc) => {
        const st = schemeStatus(s, sc);
        const kind = SCHEME_KINDS.find((k) => k.key === sc.kind)?.short ?? 'Scheme';
        const next = occ.filter((o) => o.refId === sc.id).sort((a, b) => (a.due < b.due ? -1 : 1));
        const due = next.find((o) => !o.paid);
        const paidThisMonth = s.txns.some((t) => t.type === 'plan' && t.planId === sc.id && monthKey(t.date) === monthKey(today));
        // Already paid this month and the next one is a month away: nothing to do yet.
        const caughtUp = !!due && paidThisMonth && !due.overdue && monthKey(due.due) !== monthKey(today);
        return (
          <Card key={sc.id} style={{ gap: 10 }} onPress={() => router.push(`/scheme?id=${sc.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBadge name="chart" tone={TONES[2]} />
              <View style={{ flex: 1 }}>
                <T v="h3">{sc.name}</T>
                <T v="small">
                  {kind}
                  {sc.monthly > 0 ? ` · ${money(sc.monthly)} on the ${ordinal(sc.dueDay)}` : ''}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T v="h3" num>
                  {money(st.value)}
                </T>
                <T v="tiny" color={st.gain >= 0 ? C.green : C.danger} num>
                  {st.invested > 0 ? `${money(st.gain, { sign: true })} (${st.gainPct.toFixed(1)}%)` : 'Nothing put in yet'}
                </T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {sc.paused ? (
                <Pill label="Paused" tone={{ fg: C.muted, bg: C.inkBg }} />
              ) : caughtUp && due ? (
                <Pill label={`Paid this month · next ${shortDate(due.due)}`} tone={{ fg: C.green, bg: C.greenBg }} />
              ) : due ? (
                <>
                  <Pill label={due.overdue ? `Overdue · ${shortDate(due.due)}` : `Due ${shortDate(due.due)} · ${relativeDays(due.days)}`} tone={due.overdue ? { fg: C.danger, bg: C.dangerBg } : { fg: C.blue, bg: C.blueBg }} />
                  <Btn label="Record instalment" icon="check" small kind="soft" onPress={() => router.push(`/scheme?id=${sc.id}&pay=1`)} />
                </>
              ) : paidThisMonth ? (
                <Pill label="Paid this month" tone={{ fg: C.green, bg: C.greenBg }} />
              ) : (
                <T v="tiny">Put in {money(st.invested)} so far</T>
              )}
            </View>
          </Card>
        );
      })}
      <T v="tiny">Tap a scheme to update its value, record an instalment or see what it could grow to. {s.schemes.some((x) => schemeStatus(s, x).valued) ? '' : 'Until you type a value, a scheme is worth what you put in.'}</T>
    </>
  );
}

// ---------------------------------------------------------------- goals

function Goals() {
  const { s, today, money } = useStore();
  const mk = monthKey(today);
  const bal = useMemo(() => balances(s), [s]);
  const goals = useMemo(() => effectiveGoals(s), [s]);
  const saved = goals.reduce((x, g) => x + g.saved, 0);
  const target = goals.reduce((x, g) => x + g.target, 0);
  const savingsCash = s.accounts.filter((a) => a.kind === 'savings').reduce((x, a) => x + (bal[a.id] ?? 0), 0);
  const idle = savingsCash - saved;

  if (!s.goals.length) {
    return <Empty icon="target" title="What are you saving for?" body="Create goals such as an emergency fund, a trip or a gadget. We work out how much to set aside each month." action="Add a goal" onAction={() => router.push('/goal')} />;
  }
  return (
    <>
      <Card tint={C.ink} style={{ gap: 8 }}>
        <T v="label" color="#B7C2BC">
          Saved across {s.goals.length} {s.goals.length === 1 ? 'goal' : 'goals'}
        </T>
        <T v="hero" color={C.white} num>
          {money(saved)}
        </T>
        <ProgressBar pct={target > 0 ? (saved / target) * 100 : 0} color="#9ED8C0" track="rgba(255,255,255,0.2)" />
        <T v="small" color="#B7C2BC">
          of {money(target)} · {money(s.goals.reduce((x, g) => x + g.plan, 0))} planned each month
        </T>
      </Card>
      {idle >= 1000 ? (
        <Card tint={C.goldBg}>
          <T v="h3" color={C.gold}>
            {money(idle)} in savings has no goal
          </T>
          <T v="small" color={C.gold}>
            Your savings accounts hold {money(savingsCash)}, but only {money(saved)} is assigned. Add it to a goal below.
          </T>
        </Card>
      ) : null}
      {goals.map((g) => {
        const p = goalProgress(g, mk);
        return (
          <Card key={g.id} style={{ gap: 10 }} onPress={() => router.push(`/goal?id=${g.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBadge name={g.icon} tone={TONES[4]} />
              <View style={{ flex: 1 }}>
                <T v="h3">{g.name}</T>
                <T v="small">By {monthLabel(g.deadline)}</T>
              </View>
              {p.done ? <Pill label="Reached" tone={{ fg: C.green, bg: C.greenBg }} /> : <Pill label={p.onTrack ? 'On track' : 'Behind'} tone={p.onTrack ? { fg: C.green, bg: C.greenBg } : { fg: C.clay, bg: C.clayBg }} />}
            </View>
            <ProgressBar pct={p.pct} color={C.purple} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="small" num>
                {money(g.saved)} of {money(g.target)}
              </T>
              <T v="small">{Math.round(p.pct)}%</T>
            </View>
            {!p.done ? (
              <T v="small">
                Needs {money(p.need)} a month for {p.months} {p.months === 1 ? 'month' : 'months'}. You plan {money(g.plan)}.
              </T>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn label="Move from account" icon="swap" small kind="soft" onPress={() => router.push(`/txn?type=plan&plan=${g.id}`)} />
              <Btn label="Add money" icon="plus" small kind="outline" onPress={() => router.push(`/goal?id=${g.id}&add=1`)} />
            </View>
          </Card>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- stocks and crypto

type Sort = 'value' | 'pl' | 'name';

function Portfolio({ asset }: { asset: AssetClass }) {
  const { s, money, a } = useStore();
  const [sort, setSort] = useState<Sort>('value');
  const [busy, setBusy] = useState(false);
  const h = useMemo(() => holdings(s.trades, s.prices, asset), [s.trades, s.prices, asset]);
  const rows = useMemo(() => {
    const list = h.rows.slice();
    if (sort === 'pl') list.sort((x, y) => y.plPct - x.plPct);
    else if (sort === 'name') list.sort((x, y) => x.symbol.localeCompare(y.symbol));
    return list;
  }, [h.rows, sort]);
  const trades = s.trades.filter((t) => t.asset === asset).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
  const isCrypto = asset === 'crypto';

  const refresh = async () => {
    setBusy(true);
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 10000);
      const got = await fetchCryptoPrices(h.rows.map((r) => r.symbol), s.settings.currency, ctl.signal);
      clearTimeout(timer);
      const entries = Object.entries(got);
      if (entries.length) {
        a.setPrices(entries.map(([symbol, price]) => ({ asset: 'crypto' as const, symbol, price })));
        toast(`Updated ${entries.length} ${entries.length === 1 ? 'price' : 'prices'}`);
      } else toast('No prices found for these coins. Enter them by hand.');
    } catch {
      toast('Could not reach the price service. Enter prices by hand.');
    } finally {
      setBusy(false);
    }
  };

  if (!trades.length) {
    return (
      <Empty
        icon={isCrypto ? 'btc' : 'chart'}
        title={isCrypto ? 'Your crypto ledger is empty' : 'No stocks yet'}
        body={isCrypto ? 'Log buys, sells and rewards. We track average cost, profit and loss for you. Prices are typed in or refreshed on demand.' : 'Log the shares you buy and sell. We track average cost and profit. You type in the latest price whenever you like.'}
        action="Add first trade"
        onAction={() => router.push(`/trade?asset=${asset}`)}
      />
    );
  }

  const parts = rows.map((r, i) => ({ value: r.value, color: CHART[i % CHART.length] }));
  return (
    <>
      <Card tint={C.ink} style={{ gap: 6 }}>
        <T v="label" color="#B7C2BC">
          {isCrypto ? 'Crypto value' : 'Portfolio value'}
        </T>
        <T v="hero" color={C.white} num>
          {money(h.value)}
        </T>
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 4 }}>
          <View>
            <T v="tiny" color="#B7C2BC">
              Invested
            </T>
            <T v="h3" color={C.white} num>
              {money(h.cost)}
            </T>
          </View>
          <View>
            <T v="tiny" color="#B7C2BC">
              Unrealised
            </T>
            <T v="h3" num color={h.pl >= 0 ? '#9ED8C0' : '#F2B49A'}>
              {money(h.pl, { sign: true })}
              {h.cost > 0 ? ` (${((h.pl / h.cost) * 100).toFixed(1)}%)` : ''}
            </T>
          </View>
          <View>
            <T v="tiny" color="#B7C2BC">
              Realised
            </T>
            <T v="h3" num color={h.realised >= 0 ? '#9ED8C0' : '#F2B49A'}>
              {money(h.realised, { sign: true })}
            </T>
          </View>
        </View>
      </Card>

      {rows.length > 1 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Donut parts={parts} size={118} stroke={18}>
            <T v="tiny">{rows.length} holdings</T>
          </Donut>
          <View style={{ flex: 1, gap: 6 }}>
            {rows.slice(0, 6).map((r, i) => (
              <View key={r.symbol} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: CHART[i % CHART.length] }} />
                <T v="small" style={{ flex: 1 }} numberOfLines={1}>
                  {r.symbol}
                </T>
                <T v="small" num>
                  {h.value > 0 ? Math.round((r.value / h.value) * 100) : 0}%
                </T>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <ChipWrap>
        <Chip label="Largest" selected={sort === 'value'} onPress={() => setSort('value')} />
        <Chip label="Best return" selected={sort === 'pl'} onPress={() => setSort('pl')} />
        <Chip label="A to Z" selected={sort === 'name'} onPress={() => setSort('name')} />
      </ChipWrap>

      {rows.length ? (
        <Card pad={false} style={{ paddingHorizontal: 16 }}>
          {rows.map((r, i) => (
            <HoldingRow key={r.symbol} r={r} last={i === rows.length - 1} />
          ))}
        </Card>
      ) : (
        <Card>
          <T v="small">You have sold everything. Realised profit is shown above.</T>
        </Card>
      )}
      <T v="tiny">{isCrypto ? 'Tap a holding to set its price by hand.' : 'Prices are the ones you enter. Tap a holding to update its price.'}</T>
      {isCrypto && rows.length ? <Btn label={busy ? 'Fetching prices…' : 'Refresh prices online'} icon="refresh" kind="outline" disabled={busy} onPress={refresh} /> : null}

      <SectionHead title="Trades" />
      <Card pad={false} style={{ paddingHorizontal: 16 }}>
        {trades.slice(0, 8).map((t, i, arr) => {
          const gross = t.qty * t.price;
          return (
            <ListRow
              key={t.id}
              icon={t.side === 'buy' ? 'down' : t.side === 'sell' ? 'up' : 'gift'}
              tone={t.side === 'buy' ? tone(0) : t.side === 'sell' ? tone(1) : tone(4)}
              title={`${t.side === 'buy' ? 'Bought' : t.side === 'sell' ? 'Sold' : 'Reward'} ${t.symbol}`}
              sub={`${fmtQty(t.qty)}${t.side === 'reward' ? '' : ` @ ${money(t.price)}`} · ${shortDate(t.date)}`}
              right={t.side === 'reward' ? 'Free' : money(gross)}
              last={i === arr.length - 1}
              onPress={() => router.push(`/trade?id=${t.id}`)}
            />
          );
        })}
      </Card>
      {trades.length > 8 ? <T v="tiny">Showing the latest 8 of {trades.length} trades.</T> : null}
    </>
  );
}

function HoldingRow({ r, last }: { r: Holding; last: boolean }) {
  const { money } = useStore();
  return (
    <ListRow
      icon={r.asset === 'crypto' ? 'btc' : 'chart'}
      tone={tone(2)}
      title={r.symbol}
      sub={`${fmtQty(r.qty)} @ avg ${money(r.avg)}${r.hasPrice ? '' : ' · price not set'}`}
      right={money(r.value)}
      rightSub={`${money(r.pl, { sign: true })} (${r.plPct.toFixed(1)}%)`}
      rightColor={C.ink}
      last={last}
      onPress={() => router.push(`/price?asset=${r.asset}&symbol=${r.symbol}`)}
    />
  );
}
