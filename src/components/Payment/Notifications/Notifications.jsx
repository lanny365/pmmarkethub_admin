import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { IoCloseCircle } from "react-icons/io5";
import logo from "../../../assets/images/adminLogo.png";
import {
  PAYMENT_STATUSES,
  fetchPaymentNotifications,
  formatDateTime,
  formatNaira,
  paymentTitle,
} from "../../../lib/paymentNotificationsApi";
import "../../Accounting/Account.css";

const Notifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (isCurrent = () => true) => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchPaymentNotifications({ page, status });
      if (!isCurrent()) return;
      setNotifications(result.rows);
      setTotalPages(result.totalPages);
    } catch (loadError) {
      if (!isCurrent()) return;
      setNotifications([]);
      setError(loadError?.message || "Could not load payment notifications.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    let current = true;
    load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const renderList = () => {
    if (loading) return <p className="text-center text-secondary py-5">Loading notifications...</p>;
    if (error) {
      return (
        <div className="text-center py-5">
          <p className="text-danger">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => load()}>
            Try again
          </button>
        </div>
      );
    }
    if (notifications.length === 0) {
      return <p className="text-center text-secondary py-5">No payment notifications found.</p>;
    }
    return (
      <div className="d-flex flex-column gap-3">
        {notifications.map((item) => (
          <Link
            to={`/payment/notifications/${item.id}`}
            key={item.id}
            className="text-decoration-none"
          >
            <div className="bg-primary-subtle bg-opacity-10 p-4 rounded-0 d-flex justify-content-between align-items-end gap-3">
              <div>
                <h5 className="fw-bold text-primary mb-3">
                  {paymentTitle(item)}: {formatNaira(item.amount)}
                </h5>
                <p className="text-secondary m-0 fw-light">
                  {item.customerName || item.customerEmail || "Unknown customer"} -{" "}
                  {item.reference || item.gatewayReference}
                </p>
                <p className="text-secondary m-0 fw-light">
                  {formatDateTime(item.paidAt || item.createdAt)}
                </p>
              </div>
              <span className="text-secondary fw-light text-nowrap">more...</span>
            </div>
          </Link>
        ))}
      </div>
    );
  };

  return (
    <div className="payment-subpage bg-white min-vh-100 d-flex flex-column">
      <div className="px-5 py-3 d-flex justify-content-between align-items-center mb-5">
        <Link to="/payment">
          <img src={logo} alt="pm logo" className="logo-acc" />
        </Link>
        <h2 className="text-primary fw-bold text-uppercase m-0">NOTIFICATIONS</h2>
        <Link to="/payment">
          <IoCloseCircle size={40} className="text-primary" />
        </Link>
      </div>

      <div className="container px-5">
        <div className="mb-4" style={{ maxWidth: "28rem" }}>
          <label htmlFor="paymentStatus" className="text-secondary mb-2">
            Status
          </label>
          <select
            id="paymentStatus"
            className="form-select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
            }}
          >
            <option value="">All</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </div>

        {renderList()}

        {!loading && !error && totalPages > 1 && (
          <div className="d-flex justify-content-center align-items-center gap-3 my-4">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page >= totalPages - 1}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Notifications;
