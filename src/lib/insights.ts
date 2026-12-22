import { balances, budgetFor, cardInfo, debtList, effectiveGoals, goalProgress, isLiquid, totalEmi } from './derive';
import { monthKey } from './dates';
import type { AppState } from './types';

export type Insight = { id: string; icon: string; tone: number; title: string; body: string; href?: string; cta?: string };

/** Short, specific suggestions drawn from the person's own numbers. At most `max` are returned. */
export function insights(s: AppState, today: string, money: (n: number) => string, max = 3): Insight[] {
  const out: Insight[] = [];
  const bal = balances(s);
  const mk = monthKey(today);

  const debts = debtList(s, bal, today);
  const worst = debts.filter((d) => d.apr >= 18).sort((a, b) => b.apr - a.apr)[0];
  if (worst) {
    out.push({
      id: 'apr',
      icon: 'fire',
      tone: 1,
      title: `${worst.name} is your costliest debt`,
      body: `At ${worst.apr}% a year it adds about ${money((worst.balance * worst.apr) / 1200)} of interest every month. Any extra money does most good here.`,
      href: '/credit?tab=priority',
      cta: 'See payoff order',
    });
  }

  for (const a of s.accounts) {
    if (a.kind !== 'card') continue;
    const info = cardInfo(a, bal[a.id] ?? 0);
    if (info.limit > 0 && info.util > 30) {
      out.push({
        id: `util-${a.id}`,
        icon: 'card',
        tone: 3,
        title: `${a.name} is ${Math.round(info.util)}% used`,
        body: `Staying under 30% of the limit is easier on your credit score. Paying ${money(Math.max(0, info.owed - info.limit * 0.3))} would get you there.`,
        href: '/credit',
        cta: 'View cards',
      });
      break;
    }
  }

  const over = budgetFor(s, mk).rows.find((r) => r.status === 'over');
  if (over) {
    out.push({
      id: `over-${over.cat.id}`,
      icon: 'pie',
      tone: 1,
      title: `${over.cat.name} is over budget`,
      body: `You have spent ${money(over.spent)} of ${money(over.cap)} this month. You can move budget from a category with room to spare.`,
      href: '/plan?tab=budget',
      cta: 'Rebalance',
    });
  }

  if (s.salary.amount > 0 && s.settings.modules.emi) {
    const share = (totalEmi(s) / s.salary.amount) * 100;
    if (share > 40) {
      out.push({
        id: 'emi-share',
        icon: 'bank',
        tone: 3,
        title: `EMIs take ${Math.round(share)}% of your salary`,
        body: 'Lenders prefer this to stay under 40%. Think twice before adding another loan.',
        href: '/credit?tab=emi',
        cta: 'Plan an EMI',
      });
    }
  }

  const goals = effectiveGoals(s);
  const behind = goals.map((g) => ({ g, p: goalProgress(g, mk) })).filter((x) => !x.p.done && !x.p.onTrack && x.p.left > 0)[0];
  if (behind) {
    out.push({
      id: `goal-${behind.g.id}`,
      icon: 'target',
      tone: 4,
      title: `${behind.g.name} is behind plan`,
      body: `You need ${money(behind.p.need)} a month to reach it in time, but you plan ${money(behind.g.plan)}.`,
      href: '/wealth?tab=goals',
      cta: 'Open goals',
    });
  }

  const savings = s.accounts.filter((a) => a.kind === 'savings').reduce((a, x) => a + (bal[x.id] ?? 0), 0);
  const earmarked = goals.reduce((a, g) => a + g.saved, 0);
  const idle = savings - earmarked;
  if (idle >= 10000 && s.goals.length > 0) {
    out.push({
      id: 'idle',
      icon: 'coins',
      tone: 0,
      title: `${money(idle)} is not assigned to a goal`,
      body: 'Money sitting in savings with no job. Give it one, or use it to cut a high-interest debt.',
      href: '/wealth?tab=goals',
      cta: 'Assign it',
    });
  }

  const liquid = s.accounts.filter((a) => isLiquid(a.kind)).reduce((a, x) => a + (bal[x.id] ?? 0), 0);
  if (s.accounts.length > 0 && liquid < 0) {
    out.push({ id: 'neg', icon: 'alert', tone: 1, title: 'An account is below zero', body: 'Check the balances on your accounts, or move money across.', href: '/ledger', cta: 'Open ledger' });
  }
  return out.slice(0, max);
}
