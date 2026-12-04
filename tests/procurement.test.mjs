import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAction, emptyState, filterRequests, parseAmount, replay } from "../procurement.mjs";

const action = (type, role, fields) => ({ type, role, at: 1, ...fields });
const supplier = action("supplier-add", "buyer", { name: "Harbor" });
const submit = action("request-add", "requester", { title: "Packing supplies", supplier: 1, amount: "12.30" });
const approve = action("approve", "approver", { id: 1 });
const issue = action("order", "buyer", { id: 1 });

test("stores currency as integer minor units and rejects invalid values", () => {
  assert.equal(parseAmount("12.30"), 1230);
  assert.equal(parseAmount("0.01"), 1);
  assert.equal(parseAmount("99999999.99"), 9999999999);
  for (const value of [5, "", "0", "-1", "1.001", "1e3", "10,000", "100000000"]) {
    assert.throws(() => parseAmount(value));
  }
});

test("creates one order from an approved request with auditable transitions", () => {
  const prior = replay([supplier, submit, approve]);
  const ordered = applyAction(prior, issue);
  assert.equal(prior.requests[0].status, "Approved");
  assert.equal(ordered.requests[0].order, "PO-1");
  assert.equal(ordered.requests[0].status, "Ordered");
  assert.equal(ordered.history[0].detail, "Issued PO-1 for PR-1.");
  assert.throws(() => applyAction(ordered, issue), /unavailable/);
  assert.equal(emptyState.requests.length, 0);
});

test("enforces roles, status prerequisites, and a rejection reason", () => {
  const pending = replay([supplier, submit]);
  assert.throws(() => applyAction(pending, { ...approve, role: "requester" }), /approver role/);
  assert.throws(() => applyAction(pending, issue), /unavailable/);
  assert.throws(() => applyAction(pending, action("reject", "approver", { id: 1 })), /Enter text/);
  const rejected = applyAction(pending, action("reject", "approver", { id: 1, reason: "Duplicate request" }));
  assert.equal(rejected.requests[0].reason, "Duplicate request");
  assert.throws(() => applyAction(rejected, approve), /unavailable/);
  assert.throws(() => applyAction(rejected, issue), /unavailable/);
});

test("inactive suppliers block new requests and orders until reactivated", () => {
  const toggle = action("supplier-toggle", "buyer", { id: 1 });
  const inactive = replay([supplier, submit, approve, toggle]);
  assert.throws(() => applyAction(inactive, submit), /active supplier/);
  assert.throws(() => applyAction(inactive, issue), /Reactivate/);
  assert.throws(() => applyAction(inactive, { ...supplier, name: " HARBOR " }), /already exists/);
  assert.equal(replay([supplier, submit, approve, toggle, toggle, issue]).requests[0].order, "PO-1");
});

test("filters by supplier, order ID and status", () => {
  const state = replay([supplier, submit, approve, issue]);
  assert.equal(filterRequests(state, " HARBOR ", "Ordered").length, 1);
  assert.equal(filterRequests(state, "po-1", "").length, 1);
  assert.equal(filterRequests(state, "packing", "Pending").length, 0);
  assert.throws(() => replay(null), /Invalid sample activity log/);
});
