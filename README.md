# Standing Approval

## Run it
Open https://standing-approval.vercel.app. No account is needed.

To run it on your machine you need Node 22 or later and an Anthropic API key:

1. Copy `.env.example` to `.env` and put your key in it.
2. `npm run dev`, then open http://localhost:3000. There is nothing to install.
3. `npm test` runs the rule and API tests. With the app running, `node tests/incidents.eval.js`
   sends unseen incidents to the live model.
