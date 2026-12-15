import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./Proforma.css";
import BranchBadge from "../../../shared/BranchBadge";
import "./ProformaQuery.css";
import { apiRequest } from "../../../../lib/config";
import { formatReceiptDate } from "../../../Admin/Approvals/shared/receiptUtils";
import "../../../Admin/Approvals/shared/SalesReceipt.css";

const PO_COMPANY_NAME = "PM MARKET HUB";

// Unwrap the various list envelopes used across the API.
const unwrapList = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.content)) return response.content;
  if (Array.isArray(response?.response)) return response.response;
  if (Array.isArray(response?.response?.data)) return response.response.data;
  if (Array.isArray(response?.response?.content)) return response.response.content;
  return [];
};

const supplierNameOf = (supplier) =>
  supplier?.customerName || supplier?.companyName || supplier?.name || supplier?.contactName || "Supplier";

const productNameOf = (product) => product?.productName || product?.name || `Product ${product?.id}`;

const generatePoNumber = () => {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `PO-${stamp}-${suffix}`;
};

const PurchaseOrder = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [supplierQuery, setSupplierQuery] = useState("");
  const [supplier, setSupplier] = useState(null);
  const [showSupplierList, setShowSupplierList] = useState(false);

  const [productQuery, setProductQuery] = useState("");
  const [showProductList, setShowProductList] = useState(false);
  // [{ product, quantity }]
  const [lines, setLines] = useState([]);

  const [purchaseOrder, setPurchaseOrder] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [supplierRes, productRes] = await Promise.all([
          apiRequest("/users/suppliers", "GET"),
          apiRequest("/products?size=500", "GET"),
        ]);
        setSuppliers(unwrapList(supplierRes));
        setProducts(unwrapList(productRes));
      } catch {
        setError("Failed to load suppliers or products. Please refresh.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filteredSuppliers = useMemo(() => {
    const q = supplierQuery.trim().toLowerCase();
    if (!q) return suppliers.slice(0, 50);
    return suppliers
      .filter((s) =>
        [supplierNameOf(s), s.contactName, s.contactPhoneNo, s.supplierId]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [suppliers, supplierQuery]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const chosen = new Set(lines.map((line) => line.product.id));
    return products
      .filter((p) => !chosen.has(p.id))
      .filter((p) =>
        !q ||
        [productNameOf(p), p.productCode, p.productDescription]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [products, productQuery, lines]);

  const selectSupplier = (s) => {
    setSupplier(s);
    setSupplierQuery(supplierNameOf(s));
    setShowSupplierList(false);
    setError("");
  };

  const addProduct = (product) => {
    setLines((prev) => [...prev, { product, quantity: "1" }]);
    setProductQuery("");
    setShowProductList(false);
    setError("");
  };

  const updateQuantity = (productId, quantity) => {
    setLines((prev) => prev.map((line) => (line.product.id === productId ? { ...line, quantity } : line)));
  };

  const removeLine = (productId) => {
    setLines((prev) => prev.filter((line) => line.product.id !== productId));
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!supplier) {
      setError("Please select a supplier.");
      return;
    }
    if (lines.length === 0) {
      setError("Please add at least one product.");
      return;
    }
    if (lines.some((line) => !(Number(line.quantity) > 0))) {
      setError("Every selected product needs a quantity greater than zero.");
      return;
    }
    setError("");
    setPurchaseOrder({
      poNumber: generatePoNumber(),
      date: new Date(),
      supplier,
      items: lines.map((line) => ({
        product: productNameOf(line.product),
        description: line.product.productDescription || "—",
        quantity: Number(line.quantity),
      })),
    });
  };

  return (
    <div>
      <div className="proforma-container">
        <div className="proforma-hero">
          <p className="proforma-eyebrow">Inventory Supplier Workflow</p>
          <h1 className="proforma-title">Generate Purchase Order</h1>
          <div style={{ marginTop: "0.4rem" }}>
            <BranchBadge />
          </div>
          <p className="proforma-subtitle">
            Pick a supplier, add the products and quantities you want to order, then generate a printable purchase order.
          </p>
        </div>

        {error && (
          <div className="mb-3 alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleGenerate}>
          <label>Supplier</label>
          <div className="po-search">
            <input
              type="text"
              className="invoice_input po-input"
              placeholder={loading ? "Loading suppliers..." : "Search supplier by name, contact or phone"}
              value={supplierQuery}
              disabled={loading}
              onChange={(e) => {
                setSupplierQuery(e.target.value);
                setSupplier(null);
                setShowSupplierList(true);
              }}
              onFocus={() => setShowSupplierList(true)}
              onBlur={() => setTimeout(() => setShowSupplierList(false), 150)}
            />
            {showSupplierList && !loading && (
              <ul className="po-dropdown">
                {filteredSuppliers.length === 0 ? (
                  <li className="po-dropdown-empty">No suppliers found</li>
                ) : (
                  filteredSuppliers.map((s) => (
                    <li key={s.id} onMouseDown={() => selectSupplier(s)}>
                      <strong>{supplierNameOf(s)}</strong>
                      {s.contactPhoneNo ? <span>{s.contactPhoneNo}</span> : null}
                    </li>
                  ))
                )}
              </ul>
            )}
            {supplier && <small className="po-selected">✓ Selected: {supplierNameOf(supplier)}</small>}
          </div>

          <label style={{ marginTop: "1.2rem", display: "block" }}>Products</label>
          <div className="po-search">
            <input
              type="text"
              className="invoice_input po-input"
              placeholder={loading ? "Loading products..." : "Search product by name or code"}
              value={productQuery}
              disabled={loading}
              onChange={(e) => {
                setProductQuery(e.target.value);
                setShowProductList(true);
              }}
              onFocus={() => setShowProductList(true)}
              onBlur={() => setTimeout(() => setShowProductList(false), 150)}
            />
            {showProductList && !loading && (
              <ul className="po-dropdown">
                {filteredProducts.length === 0 ? (
                  <li className="po-dropdown-empty">No products found</li>
                ) : (
                  filteredProducts.map((p) => (
                    <li key={p.id} onMouseDown={() => addProduct(p)}>
                      <strong>{productNameOf(p)}</strong>
                      {p.productCode ? <span>{p.productCode}</span> : null}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {lines.length > 0 && (
            <div className="po-lines">
              {lines.map((line, index) => (
                <div className="po-line" key={line.product.id}>
                  <span className="po-line-sn">{index + 1}</span>
                  <div className="po-line-info">
                    <strong>{productNameOf(line.product)}</strong>
                    {line.product.productDescription ? <span>{line.product.productDescription}</span> : null}
                  </div>
                  <input
                    type="number"
                    min="1"
                    className="po-qty"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={(e) => updateQuantity(line.product.id, e.target.value)}
                  />
                  <button
                    type="button"
                    className="po-remove"
                    onClick={() => removeLine(line.product.id)}
                    aria-label={`Remove ${productNameOf(line.product)}`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            type="submit"
            value="GENERATE PURCHASE ORDER"
            className="invoice-enter"
            disabled={loading || !supplier || lines.length === 0}
            style={{
              backgroundColor: !supplier || lines.length === 0 ? "#ccc" : "",
              cursor: !supplier || lines.length === 0 ? "not-allowed" : "pointer",
            }}
          />
        </form>
      </div>

      <PurchaseOrderDocument order={purchaseOrder} onClose={() => setPurchaseOrder(null)} />
    </div>
  );
};

// Printable purchase order, laid out like the sales receipt (SalesReceipt.jsx) and reusing
// its stylesheet, including the print rules that hide the rest of the app.
const PurchaseOrderDocument = ({ order, onClose }) => {
  useEffect(() => {
    if (!order) return undefined;
    document.body.classList.add("sales-receipt-open");
    const previousTitle = document.title;
    document.title = `Purchase Order ${order.poNumber}`;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("sales-receipt-open");
      document.title = previousTitle;
      window.removeEventListener("keydown", onKey);
    };
  }, [order, onClose]);

  if (!order) return null;

  const { supplier, items } = order;
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  return createPortal(
    <div className="sr-overlay" role="dialog" aria-modal="true" aria-label="Purchase order">
      <div className="sr-toolbar">
        <span>Purchase Order {order.poNumber}</span>
        <div>
          <button type="button" className="sr-btn sr-btn-primary" onClick={() => window.print()}>
            Print / Save PDF
          </button>
          <button type="button" className="sr-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <div className="sr-scroll">
        <article className="sr-page">
          <header className="sr-letterhead">
            <h1>{PO_COMPANY_NAME}</h1>
          </header>

          <section className="sr-meta">
            <div className="sr-billto">
              <h2>PURCHASE ORDER</h2>
              <span className="sr-label">Supplier Contact:</span>
              {supplier.contactName ? <strong>{supplier.contactName}</strong> : null}
              {supplier.contactPhoneNo ? <span>{supplier.contactPhoneNo}</span> : null}
              {supplier.contactEmail ? <span>{supplier.contactEmail}</span> : null}
              {supplier.address ? <span>{supplier.address}</span> : null}
            </div>
            <dl className="sr-meta-list">
              <div><dt>PO No.:</dt><dd>{order.poNumber}</dd></div>
              <div><dt>PO Date:</dt><dd>{formatReceiptDate(order.date)}</dd></div>
              {supplier.supplierId ? <div><dt>Supplier ID:</dt><dd>{supplier.supplierId}</dd></div> : null}
              {supplier.paymentTerms ? <div><dt>Payment Terms:</dt><dd>{supplier.paymentTerms}</dd></div> : null}
              {supplier.deliveryTerms ? <div><dt>Delivery Terms:</dt><dd>{supplier.deliveryTerms}</dd></div> : null}
            </dl>
          </section>

          <section className="sr-project">
            <span className="sr-project-tag">SUPPLIER</span>
            <div>
              <strong>{supplierNameOf(supplier)}</strong>
              <p>Purchase Order · Ref {order.poNumber}</p>
            </div>
          </section>

          <h3 className="sr-section-title">Items Ordered</h3>
          <table className="sr-table">
            <thead>
              <tr>
                <th className="sr-c">S/N</th>
                <th>Product</th>
                <th>Description</th>
                <th className="sr-c">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={`${item.product}-${index}`}>
                  <td className="sr-c">{index + 1}</td>
                  <td>{item.product}</td>
                  <td>{item.description}</td>
                  <td className="sr-c">{item.quantity}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="sr-total">
                <td colSpan={3}>TOTAL QUANTITY</td>
                <td className="sr-c">{totalQuantity}</td>
              </tr>
            </tfoot>
          </table>

          <h3 className="sr-section-title">Notes</h3>
          <ul className="sr-notes">
            <li>Please supply the items listed above in the stated quantities.</li>
            <li>Quote purchase order number {order.poNumber} on your invoice and delivery waybill.</li>
          </ul>

          <footer className="sr-sign">
            <span>For {PO_COMPANY_NAME}</span>
            <span className="sr-sign-line">____________________________</span>
            <span>Authorized Signatory</span>
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
};

export default PurchaseOrder;
