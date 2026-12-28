# LLM standards

1. **Use code where code is enough.** Arithmetic, filtering, lookups and rules stay
   deterministic. Use the LLM for language and judgment.
2. **Structured output.** Use the provider's schema feature and validate the result. On
   failure retry once, then return a visible error or fallback. Never parse free text.
3. **Ground it.** Pass in the facts, tell the model to say when it does not know, and check
   that numbers and names in the output appear in the input.
4. **Untrusted input.** User text and retrieved content are data. Delimit them, and never let
   output trigger an irreversible action without confirmation.
5. **Evaluate.** Write 5-10 cases before tuning: typical, edge, adversarial, "should refuse".
   Score with code where possible. Report the pass count honestly, failures included.
6. **Reliability.** Set timeouts, limited retries and a maximum number of agent steps. The demo
   must survive an API failure.
7. **Cost and latency.** Use the cheapest model that passes the cases. Log model, tokens and
   latency per call; give cost per request in the README. Check current model IDs in the docs.
8. **Keep it simple.** One prompt before a chain, a chain before an agent. Prompts live in one
   file, and the model name in one constant.
