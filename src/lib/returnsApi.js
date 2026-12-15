import { apiRequest } from "./config";

// Backend: ReturnRequestController @ /api/returns
const RETURN_ENDPOINT = "/returns";

const unwrap = (payload) => payload?.response ?? payload?.data ?? payload;

// ReturnRequestController reports rule violations as a 4xx inside an HTTP 200 body,
// so a resolved request isn't necessarily a successful one.
const assertOk = (response, fallbackMessage) => {
  if (Number(response?.status) >= 300) {
    throw new Error(response?.message || fallbackMessage);
  }
};

const toArray = (payload) => {
  const data = unwrap(payload);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.content)) return data.content;
  return [];
};

// --- Enum mapping (frontend display labels <-> backend enums) ---
export const toBackendReturnMethod = (value = "") =>
  /pickup/i.test(value) ? "PICKUP" : "DELIVERY";

export const toBackendRefundMethod = (value = "") =>
  /exchange|replacement|other/i.test(value)
    ? "RECEIVE_OTHER_PRODUCT"
    : "RECEIVE_SIMILAR_PRODUCT";

const STATUS_TO_BACKEND = {
  Pending: "PENDING",
  Approved: "APPROVED",
  Rejected: "REJECTED",
  "Picked up": "PROCESSING",
  Refunded: "COMPLETED",
  Completed: "COMPLETED",
  Restored: "RESTORED",
};

const STATUS_TO_DISPLAY = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROCESSING: "Picked up",
  COMPLETED: "Completed",
  RESTORED: "Restored",
};

const REFUND_METHOD_LABELS = {
  RECEIVE_OTHER_PRODUCT: "Exchange for another product",
  RECEIVE_SIMILAR_PRODUCT: "Similar product / refund",
};

export const toBackendReturnStatus =(status = "") => STATUS_TO_BACKEND[status] || "PENDING";
export const toDisplayReturnStatus = (status = "") =>
  STATUS_TO_DISPLAY[String(status || "").toUpperCase()] || "Pending";

// Map a persisted return into the shape the UI table expects.
export const normalizeReturnRequest = (row = {}) => ({
  id: row.id,
  orderId: row.salesOrderId ?? row.orderId ?? "",
  referenceNo: row.referenceNo || "",
  customerName: row.customerName || "",
  reason: row.reason || "",
  productName: row.replacementProductName || row.productName || "",
  status: toDisplayReturnStatus(row.status),
  adminComment: row.adminNotes || "",
  createdAt: row.createdAt || row.reviewedAt || "",
  notifications: {},
  restorationReceivedAt: row.restorationReceivedAt || "",
  restorationCompletedAt: row.restorationCompletedAt || "",
  restorationDescription: row.restorationDescription || "",
  refundMethod: REFUND_METHOD_LABELS[row.refundMethod] || row.refundMethod || "",
  exchange: row.replacementSalesOrderId
    ? {
        replacementSalesOrderId: row.replacementSalesOrderId,
        replacementProductName: row.replacementProductName || "",
        quantity: row.replacementQuantity || 1,
        creditAmount: Number(row.creditAmount || 0),
        replacementAmount: Number(row.replacementAmount || 0),
        difference: Number(row.priceDifference || 0),
        topUpMethod: row.topUpMethod || "",
        topUpAmount: Number(row.topUpAmount || 0),
        walletRefundAmount: Number(row.walletRefundAmount || 0),
        exchangedAt: row.exchangedAt || "",
      }
    : null,
  raw: row,
});

// Returns that may be settled by exchanging for another product (see ReturnExchangeService).
export const isExchangeable = (request) =>
  Boolean(request) && !request.exchange && ["Approved", "Picked up"].includes(request.status);

export const EXCHANGE_TOP_UP_METHODS = [
  { value: "CASH", label: "Cash / transfer at counter" },
  { value: "WALLET", label: "Customer wallet" },
  { value: "PAYSTACK", label: "Paystack" },
];

