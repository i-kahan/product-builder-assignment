# Plan: Standing Approval

## Brief
**One line:** the landlord sets the rules once; when something breaks, the tenant gets an answer
in a minute, and the landlord is only interrupted when the rules say so.

- **User and problem:** a landlord with 1-3 apartments. In the log, ₪6,950 of ₪11,030 (63%) went
  on incidents where nobody decided in time (1, 5, 7, 13, 15).
- **Core flow that proves it:** rules set -> tenant reports -> bot understands and asks what is
  missing -> rules decide -> tenant gets an approval with a price limit -> receipt -> reimbursed.
- **Why this direction:** a summary of the tenant's message still waits for the landlord. A rule
  agreed in advance does not. The price limit also removes the need for price data.
- **Ilan's ideas:** contract decides who pays; a trusted person per repair type (can be the
  landlord); price caps; separate urgent and after-hours rule; approval above the cap; receipt and
  reimbursement; one contract shared by all apartments, so setup happens once.
- **Deliverable:** public Vercel link, three lines, full AI chat history, in one email reply.

## How it works
**1. Setup (preloaded in the demo).** The contract is assumed to be already submitted. The landlord
can open "My rules" to see each clause and change who pays, who to call, caps and working hours.

**2. Report (tenant, or landlord pasting the tenant's message).** AI identifies the repair type,
urgency and what is missing, and asks at most 3 questions, all at once. Dangerous cases show
safety steps first, before any question.

**3. Decision (fixed rules in code, never the AI). First match wins:**
| Case | Result |
|---|---|
| Shared building system | Contact the building committee. If urgent, alert the landlord, who can approve protection inside the apartment |
| Tenant's job by contract | Tenant arranges and pays; the clause is shown. If urgent, the landlord is alerted |
| Urgent (danger, spreading water, no power, cannot lock the door) | Approved now, at any hour, up to the urgent cap. Trusted person first; if no answer, any licensed technician |
| Contract silent, cause in another apartment, or a repeat of the same fault | Landlord decides |
| Landlord's responsibility | Approved: call the trusted person, or find a technician, up to the cap. After hours: book for working hours, to avoid weekend prices |

**4. Over the cap.** Tenant enters the quote; the landlord approves or declines. Silence never
approves money above a cap.

**5. Close.** Tenant enters the final price and attaches the receipt; the landlord marks it
reimbursed. The app does not move money.

## Requirements
| # | Requirement | Priority | Done when | Status |
|---|---|---|---|---|
| 1 | "A link we can open without creating an account" | P0 | Opens in a logged-out browser | done |
| 2 | "useful to the landlord in each of these 3 incidents" | P0 | 8 unseen incidents give a sensible decision | done |
| 3 | "clear and simple to use" | P0 | First decision without any setup, using the sample rules | done |
| 4 | Preloaded contract clauses; editable rules | P0 | Changing who pays or a cap changes the next decision | done |
| 5 | Rules: contact, cap, urgent cap, hours | P0 | Unit tests on every row of the table | done |
| 6 | Report, questions, decision | P0 | Runs end to end on the live link | done |
| 7 | Quote over cap -> landlord approval | P0 | Over-cap quote is blocked until approved | done |
| 8 | Receipt and mark reimbursed | P0 | Case closes with the total | done |
| 9 | Two phones side by side, with a time switch and Start over | P0 | Core flow can be run from one page | done |
| 10 | "Not sure" is a valid answer to every question | P0 | A one-line incident still reaches a decision | done |
| 11 | All repairs: list of sample repairs plus the one on the phones (touches core) | P1 | Answering or editing a repair changes the list; Start over restores the samples | done |
| 12 | Rule sheet: always visible, saves on edit, marks the rules that decided (touches core) | P1 | Changing a rule changes the shown decision; Start over restores the samples | done |

**Not building:** contract reading (next step), tenant link on another phone (next step), real WhatsApp bot, technician search or booking, payments, accounts, price
benchmarks, reminders.

## Approach
Static page plus one Vercel function that calls Claude. The model understands the message and
writes the chat; `rules.js` decides approvals and amounts, and has tests. Data stays in the browser.

## Steps
| Step | Finish by minute | Status |
|---|---|---|
| 1. Slice, deployed: report -> questions -> decision, sample rules | 27 | done |
| 2. Rule editing, quote approval, receipt | 36 | done |
| 4. Review, fixes, README, three lines | 56 | in progress |

First cut if late: the receipt image (keep the amount).

## Assumptions
- The landlord has at least one person they trust; if not, the tenant finds one within the cap.
- Sample caps, editable: ₪500 per repair, ₪1,500 urgent. Working hours 08:00-20:00, Sun-Thu.
- English interface; the tenant may write in Hebrew or English and is answered in that language.

## Decisions
- Ilan chose the two phones plus the repairs list and the rule sheet, as three views of one page. The
  rule sheet replaces the rules dialog, so rules are edited in one place. Cost: more to look at, so the
  phones stay the first view.
- Start over resets the whole demo, edited rules and repairs included (Ilan, after first keeping them), so
  every test starts from the same point. Edits still survive a page refresh. Cost: they are lost on Start over.
- Closed repairs of the tenant's apartment are the history the assistant uses to spot a repeat fault, so
  editing them can change a decision.
