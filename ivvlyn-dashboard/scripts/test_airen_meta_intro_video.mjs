import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const ALLOWED_PHONE = "6265447844";

const EXPECTED_VIDEOS = {
  "akashneem-palms": "https://youtu.be/k4lwciH0tUE?si=I-ziCgJZdkAybmv8",
  "safal-repose": "https://youtu.be/IU8mnUJlGwU?si=F11k9_OSORfWnkxZ",
  "akashneem-vara": "https://youtu.be/yKa13qjGuvM?si=Jcz480Jd5YyfP8Z5",
  "airen-woodlands": "https://youtu.be/Fs52udYGLH4?si=8Tk6kNBSAvetpgkm",
  "safal-vrindavan": "https://youtu.be/BKNmn8V08V0?si=1Eh12tKGjXqlvqZs",
  "safal-garden-city": "https://youtu.be/0FMlC60emPA?si=CQWh-C5fNX3ni2Ib",
  "sumeru-hills": "https://youtu.be/rFI231PgWXw?si=v5-e3KQeTYup4PiP",
  "keshav-park-ext": "https://youtu.be/rFI231PgWXw?si=v5-e3KQeTYup4PiP",
};

function runExpr(exprStr, contextExtra = {}) {
  const code = exprStr.replace(/^=\{\{\s*/, "").replace(/\s*\}\}$/, "");
  const context = {
    $input: {
      first: () => ({ json: contextExtra.$json || {} }),
      all: () => [{ json: contextExtra.$json || {} }],
    },
    $json: contextExtra.$json || {},
    $: (nodeName) => ({
      first: () => ({ json: contextExtra[nodeName] || {} }),
      item: { json: contextExtra[nodeName] || {} },
    }),
    $getWorkflowStaticData: () => ({}),
    $env: {
      MESSAGING_PROVIDER: "interakt",
      INTERAKT_API_KEY: "dummy_interakt_key",
      AIREN_WA_TPL_LEAD_INTRO: "airen_intro_1",
      INTERAKT_TEMPLATE_LANG: "en",
    },
    console,
  };
  return new vm.Script(`(function(){\nreturn ${code}\n})()`).runInNewContext(context);
}

function runNodeCode(jsCode, inputJson, contextExtra = {}) {
  const context = {
    $input: {
      first: () => ({ json: inputJson }),
      all: () => [{ json: inputJson }],
    },
    $json: inputJson,
    $: (nodeName) => ({
      first: () => ({ json: Array.isArray(contextExtra[nodeName]) ? contextExtra[nodeName][0] || {} : (contextExtra[nodeName] || {}) }),
      all: () => (Array.isArray(contextExtra[nodeName]) ? contextExtra[nodeName].map(x => ({ json: x })) : [{ json: contextExtra[nodeName] || {} }]),
      item: { json: Array.isArray(contextExtra[nodeName]) ? contextExtra[nodeName][0] || {} : (contextExtra[nodeName] || {}) },
    }),
    $getWorkflowStaticData: () => ({}),
    $env: {
      AIREN_VAANI_MANAGE_ALL_INBOUND: "true",
      MESSAGING_PROVIDER: "interakt",
    },
    console,
  };
  return new vm.Script(`(function(){\n${jsCode}\n})()`).runInNewContext(context);
}

function testWorkflowFile(filePath) {
  console.log(`\nTesting Airen Meta Intro Video in: ${filePath}`);
  const wf = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const nodes = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));

  // 1. Test Budget Matcher for each project
  console.log("  [1/2] Testing Budget Matcher Video Link Resolution...");
  const bmNode = nodes["Budget Matcher"];
  assert.ok(bmNode, "Budget Matcher node missing");
  const bmCode = bmNode.parameters.jsCode;

  const mockProjects = Object.entries(EXPECTED_VIDEOS).map(([slug, video_url], i) => ({
    id: `proj-${i+1}`,
    name: slug,
    display_name: slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    video_url,
  }));

  for (const [slug, expectedVideo] of Object.entries(EXPECTED_VIDEOS)) {
    const inputData = {
      primary_project_name: slug.replace(/-/g, " "),
      property_interest: slug.replace(/-/g, " "),
      source: "meta_lead_form",
      primary_source: "Meta Lead Form",
      project_slug: slug,
    };
    const res = runNodeCode(
      bmCode,
      inputData,
      {
        "Normalize Lead Data": inputData,
        "Fetch Projects - Supabase": mockProjects,
      },
    );
    const lead = res[0].json;
    assert.equal(
      lead.primary_video_url,
      expectedVideo,
      `Project ${slug} should resolve to ${expectedVideo}, got ${lead.primary_video_url}`,
    );
    console.log(`    ✓ ${slug} -> ${lead.primary_video_url}`);
  }

  // 2. Test Send Intro Video Link for Meta Lead Form
  console.log("  [2/2] Testing Send Intro Video Link (airen_intro_1 payload)...");
  const introNode = nodes["Send Intro Video Link"];
  assert.ok(introNode, "Send Intro Video Link node missing");
  const introExpr = introNode.parameters.jsonBody;

  // Test with Akashneem Palms Meta Lead
  const payloadAllowed = runExpr(introExpr, {
    "Normalize Lead Data": {
      phone: `91${ALLOWED_PHONE}`,
      primary_source: "Meta Lead Form",
      primary_project_name: "Akashneem Palms",
      project_slug: "akashneem-palms",
      form_id: "12345",
    },
    "Prepare WA Request": {
      phone: `91${ALLOWED_PHONE}`,
      source: "meta_lead_form",
      primary_video_url: EXPECTED_VIDEOS["akashneem-palms"],
      primary_project_name: "Akashneem Palms",
    },
    "Budget Matcher": {
      primary_project_name: "Akashneem Palms",
      project_slug: "akashneem-palms",
      primary_video_url: EXPECTED_VIDEOS["akashneem-palms"],
    },
    "Merge Client Into Lead": {
      interakt_api_key: "test_key",
    },
  });

  assert.equal(payloadAllowed.type, "Template", "Should be Template type");
  assert.equal(payloadAllowed.template.name, "airen_intro_1", "Template name must be airen_intro_1");
  assert.equal(payloadAllowed.template.bodyValues[0], EXPECTED_VIDEOS["akashneem-palms"]);
  assert.equal(payloadAllowed.phoneNumber, ALLOWED_PHONE);
  console.log("    ✓ Akashneem Palms generated airen_intro_1 template with video link!");

  // Test blocked phone
  const payloadBlocked = runExpr(introExpr, {
    "Normalize Lead Data": {
      phone: "919822048002",
      primary_source: "Meta Lead Form",
      primary_project_name: "Akashneem Palms",
      project_slug: "akashneem-palms",
    },
    "Prepare WA Request": {
      phone: "919822048002",
      source: "meta_lead_form",
      primary_video_url: EXPECTED_VIDEOS["akashneem-palms"],
    },
    "Budget Matcher": {
      primary_project_name: "Akashneem Palms",
      primary_video_url: EXPECTED_VIDEOS["akashneem-palms"],
    },
    "Merge Client Into Lead": {
      interakt_api_key: "test_key",
    },
  });
  assert.equal(payloadBlocked.skip, true, "Blocked phone must be skipped");
  console.log("    ✓ Non-test phone skipped successfully!");

  console.log("\nALL TESTS PASSED PERFECTLY!");
}

const file = process.argv[2] || "/tmp/wf-xe7QYDX1kCo32pxg-patched.json";
testWorkflowFile(file);