// Credit, new price and the difference for exchanging a return for `productId`.
export const quoteExchange = async (id, productId, quantity = 1) => {
  const payload = await apiRequest(
    `${RETURN_ENDPOINT}/${id}/exchange/quote?productId=${encodeURIComponent(productId)}&quantity=${quantity}`,
    "GET",
  );
  return unwrap(payload) || {};
};

// Completes an exchange whose top-up (if any) is cash/transfer or wallet.
export const completeExchange = async (id, body) => {
  const response = await apiRequest(`${RETURN_ENDPOINT}/${id}/exchange`, "POST", body);
  return normalizeReturnRequest(unwrap(response) || {});
};

export const verifyExchangePaystack = async (reference) => {
  const payload = await apiRequest(
    `${RETURN_ENDPOINT}/exchange/paystack/verify/${encodeURIComponent(reference)}`,
    "GET",
  );
  return unwrap(payload) || {};
};

// Collects the exchange top-up through Paystack in a popup, polling the server while it is
// open and once more after it closes - the popup closing alone says nothing about payment.
export const payExchangeTopUpViaPaystack = async (id, body) => {
  const callbackUrl = `${window.location.origin}/orders/returns/exchange/callback`;
  const init = unwrap(
    await apiRequest(`${RETURN_ENDPOINT}/${id}/exchange/paystack/initialize`, "POST", { ...body, callbackUrl }),
  ) || {};
  if (!init.authorizationUrl) {
    throw new Error("Could not start Paystack payment. Please try again.");
  }

  const popup = window.open(
    init.authorizationUrl,
    "paystack_exchange",
    "width=520,height=720,menubar=no,toolbar=no,location=yes,status=no",
  );
  if (!popup) {
    throw new Error("Please allow popups for this site to pay via Paystack.");
  }

  const check = async () => {
    try {
      return await verifyExchangePaystack(init.reference);
    } catch {
      return null;
    }
  };

  let result = null;
  await new Promise((resolve) => {
    let polls = 0;
    const interval = setInterval(async () => {
      polls += 1;
      if (popup.closed) {
        clearInterval(interval);
        resolve();
        return;
      }
      if (polls % 4 === 0) {
        const outcome = await check();
        if (outcome?.status === "success") {
          result = outcome;
          clearInterval(interval);
          popup.close();
          resolve();
        }
      }
    }, 1200);
  });

  if (!result) result = await check();
  return {
    reference: init.reference,
    settled: result?.status === "success",
    message: result?.message || "Payment window closed before the payment was confirmed.",
    request: result?.returnRequest ? normalizeReturnRequest(result.returnRequest) : null,
  };
};

export const fetchReturns = async () => {
  const payload = await apiRequest(`${RETURN_ENDPOINT}?size=200`, "GET");
  return toArray(payload).map(normalizeReturnRequest);
};

export const createReturnRequest = async (payload) => {
  const response = await apiRequest(RETURN_ENDPOINT, "POST", payload);
  assertOk(response, "Unable to submit return request.");
  return normalizeReturnRequest(unwrap(response) || {});
};

export const updateReturnStatus = async (id, { status, adminNotes, reviewedBy } = {}) => {
  const response = await apiRequest(`${RETURN_ENDPOINT}/${id}/status`, "PUT", {
    status: toBackendReturnStatus(status),
    adminNotes: adminNotes || "",
    reviewedBy: reviewedBy != null ? Number(reviewedBy) : null,
  });
  assertOk(response, "Unable to update return status.");
  return normalizeReturnRequest(unwrap(response) || {});
};

export const restoreReturnRequest = async (id, { receivedAt, completedAt, description } = {}) => {
  const response = await apiRequest(`${RETURN_ENDPOINT}/${id}/restore`, "PUT", {
    restorationReceivedAt: receivedAt,
    restorationCompletedAt: completedAt,
    restorationDescription: description,
  });
  assertOk(response, "Unable to record restoration.");
  return normalizeReturnRequest(unwrap(response) || {});
};
