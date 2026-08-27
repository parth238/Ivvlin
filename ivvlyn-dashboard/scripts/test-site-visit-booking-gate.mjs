/** Regression: conditional price/rate statements must never book a site visit. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scripts = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(scripts, "../..");
const source = path.join(repo, "assets", "Vaani.json");
const tmp = mkdtempSync(path.join(os.tmpdir(), "vaani-booking-gate-"));
const live = path.join(tmp, "workflow.json");
const output = path.join(tmp, "put.json");

try {
  writeFileSync(live, readFileSync(source));
  const deployed = execFileSync("python3", [path.join(scripts, "patch_site_visit_booking_gate.py"), live], {
    cwd: path.join(repo, "ivvlyn-dashboard"),
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  writeFileSync(output, deployed);
  const workflow = JSON.parse(deployed);
  const stage = workflow.nodes.find((node) => node.name === "Stage Calculator");
  const classifier = workflow.nodes.find((node) => node.name === "Claude - Extract Signals");
  assert.ok(stage, "Stage Calculator exists");
  assert.ok(classifier, "Claude - Extract Signals exists");
  const code = stage.parameters.jsCode;
  const messages = classifier.parameters.bodyParameters.parameters.find((p) => p.name === "messages").value;

assert.match(code, /confirmed site visit booking gate v2-callback-safe/);
  assert.match(code, /__confirmedVisitWithSchedule/);
  assert.doesNotMatch(code, /Fast-path site visit\nif \(signals\.site_visit_requested/);
  assert.doesNotMatch(code, /currentStage === 'visit_time_collected'[\s\S]{0,80}site_visit_booked/);
  assert.match(messages, /conditional|contingent|rate/i, "classifier warns about conditional visit language");

  assert.match(code, /rate\\s\*\(\?:bata\|bataye\|share\)/);
assert.match(code, /__visitDay && __visitTime/);
assert.match(code, /__callbackOnly/);
assert.match(code, /!__callbackOnly/);
assert.match(code, /callback|call\\s/);
console.log("OK site-visit-booking-gate");
console.log("  Conditional price/rate statements cannot create a booked visit");
console.log("  Callback times cannot create a site visit");
  console.log("  Booking requires explicit confirmation plus a day and time");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
