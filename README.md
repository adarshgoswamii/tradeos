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

## Test

```sh
node --test tests/procurement.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser.cjs
```

Run the browser test with the server running and Playwright available. It covers the request-to-order workflow, storage, role-dependent controls, filtering and responsive layout.

## Scope

This prototype uses local browser storage and simulated roles. It has no authentication, real orders, or authoritative audit storage. The planned Spring Boot and PostgreSQL backend would enforce these transition rules server-side with authenticated roles, durable auditing and transactional order issuance.

MIT. See [LICENSE](LICENSE).
