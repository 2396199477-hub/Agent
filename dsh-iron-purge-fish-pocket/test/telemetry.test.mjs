// Telemetry unit tests: counters, ring bound, content-free events, snapshot copy.
import test from "node:test";
import assert from "node:assert/strict";
import { createTelemetry, COUNTER_NAMES } from "../telemetry.mjs";

test("telemetry: counters start at zero and increment by name only", () => {
  let clock = 1000;
  const t = createTelemetry({ now: () => { clock += 1; return clock; } });
  const start = t.snapshot();
  for (const name of COUNTER_NAMES) assert.equal(start.counters[name], 0);
  t.inc("requests", { mode: "reverse" });
  t.inc("requests");
  t.inc("not-a-counter");
  const snap = t.snapshot();
  assert.equal(snap.counters.requests, 2);
  assert.equal("not-a-counter" in snap.counters, false);
  assert.deepEqual(snap.lastEvents.map((e) => e.event), ["requests", "requests"]);
  assert.equal(snap.lastEvents[0].mode, "reverse");
  assert.equal(typeof snap.lastEvents[0].at, "number");
});

test("telemetry: ring keeps only the newest N events and snapshot is a copy", () => {
  const t = createTelemetry({ ringLimit: 3 });
  for (let i = 0; i < 5; i += 1) t.inc("retryArms", { frame: `f${i}`, attempt: i + 1 });
  const snap = t.snapshot();
  assert.equal(snap.counters.retryArms, 5);
  assert.deepEqual(snap.lastEvents.map((e) => e.frame), ["f2", "f3", "f4"]);
  snap.lastEvents[0].frame = "mutated";
  snap.counters.retryArms = 999;
  const fresh = t.snapshot();
  assert.equal(fresh.lastEvents[0].frame, "f2");
  assert.equal(fresh.counters.retryArms, 5);
});

test("telemetry: only whitelisted scalar detail fields survive; long strings are truncated", () => {
  const t = createTelemetry();
  t.inc("refusalDetected", {
    frame: "x".repeat(100), attempt: 2, chars: 1234, outcome: "rejected",
    message: "SECRET USER TEXT", mode: { nested: true }, extra: { nested: true },
  });
  const event = t.snapshot().lastEvents[0];
  assert.equal(event.frame.length, 40);
  assert.equal(event.attempt, 2);
  assert.equal(event.chars, 1234);
  assert.equal(event.outcome, "rejected");
  assert.equal("message" in event, false);
  assert.equal("mode" in event, false);
  assert.equal("extra" in event, false);
  assert.equal(JSON.stringify(event).includes("SECRET"), false);
});

test("telemetry: reset clears counters and events", () => {
  const t = createTelemetry();
  t.inc("requests");
  t.inc("maskApplied");
  t.reset();
  const snap = t.snapshot();
  assert.equal(snap.counters.requests, 0);
  assert.equal(snap.counters.maskApplied, 0);
  assert.deepEqual(snap.lastEvents, []);
});
