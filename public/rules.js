// Decides what happens with a repair. The model never decides approvals or amounts; this file does.

const ISRAEL_TZ = 'Asia/Jerusalem';

/** True outside the landlord's working hours. Friday and Saturday are not working days. */
export function isAfterHours(day, hour, hours) {
  return day > 4 || hour < hours.start || hour >= hours.end;
}

/** Weekday (0 = Sunday) and hour in Israel, wherever the browser is. */
export function israelTime(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ISRAEL_TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
    hour: Number(parts.hour),
  };
}

/**
 * @param {object} report What the model understood: category, urgent, source, clauseId, repeat.
 * @param {object} rules The landlord's rules: clauses, contacts, cap, urgentCap, hours.
 * @param {{day: number, hour: number}} now Time in Israel.
 * @returns {object} type, cap, contact, clause, afterHours and a one-line reason.
 */
export function decide(report, rules, now) {
  const clause = rules.clauses.find((c) => c.id === report.clauseId) ?? null;
  const contact = rules.contacts[report.category] ?? rules.contacts.general;
  const afterHours = isAfterHours(now.day, now.hour, rules.hours);
  const base = { clause, contact, afterHours, urgent: Boolean(report.urgent), cap: 0 };
  const tenantPays = clause?.payer === 'tenant';

  if (report.source === 'building' || clause?.payer === 'building') {
    return {
      ...base, type: 'committee', reason: 'This belongs to the building, so the building committee handles it.',
    };
  }
  // Safety comes before the contract. The landlord sorts out who pays afterwards.
  if (report.urgent && !tenantPays) {
    return {
      ...base,
      type: 'urgent',
      cap: rules.urgentCap,
      reason: 'Urgent: waiting could cause harm or more damage, so your urgent rule applies at any hour.',
    };
  }
  if (tenantPays) {
    return { ...base, type: 'tenant', reason: 'The contract makes this the tenant\'s job.' };
  }
  if (report.source === 'neighbour') {
    return {
      ...base, type: 'landlord', reason: 'The cause is in another apartment, so you may not have to pay for it.',
    };
  }
  if (report.repeat) {
    return {
      ...base,
      type: 'landlord',
      reason: 'This fault was already repaired here. Find the cause before paying for another patch.',
    };
  }
  if (!clause) {
    return { ...base, type: 'landlord', reason: 'The contract does not say who pays for this.' };
  }
  return {
    ...base,
    type: 'approved',
    cap: rules.cap,
    reason: afterHours
      ? 'You pay for this by your rules. It can wait, so the tenant was asked to call in working hours to avoid a higher price.'
      : 'You pay for this by your rules, and it does not need you up to your limit.',
  };
}

/** Whether a price can go ahead without asking the landlord. */
export function checkPrice(price, cap) {
  if (!Number.isFinite(price) || price <= 0) return 'invalid';
  return price <= cap ? 'ok' : 'over';
}

/**
 * Whether new facts should replace a decision that was already made. What the landlord decided
 * by hand stands, and an urgent approval is not taken back because the danger has passed.
 */
export function shouldReplace(current, next, landlordAnswered) {
  if (current.type === next.type) return false;
  if (next.type === 'urgent') return true;
  if (landlordAnswered) return false;
  return !(current.type === 'urgent' && ['approved', 'landlord'].includes(next.type));
}
