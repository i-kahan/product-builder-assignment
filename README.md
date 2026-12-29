# Standing Approval

For landlords in Israel with 1-3 apartments. The landlord sets repair rules once. When something
breaks, the tenant gets an answer in the chat, and the landlord steps in only when the rules say so.

**Live demo:** https://standing-approval.vercel.app

![Workflow](docs/workflow.png)

## Run it
Open https://standing-approval.vercel.app. No account is needed.

To run it on your machine you need Node 22 or later and an Anthropic API key:

1. Copy `.env.example` to `.env` and put your key in it.
2. `npm run dev`, then open http://localhost:3000. There is nothing to install.
3. `npm test` runs the rule and API tests. With the app running, `node tests/incidents.eval.js`
   sends unseen incidents to the live model.

## What it does
- The tenant describes the problem in Hebrew or English, or the landlord pastes the tenant's message.
- The AI gives safety steps, asks up to 3 questions at once, and accepts "Not sure".
- Fixed rules choose: approved up to the cap, urgent cap at any hour, tenant pays, building
  committee, or landlord decides.
- A price over the cap waits for the landlord. The case ends with a receipt and a reimbursement mark.
- "All repairs" lists what needs the landlord, what to reimburse (with its own button) and what the rules handled: editable sample repairs, plus
  the ones reported on the phones.
- "My rules" shows the caps, contacts, hours and who pays, and marks the rules that decided. A change
  is saved at once and the decision follows. "Start over" keeps edited rules and repairs.

## Key decisions
- **Act on rules agreed in advance, not on a faster summary.** In the log, ₪6,950 of ₪11,030 (63%)
  went on incidents 1, 5, 7, 13 and 15, where a decision or an answer came too late.
- **The AI understands and writes; code decides.** The model cannot approve money or change a cap.
- **Price caps instead of price estimates.** We have no reliable Israeli price data. The cost: the
  app does not say whether a price is fair.
- **Two phones on one page.** Reviewers can play both sides without an account. The cost: it does
  not yet connect two real phones.

## How it was checked
- 26 automated tests cover the rules, the repairs list and the API.
- 16 incidents, 15 of them not in the log, run through the live model, with every question
  answered "Not sure": 16 of 16 gave the expected decision. An earlier run scored 13 of 14, and the
  instructions were then improved, so this is not an unbiased score.
- An independent AI review found 8 defects, such as a second incident being ignored. All were fixed,
  and the main scenarios were replayed in the browser.
- A second AI review covered the repairs list and the rule sheet. It found 13 more, such as an earlier
  repair losing its reimbursement when a new one was reported. These were
  fixed and the serious ones replayed. Still open: an urgent leak from a neighbour asks the landlord
  to call them, but is listed as "In progress".

## Limits
- Sample data: the people, contract, contacts and past repairs. Nothing is sent and no money moves.
- The contract is preloaded. The app does not read a new one.
- The conversation lives in the page, and refreshing clears it. One open repair at a time.
- The receipt is shown to the landlord but not read or compared with the amount.
- The AI can misjudge urgency or responsibility, especially from a short message.
- The public link has no rate limit. If the demo key runs out, visitors can add their own.

## Next steps
**With more time**
1. Read a real contract and propose the rules, with each clause quoted for the landlord to confirm.
2. A tenant link that works on another phone, with alerts to the landlord. Without it, the
   overnight case is only simulated.
3. Read the receipt and compare it with the approved amount.

**Towards a better product**
1. WhatsApp as the channel, so the tenant learns nothing new. Success: most reports start there.
2. Add finished repairs to the apartment's history automatically, so repeat faults lead to
   replacement instead of another patch. Today the history is the editable sample list. Success: fewer repeat repairs.
3. Fair price ranges learned from receipts. Success: landlords stop paying bills they doubt.

## How I used AI
Draft for Ilan to finish. Claude Code wrote the code, tests and documentation, and a second agent
reviewed them. I chose the direction: the contract decides who pays, a trusted person for each repair
type, price caps, separate urgent rules, and a receipt at the end. The agent instructions in this
repo were prepared before the assignment.
