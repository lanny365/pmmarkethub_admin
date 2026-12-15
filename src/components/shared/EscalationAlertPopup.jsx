import React, { useCallback, useEffect, useRef, useState } from "react";
import "./EscalationAlertPopup.css";
import { useAuth } from "../../context/AuthContext";
import { careApi } from "../../lib/careApi";

// How often a signed-in user's browser checks for new escalations. In-app polling
// (no push/WebSocket) so it works on every page and every deployment.
const POLL_INTERVAL_MS = 15000;

const toRows = (payload) => {
  const data = payload?.response ?? payload?.data ?? payload;
  return Array.isArray(data) ? data : [];
};

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
};

/**
 * App-wide pop-up for escalations sent to the signed-in user (directly, through
 * their department, or through their account email). Mounted once in App.jsx so it
 * appears irrespective of which page the user is on.
 */
const EscalationAlertPopup = () => {
  const { isAuthenticated } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [acknowledging, setAcknowledging] = useState(false);
  const inFlight = useRef(false);

  const loadAlerts = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      setAlerts(toRows(await careApi.getMyEscalationAlerts()));
    } catch {
      // Non-fatal: try again on the next tick.
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setAlerts([]);
      return undefined;
    }
    loadAlerts();
    const timer = window.setInterval(loadAlerts, POLL_INTERVAL_MS);
    const onFocus = () => loadAlerts();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [isAuthenticated, loadAlerts]);

  if (!isAuthenticated || alerts.length === 0) return null;

  const current = alerts[0];
  const priority = current.priority || "Normal";
  const recipientLabel =
    current.target === "EMAIL"
      ? current.email
      : current.department;

  const acknowledge = async () => {
    setAcknowledging(true);
    try {
      await careApi.acknowledgeEscalationAlert(current.notificationId);
      setAlerts((prev) => prev.filter((a) => a.notificationId !== current.notificationId));
    } catch {
      // Leave it showing; the user can retry.
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <div className="escalation-alert-overlay" role="alertdialog" aria-modal="true">
      <div className="escalation-alert-modal">
        <div className="escalation-alert-header">
          <div>
            <h2>New Escalation</h2>
            <p>
              {alerts.length > 1
                ? `1 of ${alerts.length} pending escalations`
                : "A customer care issue needs your attention"}
            </p>
          </div>
          <span className={`escalation-alert-priority priority-${priority.toLowerCase()}`}>
            {priority}
          </span>
        </div>

        <div className="escalation-alert-body">
          <h3>{current.subject || current.title}</h3>
          <p className="escalation-alert-details">{current.details || current.message}</p>
          <dl>
            <dt>Raised by</dt>
            <dd>{current.raisedBy || "Customer Care"}</dd>
            {recipientLabel ? (
              <>
                <dt>Sent to</dt>
                <dd>{recipientLabel}</dd>
              </>
            ) : null}
            {formatTime(current.createdAt) ? (
              <>
                <dt>Received</dt>
                <dd>{formatTime(current.createdAt)}</dd>
              </>
            ) : null}
          </dl>
        </div>

        <div className="escalation-alert-actions">
          <button type="button" onClick={acknowledge} disabled={acknowledging}>
            {acknowledging ? "Saving..." : "Acknowledge"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EscalationAlertPopup;
