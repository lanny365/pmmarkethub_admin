import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../../../lib/config";
import { useLanguage } from "../../../context/LanguageContext";
import "./InventoryNotification.css";

// Stock at or below this is flagged as depleting ("gone below 5").
export const LOW_STOCK_THRESHOLD = 5;
// Payment terms show up this many days before their payment date.
const DUE_SOON_DAYS = 3;
// Recorded payments stay in the "Supplier paid" list for this many days.
const PAID_WINDOW_DAYS = 7;
const SEEN_PAID_KEY = "inventory.notifications.seenPaidIds";
// Approved warehouse-to-stock allocations stay in the "Moved to stock" list for this many days.
const MOVED_WINDOW_DAYS = 7;
const SEEN_MOVED_KEY = "inventory.notifications.seenMovedIds";

// Other inventory screens fire this after paying a supplier or editing stock so
// the bell refreshes immediately instead of waiting for the next poll.
export const INVENTORY_NOTIFICATIONS_REFRESH =
  "inventory-notifications:refresh";
export const refreshInventoryNotifications = () =>
  window.dispatchEvent(new Event(INVENTORY_NOTIFICATIONS_REFRESH));

const unwrapList = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.response)) return res.response;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.response?.data)) return res.response.data;
  return [];
};

// "2026-10-01" -> local midnight (new Date("2026-10-01") would be UTC midnight).
const parseLocalDate = (value) => {
  if (!value) return null;
  if (Array.isArray(value)) return new Date(value[0], value[1] - 1, value[2]);
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match)
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const dayDiff = (date) => Math.round((date - startOfToday()) / 86400000);

