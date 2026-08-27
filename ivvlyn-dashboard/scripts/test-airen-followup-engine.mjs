#!/usr/bin/env node
// Offline checks for the Airen follow-up calculator that ships in
// scripts/patch-airen-followup-engine.py (workflow "Vaani — Airen Group").
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const patchPath = path.join(root, "scripts", "patch-airen-followup-engine.py");

const { js, templates } = JSON.parse(
  execFileSync(
    "python3",
    [
      "-c",
      [
        "import importlib.util,json",
        `p=${JSON.stringify(patchPath)}`,
        "s=importlib.util.spec_from_file_location('airen_followup',p)",
        "m=importlib.util.module_from_spec(s);s.loader.exec_module(m)",
        "t,_=m.load_template_map()",
        "print(json.dumps({'js':m.calculator_js(),'templates':t}))",
      ].join(";"),
    ],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  ),
);

const AIREN = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47";
const SSP = "370d4053-be24-4368-8f8b-68d8d9da4b03";
const NOW_MINUS_DAYS = (days) =>
  new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();

function calculate(rows, env = {}) {
  const items = rows.map((row) => ({ json: { ...row } }));
  return new vm.Script(`(function(){${js}\n})()`).runInNewContext({
    $input: { all: () => items },
    $env: env,
  });
}

function lead(extra = {}) {
  return {
    client_id: AIREN,
    id: "11111111-1111-1111-1111-111111111111",
    lead_id: "L-AIREN-TEST",
    name: "Harshit Divekar",
    phone: "9812345678",
    follow_up_step: 1,
    last_contact_at: NOW_MINUS_DAYS(30),
    status: "active",
    mode: "ai",
    follow_up_paused: false,
    cold_locked: false,
    dnd: false,
    ...extra,
  };
}

const series = {
  repose: "Safal Repose",
  palms: "Akashneem Palms",
  vara: "Akashneem Vara",
  garden: "Safal Garden City",
  vrindavan: "Safal Vrindavan",
};

// Every approved template must be reachable with the exact number of body values
// the template expects, and its documented header image.
for (const [name, project] of Object.entries(series)) {
  for (let step = 1; step <= 10; step += 1) {
    const template = `airen_${name}_${step}`;
    const expected = templates[template];
    assert.ok(expected, `${template} missing from the doc-derived map`);

    const [result] = calculate([
      lead({ primary_project_name: project, follow_up_step: step }),
    ]);
    assert.equal(result.json.action_needed, "whatsapp_properties", template);
    assert.equal(result.json.hot_template_name, template);
    assert.equal(result.json.hot_template_header_url, expected.header);
    assert.equal(result.json.new_step, step + 1);
    assert.equal(
      result.json.hot_template_body_values.length,
      expected.params.length,
      `${template} body value count`,
    );
    assert.ok(
      result.json.hot_template_body_values.every((v) => typeof v === "string" && v.length > 0),
      `${template} has an empty body value`,
    );
  }
}

// Personalised slots use lead data, fixed slots use the approved copy.
const [repose] = calculate([
  lead({ primary_project_name: "Safal Repose", plot_size: "1500 sq ft plot" }),
]);
assert.deepEqual([...repose.json.hot_template_body_values].slice(0, 2), [
  "Harshit",
  "1500 sq ft plot",
]);

const [garden] = calculate([lead({ primary_project_name: "Safal Garden City" })]);
assert.deepEqual([...garden.json.hot_template_body_values].slice(0, 3), [
  "Harshit",
  "Safal Garden City",
  "Hingoniya, Khatri Khedi, Indore",
]);

const [vara] = calculate([
  lead({ primary_project_name: "Akashneem Vara", follow_up_step: 2 }),
]);
assert.equal(vara.json.hot_template_body_values[2], "Piplya Malhar, Mhow");

// A lead whose plot preference is unknown still gets a valid parameter.
const [noPlot] = calculate([lead({ primary_project_name: "Safal Repose" })]);
assert.equal(noPlot.json.hot_template_body_values[1], "Residential Plot");

// Project matching also works off property_interest and project_slug.
for (const field of ["property_interest", "project_slug", "ad_project"]) {
  const [matched] = calculate([lead({ [field]: "akashneem palms phase 2" })]);
  assert.equal(matched.json.hot_template_name, "airen_palms_1", field);
}

const holds = [
  ["unmapped project", { primary_project_name: "Airen Woodlands" }],
  ["no project", {}],
  ["step 11 is past the sequence", { primary_project_name: "Safal Repose", follow_up_step: 11 }],
  ["site visit booked", { primary_project_name: "Safal Repose", stage: "site_visit_booked" }],
  ["site visit completed", { primary_project_name: "Safal Repose", stage: "site_visit_completed" }],
  ["human takeover", { primary_project_name: "Safal Repose", mode: "human" }],
  ["follow-up paused", { primary_project_name: "Safal Repose", follow_up_paused: true }],
  ["cold locked", { primary_project_name: "Safal Repose", cold_locked: true }],
  ["dnd", { primary_project_name: "Safal Repose", dnd: true }],
  ["broker form lead", { primary_project_name: "Safal Repose", form_kind: "brokers" }],
  [
    "customer replied after the last contact",
    {
      primary_project_name: "Safal Repose",
      last_reply_at: NOW_MINUS_DAYS(1),
    },
  ],
  [
    "delay has not elapsed",
    { primary_project_name: "Safal Repose", last_contact_at: new Date().toISOString() },
  ],
  ["another tenant's lead", { client_id: SSP, primary_project_name: "Singapore Marina" }],
];

for (const [label, extra] of holds) {
  const [result] = calculate([lead(extra)]);
  assert.equal(result.json.action_needed, "none", label);
  assert.equal(result.json.hot_template_name, undefined, label);
}

// The engine can be disarmed without touching the workflow.
const [disarmed] = calculate([lead({ primary_project_name: "Safal Repose" })], {
  AIREN_FOLLOWUP_TEMPLATES_READY: "false",
});
assert.equal(disarmed.json.action_needed, "none", "disarm flag must hold all sends");

// Step 1 waits 4 hours; step 2 waits a day.
const [tooEarly] = calculate([
  lead({
    primary_project_name: "Safal Repose",
    follow_up_step: 2,
    last_contact_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  }),
]);
assert.equal(tooEarly.json.action_needed, "none", "step 2 must wait 24 hours");

const [dueAtFourHours] = calculate([
  lead({
    primary_project_name: "Safal Repose",
    last_contact_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  }),
]);
assert.equal(dueAtFourHours.json.action_needed, "whatsapp_properties");

assert.ok(!js.includes("ssp_hot_"), "Airen calculator must not carry SSP templates");
assert.ok(!js.includes(SSP), "Airen calculator must not carry the SSP client id");

console.log("OK Airen follow-up calculator (workflow: Vaani — Airen Group)");
console.log(`  ${Object.keys(templates).length} approved templates: header + body arity verified`);
console.log(`  ${holds.length} hold conditions and the disarm flag verified`);
