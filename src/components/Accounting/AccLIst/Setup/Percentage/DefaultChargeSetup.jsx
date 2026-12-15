import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AccDashboard from "../../../AccDashboard";
import AccountNavSm from "../../../AccountNavSm";
import ReuseableNav from "./ReuseableNav";
import {
  getDefaultChargeSetup,
  saveDefaultChargeSetup,
} from "../../../../../lib/accountingApi";

// The default (late-payment) charge: a percentage of what is still owed on an installment,
// charged once the first time it goes overdue. Posted Dr Customer Deposit, Cr Default
// Charges when the customer pays it.
const DefaultChargeSetup = () => {
  const [percentage, setPercentage] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    getDefaultChargeSetup()
      .then((setup) => {
        setPercentage(setup.percentage === "" ? "" : String(setup.percentage));
        setIsActive(setup.isActive !== false);
      })
      .catch((requestError) =>
        setError(requestError?.message || "Unable to load the default charge setup.")
      )
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    const value = Number(percentage);
    if (percentage === "" || Number.isNaN(value) || value < 0 || value > 100) {
      setError("Enter a percentage between 0 and 100.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      setMessage("");
      await saveDefaultChargeSetup({ percentage: value, isActive });
      setMessage("Default charge setup saved successfully.");
    } catch (requestError) {
      setError(requestError?.message || "Unable to save the default charge setup.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="AccountNavSm">
        <AccountNavSm title="default charges set-up" />
      </div>
      <div className="rm-acc-Nav-sm">
        <ReuseableNav title="default charges set-up" />
      </div>
      <div className="d-flex loan-percentage-box">
        <div className="rm-acc-dashboard">
          <AccDashboard />
        </div>
        <div className="loan-percentage-table-box">
          {error && <div className="text-danger mb-3">{error}</div>}
          {message && <div className="text-success mb-3">{message}</div>}
          <table className="loan-percentage-table-width">
            <thead>
              <tr>
                <th>Default Charge (%)</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="2">Loading setup...</td>
                </tr>
              ) : (
                <tr>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={percentage}
                      onChange={(event) => setPercentage(event.target.value)}
                    />
                  </td>
                  <td>
                    <select
                      value={isActive ? "yes" : "no"}
                      onChange={(event) => setIsActive(event.target.value === "yes")}
                    >
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-3 text-muted">
            Charged once on what is still owed on an installment the first time it becomes
            overdue.
          </p>
        </div>
      </div>
      <div className="d-flex align-items-center justify-content-between loan-effect-bnt-box">
        <button className="loan-effect-bnt" onClick={handleSave} disabled={saving || loading}>
          {saving ? "SAVING..." : "SAVE"}
        </button>
        <Link to="/Accounting/Setup">
          <button className="loan-effect-bnt">EXIT</button>
        </Link>
      </div>
    </div>
  );
};

export default DefaultChargeSetup;
