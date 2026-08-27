/**
 * Brokers Form lead classification tests.
 * Run: npx tsx scripts/test-broker-form-lead.ts
 */
import assert from "node:assert/strict";
import {
  BROKER_FORM_PROJECT_NAME,
  filterBillableLeads,
  isExcludedFromVaaniCounting,
  isVaaniActiveProject,
  isBrokerFormLead,
  META_BROKER_FORM_ID,
} from "../src/lib/leads/broker-form-lead";

assert.equal(isBrokerFormLead({ primary_project_name: BROKER_FORM_PROJECT_NAME }), true);
assert.equal(isBrokerFormLead({ property_interest: "Brokers Form" }), true);
assert.equal(isBrokerFormLead({ sources: `meta_form:${META_BROKER_FORM_ID}` }), true);
assert.equal(isBrokerFormLead({ form_kind: "brokers" }), true);
assert.equal(isBrokerFormLead({ primary_project_name: "Singapore Miracle" }), false);
assert.equal(isBrokerFormLead({ primary_project_name: null, property_interest: null }), false);

const mixed = [
  { lead_id: "a", primary_project_name: BROKER_FORM_PROJECT_NAME },
  { lead_id: "b", primary_project_name: "Singapore Miracle", created_at: "2026-08-07T00:00:00.000Z" },
  { lead_id: "c", primary_project_name: "Oracle City", created_at: "2026-08-07T00:00:00.000Z" },
];
assert.deepEqual(filterBillableLeads(mixed).map((r) => r.lead_id), ["b"]);

assert.equal(isVaaniActiveProject({ primary_project_name: "Singapore Miracle" }), true);
assert.equal(isVaaniActiveProject({ primary_project_name: "Singapore One Street" }), true);
assert.equal(isVaaniActiveProject({ primary_project_name: "The Grand Virasat" }), false);
assert.equal(
  isExcludedFromVaaniCounting({ primary_project_name: "The Grand Virasat", created_at: "2026-08-07T00:00:00.000Z" }),
  true,
);
assert.equal(
  isExcludedFromVaaniCounting({ primary_project_name: "The Grand Virasat", created_at: "2026-08-06T18:29:59.000Z" }),
  false,
);

console.log("OK broker-form-lead tests");
