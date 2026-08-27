/**
 * Zepto CTWA acceptance audit: every campaign must progress
 * preference → budget → offer-led visit, while price remains protected.
 * Run: node scripts/test-zepto-vaani-funnel.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(root, "parse-enhanced-reply-minimal.js"), "utf8");
const part1 = src.split("let response = $input.first().json")[0];
const fnStart = src.indexOf("function formatSpPhone");
const fnEnd = src.indexOf("text = stripLeadingPlannerMonologue");
// eslint-disable-next-line no-new-func
const helpers = new Function(`${part1}${src.slice(fnStart, fnEnd)}; return {
  enforcePricingConversationFlow, buildBudgetFitReply, containsPriceDisclosure,
};`)();

const cases = [
  ["One Street", "Singapore One Street", "shop", "45 lakh"],
  ["Grand Virasat", "The Grand Virasat", "8000 sq ft", "80 lakh"],
  ["Marina", "Singapore Marina", "4 BHK", "1 crore"],
  ["Miracle", "Singapore Miracle", "3 BHK", "75 lakh"],
  ["Luxuria", "Luxuria", "800 sq ft", "35 lakh"],
  ["Riyasat Mahal", "Riyasat Mahal", "1800 sq ft", "60 lakh"],
  ["Maharaja", "Maharaja", "1000 sq ft", "40 lakh"],
];

for (const [label, project, preference, budget] of cases) {
  const prefill = `Interested in ${label}, Share the brochure and location #Zepto`;
  const preferenceLead = { name: "Audit", primary_project_name: project, message_body: preference };
  const budgetAsk = helpers.enforcePricingConversationFlow(
    "",
    preferenceLead,
    `Customer: ${prefill}\nVaani: Aap kaunsi configuration ya size dekh rahe hain?`,
  );
  assert.match(budgetAsk, /budget/i, `${label}: preference must ask budget`);
  assert.doesNotMatch(budgetAsk, /site visit|maps?\.app|specialist|\+91/i, `${label}: preference must not jump to visit`);

  const budgetLead = { ...preferenceLead, message_body: budget };
  const visitAsk = helpers.buildBudgetFitReply(
    budgetLead,
    `Customer: ${prefill}\nVaani: Aap kaunsi configuration ya size dekh rahe hain?\nCustomer: ${preference}\nVaani: ${budgetAsk}`,
  );
  assert.match(visitAsk, /offers?/i, `${label}: budget reply must mention current offers`);
  assert.match(visitAsk, /site visit|weekday|weekend/i, `${label}: budget reply must invite a visit`);
  assert.doesNotMatch(visitAsk, /maps?\.app|specialist|\+91/i, `${label}: visit should not be falsely booked yet`);

  const priceLead = { ...preferenceLead, message_body: `${preference} ka price kya hai?` };
  const priceReply = helpers.enforcePricingConversationFlow(
    "",
    priceLead,
    `Customer: ${prefill}\nVaani: Aap kaunsi configuration ya size dekh rahe hain?\nCustomer: ${preference}\nVaani: ${budgetAsk}`,
  );
  assert.equal(helpers.containsPriceDisclosure(priceReply), false, `${label}: price must not be disclosed`);
  assert.match(priceReply, /floor.*facing.*live availability|live availability.*floor.*facing/i, `${label}: price explanation must be contextual`);
  assert.match(priceReply, /visit/i, `${label}: price reply should propose the best next step`);
}

console.log(`OK Zepto Vaani funnel (${cases.length} CTWAs × preference/budget/price)`);
