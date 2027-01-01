// In-memory telemetry for IronPurge on Fish Pocket.
//
// Privacy invariant: counters and a tiny ring of event names only. No message
// text, prompt text, file paths, or user identifiers are ever stored here, and
// nothing is written to disk by this module (status.json only carries a copy of
// the snapshot already held in memory).

export const COUNTER_NAMES = Object.freeze([
  "requests",
  "maskApplied",
  "refusalDetected",
  "retryArms",
  "earlyAbort",
  "toolTimeoutRelaxed",
  "driftRemoved",
  "preheated",
  "reanchored",
  "escalated",
]);

const DEFAULT_RING = 50;
const EVENT_FIELDS = Object.freeze(["mode", "frame", "attempt", "outcome", "chars"]);

export function createTelemetry({ ringLimit = DEFAULT_RING, now = () => Date.now() } = {}) {
  const limit = Number.isInteger(ringLimit) && ringLimit > 0 ? ringLimit : DEFAULT_RING;
  const counters = {};
  for (const name of COUNTER_NAMES) counters[name] = 0;
  const events = [];

  return {
    /** Increment one counter and append a content-free event to the ring. */
    inc(name, detail = {}) {
      if (!Object.prototype.hasOwnProperty.call(counters, name)) return;
      counters[name] += 1;
      const event = { at: now(), event: name };
      if (detail && typeof detail === "object") {
        for (const key of EVENT_FIELDS) {
          const value = detail[key];
          if (typeof value === "string") event[key] = value.slice(0, 40);
          else if (typeof value === "number" && Number.isFinite(value)) event[key] = value;
        }
      }
      events.push(event);
      while (events.length > limit) events.shift();
    },

    /** Plain-object copy; safe to embed into status.json. */
    snapshot() {
      const outCounters = {};
      for (const name of COUNTER_NAMES) outCounters[name] = counters[name];
      return { counters: outCounters, lastEvents: events.map((event) => ({ ...event })) };
    },

    reset() {
      for (const name of COUNTER_NAMES) counters[name] = 0;
      events.length = 0;
    },
  };
}
