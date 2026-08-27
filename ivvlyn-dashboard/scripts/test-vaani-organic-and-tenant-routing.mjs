#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const root = "/Users/harshitdivekar/ivvlyn";
const workflowPath = process.env.VAANI_WORKFLOW_JSON || `${root}/assets/Vaani.json`;
const tempPatchedPath = "/tmp/vaani-test-patched-organic-routing.json";

// Run patch script
execFileSync("python3", [
  `${root}/ivvlyn-dashboard/scripts/patch_vaani_organic_and_tenant_routing.py`,
  workflowPath,
  tempPatchedPath
]);

const workflow = JSON.parse(fs.readFileSync(tempPatchedPath, "utf8"));
const byName = new Map(workflow.nodes.map((node) => [node.name, node]));

function node(name) {
  const found = byName.get(name);
  assert.ok(found, `${name} missing`);
  return found;
}

function runCodeNode(nodeName, inputs, extraContext = {}) {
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
      ...extraContext.$env,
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

async function testParseInteraktInbound() {
  // Test 1: Organic Hii from test phone
  const rawPayload = {
    json: {
      query: { client_id: "1fe4e5ee-beef-493c-8b2d-4e2b64561e47" },
      body: {
        type: "message_received",
        data: {
          whatsapp_api_number: "919644326000",
          customer: {
            channel_phone_number: "916265447844",
            traits: { name: "Harshit Test" }
          },
          message: {
            id: "msg-test-1",
            message: "Hii"
          }
        }
      }
    }
  };

  const parsed = await runCodeNode("Parse Interakt Inbound", [rawPayload]);
  assert.equal(parsed[0].json.text, "Hii");
  assert.equal(parsed[0].json.sid, "916265447844");
  assert.equal(parsed[0].json.client_id, "1fe4e5ee-beef-493c-8b2d-4e2b64561e47", "Picks query client_id");
  assert.equal(parsed[0].json.messaging_provider, "interakt");
  assert.equal(parsed[0].json.skip, false);

  // Test 2: Fallback to SSP client id if no query
  const rawPayloadSSP = {
    json: {
      body: {
        type: "message_received",
        data: {
          whatsapp_api_number: "919644326000",
          customer: {
            channel_phone_number: "916265447844",
            traits: { name: "Harshit Test" }
          },
          message: {
            id: "msg-test-2",
            message: "Hii"
          }
        }
      }
    }
  };
  const parsedSSP = await runCodeNode("Parse Interakt Inbound", [rawPayloadSSP]);
  assert.equal(parsedSSP[0].json.client_id, "370d4053-be24-4368-8f8b-68d8d9da4b03", "Defaults to SSP client ID");

  console.log("✓ Parse Interakt Inbound passed (dynamic client resolution)");
}

async function testBuildFilter() {
  const ev = {
    json: {
      channel: "whatsapp",
      sid: "916265447844",
      client_id: "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
    }
  };
  const filtered = await runCodeNode("Build Filter", [ev]);
  assert.ok(filtered[0].json.filter.includes("client_id.eq.1fe4e5ee-beef-493c-8b2d-4e2b64561e47"), "Filters by resolved client_id");
  assert.ok(filtered[0].json.filter.includes("phone.eq.916265447844"), "Filters by phone variants");
  console.log("✓ Build Filter passed");
}

async function testVaaniEngagementRouter() {
  const ev = {
    channel: "whatsapp",
    sid: "916265447844",
    text: "Hii",
    messaging_provider: "interakt",
    client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03",
    extra: { interakt_message_id: "wamid-test-organic-1" }
  };

  const lookupContext = {
    $lookup: {
      "Parse Interakt Inbound": { first: () => ({ json: ev }) }
    },
    helpers: {
      httpRequest: async () => []
    }
  };

  // Scenario A: Brand NEW Lead sending "Hii" (Organic)
  const newLeadNorm = [{ json: { hasLead: false, leadRow: null, client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03" } }];
  const newLeadRes = await runCodeNode("Vaani Engagement Router", newLeadNorm, lookupContext);
  assert.equal(newLeadRes[0].json.vaani_route, "lead_capture", "New organic lead must route to lead_capture");
  assert.equal(newLeadRes[0].json.vaani_gate_reason, "organic_inbound_lead");
  assert.equal(newLeadRes[0].json.vaani_managed, true);

  // Scenario B: Existing Lead in AI Mode sending "Hii" (Returning)
  const existingLeadAiNorm = [{
    json: {
      hasLead: true,
      leadRow: { id: "uuid-1", lead_id: "L-101", mode: "ai", client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03" },
      client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03"
    }
  }];
  const existingAiRes = await runCodeNode("Vaani Engagement Router", existingLeadAiNorm, lookupContext);
  assert.equal(existingAiRes[0].json.vaani_route, "incoming_reply", "Existing AI lead must route to incoming_reply");
  assert.equal(existingAiRes[0].json.vaani_gate_reason, "existing_vaani_lead");

  // Scenario C: Existing Lead in Human Mode sending "Hii"
  const existingLeadHumanNorm = [{
    json: {
      hasLead: true,
      leadRow: { id: "uuid-2", lead_id: "L-102", mode: "human", client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03" },
      client_id: "370d4053-be24-4368-8f8b-68d8d9da4b03"
    }
  }];
  const existingHumanRes = await runCodeNode("Vaani Engagement Router", existingLeadHumanNorm, lookupContext);
  assert.equal(existingHumanRes[0].json.vaani_route, "silent", "Human mode lead must not auto-reply");
  assert.equal(existingHumanRes[0].json.vaani_gate_reason, "human_mode_lead");

  // Scenario D: CTWA Ad Lead with #Miracle #Zepto
  const evCtwa = {
    ...ev,
    text: "Interested in Miracle, Share the brochure and location #Miracle #Zepto"
  };
  const ctwaLookup = {
    $lookup: {
      "Parse Interakt Inbound": { first: () => ({ json: evCtwa }) }
    },
    helpers: {
      httpRequest: async () => []
    }
  };
  const ctwaRes = await runCodeNode("Vaani Engagement Router", newLeadNorm, ctwaLookup);
  assert.equal(ctwaRes[0].json.vaani_route, "lead_capture");
  assert.equal(ctwaRes[0].json.ctwa_matched, true);
  assert.equal(ctwaRes[0].json.primary_project_name, "Miracle");

  console.log("✓ Vaani Engagement Router passed all scenarios (organic, existing AI, human, CTWA)");
}

async function testCheckVaaniManagedWF3() {
  // AI mode active lead
  const inputAi = [{ json: { id: "lead-1", mode: "ai", vaani_managed: true } }];
  const resAi = await runCodeNode("Check Vaani Managed WF3", inputAi, {
    $lookup: {
      "Read Leads - Reply Detection": { first: () => ({ json: inputAi[0].json }) }
    }
  });
  assert.equal(resAi[0].json.vaani_managed_ok, true);
  assert.equal(resAi[0].json.vaani_engagement_allowed, true);

  // Human mode lead
  const inputHuman = [{ json: { id: "lead-2", mode: "human", vaani_managed: true } }];
  const resHuman = await runCodeNode("Check Vaani Managed WF3", inputHuman, {
    $lookup: {
      "Read Leads - Reply Detection": { first: () => ({ json: inputHuman[0].json }) }
    }
  });
  assert.equal(resHuman[0].json.vaani_managed_ok, false);
  assert.equal(resHuman[0].json.vaani_engagement_allowed, false);

  console.log("✓ Check Vaani Managed WF3 passed");
}

async function main() {
  console.log("Running Vaani Organic & Multi-Tenant Routing Tests...");
  await testParseInteraktInbound();
  await testBuildFilter();
  await testVaaniEngagementRouter();
  await testCheckVaaniManagedWF3();
  console.log("\nALL TESTS PASSED SUCCESSFULLY! 🎉");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
