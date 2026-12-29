// The landlord's list of repairs. Pure functions, so they can be tested without a page.

export const STATUS_LABELS = { ask: 'Needs you', pay: 'To reimburse', open: 'In progress', done: 'Closed' };

/** What the landlord can answer to each kind of open question. */
export const ANSWERS = {
  quote: [
    { label: 'Approve this price', status: 'open', outcome: 'You approved the quote' },
    { label: 'Get another quote', status: 'open', outcome: 'You asked for another quote' },
  ],
};

export const REIMBURSED = { status: 'done', outcome: 'Fixed and reimbursed' };

/** Returns the repair after the landlord's answer. The question is gone, so it cannot be answered twice. */
export function answerCase(item, { status, outcome }) {
  return { ...item, status, outcome, question: null };
}

/** Closed repairs in one apartment, as text the assistant can compare a new fault with. */
export function historyLines(cases, apartment) {
  return cases
    .filter((item) => item.status === 'done' && item.apartment === apartment)
    .map((item) => `${item.when}: ${item.title}, ${item.outcome}, ₪${item.cost}`);
}
