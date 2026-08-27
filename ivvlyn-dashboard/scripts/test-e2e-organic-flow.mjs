#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const workflowPath = "/Users/harshitdivekar/ivvlyn/assets/Vaani.json";
const workflow = JSON.parse(fs.readFileSync(workflowPath, "utf8"));
const byName = new Map(workflow.nodes.map((node) => [node.name, node]));

function node(name) {
  const found = byName.get(name);
  assert.ok(found, `${name} missing`);
  return found;
}

function runCode(nodeName, inputs, extraContext = {}) {
  const js = node(nodeName).parameters.jsCode;
  const context = {
    $input: {
      first: () => (inputs.length ? inputs[0] : null),
      all: () => inputs,
    },
    $env: {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_KEY: "test-service-key",
      SSP_CLIENT_ID: "370d4053-be24-4368-8f8b-68d8d9da4b03",
    },
    $: (lookupName) => {
      const match = extraContext.$lookup?.[lookupName];
      if (match) return match;
      throw new Error(`Unexpected lookup: ${lookupName}`);
    },
    Date,
    encodeURIComponent,
    JSON,
    String,
    Array,
    RegExp,
    Set,
    Error,
    ...extraContext,
  };
  return vm.runInNewContext(`(async function(){${js}\n})()`, context, { timeout: 2000 });
}

async function testFullInboundFlow() {
  console.log("=== Testing End-to-End Inbound Flow for Organic 'Hii' ===");

  // 1. Raw Webhook from Interakt
  const rawWebhook = {
    json: {
      body: {
        type: "message_received",
        data: {
          whatsapp_api_number: "919644326000",
          customer: {
            channel_phone_number: "916265447844",
            traits: { name: "Harshit Divekar" }
          },
          message: {
            id: "interakt-msg-live-test-99",
            message: "Hii"
          }
        }
      }
    }
  };

  // 2. Parse Interakt Inbound
  const parsed = await runCode("Parse Interakt Inbound", [rawWebhook]);
  console.log("1. Parsed Interakt Inbound:", {
    sid: parsed[0].json.sid,
    text: parsed[0].json.text,
    client_id: parsed[0].json.client_id,
    messaging_provider: parsed[0].json.messaging_provider
  });
  assert.equal(parsed[0].json.sid, "916265447844");
  assert.equal(parsed[0].json.text, "Hii");
  assert.equal(parsed[0].json.client_id, "370d4053-be24-4368-8f8b-68d8d9da4b03");

  // 3. Build Filter
  const filtered = await runCode("Build Filter", parsed);
  console.log("2. Build Filter:", filtered[0].json.filter);
  assert.ok(filtered[0].json.filter.includes("client_id.eq.370d4053-be24-4368-8f8b-68d8d9da4b03"));

  // 4. Vaani Engagement Router (Case A: Brand New Lead)
  const normNewLead = [{
    json: {
      hasLead: false,
      leadRow: null,
      client_id: filtered[0].json.client_id
    }
  }];
  const routerNew = await runCode("Vaani Engagement Router", normNewLead, {
    $lookup: {
      "Parse Interakt Inbound": { first: () => parsed[0] }
    },
    helpers: { httpRequest: async () => [] }
  });
  console.log("3A. Router Output (New Lead):", {
    vaani_route: routerNew[0].json.vaani_route,
    vaani_gate_reason: routerNew[0].json.vaani_gate_reason,
    source: routerNew[0].json.source,
    primary_project_name: routerNew[0].json.primary_project_name,
    client_id: routerNew[0].json.client_id
  });
  assert.equal(routerNew[0].json.vaani_route, "lead_capture", "New lead must route to lead_capture");
  assert.equal(routerNew[0].json.vaani_gate_reason, "organic_inbound_lead");

  // 5. Prep New Lead Payload
  const prepNew = await runCode("Prep New Lead Payload", [], {
    $lookup: {
      "Parse Interakt Inbound": { first: () => parsed[0] },
      "Vaani Engagement Router": { first: () => routerNew[0] }
    }
  });
  console.log("4A. Prep New Lead Payload:", {
    name: prepNew[0].json.name,
    phone: prepNew[0].json.phone,
    source: prepNew[0].json.source,
    client_id: prepNew[0].json.client_id,
    vaani_managed: prepNew[0].json.vaani_managed
  });
  assert.equal(prepNew[0].json.phone, "916265447844");
  assert.equal(prepNew[0].json.client_id, "370d4053-be24-4368-8f8b-68d8d9da4b03");
  assert.equal(prepNew[0].json.vaani_managed, true);

  // 6. Vaani Engagement Router (Case B: Existing AI-Mode Lead)
  const normExistLead = [{
    json: {
      hasLead: true,
      leadRow: {
        id: "lead-uuid-4c93a92b",
        lead_id: "L-313522",
        mode: "ai",
        client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03",
        primary_project_name: "Singapore Miracle"
      },
      client_id: filtered[0].json.client_id
    }
  }];
  const routerExist = await runCode("Vaani Engagement Router", normExistLead, {
    $lookup: {
      "Parse Interakt Inbound": { first: () => parsed[0] }
    },
    helpers: { httpRequest: async () => [] }
  });
  console.log("\n3B. Router Output (Existing AI Lead):", {
    vaani_route: routerExist[0].json.vaani_route,
    vaani_gate_reason: routerExist[0].json.vaani_gate_reason,
    client_id: routerExist[0].json.client_id
  });
  assert.equal(routerExist[0].json.vaani_route, "incoming_reply", "Existing lead must route to incoming_reply");
  assert.equal(routerExist[0].json.vaani_gate_reason, "existing_vaani_lead");

  // 7. Prep Existing Payload
  const prepExist = await runCode("Prep Existing Payload", [], {
    $lookup: {
      "Parse Interakt Inbound": { first: () => parsed[0] },
      "Normalize Lead Lookup": { first: () => normExistLead[0] },
      "Vaani Engagement Router": { first: () => routerExist[0] }
    }
  });
  console.log("4B. Prep Existing Payload:", {
    phone: prepExist[0].json.phone,
    client_id: prepExist[0].json.client_id,
    lead_id: prepExist[0].json.lead_id,
    message_body: prepExist[0].json.message_body
  });
  assert.equal(prepExist[0].json.phone, "916265447844");
  assert.equal(prepExist[0].json.lead_id, "L-313522");
  assert.equal(prepExist[0].json.client_id, "370d4053-be24-4368-8f8b-68d8d9da4b03");

  console.log("\n✓ FULL END-TO-END FLOW VERIFIED FOR BOTH NEW AND RETURNING LEADS!");
}

testFullInboundFlow().catch((e) => {
  console.error(e);
  process.exit(1);
});
