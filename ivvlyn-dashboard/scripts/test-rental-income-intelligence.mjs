import assert from "node:assert/strict";
import { detectSignalsFromText, extractBudget, scoreLeadFromMessages } from "../src/lib/leads/score-from-messages.ts";

const message = "Ap btaye 1 lakh rental income k lie kis budget me apke yha commercial property h";
const signals = detectSignalsFromText(message);
assert.equal(signals.rental_income_target, true);
assert.equal(signals.investment_intent, true);
assert.equal(signals.budget_shared, undefined);
assert.equal(extractBudget([message]), null);

const scored = scoreLeadFromMessages(
  [{ direction: "inbound", message_body: message, created_at: "2026-07-24T19:41:51.965Z" }],
  [],
  { score: 60, stage: "contacted" },
);
assert.ok(scored.score >= 85, `expected hot score, got ${scored.score}`);
assert.equal(scored.status, "hot");
assert.equal(scored.stage, "qualified");
console.log("rental-income intelligence tests passed");
