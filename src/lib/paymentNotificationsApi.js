import { apiRequest } from "./config";

const unwrap = (payload) => payload?.response ?? payload?.data ?? payload;

export const PAYMENT_STATUSES = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "REFUNDED",
  "CANCELLED",
];

export const fetchPaymentNotifications = async ({ page = 0, size = 20, status = "" } = {}) => {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) params.set("status", status);
  const result = unwrap(await apiRequest(`/payments/admin/notifications?${params}`));
  return {
    rows: Array.isArray(result?.content) ? result.content : [],
    totalPages: Math.max(1, Number(result?.totalPages) || 1),
  };
};

export const fetchPaymentNotification = async (id) =>
  unwrap(await apiRequest(`/payments/admin/notifications/${encodeURIComponent(id)}`));

export const formatNaira = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(
    Number(value) || 0
  );

export const formatDateTime = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
};

// "COMPLETED" -> "Payment completed"
export const paymentTitle = ({ status, installment } = {}) =>
  `${installment ? "Installment payment" : "Payment"} ${String(status || "").toLowerCase()}`.trim();
