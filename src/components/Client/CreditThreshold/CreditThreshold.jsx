import React, { useEffect, useState } from "react";
import { apiRequest } from "../../../lib/config";
import { useAuth } from "../../../context/AuthContext";

// Customer credit threshold (CreditThresholdService on the backend): the rules every
// customer's threshold follows, and a per-customer lookup with history and a manual override.
const formatCurrency = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const REASON_LABELS = {
  REPAID_ON_TIME: "Paid off on time",
  OVERDUE: "Installment overdue",
  MANUAL: "Set by admin",
};

const unwrap = (res) => res?.response ?? res?.data ?? res;

const fieldStyle = { display: "flex", flexDirection: "column", gap: "4px", flex: "1 1 220px" };
const inputStyle = { padding: "8px 10px", border: "1px solid #ccc", borderRadius: "6px" };
const sectionStyle = { border: "1px solid #e3e3e3", borderRadius: "10px", padding: "1rem", marginBottom: "1rem" };

const CreditThreshold = () => {
  const { isAdmin } = useAuth();

  const [settings, setSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    enforcementEnabled: false,
    defaultThreshold: "",
    increasePercent: "",
    maxThreshold: "",
    overdueReductionPercent: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [accountNumber, setAccountNumber] = useState("");
  const [position, setPosition] = useState(null);
  const [history, setHistory] = useState([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [override, setOverride] = useState({ threshold: "", note: "" });
  const [savingOverride, setSavingOverride] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const flash = (setter, message) => {
    setter(message);
    setTimeout(() => setter(""), 5000);
  };

  const applySettings = (s) => {
    setSettings(s);
    setSettingsForm({
      enforcementEnabled: !!s?.enforcementEnabled,
      defaultThreshold: s?.defaultThreshold ?? "",
      increasePercent: s?.increasePercent ?? "",
      maxThreshold: s?.maxThreshold ?? "",
      overdueReductionPercent: s?.overdueReductionPercent ?? "",
    });
  };

  useEffect(() => {
    (async () => {
      try {
        applySettings(unwrap(await apiRequest("/sales/credit-threshold/settings", "GET")));
      } catch (err) {
        flash(setError, err?.message || "Failed to load credit threshold settings");
      }
    })();
  }, []);

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const maxBlank = settingsForm.maxThreshold === "" || settingsForm.maxThreshold === null;
      const body = {
        enforcementEnabled: settingsForm.enforcementEnabled,
        defaultThreshold: Number(settingsForm.defaultThreshold) || 0,
        increasePercent: Number(settingsForm.increasePercent) || 0,
        overdueReductionPercent: Number(settingsForm.overdueReductionPercent) || 0,
        ...(maxBlank ? { clearMaxThreshold: true } : { maxThreshold: Number(settingsForm.maxThreshold) }),
      };
      applySettings(unwrap(await apiRequest("/sales/credit-threshold/settings", "PUT", body)));
      flash(setSuccess, "Credit threshold settings saved");
      if (position) lookUp(position.accountNumber);
    } catch (err) {
      flash(setError, err?.message || "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const lookUp = async (acct = accountNumber) => {
    const trimmed = (acct || "").trim();
    if (!trimmed) {
      flash(setError, "Enter a customer account number");
      return;
    }
    setLookingUp(true);
    try {
      const encoded = encodeURIComponent(trimmed);
      const [pos, hist] = await Promise.all([
        apiRequest(`/sales/credit-threshold/customer/${encoded}`, "GET"),
        apiRequest(`/sales/credit-threshold/customer/${encoded}/history`, "GET"),
      ]);
      const p = unwrap(pos);
      setPosition(p);
      setHistory(Array.isArray(unwrap(hist)) ? unwrap(hist) : []);
      setOverride({ threshold: p?.threshold ?? "", note: "" });
    } catch (err) {
      setPosition(null);
      setHistory([]);
      flash(setError, err?.message || "Customer not found");
    } finally {
      setLookingUp(false);
    }
  };

  const saveOverride = async () => {
    if (override.threshold === "" || Number(override.threshold) < 0) {
      flash(setError, "Enter a valid threshold");
      return;
    }
    setSavingOverride(true);
    try {
      await apiRequest(
        `/sales/credit-threshold/customer/${encodeURIComponent(position.accountNumber)}`,
        "PUT",
        { threshold: Number(override.threshold), note: override.note }
      );
      flash(setSuccess, "Customer threshold updated");
      await lookUp(position.accountNumber);
    } catch (err) {
      flash(setError, err?.message || "Failed to update threshold");
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div>
      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* RULES */}
      <div style={sectionStyle}>
        <h5 style={{ marginTop: 0 }}>Threshold rules</h5>
        <p style={{ color: "#666", fontSize: "13px" }}>
          Every customer starts at the default threshold. Paying off a credit order with every installment on
          time raises it by the increase % of that order's amount, up to the maximum. An installment going
          overdue cuts it by the reduction % (once per order).
        </p>
        {!settings ? (
          <div>Loading…</div>
        ) : (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <label style={fieldStyle}>
                Default starting threshold (₦)
                <input type="number" min="0" style={inputStyle} disabled={!isAdmin}
                  value={settingsForm.defaultThreshold}
                  onChange={(e) => setSettingsForm({ ...settingsForm, defaultThreshold: e.target.value })} />
              </label>
              <label style={fieldStyle}>
                Increase on full on-time repayment (% of order)
                <input type="number" min="0" max="100" style={inputStyle} disabled={!isAdmin}
                  value={settingsForm.increasePercent}
                  onChange={(e) => setSettingsForm({ ...settingsForm, increasePercent: e.target.value })} />
              </label>
              <label style={fieldStyle}>
                Maximum threshold (₦, blank = no cap)
                <input type="number" min="0" style={inputStyle} disabled={!isAdmin}
                  value={settingsForm.maxThreshold}
                  onChange={(e) => setSettingsForm({ ...settingsForm, maxThreshold: e.target.value })} />
              </label>
              <label style={fieldStyle}>
                Reduction when overdue (% of current threshold)
                <input type="number" min="0" max="100" style={inputStyle} disabled={!isAdmin}
                  value={settingsForm.overdueReductionPercent}
                  onChange={(e) => setSettingsForm({ ...settingsForm, overdueReductionPercent: e.target.value })} />
              </label>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "12px" }}>
              <input type="checkbox" disabled={!isAdmin}
                checked={settingsForm.enforcementEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, enforcementEnabled: e.target.checked })} />
              Block credit sales and mobile app instalment orders that exceed the customer's available credit
            </label>
            {isAdmin ? (
              <button type="button" className="btn btn-primary mt-3" onClick={saveSettings} disabled={savingSettings}>
                {savingSettings ? "Saving…" : "Save rules"}
              </button>
            ) : (
              <div style={{ marginTop: "8px", color: "#666", fontSize: "13px" }}>Only an admin can change these rules.</div>
            )}
          </>
        )}
      </div>

      {/* CUSTOMER LOOKUP */}
      <div style={sectionStyle}>
        <h5 style={{ marginTop: 0 }}>Customer threshold</h5>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input type="text" style={{ ...inputStyle, flex: "1 1 240px" }} placeholder="Customer account number"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && lookUp()} />
          <button type="button" className="btn btn-outline-primary" onClick={() => lookUp()} disabled={lookingUp}>
            {lookingUp ? "Looking up…" : "Look up"}
          </button>
        </div>

        {position && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "1rem" }}>
              {[
                ["Customer", position.customerName || position.accountNumber],
                ["Threshold", `${formatCurrency(position.threshold)}${position.usingDefault ? " (default)" : ""}`],
                ["Outstanding credit", formatCurrency(position.outstanding)],
                ["Available credit", formatCurrency(position.available)],
              ].map(([label, value]) => (
                <div key={label} style={{ flex: "1 1 180px", background: "#f6f8fb", borderRadius: "8px", padding: "10px" }}>
                  <div style={{ fontSize: "12px", color: "#666" }}>{label}</div>
                  <div style={{ fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>

            {isAdmin && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "flex-end", marginTop: "1rem" }}>
                <label style={fieldStyle}>
                  Set threshold (₦)
                  <input type="number" min="0" style={inputStyle}
                    value={override.threshold}
                    onChange={(e) => setOverride({ ...override, threshold: e.target.value })} />
                </label>
                <label style={{ ...fieldStyle, flex: "2 1 280px" }}>
                  Reason
                  <input type="text" style={inputStyle} maxLength={500}
                    value={override.note}
                    onChange={(e) => setOverride({ ...override, note: e.target.value })} />
                </label>
                <button type="button" className="btn btn-primary" onClick={saveOverride} disabled={savingOverride}>
                  {savingOverride ? "Saving…" : "Update"}
                </button>
              </div>
            )}

            <h6 style={{ marginTop: "1.25rem" }}>History</h6>
            {history.length === 0 ? (
              <div style={{ color: "#666", fontSize: "13px" }}>No changes yet. The customer is on their starting threshold.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Change</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Details</th>
                      <th>By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td>{h.createdAt ? new Date(h.createdAt).toLocaleString() : "-"}</td>
                        <td>{REASON_LABELS[h.reason] || h.reason}</td>
                        <td>{formatCurrency(h.previousThreshold)}</td>
                        <td>{formatCurrency(h.newThreshold)}</td>
                        <td>{h.note || "-"}</td>
                        <td>{h.changedBy || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CreditThreshold;
