import React, { useState, useEffect } from "react";
import "./WalkInSupCus.css";
import { FaTimes, FaChevronLeft, FaChevronRight, FaFileExcel, FaCheck } from "react-icons/fa";
import { IoGridOutline } from "react-icons/io5";
import { exportCustomerReport, fetchCustomerPage } from "../../customerReport";

const WalkInSupCus = ({ closeModal }) => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize] = useState(20); // Changed to match API default
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [apiError, setApiError] = useState("");

  // Date filter states (optional)
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  // The dates the table is showing: typed dates count only once Apply is pressed.
  const [appliedDates, setAppliedDates] = useState({ startDate: "", endDate: "" });

  const fetchSuspendedWalkInCustomers = async (page = 0, dates = appliedDates) => {
    try {
      setLoading(true);
      setApiError("");
      const result = await fetchCustomerPage("suspended-walk-in", { page, size: pageSize, ...dates });
      setCustomers(result.customers);
      setTotalItems(result.total);
      setTotalPages(Math.ceil(result.total / pageSize) || 1);
      setCurrentPage(page);
    } catch (error) {
      setApiError(error?.message || "Could not load the suspended walk-in customers.");
      setCustomers([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuspendedWalkInCustomers(0);
  }, []);

  const applyDates = (dates) => {
    setAppliedDates(dates);
    fetchSuspendedWalkInCustomers(0, dates);
  };

  const handleDateFilterApply = () => applyDates({ startDate, endDate });

  const handleClearDateFilters = () => {
    setStartDate("");
    setEndDate("");
    applyDates({ startDate: "", endDate: "" });
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 0 && newPage < totalPages) {
      fetchSuspendedWalkInCustomers(newPage);
    }
  };

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      setApiError("");
      const count = await exportCustomerReport("suspended-walk-in", appliedDates);
      if (count === 0) setApiError("No suspended walk-in customers to export.");
    } catch (error) {
      setApiError(error?.message || "Could not export the suspended walk-in customers.");
    } finally {
      setExporting(false);
    }
  };

  // Calculate display page (0-based to 1-based)
  const displayPage = currentPage + 1;

  // The server already returns one page, so `customers` is what the table shows.
  const startIndex = currentPage * pageSize;

  // Function to format date for display
  const formatDateForDisplay = (dateString) => {
    if (!dateString) return 'N/A';
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString;
      
      // Format as DD/MM/YYYY
      const day = date.getDate().toString().padStart(2, '0');
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const year = date.getFullYear();
      
      return `${day}/${month}/${year}`;
    } catch (error) {
      console.error("Error formatting date:", error);
      return dateString;
    }
  };

  return (
    <div className="walkin-suspended-report-standard">
      <div className="heading">
        <div></div>
        <div style={{ textAlign: 'center' }}>
          <h1 className="heading1">PM MARKET HUB</h1>
          <p className="p1">64-00U1 ROAD.BNJOU-STATE</p>
          <p className="p1">TEL: 0800XXXX</p>
        </div>
        <div className="icon-div">
          <IoGridOutline className="icon1" style={{ fontSize: '2.2rem' }} />
          <FaTimes className="icon2" onClick={closeModal} />
        </div>
      </div>

      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        marginBottom: '25px',
        flexWrap: 'wrap',
        gap: '15px'
      }}>
        {/* Date filters toggle and buttons */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowDateFilters(!showDateFilters)}
            style={{
              backgroundColor: 'transparent',
              color: '#0867db',
              border: '1px solid #0867db',
              padding: '8px 16px',
              borderRadius: '6px',
              fontSize: '1.2rem',
              fontWeight: '500',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = '#0867db';
              e.target.style.color = 'white';
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = 'transparent';
              e.target.style.color = '#0867db';
            }}
          >
            {showDateFilters ? 'Hide Date Filters' : 'Show Date Filters'}
          </button>
          
          {showDateFilters && (
            <div style={{ 
              display: 'flex', 
              gap: '8px', 
              alignItems: 'center', 
              flexWrap: 'wrap',
              backgroundColor: '#f8f9fa',
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid #dee2e6'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <label style={{ fontSize: '1.2rem', color: '#495057', fontWeight: '500' }}>
                  From:
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    padding: '8px',
                    border: '1px solid #dee2e6',
                    borderRadius: '4px',
                    fontSize: '1.2rem',
                    minWidth: '150px'
                  }}
                />
              </div>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <label style={{ fontSize: '1.2rem', color: '#495057', fontWeight: '500' }}>
                  To:
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    padding: '8px',
                    border: '1px solid #dee2e6',
                    borderRadius: '4px',
                    fontSize: '1.2rem',
                    minWidth: '150px'
                  }}
                />
              </div>
              
              <div style={{ display: 'flex', gap: '5px' }}>
                <button
                  onClick={handleDateFilterApply}
                  style={{
                    backgroundColor: '#28a745',
                    color: 'white',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '1.2rem',
                    fontWeight: '500',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => e.target.style.backgroundColor = '#218838'}
                  onMouseLeave={(e) => e.target.style.backgroundColor = '#28a745'}
                >
                  Apply
                </button>
                <button
                  onClick={handleClearDateFilters}
                  style={{
                    backgroundColor: '#dc3545',
                    color: 'white',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '1.2rem',
                    fontWeight: '500',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => e.target.style.backgroundColor = '#c82333'}
                  onMouseLeave={(e) => e.target.style.backgroundColor = '#dc3545'}
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
        
        {/* Export to Excel button */}
        <div>
          <button
            onClick={handleExportExcel}
            disabled={loading || exporting || customers.length === 0}
            style={{
              backgroundColor: customers.length === 0 ? '#e9ecef' : 'transparent',
              color: customers.length === 0 ? '#999' : '#28a745',
              border: `2px solid ${customers.length === 0 ? '#ced4da' : '#28a745'}`,
              padding: '10px 20px',
              borderRadius: '6px',
              fontSize: '1.3rem',
              fontWeight: '600',
              cursor: customers.length === 0 ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.2s',
              height: '44px',
              whiteSpace: 'nowrap'
            }}
            onMouseEnter={(e) => {
              if (customers.length > 0) {
                e.target.style.backgroundColor = '#28a745';
                e.target.style.color = 'white';
              }
            }}
            onMouseLeave={(e) => {
              if (customers.length > 0) {
                e.target.style.backgroundColor = 'transparent';
                e.target.style.color = '#28a745';
              }
            }}
          >
            <FaFileExcel size={18} />
            {exporting ? "Exporting..." : "Export to Excel"}
            {!exporting && totalItems > 0 && ` (${totalItems})`}
          </button>
        </div>
      </div>

      {/* Error message */}
      {apiError && (
        <div style={{
          backgroundColor: '#f8d7da',
          color: '#721c24',
          padding: '12px',
          marginBottom: '15px',
          borderRadius: '4px',
          border: '1px solid #f5c6cb',
          textAlign: 'center',
          fontSize: '1.3rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '1.5rem' }}>⚠️</span>
          <span>{apiError}</span>
          <button
            onClick={() => {
              setApiError("");
              fetchSuspendedWalkInCustomers(0);
            }}
            style={{
              backgroundColor: 'transparent',
              color: '#721c24',
              border: '1px solid #721c24',
              padding: '4px 12px',
              borderRadius: '4px',
              fontSize: '1.4rem',
              cursor: 'pointer',
              marginLeft: '10px'
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* table */}
      <div className="table-div">
        <div>
          <p className="heading2">SUSPENDED WALK-IN CUSTOMER REPORT</p>
        </div>

        {/* table header */}
        <div style={{ width: '100%' }}>
          <div className="tr1">
            <div style={{ width: '10%', textAlign: 'center' }}>S/N</div>
            <div style={{ width: '15%', textAlign: 'center' }}>DATE</div>
            <div style={{ width: '25%', textAlign: 'center' }}>FULL-NAME</div>
            <div style={{ width: '10%', textAlign: 'center' }}>GENDER</div>
            <div style={{ width: '20%', textAlign: 'center' }}>ACCOUNT NUMBER</div>
            <div style={{ width: '20%', textAlign: 'center' }}>REASON</div>
          </div>

          {/* table body */}
          {loading ? (
            <div style={{
              textAlign: 'center',
              padding: '40px',
              color: '#666',
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #dee2e6',
              fontSize: '1.4rem'
            }}>
              Loading suspended walk-in customers report...
            </div>
          ) : customers.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '40px',
              color: '#666',
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #dee2e6',
              fontSize: '1.4rem'
            }}>
              No suspended walk-in customers found in the system
            </div>
          ) : (
            <>
              {customers.map((customer, index) => {
                const fullName = `${customer.firstName || ''} ${customer.surname || ''}`.trim();
                const displayIndex = startIndex + index + 1;
                // Use dateSuspended if available, otherwise use dateCreated
                const displayDate = formatDateForDisplay(customer.dateSuspended || customer.dateCreated);

                return (
                  <div
                    key={customer.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      width: '100%',
                      padding: '12px 10px',
                      borderBottom: '1px solid #dee2e6',
                      backgroundColor: index % 2 === 0 ? '#ffffff' : '#f8f9fa',
                      fontSize: '1.3rem',
                      minHeight: '55px'
                    }}
                  >
                    {/* S/N */}
                    <div style={{
                      width: '10%',
                      textAlign: 'center',
                      fontWeight: '500',
                      color: '#0867db'
                    }}>
                      {displayIndex}
                    </div>

                    {/* DATE - Use suspended date or creation date */}
                    <div style={{
                      width: '15%',
                      fontWeight: '500',
                      color: '#0867db',
                      textAlign: 'center'
                    }}>
                      {displayDate}
                    </div>

                    {/* FULL-NAME */}
                    <div style={{
                      width: '25%',
                      fontWeight: '500',
                      color: '#0867db',
                      textAlign: 'center'
                    }}>
                      {fullName || 'N/A'}
                    </div>

                    {/* GENDER */}
                    <div style={{
                      width: '10%',
                      textAlign: 'center',
                      fontWeight: '500',
                      color: '#0867db'
                    }}>
                      {customer.gender ? 
                        (customer.gender === "MALE" ? "M" : 
                         customer.gender === "FEMALE" ? "F" : 
                         customer.gender.charAt(0).toUpperCase()) : 
                        'N/A'}
                    </div>

                    {/* ACCOUNT NUMBER */}
                    <div style={{
                      width: '20%',
                      fontFamily: 'monospace',
                      fontWeight: '500',
                      textAlign: 'center',
                      color: '#0867db',
                      letterSpacing: '0.5px',
                      fontSize: '1.25rem'
                    }}>
                      {customer.accountNumber || 'N/A'}
                    </div>

                    {/* REASON */}
                    <div style={{
                      width: '20%',
                      textAlign: 'center'
                    }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '6px 12px',
                          borderRadius: '12px',
                          fontSize: '1.2rem',
                          fontWeight: '500',
                          backgroundColor: '#f8d7da',
                          color: '#721c24',
                          maxWidth: '200px',
                          textAlign: 'center',
                          wordBreak: 'break-word'
                        }}
                      >
                        {customer.reason || 'Suspended'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {/* Pagination Controls */}
          {!loading && customers.length > 0 && totalPages > 1 && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '15px 20px',
              backgroundColor: '#f8f9fa',
              borderTop: '2px solid #dee2e6',
              marginTop: '5px',
              flexWrap: 'wrap',
              gap: '15px'
            }}>
              <div style={{ fontSize: '1.3rem', color: '#0867db' }}>
                Showing {startIndex + 1} to {Math.min((currentPage + 1) * pageSize, totalItems)} of {totalItems} customers
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 0}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: currentPage === 0 ? '#e9ecef' : '#0867db',
                    color: currentPage === 0 ? '#999' : 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: currentPage === 0 ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '1.3rem',
                    fontWeight: '500',
                    transition: 'background-color 0.2s'
                  }}
                >
                  <FaChevronLeft size={12} />
                  Previous
                </button>

                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i;
                    } else if (currentPage <= 2) {
                      pageNum = i;
                    } else if (currentPage >= totalPages - 3) {
                      pageNum = totalPages - 5 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }

                    if (pageNum < 0 || pageNum >= totalPages) return null;

                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        style={{
                          padding: '8px 12px',
                          backgroundColor: currentPage === pageNum ? '#0867db' : '#e9ecef',
                          color: currentPage === pageNum ? 'white' : '#495057',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          minWidth: '40px',
                          fontWeight: currentPage === pageNum ? 'bold' : 'normal',
                          fontSize: '1.3rem',
                          transition: 'background-color 0.2s'
                        }}
                      >
                        {pageNum + 1}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages - 1}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: currentPage === totalPages - 1 ? '#e9ecef' : '#0867db',
                    color: currentPage === totalPages - 1 ? '#999' : 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: currentPage === totalPages - 1 ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '1.3rem',
                    fontWeight: '500',
                    transition: 'background-color 0.2s'
                  }}
                >
                  Next
                  <FaChevronRight size={12} />
                </button>
              </div>

              <div style={{ fontSize: '1.2rem', color: '#666', fontWeight: '500' }}>
                Page {displayPage} of {totalPages}
              </div>
            </div>
          )}

          {/* Summary footer */}
          {!loading && (
            <div style={{
              padding: '15px 20px',
              backgroundColor: '#e9ecef',
              borderTop: totalPages <= 1 ? '2px solid #dee2e6' : 'none',
              textAlign: 'center',
              fontSize: '1.3rem',
              color: '#495057',
              fontWeight: '500'
            }}>
              {customers.length === 0 ? (
                <>No suspended walk-in customers found in the system</>
              ) : (
                <>
                  Total: {totalItems} suspended walk-in customer{totalItems !== 1 ? 's' : ''}
                  {totalPages > 1 && ` • Page ${displayPage} of ${totalPages}`}
                  {startDate && ` • Filtered from ${startDate}`}
                  {endDate && ` to ${endDate}`}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WalkInSupCus;
