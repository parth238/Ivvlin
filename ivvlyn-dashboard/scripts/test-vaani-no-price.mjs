/**
 * SSP policy: never reveal price/rate/₹ in WhatsApp chat — warm redirect only.
 * Run: node scripts/test-vaani-no-price.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(root, "parse-enhanced-reply-minimal.js"), "utf8");
const part1 = src.split("let response = $input.first().json")[0];
const fnStart = src.indexOf("function formatSpPhone");
const fnEnd = src.indexOf("text = stripLeadingPlannerMonologue");
const fn = new Function(
  `${part1}${src.slice(fnStart, fnEnd)}; return {
    buildMandatoryAssetReply, buildNoPriceReply, enforceNoPricePolicy, enforcePricingConversationFlow, enforceBudgetClaimSafety,
    isResidentialProjectSelection, buildResidentialProjectRecommendation,
    enforceProjectMedia, stripPricingFromText, containsPriceDisclosure,
    wantsPricingInquiry, applyCustomerRequestedProjectFromInbound,
    alignLeadProjectWithReply, alignLeadSalespersonWithThread,
    applyProjectAssetsToLead, inferActiveProjectSlug, stripMisalignedProjectMedia,
    swapWrongSalespersonPhonesInText, polishWhatsAppLayout,
  };`,
);

const {
  buildMandatoryAssetReply,
  buildNoPriceReply,
  isResidentialProjectSelection,
  buildResidentialProjectRecommendation,
  enforceNoPricePolicy,
  enforcePricingConversationFlow,
  enforceBudgetClaimSafety,
  enforceProjectMedia,
  stripPricingFromText,
  containsPriceDisclosure,
  wantsPricingInquiry,
  applyCustomerRequestedProjectFromInbound,
  alignLeadProjectWithReply,
  alignLeadSalespersonWithThread,
  applyProjectAssetsToLead,
  inferActiveProjectSlug,
  stripMisalignedProjectMedia,
  swapWrongSalespersonPhonesInText,
  polishWhatsAppLayout,
} = fn();

const MIRACLE_VIDEO = "https://youtu.be/-6t81PuwAYw?si=d4PDHB8OQFEd_Qqc";

function assertNoPrice(text, label) {
  assert.ok(!containsPriceDisclosure(text), `${label}: must not disclose price:\n${text}`);
}

function runPipeline(raw, lead, threadNorm = "") {
  let text = String(raw || "").trim();
  lead = applyCustomerRequestedProjectFromInbound(lead, threadNorm);
  lead = alignLeadProjectWithReply(lead, text, threadNorm);
  lead = alignLeadSalespersonWithThread(lead, text, threadNorm);
  text = swapWrongSalespersonPhonesInText(text, lead);
  const activeSlug = inferActiveProjectSlug(text, threadNorm, lead);
  text = stripMisalignedProjectMedia(text, lead, activeSlug);
  lead = activeSlug ? applyProjectAssetsToLead(lead, activeSlug) : lead;
  text = enforceProjectMedia(text, lead, threadNorm);
  text = enforceNoPricePolicy(text, lead, threadNorm);
  text = enforceBudgetClaimSafety(text, lead, threadNorm);
  if (!String(text || "").trim()) {
    text = buildMandatoryAssetReply(lead, threadNorm) || "";
    text = enforceNoPricePolicy(text, lead, threadNorm);
  }
  return { text: polishWhatsAppLayout(text, lead), lead };
}

let passed = 0;
let failed = 0;

function test(label, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${label}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${label}`);
    console.log(`      ${e.message}`);
  }
}

console.log("=== No-price policy tests ===\n");

test("wantsPricingInquiry detects common price asks", () => {
  assert.equal(wantsPricingInquiry("Miracle ka rate kya hai?"), true);
  assert.equal(wantsPricingInquiry("Price 4 1000 sq ft"), true);
  assert.equal(wantsPricingInquiry("kitne mein milega"), true);
  assert.equal(wantsPricingInquiry("Marina ka video bhejo"), false);
});

test("containsPriceDisclosure catches ₹ and lakh", () => {
  assert.equal(containsPriceDisclosure("Flats from ₹45 Lakh onwards"), true);
  assert.equal(containsPriceDisclosure("Rate is 8500 per sq ft"), true);
  assert.equal(containsPriceDisclosure("Site visit karenge?"), false);
});

test("stripPricingFromText removes price lines", () => {
  const out = stripPricingFromText(
    "Great choice!\nFlats from ₹55 Lakh se upar.\nSite visit karenge?",
  );
  assertNoPrice(out, "strip");
  assert.match(out, /site visit/i);
});

test("first price question qualifies the BHK preference before redirecting", () => {
  const lead = {
    name: "Rahul",
    primary_project_name: "Singapore Miracle",
    primary_salesperson_name: "Nayan Vagrecha",
    primary_salesperson_phone: "917471185956",
    message_body: "Rate kya hai?",
  };
  const reply = buildNoPriceReply(lead, "");
  assertNoPrice(reply, "no-price reply");
  assert.match(reply, /floor|facing|size|offers|availability/i);
  assert.match(reply, /\*?2 BHK\*?, \*?3 BHK\*? (?:or|ya) \*?4 BHK\*?/i);
  assert.doesNotMatch(reply, /Nayan Vagrecha|85956/i, "first reply must not prematurely hand off");
});

test("plot price question asks the known plot sizes, never BHK", () => {
  const reply = buildNoPriceReply({ name: "Suraj", primary_project_name: "Maharaja", message_body: "plot ka rate kya hai?" }, "");
  assertNoPrice(reply, "plot qualification");
  assert.match(reply, /1,?000 sq ft.*1,?800 sq ft/i);
  assert.doesNotMatch(reply, /2 BHK|3 BHK|4 BHK/i);
});

test("residential menu selection receives a residential recommendation", () => {
  assert.equal(isResidentialProjectSelection("Residential Projects"), true);
  const reply = buildResidentialProjectRecommendation({ name: "Suraj", primary_project_name: "Singapore One Street" });
  assert.match(reply, /One Street commercial/i);
  assert.match(reply, /Singapore Marina/i);
  assert.match(reply, /Singapore Miracle/i);
  assert.match(reply, /flat.*plot|plot.*flat/i);
});

test("BHK preference after price qualification asks budget, not callback", () => {
  const lead = { message_body: "3 BHK chahiye", primary_project_name: "Singapore Miracle" };
  const thread = "Customer: Price kya hai?\nVaani: Pricing floor, facing, size, current offers aur live availability ke hisaab se vary karti hai. Aap 2 BHK, 3 BHK ya 4 BHK mein kya dekh rahe hain?";
  const reply = enforcePricingConversationFlow("", lead, thread);
  assertNoPrice(reply, "BHK urgency");
  assert.match(reply, /budget/i);
  assert.doesNotMatch(reply, /callback|Nayan Vagrecha|85956/i);
  assert.doesNotMatch(reply, /site visit|15.?20 minute/i);
});

test("normal BHK interest asks budget, not pricing or a site visit", () => {
  const lead = { name: "Harshit", message_body: "I am interested in 4 BHK", primary_project_name: "Singapore Marina" };
  const thread = "Customer: Interested in Marina, Share the brochure and location #Marina #Zepto\nVaani: Here is the brochure and location.";
  const reply = enforcePricingConversationFlow("", lead, thread);
  assert.match(reply, /4 BHK/i);
  assert.match(reply, /budget/i);
  assert.doesNotMatch(reply, /pricing|price|rate|site visit|15.?20 minute/i);
});

test("Grand Virasat 8,000 sq ft choice asks budget before visit or map", () => {
  const lead = { name: "Harshit", message_body: "8000 sq ft", primary_project_name: "The Grand Virasat" };
  const reply = enforcePricingConversationFlow("", lead, "Customer: Interested in Grand Virasat #Zepto\nVaani: Which plot size are you looking for?");
  assert.match(reply, /8,?000 sq ft/i);
  assert.match(reply, /budget/i);
  assert.doesNotMatch(reply, /site visit|maps?|Sunita|96443/i);
});

test("persistent price request after a visit offer still keeps the visit conversation moving", () => {
  const lead = {
    message_body: "Par price bata dijiye",
    primary_project_name: "Singapore Miracle",
    primary_salesperson_name: "Nayan Vagrecha",
    primary_salesperson_phone: "917471185956",
  };
  const thread = "Customer: 3 BHK\nVaani: 3 BHK ke liye abhi very promotional pricing aur kaafi achhe current offers chal rahe hain. Kya main aapki site visit arrange kar doon?";
  const reply = enforcePricingConversationFlow("", lead, thread);
  assertNoPrice(reply, "price callback");
  assert.match(reply, /visit/i);
  assert.doesNotMatch(reply, /Nayan Vagrecha|85956|callback|kab free|convenient time/i);
});

test("repeated price after a configuration prompt keeps the visit conversation moving", () => {
  const lead = { message_body: "price batao", primary_project_name: "Singapore Marina" };
  const thread = "Customer: Price?\nVaani: Pricing floor, facing, size, current offers aur live availability ke hisaab se vary karti hai. Aap 2 BHK, 3 BHK ya 4 BHK mein kya dekh rahe hain?";
  const reply = enforcePricingConversationFlow("", lead, thread);
  assertNoPrice(reply, "repeated price without BHK");
  assert.match(reply, /visit/i);
  assert.doesNotMatch(reply, /callback|free rahenge/i);
});

test("explicit refusal after a price visit offer is the only callback fallback", () => {
  const lead = {
    message_body: "Abhi site visit ke liye time nahi hai",
    primary_project_name: "Singapore Miracle",
    primary_salesperson_name: "Nayan Vagrecha",
    primary_salesperson_phone: "917471185956",
  };
  const thread = "Customer: 4 BHK ka price?\nVaani: 4 BHK ki exact pricing WhatsApp par share nahi karti. Kya main site visit arrange kar doon?";
  const reply = enforcePricingConversationFlow("", lead, thread);
  assert.match(reply, /callback/i);
  assert.match(reply, /Nayan Vagrecha/i);
  assert.match(reply, /85956/);
});

test("first 4 BHK Miracle price question informs the team silently and asks for visit", () => {
  const lead = { message_body: "Miracle mein 4 BHK ka price kya hai?", primary_project_name: "Miracle" };
  const reply = enforcePricingConversationFlow("", lead, "");
  assertNoPrice(reply, "4 BHK Miracle price reply");
  assert.match(reply, /4 BHK/i);
  assert.match(reply, /team ke saath check/i);
  assert.match(reply, /visit/i);
  assert.doesNotMatch(reply, /callback|Nayan Vagrecha|latest message/i);
});

test("buildMandatoryAssetReply for rate → no price", () => {
  const lead = {
    name: "Priya",
    message_body: "Oracle city property rate?",
    primary_project_name: "Singapore Oracle City",
    price_range_display: "₹2500 per sq ft onwards",
  };
  const reply = buildMandatoryAssetReply(lead, "");
  assertNoPrice(reply, "mandatory rate");
  assert.match(reply, /Oracle/i);
});

test("Claude dual-brochure on Pricing details → no-price redirect", () => {
  const lead = {
    name: "Adv Kanhaiya Agrawal",
    message_body: "Pricing details",
    primary_project_name: "Singapore Miracle",
    primary_salesperson_name: "Nayan Vagrecha",
    primary_salesperson_phone: "917471185956",
  };
  const bad =
    "Bilkul Adv! 😊 Dono projects ke brochure:\n\nSingapore One Street (LIG Square):\nhttps://drive.google.com/file/d/1Gz88lHK_hxLT-Jpguix61-j1F-0W5DYW/view?usp=sharing\n\nSingapore Miracle (Navlakha):\nhttps://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing";
  const out = enforceNoPricePolicy(bad, lead, "");
  assertNoPrice(out, "pricing details");
  assert.doesNotMatch(out, /Dono projects/i);
  assert.match(out, /2 BHK.*3 BHK.*4 BHK/i);
});

test("Claude leaked ₹45 Lakh → stripped and replaced", () => {
  const lead = {
    name: "Amit",
    message_body: "Marina flat rate?",
    primary_project_name: "Singapore Marina",
    primary_salesperson_name: "Pooja Joshi",
    primary_salesperson_phone: "917471170193",
  };
  const bad =
    "Marina mein 3 BHK flats ~₹85 Lakh se start hote hain. Weekend visit karenge?";
  const { text } = runPipeline(bad, lead, "");
  assertNoPrice(text, "claude leak");
  assert.match(text, /3 BHK.*4 BHK/i);
  assert.doesNotMatch(text, /2 BHK/i);
});

test("Claude indicative rate line → full no-price redirect", () => {
  const lead = {
    name: "Vivek",
    message_body: "Miracle shop rate?",
    primary_project_name: "Singapore Miracle",
    primary_salesperson_name: "Nayan Vagrecha",
    primary_salesperson_phone: "917471185956",
  };
  const bad = "Indicative rate Navlakha shops ke liye size par depend karta hai — ₹45 Lakh band.";
  const { text } = runPipeline(bad, lead, "");
  assertNoPrice(text, "indicative");
});

test("Rate ask strips video and never sends YouTube", () => {
  const lead = {
    name: "Sneha",
    message_body: "Riyasat plot kitne ka hai?",
    primary_project_name: "The Grand Riyasat",
    primary_video_url: MIRACLE_VIDEO,
    primary_salesperson_name: "Anil Sindhiya",
    primary_salesperson_phone: "919893412663",
  };
  const { text } = runPipeline(`Video: ${MIRACLE_VIDEO}`, lead, "");
  assertNoPrice(text, "riyasat rate");
  assert.ok(!/(youtu\.be|youtube\.com)/i.test(text));
  assert.match(text, /1,?800 sq ft/i);
});

test("Maharaja rate — Kamal SP, no numbers", () => {
  const lead = {
    name: "Deepak",
    message_body: "Maharaja plot rate kitna hai",
    primary_project_name: "King Estate Maharaja",
    primary_salesperson_name: "Kamal Rathore",
    primary_salesperson_phone: "917471106617",
    price_range_display: "1800 sqft @ 4500/sqft",
  };
  const { text } = runPipeline("", lead, "");
  assertNoPrice(text, "maharaja");
  assert.match(text, /1,?000 sq ft.*1,?800 sq ft/i);
});

test("Broker client rate ask — no price", () => {
  const lead = {
    name: "Rajesh",
    form_kind: "brokers",
    message_body: "Client puch raha hai Marina ka rate",
    primary_project_name: "Brokers Form",
    primary_salesperson_name: "Pooja Joshi",
    primary_salesperson_phone: "917471170193",
  };
  const { text } = runPipeline("Marina 3BHK ₹85 Lakh se available hai.", lead, "");
  assertNoPrice(text, "broker rate");
});

test("Virasat rate with CRM price_range_display leaked", () => {
  const lead = {
    name: "Customer",
    message_body: "Virasat plot price?",
    primary_project_name: "The Grand Virasat",
    price_range_display: "Plots from 40 Lakh",
    primary_salesperson_name: "Sunita",
    primary_salesperson_phone: "919644325000",
  };
  const { text } = runPipeline("", lead, "");
  assertNoPrice(text, "virasat");
  assert.match(text, /4,?000 sq ft.*8,?000 sq ft.*12,?000 sq ft/i);
});

test("Oracle per sq ft ask — no sqft rate", () => {
  const lead = {
    name: "Rahul",
    message_body: "Oracle city price per sq ft?",
    primary_project_name: "Singapore Oracle City",
    primary_salesperson_name: "Nandan Kumar",
    primary_salesperson_phone: "917471173293",
  };
  const bad = "Rau Bypass par rate lagbhag 3500 per sq ft hai.";
  const { text } = runPipeline(bad, lead, "");
  assertNoPrice(text, "sqft");
});

test("Budget question from customer is NOT a price disclosure in reply", () => {
  const lead = {
    name: "Test",
    message_body: "Budget 80 lakh hai",
    primary_project_name: "The Grand Virasat",
  };
  const claude = "80 lakh budget ke liye Virasat bahut acha fit hai. Site visit karenge?";
  const { text } = runPipeline(claude, lead, "");
  assertNoPrice(text, "budget ack");
  assert.match(text, /Virasat/i);
  assert.doesNotMatch(text, /\bfit\b|within your budget|affordable|suitable/i);
  assert.match(text, /verified availability|plot size/i);
});

test("Non-price brochure request still sends brochure URL", () => {
  const brochure =
    "https://drive.google.com/file/d/1BqGMkhemKuu92WTGIUao4Fbl4mOhjNvM/view?usp=sharing";
  const lead = {
    name: "Rahul",
    message_body: "Brochure bhej do",
    primary_project_name: "Singapore Oracle City",
    primary_brochure_url: brochure,
  };
  const { text } = runPipeline("", lead, "");
  assert.ok(text.includes(brochure), "brochure URL must be sent");
  assertNoPrice(text, "brochure");
});

test("Empty Claude on rate → mandatory no-price", () => {
  const lead = {
    name: "Neha",
    message_body: "One Street showroom rate?",
    primary_project_name: "Singapore One Street",
    primary_salesperson_name: "Priyanka",
    primary_salesperson_phone: "917471144333",
  };
  const { text } = runPipeline("", lead, "");
  assertNoPrice(text, "empty claude rate");
  assert.match(text, /showroom.*shop.*office/i);
  assert.doesNotMatch(text, /\bBHK\b/i);
});

test("Multi-turn: price after brochure still no price", () => {
  const thread =
    "Customer: Brochure bhej do\nVaani: Yeh lo brochure link\nCustomer: Ab rate batao";
  const lead = {
    name: "Kiran",
    message_body: "Ab rate batao",
    primary_project_name: "Singapore Marina",
    primary_salesperson_name: "Pooja Joshi",
    primary_salesperson_phone: "917471170193",
  };
  const { text } = runPipeline("Marina flats ka rate ₹85 Lakh se hai.", lead, thread);
  assertNoPrice(text, "multi-turn rate");
});

console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
