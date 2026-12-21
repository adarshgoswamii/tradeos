# TradeOS

TradeOS demonstrates how a purchase request progresses from submission through approval and purchase order issuance. All suppliers and requests in the initial workspace are synthetic. The browser role selector lets you exercise each stage.

## Try the workflow

From the repository root:

```sh
python3 -m http.server 3005 --bind 127.0.0.1
```

Open `http://127.0.0.1:3005/`. As **Requester**, enter a title, choose an active supplier and submit an amount. As **Approver**, approve the request or reject it with a reason. As **Buyer**, issue an order for an approved request or manage suppliers. Search by supplier, request title, request ID or purchase order ID, and filter by status.

The activity log and request status update after each successful action. Actions that replace their controls return keyboard focus to the confirmation.

The domain module enforces role and state transitions and stores money in integer minor units. A successful action contributes to a timestamped activity log. The sample reconstructs state by replaying that local log. Repeat order issuance is rejected. Inactive suppliers cannot receive new requests or orders.

## Check for conflicting decisions

Open the demo in two tabs before making changes. Approve a pending request in the first tab, then try to reject it in the second. The second tab should ask you to reload. After reloading, the approval remains in the activity log.

Every save compares the full stored log with the snapshot this tab loaded or last saved. This catches divergent histories even when they have the same event count. Web Locks serialize the comparison and write across cooperating tabs on the same origin. Without Web Locks the comparison still detects earlier changes, but simultaneous writes can race. If storage is unreadable or a write fails, the app warns you and continues in memory for that session. An unreadable saved log is preserved.

## Test

```sh
node --test tests/*.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser.cjs
```

Run the browser test with the server running and Playwright available. It covers the request-to-order workflow, storage, role-dependent controls, filtering and responsive layout.

## Scope

This prototype uses local browser storage and simulated roles. It has no authentication, real orders, or authoritative audit storage. The planned Spring Boot and PostgreSQL backend would enforce these transition rules server-side with authenticated roles, durable auditing and transactional order issuance.

MIT. See [LICENSE](LICENSE).
