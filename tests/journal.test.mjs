import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAction, replay } from "../procurement.mjs";
import { saveLog } from "../journal.mjs";

const key = "tradeos.procurement.v1";
const pending = [
  { type: "supplier-add", role: "buyer", name: "Supply", at: 1 },
  { type: "request-add", role: "requester", supplier: 1, title: "Paper", amount: "10", at: 2 },
];
const approved = [...pending, { type: "approve", role: "approver", id: 1, at: 3 }];
const rejected = [...pending, { type: "reject", role: "approver", id: 1, at: 3, reason: "Duplicate" }];

test("a queued stale rejection cannot overwrite an approved purchase request", async () => {
  let value = JSON.stringify(pending);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let writes = 0;
  const storage = {
    getItem: () => value,
    setItem: (_, next) => { writes++; value = next; },
  };
  const locks = { request(name, work) { assert.equal(name, key); return gate.then(work); } };
  const waiting = saveLog({ storage, locks, key, expected: value, next: JSON.stringify(rejected) });
  assert.equal(writes, 0);
  value = JSON.stringify(approved);
  release();
  assert.equal(await waiting, false);
  assert.equal(writes, 0);
  const current = replay(JSON.parse(value));
  assert.equal(current.requests[0].status, "Approved");
  assert.equal(applyAction(current, { type: "order", role: "buyer", id: 1, at: 4 }).requests[0].order, "PO-1");
});

test("without Web Locks, detect equal-length divergent logs and deletion before saving", async () => {
  const storage = new Map();
  storage.getItem = name => storage.get(name) ?? null;
  storage.setItem = (name, value) => storage.set(name, value);
  const expected = JSON.stringify(approved);
  const next = JSON.stringify([...approved, { type: "order", role: "buyer", id: 1, at: 4 }]);
  assert.equal(await saveLog({ storage, key, expected: null, next: expected }), true);
  assert.equal(await saveLog({ storage, key, expected, next }), true);
  storage.set(key, JSON.stringify(rejected));
  assert.equal(await saveLog({ storage, key, expected, next }), false);
  assert.equal(storage.get(key), JSON.stringify(rejected));
  storage.delete(key);
  assert.equal(await saveLog({ storage, key, expected, next }), false);
  assert.equal(storage.has(key), false);
});

test("storage failures propagate so the UI can warn about unsaved work", async () => {
  const storage = { getItem: () => null, setItem() { throw new Error("quota"); } };
  await assert.rejects(saveLog({ storage, key, expected: null, next: "[]" }), /quota/);
});

test("two simultaneous reviewers commit exactly one decision", { skip: !globalThis.navigator?.locks }, async () => {
  let value = JSON.stringify(pending);
  const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
  const session = { storage, key, expected: value, locks: navigator.locks };
  const results = await Promise.all([approved, rejected].map(log =>
    saveLog({ ...session, next: JSON.stringify(log) })));
  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(JSON.parse(value), results[0] ? approved : rejected);
});
