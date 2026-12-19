import React, { useEffect, useMemo, useState } from "react";
import { FaEdit, FaTrash } from "react-icons/fa";
import { IoArrowBack } from "react-icons/io5";
import { useNavigate } from "react-router-dom";
import AccountNavSm from "../../../AccountNavSm";
import ReuseableNav from "../Percentage/ReuseableNav";
import {
  GL_PURPOSE_OPTIONS,
  createAutomaticGl,
  deleteAutomaticGl,
  getAccountDetails,
  getAutomaticGls,
  updateAutomaticGl,
} from "../../../../../lib/accountingApi";
import { useAuth } from "../../../../../context/AuthContext";
import { fetchBranches } from "../../../../../lib/branchApi";

// Which Account Details GL each automatic posting uses (Paystack receipts, sales, installments,
// refunds, supplier payments, salaries...). A row whose GL already has transactions posted
// to it cannot be deleted; it can still be pointed at another GL.
const AutomaticGl = () => {
  const navigate = useNavigate();
  const { canSelectBranch } = useAuth();
  const [rows, setRows] = useState([]);
  const [accountDetails, setAccountDetails] = useState([]);
  const [branches, setBranches] = useState([]);
  const [glPurpose, setGlPurpose] = useState("");
  const [accountDetailsId, setAccountDetailsId] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadRows = async () => {
    try {
      setLoading(true);
      setError("");
      const [mappings, details] = await Promise.all([getAutomaticGls(), getAccountDetails()]);
      setRows(mappings);
      setAccountDetails(details);
    } catch (requestError) {
      setRows([]);
      setError(requestError?.message || "Unable to load Automatic GLs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRows();
  }, []);

  useEffect(() => {
    if (!canSelectBranch) return;
    fetchBranches()
      .then((branchRows) => setBranches(branchRows))
      .catch(() => setBranches([]));
  }, [canSelectBranch]);

  const branchNameMap = useMemo(
    () => Object.fromEntries(branches.map((row) => [String(row.id), row.branchName])),
    [branches]
  );

  const accountOptions = useMemo(
    () =>
      accountDetails
        .filter((row) => row.id && !String(row.id).startsWith("detail-"))
        .map((row) => {
          const branchName = branchNameMap[String(row.branchId)];
          return {
            value: String(row.id),
            label: `${row.accountDetailsCode} - ${row.accountDetailsName}${
              canSelectBranch && branchName ? ` (${branchName})` : ""
            }`,
          };
        }),
    [accountDetails, branchNameMap, canSelectBranch]
  );

  const clearForm = () => {
    setGlPurpose("");
    setAccountDetailsId("");
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!glPurpose || !accountDetailsId) {
      setError("Name and Account GL are required.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      setMessage("");
      if (editingId) {
        await updateAutomaticGl(editingId, { glPurpose, accountDetailsId });
        setMessage("Automatic GL updated.");
      } else {
        await createAutomaticGl({ glPurpose, accountDetailsId });
        setMessage("Automatic GL added.");
      }
      clearForm();
      await loadRows();
    } catch (requestError) {
      setError(requestError?.message || "Unable to save Automatic GL.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (row) => {
    setGlPurpose(row.glPurpose);
    setAccountDetailsId(String(row.accountDetailsId));
    setEditingId(row.id);
    setError("");
    setMessage("");
  };

  const handleDelete = async (row) => {
    if (row.hasTransactions) return;
    if (!window.confirm(`Delete the Automatic GL "${row.name}"?`)) return;
    try {
      setSaving(true);
      setError("");
      setMessage("");
      await deleteAutomaticGl(row.id);
      if (editingId === row.id) clearForm();
      setMessage("Automatic GL deleted.");
      await loadRows();
    } catch (requestError) {
      setError(requestError?.message || "Unable to delete Automatic GL.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="AccountNavSm">
        <AccountNavSm title="automatic gl" />
      </div>
      <div className="rm-acc-Nav-sm">
        <ReuseableNav title="automatic gl" />
      </div>

      <div className="chart-acc-box bg-white account-details-panel">
        <div className="acc-type-back-wrap">
          <button
            type="button"
            className="acc-type-back-btn"
            onClick={() => navigate("/Accounting/Setup")}
            aria-label="Go back to setup"
          >
            <IoArrowBack size={20} />
          </button>
        </div>

        <div className="account-selector account-details-selector">
          <div className="account-details-title-row">
            <div>
              <h3 className="account-details-title">Automatic GL</h3>
              <p className="account-details-subtitle">
                Choose the account GL each automatic posting uses. A GL that already has
                transactions cannot be deleted.
              </p>
            </div>
            <div className="account-details-header-actions">
              <span className="account-details-count">
                {rows.length} record{rows.length === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                className="account-details-soft-btn"
                onClick={loadRows}
                disabled={loading || saving}
              >
                Refresh
              </button>
            </div>
          </div>

          {error && <div className="text-danger mb-3">{error}</div>}
          {message && <div className="text-success mb-3">{message}</div>}

          <div className="account-details-form-card">
            <div className="account-details-form-grid">
              <div className="chart-acc-select">
                <label>Name</label>
                <select value={glPurpose} onChange={(e) => setGlPurpose(e.target.value)}>
                  <option value="">Select name</option>
                  {GL_PURPOSE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="chart-acc-select account-details-name-field">
                <label>Account GL</label>
                <select
                  value={accountDetailsId}
                  onChange={(e) => setAccountDetailsId(e.target.value)}
                >
                  <option value="">Select account GL</option>
                  {accountOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="account-details-btn-row">
              <button
                type="button"
                onClick={clearForm}
                className="account-details-clear-btn"
                disabled={saving}
              >
                Clear
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="btn btn-primary btn-chart-acc-select account-details-save-btn"
                disabled={saving}
              >
                {saving ? "Saving..." : editingId ? "Update Automatic GL" : "Add Automatic GL"}
              </button>
            </div>
          </div>

          <div className="chart-account-select-table-box account-details-table-box">
            <table className="chart-acc-select-table account-details-table automatic-gl-table">
              <thead>
                <tr>
                  <th>S/N</th>
                  <th>NAME</th>
                  <th>ACCOUNT GL</th>
                  <th>BRANCH</th>
                  <th>TRANSACTIONS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6">Loading Automatic GLs...</td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan="6">No Automatic GL set up yet.</td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <tr key={row.id}>
                      <td>{index + 1}</td>
                      <td>{row.name}</td>
                      <td>
                        {row.accountDetailsCode
                          ? `${row.accountDetailsCode} - ${row.accountDetailsName}`
                          : "-"}
                      </td>
                      <td>{row.branchName || branchNameMap[String(row.branchId)] || row.branchId || "-"}</td>
                      <td>
                        <span className={`account-details-mode ${row.hasTransactions ? "auto" : "manual"}`}>
                          {row.hasTransactions ? "Yes" : "None"}
                        </span>
                      </td>
                      <td>
                        <div className="account-details-action-row">
                          <button
                            type="button"
                            className="control-action-btn edit"
                            onClick={() => handleEdit(row)}
                            aria-label="Edit row"
                            disabled={saving}
                          >
                            <FaEdit size={16} />
                          </button>
                          <button
                            type="button"
                            className="control-action-btn delete"
                            onClick={() => handleDelete(row)}
                            aria-label="Delete row"
                            title={
                              row.hasTransactions
                                ? "Cannot delete: transactions have been posted to this GL"
                                : "Delete"
                            }
                            disabled={saving || row.hasTransactions}
                          >
                            <FaTrash size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AutomaticGl;
