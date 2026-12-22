import { addDays, parse } from './dates';
import { occurrences, type Occurrence } from './derive';
import type { AppState } from './types';

export type Planned = { id: string; at: Date; title: string; body: string };

function when(date: string, hour = 9): Date {
  const d = parse(date);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const fmtDue = (o: Occurrence, money: (n: number) => string) => `${money(o.amount)} ${o.income ? 'arrives' : 'is due'}`;

/**
 * Work out which reminders to schedule. Pure, so it can be tested without a phone.
 * Each unpaid, alert-enabled bill gets a reminder `leadDays` before and another on the day.
 */
export function planNotifications(s: AppState, today: string, now: Date, money: (n: number) => string, limit = 60): Planned[] {
  if (!s.settings.notifications) return [];
  const out: Planned[] = [];
  const lead = s.settings.leadDays;
  for (const o of occurrences(s, today, 45)) {
    if (o.paid || !o.alert || o.days < 0) continue;
    if (o.income && !s.settings.modules.salary) continue;
    if (o.source === 'loan' && !s.settings.modules.emi) continue;
    if (o.source === 'scheme' && !s.settings.modules.schemes) continue;
    const early = when(addDays(o.due, -lead));
    const same = when(o.due);
    const label = o.title;
    if (lead > 0 && early.getTime() > now.getTime()) {
      out.push({ id: `${o.key}:early`, at: early, title: o.income ? `${label} coming up` : `${label} due in ${lead} ${lead === 1 ? 'day' : 'days'}`, body: fmtDue(o, money) });
    }
    if (same.getTime() > now.getTime()) {
      out.push({ id: `${o.key}:day`, at: same, title: o.income ? `${label} today` : `${label} due today`, body: fmtDue(o, money) });
    }
  }
  out.sort((a, b) => a.at.getTime() - b.at.getTime());
  return out.slice(0, limit);
}
