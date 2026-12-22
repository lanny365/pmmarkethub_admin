import React, { useCallback, useEffect, useState } from "react";
import AdminNav from "../../Navigation/AdminNav";
import "../shared/SecurityStandard.css";
import { apiRequest } from "../../../../lib/config";

const POLL_INTERVAL_MS = 10000;

const formatDateTime = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
};

// The backend sends the whole user record.
const personName = (person) => {
  if (!person) return "-";
  if (typeof person !== "object") return String(person);
  return [person.firstName, person.lastName].filter(Boolean).join(" ") || person.email || "-";
};

const DatabaseBackup = () => {
  const [fileNamingType, setFileNamingType] = useState("REPLACEMENT");
  const [backupFileName, setBackupFileName] = useState("PM_DATAS_BACKUP");
  const [loading, setLoading] = useState(false);
  // Id of a backup started here that was still running when the request returned.
  const [runningId, setRunningId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  // silent = background poll: a failed one keeps the list on screen.
  const loadHistory = useCallback(async (silent = false) => {
    if (!silent) setHistoryLoading(true);
    try {
      const payload = await apiRequest("/admin/security/backup/history");
      const rows = Array.isArray(payload?.response) ? payload.response : [];
      setHistoryError("");
      setHistory(
        [...rows].sort((a, b) => new Date(b.startedAt || 0) - new Date(a.startedAt || 0))
      );
    } catch (loadError) {
      if (!silent) setHistoryError(loadError?.message || "Could not load the backup history.");
    } finally {
      if (!silent) setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Includes a backup started in another session.
  const shouldPoll =
    runningId !== null || history.some((backup) => backup.status === "IN_PROGRESS");

  useEffect(() => {
    if (!shouldPoll) return undefined;
    const timer = setInterval(() => loadHistory(true), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [shouldPoll, loadHistory]);

  const showResult = useCallback((backup) => {
    if (backup.status === "FAILED") {
      setError(backup.errorMessage || "The backup failed. Please try again.");
    } else {
      setSuccess(`Backup saved as ${backup.backupFileName}.`);
    }
  }, []);

  useEffect(() => {
    if (runningId === null) return;
    const backup = history.find((item) => item.id === runningId);
    if (backup && backup.status !== "IN_PROGRESS") {
      setRunningId(null);
      showResult(backup);
    }
  }, [history, runningId, showResult]);

  const handleBackup = async () => {
    const fileName = backupFileName.trim();
    setError("");
    setSuccess("");

    if (!/^[A-Za-z0-9_-]+$/.test(fileName)) {
      setError("Use only letters, digits, - and _ in the file name.");
      return;
    }

    setLoading(true);
    try {
      const payload = await apiRequest("/admin/security/backup", "POST", {
        databaseVersion: "MYSQL",
        fileNamingType,
        backupFileName: fileName,
        backupLocation: "SERVER",
      });
      const backup = { backupFileName: fileName, ...payload?.response };
      if (backup.status === "IN_PROGRESS") setRunningId(backup.id);
      else showResult(backup);
    } catch (backupError) {
      setError(backupError?.message || "The backup failed. Please try again.");
    } finally {
      setLoading(false);
    }
    loadHistory();
  };

  const running = loading || runningId !== null;

  return (
    <div className="security-page">
      <AdminNav />
      <main className="security-page-main">
        <section className="security-hero">
          <div>
            <p className="security-hero-kicker">Security Setup</p>
            <h1>Database Backup</h1>
            <p>Save a copy of the database on the server and see earlier backups.</p>
          </div>
          <div className="security-hero-stat">
            <span>Latest Status</span>
            <strong>{running ? "Running" : history[0]?.status || "No backup yet"}</strong>
          </div>
        </section>

        {error ? (
          <div className="security-alert security-alert-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              Close
            </button>
          </div>
        ) : null}

        {success ? (
          <div className="security-alert security-alert-success">
            <span>{success}</span>
            <button type="button" onClick={() => setSuccess("")}>
              Close
            </button>
          </div>
        ) : null}

        <section className="security-layout">
          <div className="security-card">
            <div className="security-card-header">
              <div>
                <h2>New Backup</h2>
                <p>A backup can take a few minutes. The result appears in the history.</p>
              </div>
            </div>
            <div className="security-card-body">
              <div className="security-form-grid two">
                <div className="security-field">
                  <label htmlFor="backupFileName">Backup File Name</label>
                  <input
                    id="backupFileName"
                    className="security-input"
                    value={backupFileName}
                    onChange={(event) => setBackupFileName(event.target.value)}
                    disabled={running}
                  />
                  <span className="security-field-help">Letters, digits, - and _ only.</span>
                </div>
                <div className="security-field">
                  <label htmlFor="fileNamingType">File Naming Type</label>
                  <select
                    id="fileNamingType"
                    className="security-select"
                    value={fileNamingType}
                    onChange={(event) => setFileNamingType(event.target.value)}
                    disabled={running}
                  >
                    <option value="REPLACEMENT">Replace the previous file</option>
                    <option value="INCREMENTAL">Keep every backup as a new file</option>
                  </select>
                </div>
              </div>
              <div className="security-actions" style={{ marginTop: "16px" }}>
                <button
                  className="security-btn security-btn-primary"
                  type="button"
                  onClick={handleBackup}
                  disabled={running}
                >
                  {running ? "Running Backup..." : "Run Backup"}
                </button>
              </div>
            </div>
          </div>

          <div className="security-card">
            <div className="security-card-header">
              <div>
                <h3>Backup History</h3>
                <p>Backups are stored on the server.</p>
              </div>
            </div>
            <div className="security-card-body">
              {historyError ? (
                <div className="security-empty">
                  <p>{historyError}</p>
                  <button
                    className="security-btn security-btn-secondary"
                    type="button"
                    onClick={() => loadHistory()}
                  >
                    Try Again
                  </button>
                </div>
              ) : historyLoading && history.length === 0 ? (
                <div className="security-empty">Loading backups...</div>
              ) : history.length === 0 ? (
                <div className="security-empty">No backups yet.</div>
              ) : (
                <div className="security-table-wrap">
                  <table className="security-table">
                    <thead>
                      <tr>
                        <th>File</th>
                        <th>Status</th>
                        <th>Started</th>
                        <th>Finished</th>
                        <th>Run By</th>
                        <th>Location</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((backup) => (
                        <tr key={backup.id}>
                          <td>{backup.backupFileName || "-"}</td>
                          <td>
                            {backup.status || "-"}
                            {backup.errorMessage ? <div>{backup.errorMessage}</div> : null}
                          </td>
                          <td>{formatDateTime(backup.startedAt)}</td>
                          <td>{formatDateTime(backup.completedAt)}</td>
                          <td>{personName(backup.performedBy)}</td>
                          <td>{backup.backupLocation || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default DatabaseBackup;