const formatMoney = (value) =>
  `₦${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const formatDate = (date) => (date ? date.toLocaleDateString("en-GB") : "N/A");

const readSeenIds = (key) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || "[]").map(String));
  } catch {
    return new Set();
  }
};

const writeSeenIds = (key, ids) => {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    // storage unavailable - read state just won't persist
  }
};

const InventoryNotificationBell = ({
  onPaySupplier,
  onUpdateStock,
  mobile = false,
}) => {
  const { t } = useLanguage();
  const wrapperRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dueTerms, setDueTerms] = useState([]);
  const [lowStocks, setLowStocks] = useState([]);
  const [paidList, setPaidList] = useState([]);
  const [seenPaidIds, setSeenPaidIds] = useState(() =>
    readSeenIds(SEEN_PAID_KEY),
  );
  const [movedList, setMovedList] = useState([]);
  const [seenMovedIds, setSeenMovedIds] = useState(() =>
    readSeenIds(SEEN_MOVED_KEY),
  );
  // Groups are collapsed to their header; only one is expanded at a time.
  const [openGroup, setOpenGroup] = useState(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    const [
      termsRes,
      paymentsRes,
      stocksRes,
      suppliersRes,
      movedRes,
      warehousesRes,
    ] = await Promise.allSettled([
      apiRequest("/admin/payment-terms", "GET"),
      apiRequest("/admin/supplier-payments", "GET"),
      apiRequest("/admin/stocks", "GET"),
      apiRequest("/users/suppliers", "GET"),
      apiRequest(
        "/users/warehouses/movements/by-type?type=STOCK_ALLOCATION",
        "GET",
      ),
      apiRequest("/admin/warehouses", "GET"),
    ]);
    const listOf = (result) =>
      result.status === "fulfilled" ? unwrapList(result.value) : [];
    const terms = listOf(termsRes);
    const payments = listOf(paymentsRes);
    const stocks = listOf(stocksRes);
    const suppliers = listOf(suppliersRes);
    const allocations = listOf(movedRes);
    const warehouses = listOf(warehousesRes);

    const supplierById = new Map(suppliers.map((s) => [String(s.id), s]));
    const supplierName = (id) => {
      const s = supplierById.get(String(id));
      return (
        s?.customerName ||
        s?.companyName ||
        s?.name ||
        `Supplier ${id ?? ""}`.trim()
      );
    };

    // Amount paid against each supplier invoice, so a settled term drops off.
    const paidByInvoice = new Map();
    payments.forEach((p) => {
      if (!p.invoiceNumber) return;
      const key = `${p.supplierId}|${p.invoiceNumber}`;
      paidByInvoice.set(
        key,
        (paidByInvoice.get(key) || 0) + Number(p.amountPaid || 0),
      );
    });

    const nextDue = terms
      .map((term) => {
        const dueDate = parseLocalDate(term.paymentDate);
        if (!dueDate) return null;
        const days = dayDiff(dueDate);
        if (days > DUE_SOON_DAYS) return null;
        const invoiceAmount = Number(term.invoiceAmount || 0);
        const paid =
          paidByInvoice.get(`${term.supplierId}|${term.invoiceNumber}`) || 0;
        const outstanding = invoiceAmount - paid;
        if (invoiceAmount > 0 && outstanding <= 0) return null;
        return {
          id: term.id,
          supplierId: term.supplierId,
          supplierName: supplierName(term.supplierId),
          supplierCode:
            supplierById.get(String(term.supplierId))?.supplierId || "",
          invoiceNumber: term.invoiceNumber,
          outstanding: invoiceAmount > 0 ? outstanding : 0,
          dueDate,
          days,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.days - b.days);

    const nextLow = stocks
      .filter(
        (s) => s.quantity != null && Number(s.quantity) < LOW_STOCK_THRESHOLD,
      )
      .map((s) => ({
        id: s.id,
        stockRef: s.stockRef || s.id,
        productName:
          s.productName ||
          s.product?.productName ||
          s.product?.name ||
          "Unnamed product",
        quantity: Number(s.quantity),
      }))
      .sort((a, b) => a.quantity - b.quantity);

    const paidSince = new Date(
      startOfToday().getTime() - PAID_WINDOW_DAYS * 86400000,
    );
    const nextPaid = payments
      .map((p) => ({
        id: p.id,
        supplierId: p.supplierId,
        supplierName: supplierName(p.supplierId),
        amountPaid: Number(p.amountPaid || 0),
        invoiceNumber: p.invoiceNumber,
        paymentMethod: p.paymentMethod,
        paidOn: parseLocalDate(p.createdAt) || parseLocalDate(p.paymentDate),
      }))
      .filter((p) => p.paidOn && p.paidOn >= paidSince)
      .sort((a, b) => b.paidOn - a.paidOn || b.id - a.id);

    // Warehouse-to-stock allocations only land in inventory once approved, so only
    // approved ones count as "moved". Product names come from the stock rows the
    // approval created/incremented; movements themselves only carry the product id.
    const stockByProductBranch = new Map();
    stocks.forEach((s) => {
      const productId = s.product?.id ?? s.productId;
      if (productId != null)
        stockByProductBranch.set(`${productId}|${s.branchId ?? ""}`, s);
    });
    const warehouseName = (id) =>
      warehouses.find((w) => String(w.id) === String(id))?.warehouseName ||
      `Warehouse ${id ?? ""}`.trim();
    const movedSince = new Date(
      startOfToday().getTime() - MOVED_WINDOW_DAYS * 86400000,
    );
    const nextMoved = allocations
      .filter((m) => m.approvalStatus === "APPROVED")
      .map((m) => {
        const stock = stockByProductBranch.get(
          `${m.productId}|${m.branchId ?? ""}`,
        );
        return {
          id: m.id,
          stockId: stock?.id,
          referenceNo: m.referenceNo,
          productName:
            stock?.productName ||
            stock?.product?.productName ||
            stock?.product?.name ||
            `Product ${m.productId}`,
          warehouseName: warehouseName(m.warehouseId),
          quantity: Number(m.quantityOut || 0),
          movedOn: parseLocalDate(m.approvedAt) || parseLocalDate(m.createdAt),
        };
      })
      .filter((m) => m.movedOn && m.movedOn >= movedSince)
      .sort((a, b) => b.movedOn - a.movedOn || b.id - a.id);

    setDueTerms(nextDue);
    setLowStocks(nextLow);
    setPaidList(nextPaid);
    setMovedList(nextMoved);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 60000);
    window.addEventListener(
      INVENTORY_NOTIFICATIONS_REFRESH,
      fetchNotifications,
    );
    return () => {
      clearInterval(timer);
      window.removeEventListener(
        INVENTORY_NOTIFICATIONS_REFRESH,
        fetchNotifications,
      );
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target))
        setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isOpen]);

  const unseenPaid = paidList.filter((p) => !seenPaidIds.has(String(p.id)));
  const unseenMoved = movedList.filter((m) => !seenMovedIds.has(String(m.id)));
  const total =
    dueTerms.length + lowStocks.length + unseenPaid.length + unseenMoved.length;

  const markPaidSeen = (ids) => {
    const next = new Set(seenPaidIds);
    ids.forEach((id) => next.add(String(id)));
    setSeenPaidIds(next);
    writeSeenIds(SEEN_PAID_KEY, next);
  };

  const markMovedSeen = (ids) => {
    const next = new Set(seenMovedIds);
    ids.forEach((id) => next.add(String(id)));
    setSeenMovedIds(next);
    writeSeenIds(SEEN_MOVED_KEY, next);
  };

  const toggle = () => {
    if (!isOpen) fetchNotifications();
    setIsOpen((prev) => !prev);
  };

  const handleDueClick = (item) => {
    setIsOpen(false);
    onPaySupplier?.({
      supplierId: item.supplierId,
      invoiceNumber: item.invoiceNumber,
      amount: item.outstanding,
    });
  };

  const handleLowStockClick = (item) => {
    setIsOpen(false);
    onUpdateStock?.(item.id);
  };

  const handlePaidClick = (item) => {
    markPaidSeen([item.id]);
    setIsOpen(false);
    onPaySupplier?.({ supplierId: item.supplierId });
  };

  const handleMovedClick = (item) => {
    markMovedSeen([item.id]);
    setIsOpen(false);
    if (item.stockId != null) onUpdateStock?.(item.stockId);
  };

  const toggleGroup = (key) =>
    setOpenGroup((prev) => (prev === key ? null : key));

  const groupHeader = (key, label, count, countClass, action = null) => (
    <div className="inv-notif-section-title">
      <button
        type="button"
        className="inv-notif-group-toggle"
        onClick={() => toggleGroup(key)}
        aria-expanded={openGroup === key}
      >
        <i
          className={`bi bi-chevron-${openGroup === key ? "down" : "right"}`}
        ></i>
        <span>{label}</span>
        <span className={`inv-notif-count ${countClass}`}>{count}</span>
      </button>
      {action}
    </div>
  );

  const dueLabel = (days) => {
    if (days < 0)
      return t("Overdue by {count} day(s)", { count: Math.abs(days) });
    if (days === 0) return t("Due today");
    return t("Due in {count} day(s)", { count: days });
  };

  return (
    <div
      className={`inv-notif-wrapper ${mobile ? "inv-notif-mobile" : ""}`}
      ref={wrapperRef}
    >
      <button
        type="button"
        className="inv-bell-btn"
        onClick={toggle}
        aria-label={t("Inventory notifications")}
        aria-expanded={isOpen}
      >
        <i className="bi bi-bell-fill"></i>
        {total > 0 && (
          <span className="inv-bell-badge">{total > 99 ? "99+" : total}</span>
        )}
      </button>

      {isOpen && (
        <div className="inv-notif-dropdown">
          <div className="inv-notif-header">
            <span>{t("Notifications")}</span>
            {loading && (
              <span className="inv-notif-loading">{t("Refreshing...")}</span>
            )}
          </div>

          <div className="inv-notif-body">
            <section className="inv-notif-section">
              {groupHeader(
                "moved",
                t("Moved to stock"),
                unseenMoved.length,
                "inv-notif-count-moved",
                unseenMoved.length > 0 && (
                  <button
                    type="button"
                    className="inv-notif-mark-read"
                    onClick={() => markMovedSeen(unseenMoved.map((m) => m.id))}
                  >
                    {t("Mark all read")}
                  </button>
                ),
              )}
              {openGroup === "moved" &&
                (movedList.length === 0 ? (
                  <p className="inv-notif-empty">
                    {t("No products moved from warehouse to stock")}
                  </p>
                ) : (
                  movedList.map((item) => (
                    <button
                      type="button"
                      key={`moved-${item.id}`}
                      className={`inv-notif-item ${
                        seenMovedIds.has(String(item.id)) ? "is-read" : ""
                      }`}
                      onClick={() => handleMovedClick(item)}
                    >
                      <span className="inv-notif-item-main">
                        <strong>{item.productName}</strong>
                        <small>
                          {t("Qty")}: {item.quantity} · {t("From")}{" "}
                          {item.warehouseName}
                        </small>
                        <small>
                          {t("Ref")}: {item.referenceNo || "N/A"}
                        </small>
                      </span>
                      <span className="inv-notif-tag is-moved">
                        {formatDate(item.movedOn)}
                      </span>
                    </button>
                  ))
                ))}
            </section>

            <section className="inv-notif-section">
              {groupHeader(
                "due",
                t("Supplier payment due"),
                dueTerms.length,
                "inv-notif-count-due",
              )}
              {openGroup === "due" &&
                (dueTerms.length === 0 ? (
                  <p className="inv-notif-empty">
                    {t("No supplier payments due")}
                  </p>
                ) : (
                  dueTerms.map((item) => (
                    <button
                      type="button"
                      key={`due-${item.id}`}
                      className="inv-notif-item"
                      onClick={() => handleDueClick(item)}
                    >
                      <span className="inv-notif-item-main">
                        <strong>{item.supplierName}</strong>
                        <small>
                          {t("Invoice")} {item.invoiceNumber || "N/A"}
                          {item.outstanding > 0
                            ? ` · ${formatMoney(item.outstanding)}`
                            : ""}
                        </small>
                        <small>
                          {t("Payment date")}: {formatDate(item.dueDate)}
                        </small>
                      </span>
                      <span
                        className={`inv-notif-tag ${item.days < 0 ? "is-overdue" : "is-due"}`}
                      >
                        {dueLabel(item.days)}
                      </span>
                    </button>
                  ))
                ))}
            </section>

            <section className="inv-notif-section">
              {groupHeader(
                "low",
                t("Stock depletion"),
                lowStocks.length,
                "inv-notif-count-low",
              )}
              {openGroup === "low" &&
                (lowStocks.length === 0 ? (
                  <p className="inv-notif-empty">{t("No low stock items")}</p>
                ) : (
                  lowStocks.map((item) => (
                    <button
                      type="button"
                      key={`low-${item.id}`}
                      className="inv-notif-item"
                      onClick={() => handleLowStockClick(item)}
                    >
                      <span className="inv-notif-item-main">
                        <strong>{item.productName}</strong>
                        <small>
                          {t("Stock ref")}: {item.stockRef}
                        </small>
                      </span>
                      <span className="inv-notif-tag is-low">
                        {t("Qty")}: {item.quantity}
                      </span>
                    </button>
                  ))
                ))}
            </section>

            <section className="inv-notif-section">
              {groupHeader(
                "paid",
                t("Supplier paid"),
                unseenPaid.length,
                "inv-notif-count-paid",
                unseenPaid.length > 0 && (
                  <button
                    type="button"
                    className="inv-notif-mark-read"
                    onClick={() => markPaidSeen(unseenPaid.map((p) => p.id))}
                  >
                    {t("Mark all read")}
                  </button>
                ),
              )}
              {openGroup === "paid" &&
                (paidList.length === 0 ? (
                  <p className="inv-notif-empty">
                    {t("No recent supplier payments")}
                  </p>
                ) : (
                  paidList.map((item) => (
                    <button
                      type="button"
                      key={`paid-${item.id}`}
                      className={`inv-notif-item ${
                        seenPaidIds.has(String(item.id)) ? "is-read" : ""
                      }`}
                      onClick={() => handlePaidClick(item)}
                    >
                      <span className="inv-notif-item-main">
                        <strong>{item.supplierName}</strong>
                        <small>
                          {formatMoney(item.amountPaid)}
                          {item.paymentMethod
                            ? ` · ${item.paymentMethod.replace(/_/g, " ")}`
                            : ""}
                          {item.invoiceNumber ? ` · ${item.invoiceNumber}` : ""}
                        </small>
                      </span>
                      <span className="inv-notif-tag is-paid">
                        {formatDate(item.paidOn)}
                      </span>
                    </button>
                  ))
                ))}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryNotificationBell;
