export const roles = ["requester", "approver", "buyer"];
export const emptyState = { suppliers: [], requests: [], history: [] };

function label(value, max) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > max || /[\p{Cc}]/u.test(text)) {
    throw new Error(`Enter text between 1 and ${max} characters.`);
  }
  return text;
}

export function parseAmount(value) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(value)) {
    throw new Error("Enter an amount from 0.01 to 99,999,999.99 with up to two decimal places.");
  }
  const [major, fraction = ""] = value.split(".");
  const amount = Number(major) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount === 0) throw new Error("Enter a positive amount.");
  return amount;
}

const requireRole = (role, expected) => {
  if (role !== expected) throw new Error(`This action requires the ${expected} role.`);
};

export function applyAction(state, action) {
  if (!action || !roles.includes(action.role)) throw new Error("Choose a sample role.");
  if (!Number.isFinite(action.at) || Number.isNaN(new Date(action.at).valueOf())) throw new Error("Invalid action timestamp.");
  let { suppliers, requests } = state;
  let detail;

  switch (action.type) {
    case "supplier-add": {
      requireRole(action.role, "buyer");
      const name = label(action.name, 60);
      if (suppliers.some(supplier => supplier.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("A supplier with that name already exists.");
      }
      suppliers = [...suppliers, { id: suppliers.length + 1, name, active: true }];
      detail = `Added supplier ${name}.`;
      break;
    }
    case "supplier-toggle": {
      requireRole(action.role, "buyer");
      const supplier = suppliers.find(item => item.id === action.id);
      if (!supplier) throw new Error("Supplier does not exist.");
      suppliers = suppliers.map(item => item.id === supplier.id ? { ...item, active: !item.active } : item);
      detail = `${supplier.active ? "Deactivated" : "Reactivated"} supplier ${supplier.name}.`;
      break;
    }
    case "request-add": {
      requireRole(action.role, "requester");
      const supplier = suppliers.find(item => item.id === action.supplier && item.active);
      if (!supplier) throw new Error("Select an active supplier.");
      const id = requests.length + 1;
      requests = [...requests, {
        id, title: label(action.title, 100), supplier: supplier.id, minor: parseAmount(action.amount),
        status: "Pending", reason: "", order: null,
      }];
      detail = `Submitted request PR-${id}.`;
      break;
    }
    case "approve":
    case "reject":
    case "order": {
      const request = requests.find(item => item.id === action.id);
      if (!request) throw new Error("Purchase request does not exist.");
      const ordering = action.type === "order";
      requireRole(action.role, ordering ? "buyer" : "approver");
      if (request.status !== (ordering ? "Approved" : "Pending")) {
        throw new Error(`This action is unavailable for a request marked ${request.status.toLowerCase()}.`);
      }
      if (ordering && !suppliers.some(item => item.id === request.supplier && item.active)) {
        throw new Error("Reactivate the supplier before issuing the order.");
      }
      const status = ordering ? "Ordered" : action.type === "approve" ? "Approved" : "Rejected";
      const order = ordering ? `PO-${request.id}` : null;
      const reason = action.type === "reject" ? label(action.reason, 140) : "";
      requests = requests.map(item => item.id === request.id ? { ...item, status, order, reason } : item);
      detail = order ? `Issued ${order} for PR-${request.id}.` : `${status} PR-${request.id}.`;
      break;
    }
    default:
      throw new Error("Unknown procurement action.");
  }
  return { suppliers, requests, history: [{ at: action.at, role: action.role, detail }, ...state.history] };
}

export function replay(actions) {
  if (!Array.isArray(actions) || actions.length > 500) throw new Error("Invalid sample activity log.");
  return actions.reduce(applyAction, emptyState);
}

export function filterRequests(state, query, status) {
  const term = query.trim().toLowerCase();
  const suppliers = new Map(state.suppliers.map(supplier => [supplier.id, supplier.name]));
  return state.requests.filter(request => (!status || request.status === status) &&
    [request.title, suppliers.get(request.supplier), `PR-${request.id}`, request.order ?? ""]
      .some(value => value.toLowerCase().includes(term)));
}
