import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BranchBadge from "../../shared/BranchBadge";
import "./Reminder.css";
import { apiRequest } from "../../../lib/config";
import headerLogo from "../../../assets/images/PMlogo.png";
import fallbackLogo from "../../../assets/images/Flogo.png";

// Must match the backend ReminderType enum - any other value is rejected with a 400.
const REMINDER_TYPES = [
  "PAYMENT_DUE",
  "PAYMENT_OVERDUE",
  "FINAL_WARNING",
];

const OWING_REMINDER_TYPES = new Set(["PAYMENT_OVERDUE", "FINAL_WARNING"]);

const asArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.content)) return response.data.content;
  if (Array.isArray(response?.data?.rows)) return response.data.rows;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.response)) return response.response;
  if (Array.isArray(response?.response?.data)) return response.response.data;
  if (Array.isArray(response?.content)) return response.content;
  if (Array.isArray(response?.response?.content)) return response.response.content;
  if (Array.isArray(response?.payload)) return response.payload;
  if (Array.isArray(response?.result)) return response.result;
  if (Array.isArray(response?.result?.content)) return response.result.content;
  return [];
};

const normalizeReminder = (item) => ({
  id: item?.id || item?.reminderId || item?.notificationId || `${Date.now()}-${Math.random()}`,
  recipientId: item?.recipientId || item?.customerId || item?.customer?.id || "",
  recipientName: item?.recipientName || item?.customerName || item?.customer?.name || "N/A",
  recipientEmail: item?.recipientEmail || item?.customerEmail || item?.email || "N/A",
  recipientPhone: item?.recipientPhone || item?.phoneNumber || "",
  reminderType: item?.reminderType || item?.notificationType || item?.type || "PAYMENT_DUE",
  message: item?.message || item?.notes || "",
  notes: item?.notes || "",
  scheduledDate: item?.scheduledDate || item?.dueDate || item?.nextRepayment || "",
  sentDate: item?.sentDate || item?.updatedAt || "",
  raw: item,
});

// One unpaid installment from GET /admin/reminders/installments-due.
const normalizeInstallmentDue = (item, index) => ({
  installmentId: item?.installmentId ?? `installment-${index}`,
  customerName: item?.customerName || "N/A",
  customerEmail: item?.customerEmail || "",
  customerPhone: item?.customerPhone || "",
  orderReference: item?.orderReference || "-",
  installmentNumber: item?.installmentNumber,
  numberOfInstallments: item?.numberOfInstallments,
  outstanding: Number(item?.outstanding ?? item?.amountDue ?? 0),
  dueDate: item?.dueDate || "",
  daysToDue: Number(item?.daysToDue),
  status: item?.status || "",
});

