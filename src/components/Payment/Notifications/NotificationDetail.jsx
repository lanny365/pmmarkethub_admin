import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { IoCloseCircle } from "react-icons/io5";
import logo from "../../../assets/images/adminLogo.png";
import {
  fetchPaymentNotification,
  formatDateTime,
  formatNaira,
  paymentTitle,
} from "../../../lib/paymentNotificationsApi";
import "../../Accounting/Account.css";

const NotificationDetail = () => {
  const { id } = useParams();
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setPayment(null);
    setError("");
    fetchPaymentNotification(id)
      .then((result) => {
        if (!current) return;
        if (result?.id) setPayment(result);
        else setError("Payment not found.");
      })
      .catch((loadError) => {
        if (current) setError(loadError?.message || "Could not load this payment.");
      });
    return () => {
      current = false;
    };
  }, [id]);

  const details = payment
    ? [
        ["Amount", formatNaira(payment.amount)],
        ["Customer", payment.customerName],
        ["Email", payment.customerEmail],
        ["Order", payment.orderId ? `#${payment.orderId}` : ""],
        ["Payment type", payment.installment ? "Installment" : "One-off"],
        ["Method", String(payment.method || "").replace(/_/g, " ")],
        ["Reference", payment.reference],
        ["Gateway reference", payment.gatewayReference],
        ["Started", formatDateTime(payment.createdAt)],
        ["Paid", formatDateTime(payment.paidAt)],
        ["Reason for failure", payment.failureReason],
      ].filter(([, value]) => value && value !== "-")
    : [];

  return (
    <div className="payment-subpage bg-white min-vh-100 d-flex flex-column">
      <div className="px-5 py-3 d-flex justify-content-between align-items-center mb-5">
        <Link to="/payment">
          <img src={logo} alt="pm logo" className="logo-acc" />
        </Link>
        <h2 className="text-primary fw-bold text-uppercase m-0">NOTIFICATIONS</h2>
        <Link to="/payment/notifications">
          <IoCloseCircle size={40} className="text-primary" />
        </Link>
      </div>

      <div className="container px-5">
        {error ? (
          <p className="text-center text-danger py-5">{error}</p>
        ) : !payment ? (
          <p className="text-center text-secondary py-5">Loading payment...</p>
        ) : (
          <div className="ps-0 ps-md-5">
            <h5 className="fw-bold text-primary mb-4">{paymentTitle(payment)}</h5>
            <ul className="list-unstyled text-secondary fs-5">
              {details.map(([label, value]) => (
                <li key={label} className="mb-3">
                  <strong className="text-dark">{label}:</strong> {value}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationDetail;
