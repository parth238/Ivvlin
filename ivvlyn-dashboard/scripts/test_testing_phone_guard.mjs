#!/usr/bin/env node
/**
 * Rigorous test suite for testing phone guard (6265447844 allowlist).
 * Verifies that:
 * 1. 6265447844 / 916265447844 / +916265447844 passes all gates into AI reply & lead capture.
 * 2. ANY other real phone number is blocked at EVERY gate with 0 AI reply and 0 outbound.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_PHONE = "6265447844";
const BLOCKED_PHONE_1 = "9822048002";
const BLOCKED_PHONE_2 = "9876543210";

function runNodeCode(jsCode, inputJson, contextExtra = {}) {
  const context = {
    $input: {
      first: () => ({ json: inputJson }),
      all: () => [{ json: inputJson }],
    },
    $json: inputJson,
    $: (nodeName) => ({
      first: () => ({ json: contextExtra[nodeName] || {} }),
      item: { json: contextExtra[nodeName] || {} },
    }),
    $getWorkflowStaticData: () => ({}),
    $env: {
      AIREN_VAANI_MANAGE_ALL_INBOUND: "true",
      SSP_VAANI_MANAGE_ALL_INBOUND: "true",
      MESSAGING_PROVIDER: "interakt",
    },
    console,
    ...contextExtra,
  };
  return new vm.Script(`(function(){\n${jsCode}\n})()`).runInNewContext(context);
}

function testWorkflowFile(filePath) {
  console.log(`\nTesting workflow file: ${filePath}`);
  const wf = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const nodes = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));
  const isAiren = filePath.includes("xe7QYDX1kCo32pxg") || String(wf.name || "").includes("Airen");
  const testProjectPrefill = isAiren
    ? "Interested in Safal Repose, send me details #safalrepose"
    : "Interested in Miracle, Share the brochure and location #Miracle #Zepto";

  // 1. Test Parse Interakt Inbound
  console.log("  [1/6] Testing Parse Interakt Inbound...");
  const parseNode = nodes["Parse Interakt Inbound"];
  assert.ok(parseNode, "Parse Interakt Inbound node missing");
  const parseCode = parseNode.parameters.jsCode;

  // 1a: Allowed phone
  for (const phone of ["6265447844", "916265447844", "+916265447844"]) {
    const resAllowed = runNodeCode(
      parseCode,
      {
        body: {
          type: "message_received",
          data: {
            customer: { channel_phone_number: phone, traits: { name: "Harshit", phone } },
            message: { id: "msg-123", message: testProjectPrefill },
          },
        },
      },
      {
        "Webhook - Interakt Inbound": {
          type: "message_received",
          data: {
            customer: { channel_phone_number: phone, traits: { name: "Harshit", phone } },
            message: { id: "msg-123", message: testProjectPrefill },
          },
        },
      },
    );
    assert.equal(resAllowed[0].json.skip, false, `Allowed phone ${phone} should not be skipped`);
    assert.equal(resAllowed[0].json.sid.slice(-10), ALLOWED_PHONE);
    assert.equal(resAllowed[0].json.text, testProjectPrefill);
  }

  // 1b: Blocked phones
  for (const phone of [BLOCKED_PHONE_1, BLOCKED_PHONE_2, "919999999999"]) {
    const resBlocked = runNodeCode(
      parseCode,
      {
        body: {
          type: "message_received",
          data: {
            customer: { channel_phone_number: phone, traits: { name: "Real Customer", phone } },
            message: { id: "msg-real", message: "Price kya hai?" },
          },
        },
      },
      {
        "Webhook - Interakt Inbound": {
          type: "message_received",
          data: {
            customer: { channel_phone_number: phone, traits: { name: "Real Customer", phone } },
            message: { id: "msg-real", message: "Price kya hai?" },
          },
        },
      },
    );
    assert.equal(resBlocked[0].json.skip, true, `Real customer phone ${phone} MUST be skipped`);
    assert.equal(resBlocked[0].json.reason, "testing_mode_blocked_non_test_phone");
  }
  console.log("    ✓ Parse Interakt Inbound passed!");

  // 2. Test Extract Phone Number
  console.log("  [2/6] Testing Extract Phone Number...");
  const extractNode = nodes["Extract Phone Number"];
  assert.ok(extractNode, "Extract Phone Number node missing");
  const extractCode = extractNode.parameters.jsCode;

  // 2a: Allowed phone
  const extAllowed = runNodeCode(extractCode, {
    phone: "916265447844",
    text: "Interested in Safal Repose",
  });
  assert.equal(extAllowed[0].json.skip_ai_reply, false, "Allowed phone should not have skip_ai_reply=true");
  assert.equal(extAllowed[0].json.phone.slice(-10), ALLOWED_PHONE);

  // 2b: Blocked phone
  const extBlocked = runNodeCode(extractCode, {
    phone: `91${BLOCKED_PHONE_1}`,
    text: "Real customer message",
  });
  assert.equal(extBlocked[0].json.skip_ai_reply, true, "Blocked phone must have skip_ai_reply=true");
  assert.equal(extBlocked[0].json.mode, "human", "Blocked phone must set mode=human");
  assert.equal(extBlocked[0].json.skip_reason, "testing_mode_blocked_non_test_phone");
  console.log("    ✓ Extract Phone Number passed!");

  // 3. Test Vaani Engagement Router
  console.log("  [3/6] Testing Vaani Engagement Router...");
  const routerNode = nodes["Vaani Engagement Router"];
  assert.ok(routerNode, "Vaani Engagement Router node missing");
  const routerCode = routerNode.parameters.jsCode;

  // 3a: Allowed phone
  const routerAllowed = runNodeCode(
    routerCode,
    { hasLead: false, sid: "916265447844", text: testProjectPrefill },
    {
      "Parse Interakt Inbound": {
        skip: false,
        messaging_provider: "interakt",
        sid: "916265447844",
        text: testProjectPrefill,
      },
    },
  );
  assert.notEqual(routerAllowed[0].json.vaani_route, "silent", "Allowed phone should route to lead capture or reply");

  // 3b: Blocked phone
  const routerBlocked = runNodeCode(
    routerCode,
    { hasLead: false, sid: `91${BLOCKED_PHONE_1}`, text: testProjectPrefill },
    {
      "Parse Interakt Inbound": {
        skip: false,
        messaging_provider: "interakt",
        sid: `91${BLOCKED_PHONE_1}`,
        text: testProjectPrefill,
      },
    },
  );
  assert.equal(routerBlocked[0].json.vaani_route, "silent", "Blocked phone must route to silent");
  assert.equal(routerBlocked[0].json.vaani_gate_reason, "testing_mode_blocked_non_test_phone");
  console.log("    ✓ Vaani Engagement Router passed!");

  // 4. Test Check AI Mode Expression
  console.log("  [4/6] Testing Check AI Mode...");
  const aiModeNode = nodes["Check AI Mode"];
  assert.ok(aiModeNode, "Check AI Mode node missing");
  const aiCondExpr = aiModeNode.parameters.conditions.conditions[0].leftValue;
  assert.ok(aiCondExpr.startsWith("={{"), "Must be n8n expression");
  const rawJs = "return " + aiCondExpr.slice(3, -2).trim() + ";";

  // Test allowed phone with mode 'ai'
  const modeAllowed = runNodeCode(
    rawJs,
    { mode: "ai", phone: "916265447844" },
    { "Extract Phone Number": { phone: "916265447844", skip_ai_reply: false } },
  );
  assert.equal(modeAllowed, "ai", "Allowed phone with mode 'ai' should evaluate to 'ai'");

  // Test blocked phone with mode 'ai'
  const modeBlocked = runNodeCode(
    rawJs,
    { mode: "ai", phone: `91${BLOCKED_PHONE_1}` },
    { "Extract Phone Number": { phone: `91${BLOCKED_PHONE_1}`, skip_ai_reply: false } },
  );
  assert.equal(modeBlocked, "human", "Blocked phone with mode 'ai' MUST evaluate to 'human'");
  console.log("    ✓ Check AI Mode passed!");

  // 5. Test Parse Enhanced Reply
  console.log("  [5/6] Testing Parse Enhanced Reply...");
  const replyNode = nodes["Parse Enhanced Reply"];
  assert.ok(replyNode, "Parse Enhanced Reply node missing");
  const replyCode = replyNode.parameters.jsCode;

  // 5a: Allowed phone
  const repAllowed = runNodeCode(
    replyCode,
    {
      content: [{ type: "text", text: "Namaste Harshit! Safal Repose is on AB Road Bypass." }],
    },
    {
      "Extract Phone Number": {
        phone: "916265447844",
        clean_phone: "+916265447844",
        message_body: "Safal Repose details?",
      },
      "Format Thread for Claude": {
        lead: { name: "Harshit", phone: "916265447844", primary_project_name: "Safal Repose", message_body: "Safal Repose details?" },
        thread_messages: [{ role: "Customer", body: "Safal Repose details?" }],
        thread_text: "Customer: Safal Repose details?",
      },
      "Merge Client Into Lead": { phone: "916265447844" },
      "Rule-Based Scoring Engine": {},
      "Fetch Client Config 1": { whatsapp_phone_id: "12345", whatsapp_access_token: "token" },
    },
  );
  assert.ok(repAllowed[0].json.reply_text.length > 0, "Allowed phone should have non-empty reply_text");

  // 5b: Blocked phone
  const repBlocked = runNodeCode(
    replyCode,
    {
      content: [{ type: "text", text: "Namaste! Details sent." }],
    },
    {
      "Extract Phone Number": {
        phone: `91${BLOCKED_PHONE_1}`,
        clean_phone: `+91${BLOCKED_PHONE_1}`,
        message_body: "Safal Repose details?",
      },
      "Format Thread for Claude": {
        lead: { name: "Customer", phone: `91${BLOCKED_PHONE_1}`, primary_project_name: "Safal Repose", message_body: "Safal Repose details?" },
        thread_messages: [{ role: "Customer", body: "Safal Repose details?" }],
        thread_text: "Customer: Safal Repose details?",
      },
      "Merge Client Into Lead": { phone: `91${BLOCKED_PHONE_1}` },
      "Rule-Based Scoring Engine": {},
      "Fetch Client Config 1": { whatsapp_phone_id: "12345", whatsapp_access_token: "token" },
    },
  );
  assert.equal(repBlocked[0].json.reply_text, "", "Blocked phone MUST have empty reply_text");
  console.log("    ✓ Parse Enhanced Reply passed!");

  // 6. Test Prepare WA Request
  console.log("  [6/6] Testing Prepare WA Request...");
  const prepNode = nodes["Prepare WA Request"];
  assert.ok(prepNode, "Prepare WA Request node missing");
  const prepCode = prepNode.parameters.jsCode;

  // Helper context for Prepare WA Request
  const prepCtx = (phone) => ({
    "Clean Client Config": { whatsapp_phone_id: "12345", whatsapp_access_token: "token" },
    "Normalize Lead Data": { phone, name: "Test Lead" },
    "Budget Matcher": { primary_project_name: "Safal Repose", organic_greeting: false },
    "Claude API - Generate Message": { content: [{ text: "Hi! Main Vaani hoon, Airen Group se." }] },
    toDisplayFirstName: (n) => n,
    polishVaaniMessage: (t) => t,
  });

  // 6a: Allowed phone
  const prepAllowed = runNodeCode(
    prepCode,
    { phone: "916265447844", name: "Harshit" },
    prepCtx("916265447844"),
  );
  assert.equal(prepAllowed[0].json.skip, undefined, "Allowed phone should not be skipped");
  assert.equal(prepAllowed[0].json.wa_to, "916265447844");

  // 6b: Blocked phone
  const prepBlocked = runNodeCode(
    prepCode,
    { phone: `91${BLOCKED_PHONE_1}`, name: "Real Lead" },
    prepCtx(`91${BLOCKED_PHONE_1}`),
  );
  assert.equal(prepBlocked[0].json.skip, true, "Blocked phone MUST be skipped in Prepare WA Request");
  assert.equal(prepBlocked[0].json.skip_reason, "testing_mode_blocked_non_test_phone");
  console.log("    ✓ Prepare WA Request passed!");

  console.log(`\nALL 6 CRITICAL GATES PASSED PERFECTLY FOR: ${path.basename(filePath)}`);
}

const targetFile = process.argv[2] || "/tmp/wf-xe7QYDX1kCo32pxg-patched.json";
testWorkflowFile(targetFile);
