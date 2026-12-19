import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { IoArrowBack } from "react-icons/io5";
import { IoChevronDown } from "react-icons/io5";
import logo from "../../assets/images/adminLogo.png";
import "../../Styles/ModuleStandard.css";
import "./Payment.css";
import { useAuth } from "../../context/AuthContext";
import ModuleUserChip from "../shared/ModuleUserChip";

const Payment = () => {
  const [showDropdown, setShowDropdown] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleBalanceOption = (option) => {
    setShowDropdown(false);
    if (option === 'customer') {
      navigate('/payment/balances');
    } else if (option === 'main') {
      navigate('/payment/main-balance');
    }
  };

  return (
    <div className="payment-hub">
      <nav className="payment-hub-nav">
        <Link to="/adminDashboard" className="payment-hub-logo">
          <img src={logo} alt="pm logo" />
        </Link>

        <div className="payment-hub-links">
          <div className="payment-hub-dropdown">
            <button
              type="button"
              className="payment-hub-link payment-hub-dropdown-toggle"
              onClick={() => setShowDropdown(!showDropdown)}
              aria-expanded={showDropdown}
            >
              <span>Balances</span>
              <IoChevronDown size={16} />
            </button>

            {showDropdown && (
              <div className="payment-hub-dropdown-menu">
                <button type="button" onClick={() => handleBalanceOption('customer')}>
                  Customer Balance
                </button>
                <button type="button" onClick={() => handleBalanceOption('main')}>
                  Main Balance
                </button>
              </div>
            )}
          </div>

          <Link to="/payment/disputes" className="payment-hub-link">Disputes</Link>
          <Link to="/payment/notifications" className="payment-hub-link">Notification</Link>
        </div>

        <div className="payment-hub-actions">
          <ModuleUserChip user={user} />
          <Link to="/adminDashboard" className="payment-hub-back" aria-label="Back to dashboard">
            <IoArrowBack size={26} />
          </Link>
          <Link to="/">
            <button type="button" className="payment-hub-logout">Log Out</button>
          </Link>
        </div>
      </nav>

      <main className="payment-hub-main">
        <div className="payment-hub-hero">
          <div className="payment-hub-art" aria-hidden="true">
            <div className="payment-hub-art-card">
              <small>PAYMENTS</small>
              <span className="payment-hub-art-field">myemail@email.com</span>
              <span className="payment-hub-art-field">********</span>
              <span className="payment-hub-art-pay">Pay $120</span>
            </div>
          </div>
          <h1 className="payment-hub-title">PAYMENT</h1>
        </div>
      </main>
    </div>
  );
};

export default Payment;
