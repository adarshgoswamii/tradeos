import { saveLog } from "./journal.mjs";
import { applyAction, filterRequests, replay } from "./procurement.mjs";

const seedTime = Date.UTC(2026, 10, 20, 9);
const seed = [
  { type: "supplier-add", role: "buyer", name: "Harbor Office Supply", at: seedTime },
  { type: "supplier-add", role: "buyer", name: "Cedar Networks", at: seedTime + 60000 },
  { type: "request-add", role: "requester", title: "Replacement access point", supplier: 2, amount: "9400", at: seedTime + 120000 },
  { type: "request-add", role: "requester", title: "Meeting room supplies", supplier: 1, amount: "2800", at: seedTime + 180000 },
  { type: "approve", role: "approver", id: 2, at: seedTime + 240000 },
];
const key = "tradeos.procurement.v1";
const $ = id => document.getElementById(id);
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const time = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
let savedSnapshot = null;
let memoryOnly = false;
let saving = false;
let log = seed;
let state = replay(log);
let role = "requester";

function feedback(id, text, error = false) {
  const element = $(id);
  element.hidden = !text;
  element.textContent = text;
  element.classList.toggle("error", error);
}

try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    const candidate = JSON.parse(saved);
    state = replay(candidate);
    log = candidate;
    savedSnapshot = saved;
  }
} catch {
  memoryOnly = true;
  feedback("storage", "Saved activity could not be loaded. This sample will only change in this tab.", true);
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action) {
  const node = element("button", label, "secondary");
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

async function perform(action, message) {
  if (saving) {
    feedback("status", "A change is being saved. Try again shortly.", true);
    return false;
  }
  if (log.length >= 500) {
    feedback("status", "This sample has reached its activity limit.", true);
    return false;
  }
  const event = { ...action, role, at: Date.now() };
  let candidate;
  try {
    candidate = applyAction(state, event);
  } catch (error) {
    feedback("status", error.message, true);
    return false;
  }
  const nextLog = [...log, event];
  if (!memoryOnly) {
    saving = true;
    try {
      const next = JSON.stringify(nextLog);
      const saved = await saveLog({
        storage: localStorage, locks: navigator.locks, key, expected: savedSnapshot, next,
      });
      if (!saved) {
        feedback("status", "Activity changed in another tab. Reload and review it before trying again.", true);
        return false;
      }
      savedSnapshot = next;
      feedback("storage", "");
    } catch {
      memoryOnly = true;
      feedback("storage", "This browser could not persist changes. They remain available until reload.", true);
    } finally {
      saving = false;
    }
  }
  state = candidate;
  log = nextLog;
  const previousFocus = document.activeElement;
  render();
  feedback("status", message);
  if (previousFocus && !previousFocus.isConnected) $("status").focus();
  return true;
}

function requestCard(request) {
  const card = element("article", null, "request");
  const heading = element("h3", `PR-${request.id} · ${request.title}`);
  const supplier = state.suppliers.find(item => item.id === request.supplier);
  card.append(heading, element("p", `${supplier.name} · ${currency.format(request.minor / 100)}`, "muted"),
    element("p", request.order ? `${request.status} · ${request.order}` : request.status, "state"));
  if (request.reason) card.append(element("p", `Reason: ${request.reason}`));

  if (role === "approver" && request.status === "Pending") {
    const review = element("div", null, "review");
    review.append(button("Approve request", () => perform({ type: "approve", id: request.id }, "Request approved.")));
    const disclosure = element("details");
    const form = element("form");
    const label = element("label", "Rejection reason");
    const reason = element("input");
    reason.required = true;
    reason.maxLength = 140;
    label.append(reason);
    form.append(label, element("button", "Reject request"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      perform({ type: "reject", id: request.id, reason: reason.value }, "Request rejected.");
    });
    disclosure.append(element("summary", "Reject"), form);
    review.append(disclosure);
    card.append(review);
  }
  if (role === "buyer" && request.status === "Approved") {
    card.append(button("Issue purchase order", () => perform({ type: "order", id: request.id }, "Purchase order issued.")));
  }
  return card;
}

function renderRequests() {
  const visible = filterRequests(state, $("search").value, $("filter").value);
  $("requests").replaceChildren(...visible.map(requestCard));
  if (!visible.length) $("requests").append(element("p", "No requests match these filters.", "muted"));
}

function render() {
  $("request-form").hidden = role !== "requester";
  $("supplier-form").hidden = role !== "buyer";
  const select = $("supplier");
  const previous = select.value;
  const active = state.suppliers.filter(supplier => supplier.active);
  select.replaceChildren(...active.map(supplier => new Option(supplier.name, supplier.id)));
  if (active.some(supplier => String(supplier.id) === previous)) select.value = previous;
  $("request-form").querySelector("button").disabled = !active.length;
  $("suppliers").replaceChildren(...state.suppliers.map(supplier => {
    const row = element("li");
    row.append(element("span", supplier.active ? supplier.name : `${supplier.name} (inactive)`));
    if (role === "buyer") row.append(button(supplier.active ? "Deactivate" : "Reactivate", () => {
      perform({ type: "supplier-toggle", id: supplier.id }, "Supplier updated.");
    }));
    return row;
  }));
  $("totals").replaceChildren(...["Pending", "Approved", "Rejected", "Ordered"].map(status => {
    const group = element("div");
    group.append(element("dt", status), element("dd", String(state.requests.filter(request => request.status === status).length)));
    return group;
  }));
  $("history").replaceChildren(...state.history.map(event => {
    const row = element("li");
    const date = element("time", time.format(event.at), "muted");
    date.dateTime = new Date(event.at).toISOString();
    row.append(element("span", event.detail), element("span", ` ${event.role} · `, "muted"), date);
    return row;
  }));
  renderRequests();
}

$("role").addEventListener("change", event => {
  role = event.target.value;
  feedback("status", "");
  render();
});
$("search").addEventListener("input", renderRequests);
$("filter").addEventListener("change", renderRequests);
$("supplier-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (await perform({ type: "supplier-add", name: $("supplier-name").value }, "Supplier added.")) event.target.reset();
});
$("request-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (await perform({
    type: "request-add", title: $("title").value, supplier: Number($("supplier").value), amount: $("amount").value,
  }, "Request submitted.")) event.target.reset();
});
render();
