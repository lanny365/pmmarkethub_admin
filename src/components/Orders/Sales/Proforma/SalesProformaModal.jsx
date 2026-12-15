import React from "react";
import SalesProforma from "./SalesProforma.jsx";

const SalesProformaModal = ({ isOpen, toggleSalesProformaModal }) => {
  if (!isOpen) return null;

  return (
    <div className="proforma_modal">
      <div className="proforma_modal-overlay" onClick={toggleSalesProformaModal}></div>
      <div className="proforma_modal-content sales-proforma-modal">
        <SalesProforma />
      </div>
    </div>
  );
};

export default SalesProformaModal;