const formatMoney = (value) =>
  `₦${Number(value || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB");
};

const dueLabel = (days) => {
  if (!Number.isFinite(days)) return "-";
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  return `In ${days} day${days === 1 ? "" : "s"}`;
};

const formatDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-GB");
};

const timelineLabel = (days) => {
  const value = Number(days);
  if (value === 7) return "one week";
  if (value === 3) return "three days";
  if (value === 2) return "two days";
  if (value === 1) return "one day";
  return `${value} days`;
};

const buildAutoMessage = (form) => {
  const dueText = timelineLabel(form.days);
  const typeText = String(form.reminderType || "PAYMENT_DUE").replaceAll("_", " ").toLowerCase();
  return `Dear customer, this is a ${typeText} reminder. Your repayment is due in ${dueText}. Please make your payment on time to avoid penalties. Thank you.`;
};

const normalizeCustomer = (item, index) => ({
  id: item?.id || item?.customerId || item?.customerID || `customer-${index}`,
  name:
    item?.name ||
    item?.fullName ||
    `${item?.firstName || ""} ${item?.surname || item?.lastName || ""}`.trim() ||
    "Unknown Customer",
  email: item?.email || item?.customerEmail || "",
  phoneNumber: item?.phoneNumber || item?.phone || item?.mobileNumber || "",
  accountNumber: item?.accountNumber || item?.accountNo || "",
});

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Rendering thousands of rows makes the dropdown sluggish; typing narrows the list.
const MAX_VISIBLE_OPTIONS = 200;

// Dropdown of every customer email with checkboxes; selected ones show as chips.
// An address that isn't on record can still be typed and added with Enter or a comma.
const EmailMultiSelect = ({ customers, selected, onChange, loading }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const selectedSet = useMemo(() => new Set(selected.map((email) => email.toLowerCase())), [selected]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      [customer.email, customer.name, customer.phoneNumber, customer.accountNumber]
        .some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [customers, query]);

  const visible = filtered.slice(0, MAX_VISIBLE_OPTIONS);

  const toggle = (email) => {
    if (selectedSet.has(email.toLowerCase())) {
      onChange(selected.filter((item) => item.toLowerCase() !== email.toLowerCase()));
    } else {
      onChange([...selected, email]);
    }
  };

  const addTyped = () => {
    const email = query.trim().replace(/[,;]+$/, "");
    if (!EMAIL_PATTERN.test(email)) return;
    if (!selectedSet.has(email.toLowerCase())) onChange([...selected, email]);
    setQuery("");
  };

  const selectAllFiltered = () => {
    const additions = filtered.map((customer) => customer.email).filter((email) => !selectedSet.has(email.toLowerCase()));
    onChange([...selected, ...additions]);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === "," || event.key === ";") {
      event.preventDefault();
      addTyped();
    } else if (event.key === "Backspace" && !query && selected.length) {
      onChange(selected.slice(0, -1));
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="reminder-email-multi" ref={wrapRef}>
      <div
        className={`reminder-email-multi-control${open ? " open" : ""}`}
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
      >
        {selected.map((email) => (
          <span key={email} className="reminder-email-chip">
            {email}
            <button
              type="button"
              aria-label={`Remove ${email}`}
              onClick={(event) => {
                event.stopPropagation();
                toggle(email);
              }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={selected.length ? "" : "Select or search customer emails..."}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      {open && (
        <div className="reminder-email-multi-menu">
          <div className="reminder-email-multi-toolbar">
            <small>
              {loading
                ? "Loading customer emails..."
                : `${selected.length} selected · ${filtered.length} match${filtered.length === 1 ? "" : "es"}`}
            </small>
            <div>
              <button type="button" onClick={selectAllFiltered} disabled={!filtered.length}>
                Select all{query.trim() ? " matches" : ""}
              </button>
              <button type="button" onClick={() => onChange([])} disabled={!selected.length}>
                Clear
              </button>
            </div>
          </div>

          {EMAIL_PATTERN.test(query.trim()) && !selectedSet.has(query.trim().toLowerCase())
            && !customers.some((customer) => customer.email.toLowerCase() === query.trim().toLowerCase()) && (
            <div className="reminder-email-multi-option" onMouseDown={(event) => event.preventDefault()} onClick={addTyped}>
              <span className="reminder-email-multi-text">
                <strong>Add "{query.trim()}"</strong>
                <small>Not on record - press Enter to add</small>
              </span>
            </div>
          )}

          {visible.map((customer) => {
            const checked = selectedSet.has(customer.email.toLowerCase());
            return (
              <div
                key={customer.email}
                className={`reminder-email-multi-option${checked ? " checked" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggle(customer.email)}
              >
                <input type="checkbox" checked={checked} readOnly tabIndex={-1} />
                <span className="reminder-email-multi-text">
                  <strong>{customer.email}</strong>
                  <small>
                    {customer.name}
                    {customer.phoneNumber ? ` · ${customer.phoneNumber}` : ""}
                  </small>
                </span>
              </div>
            );
          })}

          {!loading && filtered.length === 0 && (
            <div className="reminder-email-multi-empty">No customer email matches "{query.trim()}".</div>
          )}
          {filtered.length > MAX_VISIBLE_OPTIONS && (
            <div className="reminder-email-multi-empty">
              Showing {MAX_VISIBLE_OPTIONS} of {filtered.length} - type to narrow the list.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Reminder = () => {
  const navigate = useNavigate();
  const [logoSrc, setLogoSrc] = useState(headerLogo);

  const [activeTab, setActiveTab] = useState("REPORT");
  const [sentReminders, setSentReminders] = useState([]);
  const [pendingReminders, setPendingReminders] = useState([]);
  const [installmentsDue, setInstallmentsDue] = useState([]);
  const [reportFilter, setReportFilter] = useState("OWING");

  const [loading, setLoading] = useState(false);
  const [sendingKey, setSendingKey] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [singleForm, setSingleForm] = useState({
    sendMailTo: "",
    phoneNumber: "",
    subject: "INSTALLMENT REMINDER",
    compose: "",
    days: "7",
    reminderType: "PAYMENT_DUE",
    autoMessage: false,
  });

  const [multipleForm, setMultipleForm] = useState({
    multipleMailTo: [],
    multipleSubject: "INSTALLMENT REMINDER",
    multipleCompose: "",
    days: "7",
    multipleReminderType: "PAYMENT_DUE",
  });
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [selectedCustomerInfo, setSelectedCustomerInfo] = useState(null);
  const [allCustomers, setAllCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  // Every customer with an email, for the MULTIPLE MAIL dropdown.
  const fetchAllCustomers = async () => {
    setLoadingCustomers(true);
    try {
      const response = await apiRequest("/admin/customers", "GET");
      const list = asArray(response).map(normalizeCustomer).filter((customer) => customer.email);
      const deduped = Array.from(new Map(list.map((customer) => [customer.email.toLowerCase(), customer])).values());
      deduped.sort((a, b) => a.email.localeCompare(b.email));
      setAllCustomers(deduped);
    } catch {
      setAllCustomers([]);
    } finally {
      setLoadingCustomers(false);
    }
  };

  const customersByEmail = useMemo(
    () => new Map(allCustomers.map((customer) => [customer.email.toLowerCase(), customer])),
    [allCustomers]
  );

  const fetchSentReminders = async () => {
    const response = await apiRequest("/admin/reminders/sent", "GET");
    setSentReminders(asArray(response).map(normalizeReminder));
  };

  const fetchPendingReminders = async () => {
    const response = await apiRequest("/admin/reminders/pending", "GET");
    setPendingReminders(asArray(response).map(normalizeReminder));
  };

  // Unpaid installments due within a week, overdue ones included - the real repayment
  // schedule the report cards and the DUE tab are built from.
  const fetchInstallmentsDue = async () => {
    const response = await apiRequest("/admin/reminders/installments-due?withinDays=7", "GET");
    setInstallmentsDue(asArray(response).map(normalizeInstallmentDue));
  };

  const fetchAll = async () => {
    setLoading(true);
    setError("");
    const results = await Promise.allSettled([
      fetchSentReminders(),
      fetchPendingReminders(),
      fetchInstallmentsDue(),
    ]);

    const failed = results.filter((result) => result.status === "rejected");
    if (failed.length > 0) {
      const firstError = failed[0]?.reason;
      const code = firstError?.code || firstError?.status || "";
      if (code === 403) {
        setError("Some reminder endpoints are not permitted (403). Showing available data.");
      } else {
        setError(firstError?.message || "Failed to load some reminder data.");
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    fetchAllCustomers();
  }, []);

  useEffect(() => {
    if (activeTab !== "COMPOSE") return undefined;

    const query = singleForm.sendMailTo.trim();
    if (!query) {
      setCustomerSuggestions([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setSearchingCustomers(true);
      try {
        const response = await apiRequest(`/admin/customers/search?query=${encodeURIComponent(query)}`, "GET");
        const list = asArray(response).map(normalizeCustomer).filter((customer) => customer.email);
        const deduped = Array.from(new Map(list.map((customer) => [customer.email.toLowerCase(), customer])).values());
        setCustomerSuggestions(deduped.slice(0, 8));
      } catch {
        setCustomerSuggestions([]);
      } finally {
        setSearchingCustomers(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [singleForm.sendMailTo, activeTab]);

  // Customers with an installment past its due date.
  const owingEmailSet = useMemo(
    () =>
      new Set(
        installmentsDue
          .filter((item) => item.daysToDue < 0)
          .map((item) => item.customerEmail.toLowerCase())
          .filter(Boolean)
      ),
    [installmentsDue]
  );

  // DUE tab: installments due today or already overdue.
  const dueNow = useMemo(() => installmentsDue.filter((item) => item.daysToDue <= 0), [installmentsDue]);

  const reportRows = useMemo(() => {
    const dueIn = (days) => installmentsDue.filter((item) => item.daysToDue === days);

    const sentToOwing = sentReminders.filter((item) => {
      const email = String(item.recipientEmail || "").toLowerCase();
      return OWING_REMINDER_TYPES.has(item.reminderType) || owingEmailSet.has(email);
    });

    return [
      { key: "OWING", label: "Sent Mail To Owing Customers", kind: "REMINDER", data: sentToOwing },
      { key: "ONE_WEEK", label: "Reminder: One Week To Due", kind: "INSTALLMENT", data: dueIn(7) },
      { key: "THREE_DAYS", label: "Reminder: Three Days To Due", kind: "INSTALLMENT", data: dueIn(3) },
      { key: "TWO_DAYS", label: "Reminder: Two Days To Due", kind: "INSTALLMENT", data: dueIn(2) },
      { key: "ONE_DAY", label: "Reminder: A Day To Due", kind: "INSTALLMENT", data: dueIn(1) },
    ];
  }, [installmentsDue, sentReminders, owingEmailSet]);

  const selectedReport = reportRows.find((row) => row.key === reportFilter) || reportRows[0];

  const clearAlerts = () => {
    setTimeout(() => {
      setError("");
      setSuccess("");
    }, 2500);
  };

  const createReminder = async (payload) => {
    await apiRequest("/admin/reminders", "POST", payload);
  };

  const handleSendSingle = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (!singleForm.sendMailTo.trim()) {
        throw new Error("Recipient email is required.");
      }

      const finalMessage = singleForm.autoMessage
        ? buildAutoMessage(singleForm)
        : (singleForm.compose || singleForm.subject);
      const pickedCustomer = selectedCustomerInfo
        && selectedCustomerInfo.email.toLowerCase() === singleForm.sendMailTo.trim().toLowerCase()
        ? selectedCustomerInfo
        : null;
      const recipientId = Number(pickedCustomer?.id);

      // The timeline only shapes the message wording; the mail itself goes out now.
      await createReminder({
        message: finalMessage,
        subject: singleForm.subject,
        sendNow: true,
        recipientType: "CUSTOMER",
        recipientName: pickedCustomer?.name || singleForm.sendMailTo.split("@")[0] || "Customer",
        recipientEmail: singleForm.sendMailTo.trim(),
        recipientId: Number.isFinite(recipientId) ? recipientId : 0,
        recipientPhone: singleForm.phoneNumber || pickedCustomer?.phoneNumber || "",
        notes: finalMessage,
        reminderType: singleForm.reminderType,
      });

      setSuccess("Reminder mail sent successfully.");
      setSingleForm((prev) => ({
        ...prev,
        sendMailTo: "",
        phoneNumber: "",
        compose: "",
        autoMessage: false,
      }));
      setSelectedCustomerInfo(null);
      setCustomerSuggestions([]);
      await fetchAll();
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to send reminder mail.");
      clearAlerts();
    } finally {
      setLoading(false);
    }
  };

  const handleSendMultiple = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const emails = Array.from(new Set(multipleForm.multipleMailTo.map((item) => item.trim()).filter(Boolean)));

      if (!emails.length) {
        throw new Error("Select at least one email for multiple reminder.");
      }
      const invalid = emails.filter((email) => !EMAIL_PATTERN.test(email));
      if (invalid.length) {
        throw new Error(`Invalid email address: ${invalid.join(", ")}`);
      }

      const message =
        multipleForm.multipleCompose.trim() ||
        buildAutoMessage({ days: multipleForm.days, reminderType: multipleForm.multipleReminderType });

      const results = await Promise.allSettled(
        emails.map((email) => {
          const customer = customersByEmail.get(email.toLowerCase());
          const recipientId = Number(customer?.id);
          return createReminder({
            message,
            subject: multipleForm.multipleSubject,
            sendNow: true,
            recipientType: "CUSTOMER",
            recipientName: customer?.name || email.split("@")[0] || "Customer",
            recipientEmail: email,
            recipientId: Number.isFinite(recipientId) ? recipientId : 0,
            recipientPhone: customer?.phoneNumber || "",
            notes: message,
            reminderType: multipleForm.multipleReminderType,
          });
        })
      );

      const failedEmails = emails.filter((_, index) => results[index].status === "rejected");
      const sentCount = emails.length - failedEmails.length;
      await fetchAll();

      if (failedEmails.length) {
        // Failed ones are kept under PENDING so they can be retried with "Send Now".
        setMultipleForm((prev) => ({ ...prev, multipleMailTo: failedEmails }));
        throw new Error(
          `Sent to ${sentCount} of ${emails.length}. Failed: ${failedEmails.join(", ")} (kept under Pending).`
        );
      }

      setSuccess(`Reminder sent to ${sentCount} customer${sentCount === 1 ? "" : "s"}.`);
      setMultipleForm((prev) => ({ ...prev, multipleMailTo: [], multipleCompose: "" }));
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to send multiple reminders.");
      clearAlerts();
    } finally {
      setLoading(false);
    }
  };

  const sendPendingNow = async (id) => {
    setSendingKey(`reminder-${id}`);
    setError("");
    try {
      await apiRequest(`/admin/reminders/${id}/send`, "POST");
      setSuccess("Reminder mail sent.");
      await fetchAll();
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to send reminder.");
      clearAlerts();
    } finally {
      setSendingKey("");
    }
  };

  const sendInstallmentReminder = async (row) => {
    if (!row.customerEmail) {
      setError(`${row.customerName} has no email address on record.`);
      clearAlerts();
      return;
    }
    setSendingKey(`installment-${row.installmentId}`);
    setError("");
    try {
      await apiRequest(`/admin/reminders/installments/${row.installmentId}/send`, "POST", {});
      setSuccess(`Reminder sent to ${row.customerName} (${row.customerEmail}).`);
      await fetchAll();
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to send installment reminder.");
      clearAlerts();
    } finally {
      setSendingKey("");
    }
  };

  const markAsSent = async (id) => {
    setLoading(true);
    setError("");
    try {
      await apiRequest(`/admin/reminders/${id}/mark-sent`, "PUT");
      setSuccess("Reminder marked as sent.");
      await fetchAll();
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to mark reminder as sent.");
      clearAlerts();
    } finally {
      setLoading(false);
    }
  };

  const deleteReminder = async (id) => {
    if (!window.confirm("Delete this reminder?")) return;
    setLoading(true);
    setError("");
    try {
      await apiRequest(`/admin/reminders/${id}`, "DELETE");
      setSuccess("Reminder deleted.");
      await fetchAll();
      clearAlerts();
    } catch (err) {
      setError(err?.message || "Failed to delete reminder.");
      clearAlerts();
    } finally {
      setLoading(false);
    }
  };

  const renderReminderTable = (rows, mode) => (
    <div className="reminder-standard-table-wrap">
      <table className="reminder-standard-table">
        <thead>
          <tr>
            <th>S/N</th>
            <th>Recipient</th>
            <th>Email</th>
            <th>Type</th>
            <th>Scheduled</th>
            <th>Sent</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan="7" className="reminder-standard-empty">No records found.</td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={row.id}>
                <td>{index + 1}</td>
                <td>{row.recipientName}</td>
                <td>{row.recipientEmail}</td>
                <td>{row.reminderType}</td>
                <td>{formatDateTime(row.scheduledDate)}</td>
                <td>{formatDateTime(row.sentDate)}</td>
                <td>
                  <div className="reminder-standard-actions">
                    {mode === "PENDING" && (
                      <>
                        <button
                          type="button"
                          onClick={() => sendPendingNow(row.id)}
                          disabled={loading || Boolean(sendingKey)}
                        >
                          {sendingKey === `reminder-${row.id}` ? "Sending..." : "Send Now"}
                        </button>
                        <button type="button" onClick={() => markAsSent(row.id)} disabled={loading}>
                          Mark Sent
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => deleteReminder(row.id)} disabled={loading}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderInstallmentTable = (rows) => (
    <div className="reminder-standard-table-wrap">
      <table className="reminder-standard-table">
        <thead>
          <tr>
            <th>S/N</th>
            <th>Customer</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Order</th>
            <th>Installment</th>
            <th>Outstanding</th>
            <th>Due Date</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan="10" className="reminder-standard-empty">No records found.</td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={row.installmentId}>
                <td>{index + 1}</td>
                <td>{row.customerName}</td>
                <td>{row.customerEmail || "-"}</td>
                <td>{row.customerPhone || "-"}</td>
                <td>{row.orderReference}</td>
                <td>
                  {row.installmentNumber ?? "-"}
                  {row.numberOfInstallments ? ` of ${row.numberOfInstallments}` : ""}
                </td>
                <td>{formatMoney(row.outstanding)}</td>
                <td>{formatDate(row.dueDate)}</td>
                <td>{dueLabel(row.daysToDue)}</td>
                <td>
                  <div className="reminder-standard-actions">
                    <button
                      type="button"
                      onClick={() => sendInstallmentReminder(row)}
                      disabled={loading || Boolean(sendingKey) || !row.customerEmail}
                      title={row.customerEmail ? "Email this customer now" : "No email on record"}
                    >
                      {sendingKey === `installment-${row.installmentId}` ? "Sending..." : "Send Reminder"}
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="reminder-standard-shell">
      <div className="reminder-standard-header">
        <div className="reminder-standard-logo">
          <img
            src={logoSrc}
            alt="Peace of Mind logo"
            onError={() => setLogoSrc(fallbackLogo)}
          />
        </div>
        <h1>Reminder</h1>
        <div style={{ display: "flex", justifyContent: "center", margin: "0.4rem 0" }}>
          <BranchBadge />
        </div>
        <div className="reminder-standard-header-actions">
          <button type="button" onClick={() => navigate("/recovery")}>Back</button>
          <Link to="/adminDashboard">Dashboard</Link>
        </div>
      </div>

      <div className="reminder-standard-main">
        <aside className="reminder-standard-sidebar">
          {["REPORT", "SENT MESSAGE", "PENDING", "DUE", "COMPOSE", "MULTIPLE MAIL"].map((tab) => (
            <button
              key={tab}
              type="button"
              className={activeTab === tab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </aside>

        <section className="reminder-standard-card">
          <div className="reminder-standard-card-header">
            <h2>{activeTab}</h2>
            <button
              type="button"
              onClick={() => {
                fetchAll();
                fetchAllCustomers();
              }}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {error && <div className="reminder-standard-alert reminder-standard-alert-error">{error}</div>}
          {success && <div className="reminder-standard-alert reminder-standard-alert-success">{success}</div>}

          {activeTab === "REPORT" && (
            <>
              <div className="reminder-standard-report-grid">
                {reportRows.map((row) => (
                  <div
                    key={row.key}
                    className={`reminder-standard-report-card${row.key === selectedReport.key ? " active" : ""}`}
                  >
                    <h3>{row.label}</h3>
                    <p>{row.data.length}</p>
                    <button type="button" onClick={() => setReportFilter(row.key)}>View Report</button>
                  </div>
                ))}
              </div>

              <h3 className="reminder-standard-subtitle">
                Report Detail: {selectedReport.label}
              </h3>
              {selectedReport.kind === "INSTALLMENT"
                ? renderInstallmentTable(selectedReport.data)
                : renderReminderTable(selectedReport.data, "REPORT")}
            </>
          )}

          {activeTab === "SENT MESSAGE" && renderReminderTable(sentReminders, "SENT")}
          {activeTab === "PENDING" && renderReminderTable(pendingReminders, "PENDING")}
          {activeTab === "DUE" && renderInstallmentTable(dueNow)}

          {activeTab === "COMPOSE" && (
            <form onSubmit={handleSendSingle} className="reminder-standard-form">
              <label>
                <span>Send Mail To</span>
                <div className="reminder-standard-picker">
                  <input
                    type="email"
                    value={singleForm.sendMailTo}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setSingleForm((prev) => ({ ...prev, sendMailTo: nextValue }));
                      if (
                        selectedCustomerInfo
                        && selectedCustomerInfo.email.toLowerCase() !== nextValue.trim().toLowerCase()
                      ) {
                        setSelectedCustomerInfo(null);
                      }
                    }}
                    required
                  />
                  {searchingCustomers && (
                    <small className="reminder-standard-picker-hint">Searching customer info...</small>
                  )}
                  {customerSuggestions.length > 0 && (
                    <div className="reminder-standard-suggestions">
                      {customerSuggestions.map((customer) => (
                        <button
                          key={`${customer.id}-${customer.email}`}
                          type="button"
                          onClick={() => {
                            setSingleForm((prev) => ({
                              ...prev,
                              sendMailTo: customer.email,
                              phoneNumber: customer.phoneNumber || prev.phoneNumber,
                            }));
                            setSelectedCustomerInfo(customer);
                            setCustomerSuggestions([]);
                          }}
                        >
                          <strong>{customer.name}</strong>
                          <span>{customer.email}</span>
                          <small>{customer.accountNumber ? `A/C: ${customer.accountNumber}` : "Customer info"}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </label>

              <label>
                <span>Phone Number</span>
                <input
                  type="text"
                  value={singleForm.phoneNumber}
                  onChange={(e) => setSingleForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                />
              </label>

              <label>
                <span>Reminder Timeline</span>
                <select
                  value={singleForm.days}
                  onChange={(e) =>
                    setSingleForm((prev) => {
                      const next = { ...prev, days: e.target.value };
                      if (next.autoMessage) next.compose = buildAutoMessage(next);
                      return next;
                    })
                  }
                >
                  <option value="7">One Week To Due</option>
                  <option value="3">Three Days To Due</option>
                  <option value="2">Two Days To Due</option>
                  <option value="1">A Day To Due</option>
                </select>
              </label>

              <label>
                <span>Reminder Type</span>
                <select
                  value={singleForm.reminderType}
                  onChange={(e) =>
                    setSingleForm((prev) => {
                      const next = { ...prev, reminderType: e.target.value };
                      if (next.autoMessage) next.compose = buildAutoMessage(next);
                      return next;
                    })
                  }
                >
                  {REMINDER_TYPES.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>Subject</span>
                <input
                  type="text"
                  value={singleForm.subject}
                  onChange={(e) => setSingleForm((prev) => ({ ...prev, subject: e.target.value }))}
                />
              </label>

              <label className="full">
                <span>Auto Message</span>
                <div className="reminder-standard-switch-row">
                  <label className="reminder-standard-switch">
                    <input
                      type="checkbox"
                      checked={singleForm.autoMessage}
                      onChange={(e) =>
                        setSingleForm((prev) => ({
                          ...prev,
                          autoMessage: e.target.checked,
                          compose: e.target.checked ? buildAutoMessage(prev) : prev.compose,
                        }))
                      }
                    />
                    <span className="reminder-standard-slider" />
                  </label>
                  <strong>{singleForm.autoMessage ? "Auto message ON" : "Auto message OFF"}</strong>
                </div>
              </label>

              <label className="full">
                <span>Compose</span>
                <textarea
                  rows="5"
                  value={singleForm.compose}
                  placeholder="Type custom reminder message"
                  disabled={singleForm.autoMessage}
                  onChange={(e) => setSingleForm((prev) => ({ ...prev, compose: e.target.value }))}
                />
              </label>

              <button type="submit" disabled={loading}>
                {loading ? "Sending..." : "Send Reminder"}
              </button>
            </form>
          )}

          {activeTab === "MULTIPLE MAIL" && (
            <form onSubmit={handleSendMultiple} className="reminder-standard-form">
              <div className="full">
                <span className="reminder-email-multi-label">Send Mail To (select one or more emails)</span>
                <EmailMultiSelect
                  customers={allCustomers}
                  selected={multipleForm.multipleMailTo}
                  loading={loadingCustomers}
                  onChange={(next) => setMultipleForm((prev) => ({ ...prev, multipleMailTo: next }))}
                />
              </div>

              <label>
                <span>Reminder Timeline</span>
                <select
                  value={multipleForm.days}
                  onChange={(e) => setMultipleForm((prev) => ({ ...prev, days: e.target.value }))}
                >
                  <option value="7">One Week To Due</option>
                  <option value="3">Three Days To Due</option>
                  <option value="2">Two Days To Due</option>
                  <option value="1">A Day To Due</option>
                </select>
              </label>

              <label>
                <span>Reminder Type</span>
                <select
                  value={multipleForm.multipleReminderType}
                  onChange={(e) => setMultipleForm((prev) => ({ ...prev, multipleReminderType: e.target.value }))}
                >
                  {REMINDER_TYPES.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>Subject</span>
                <input
                  type="text"
                  value={multipleForm.multipleSubject}
                  onChange={(e) => setMultipleForm((prev) => ({ ...prev, multipleSubject: e.target.value }))}
                />
              </label>

              <label className="full">
                <span>Compose</span>
                <textarea
                  rows="5"
                  value={multipleForm.multipleCompose}
                  placeholder="Leave blank to send the standard reminder for the selected timeline"
                  onChange={(e) => setMultipleForm((prev) => ({ ...prev, multipleCompose: e.target.value }))}
                />
              </label>

              <button type="submit" disabled={loading}>
                {loading ? "Sending..." : "Send To All"}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};

export default Reminder;


