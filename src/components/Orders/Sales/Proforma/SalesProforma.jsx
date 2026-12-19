import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "../../../Inventory/Supplier/Proforma/Proforma.css";
import "../../../Inventory/Supplier/Proforma/ProformaQuery.css";
import "./SalesProforma.css";
import BranchBadge from "../../../shared/BranchBadge";
import { fetchSellableProducts } from "../../../../lib/inventoryApi";
import {
  amountToWords,
  formatNaira,
  formatReceiptDate,
} from "../../../Admin/Approvals/shared/receiptUtils";
import "../../../Admin/Approvals/shared/SalesReceipt.css";

const PROFORMA_COMPANY_NAME = "PM MARKET HUB";

const productNameOf = (product) => product?.productName || product?.name || `Product ${product?.id}`;

// Stock rows can share a product id across branches, so key lines by stock id.
const lineKeyOf = (product) => product?.stockId ?? product?.id;

const generateProformaNumber = () => {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `PF-${stamp}-${suffix}`;
};

const toNumber = (value) => Number(value) || 0;

const SalesProforma = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [productQuery, setProductQuery] = useState("");
  const [showProductList, setShowProductList] = useState(false);
  // [{ key, product, unitPrice, quantity }]
  const [lines, setLines] = useState([]);
  // [{ id, description, amount }]
  const [addOns, setAddOns] = useState([]);

  const [proforma, setProforma] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setProducts(await fetchSellableProducts());
      } catch {
        setError("Failed to load products. Please refresh.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const chosen = new Set(lines.map((line) => line.key));
    return products
      .filter((p) => !chosen.has(lineKeyOf(p)))
      .filter((p) =>
        !q ||
        [productNameOf(p), p.productCode, p.productDescription]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [products, productQuery, lines]);

  const productsTotal = lines.reduce((sum, line) => sum + toNumber(line.unitPrice) * toNumber(line.quantity), 0);
  const addOnsTotal = addOns.reduce((sum, addOn) => sum + toNumber(addOn.amount), 0);
  const grandTotal = productsTotal + addOnsTotal;

  const addProduct = (product) => {
    setLines((prev) => [
      ...prev,
      {
        key: lineKeyOf(product),
        product,
        unitPrice: String(product.sellingPrice ?? product.price ?? product.unitPrice ?? ""),
        quantity: "1",
      },
    ]);
    setProductQuery("");
    setShowProductList(false);
    setError("");
  };

  const updateLine = (key, field, value) => {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, [field]: value } : line)));
  };

  const removeLine = (key) => {
    setLines((prev) => prev.filter((line) => line.key !== key));
  };

  const addAddOn = () => {
    setAddOns((prev) => [...prev, { id: Date.now() + Math.random(), description: "", amount: "" }]);
  };

  const updateAddOn = (id, field, value) => {
    setAddOns((prev) => prev.map((addOn) => (addOn.id === id ? { ...addOn, [field]: value } : addOn)));
  };

  const removeAddOn = (id) => {
    setAddOns((prev) => prev.filter((addOn) => addOn.id !== id));
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    if (lines.length === 0) {
      setError("Please add at least one product.");
      return;
    }
    if (lines.some((line) => !(toNumber(line.quantity) > 0))) {
      setError("Every selected product needs a quantity greater than zero.");
      return;
    }
    if (lines.some((line) => toNumber(line.unitPrice) < 0)) {
      setError("Product amounts cannot be negative.");
      return;
    }
    const filledAddOns = addOns.filter((addOn) => addOn.description.trim() || addOn.amount !== "");
    if (filledAddOns.some((addOn) => !addOn.description.trim() || !(toNumber(addOn.amount) > 0))) {
      setError("Every add-on needs a description and an amount greater than zero.");
      return;
    }
    setError("");
    setProforma({
      number: generateProformaNumber(),
      date: new Date(),
      customer: { name: customerName.trim(), phone: customerPhone.trim() },
      items: lines.map((line) => {
        const unitPrice = toNumber(line.unitPrice);
        const quantity = toNumber(line.quantity);
        return {
          product: productNameOf(line.product),
          description: line.product.productDescription || "—",
          quantity,
          unitPrice,
          amount: unitPrice * quantity,
        };
      }),
      addOns: filledAddOns.map((addOn) => ({
        description: addOn.description.trim(),
        amount: toNumber(addOn.amount),
      })),
      subtotal: productsTotal,
      total: productsTotal + filledAddOns.reduce((sum, addOn) => sum + toNumber(addOn.amount), 0),
    });
  };

  return (
    <div>
      <div className="proforma-container">
        <div className="proforma-hero">
          <p className="proforma-eyebrow">Sales Workflow</p>
          <h1 className="proforma-title">Generate Proforma</h1>
          <div style={{ marginTop: "0.4rem" }}>
            <BranchBadge />
          </div>
          <p className="proforma-subtitle">
            Add the products and quantities for the customer, include any add-ons, then generate a printable proforma invoice.
          </p>
        </div>

        {error && (
          <div className="mb-3 alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleGenerate}>
          <label>Customer (optional)</label>
          <div className="po-addon-row">
            <input
              type="text"
              className="invoice_input po-input"
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <input
              type="text"
              className="invoice_input po-input"
              placeholder="Phone number"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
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
                    <li key={lineKeyOf(p)} onMouseDown={() => addProduct(p)}>
                      <strong>{productNameOf(p)}</strong>
                      <span>₦ {formatNaira(p.sellingPrice ?? p.price)}</span>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {lines.length > 0 && (
            <div className="po-lines">
              {lines.map((line, index) => (
                <div className="po-line" key={line.key}>
                  <span className="po-line-sn">{index + 1}</span>
                  <div className="po-line-info">
                    <strong>{productNameOf(line.product)}</strong>
                    <span>
                      ₦ {formatNaira(line.unitPrice)} × {toNumber(line.quantity)} = ₦{" "}
                      {formatNaira(toNumber(line.unitPrice) * toNumber(line.quantity))}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="po-qty po-amount"
                    placeholder="Amount"
                    title="Unit amount (₦)"
                    value={line.unitPrice}
                    onChange={(e) => updateLine(line.key, "unitPrice", e.target.value)}
                  />
                  <input
                    type="number"
                    min="1"
                    className="po-qty"
                    placeholder="Qty"
                    title="Quantity"
                    value={line.quantity}
                    onChange={(e) => updateLine(line.key, "quantity", e.target.value)}
                  />
                  <button
                    type="button"
                    className="po-remove"
                    onClick={() => removeLine(line.key)}
                    aria-label={`Remove ${productNameOf(line.product)}`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <label style={{ marginTop: "1.2rem", display: "block" }}>Add-ons</label>
          {addOns.map((addOn) => (
            <div className="po-addon-row" key={addOn.id}>
              <input
                type="text"
                className="invoice_input po-input"
                placeholder="Add-on (e.g. Installation, Delivery)"
                value={addOn.description}
                onChange={(e) => updateAddOn(addOn.id, "description", e.target.value)}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                className="invoice_input po-input po-addon-amount"
                placeholder="Amount (₦)"
                value={addOn.amount}
                onChange={(e) => updateAddOn(addOn.id, "amount", e.target.value)}
              />
              <button
                type="button"
                className="po-remove"
                onClick={() => removeAddOn(addOn.id)}
                aria-label="Remove add-on"
              >
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="po-add-addon" onClick={addAddOn}>
            + Add add-on
          </button>

          <div className="po-totals">
            <div><span>Products</span><strong>₦ {formatNaira(productsTotal)}</strong></div>
            <div><span>Add-ons</span><strong>₦ {formatNaira(addOnsTotal)}</strong></div>
            <div className="po-totals-grand"><span>Total</span><strong>₦ {formatNaira(grandTotal)}</strong></div>
          </div>

          <input
            type="submit"
            value="GENERATE PROFORMA"
            className="invoice-enter"
            disabled={loading || lines.length === 0}
            style={{
              backgroundColor: lines.length === 0 ? "#ccc" : "",
              cursor: lines.length === 0 ? "not-allowed" : "pointer",
            }}
          />
        </form>
      </div>

      <ProformaDocument proforma={proforma} onClose={() => setProforma(null)} />
    </div>
  );
};

// Printable proforma invoice, laid out like the sales receipt (SalesReceipt.jsx) and reusing
// its stylesheet, including the print rules that hide the rest of the app.
const ProformaDocument = ({ proforma, onClose }) => {
  useEffect(() => {
    if (!proforma) return undefined;
    document.body.classList.add("sales-receipt-open");
    const previousTitle = document.title;
    document.title = `Proforma Invoice ${proforma.number}`;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("sales-receipt-open");
      document.title = previousTitle;
      window.removeEventListener("keydown", onKey);
    };
  }, [proforma, onClose]);

  if (!proforma) return null;

  const { customer, items, addOns } = proforma;

  return createPortal(
    <div className="sr-overlay" role="dialog" aria-modal="true" aria-label="Proforma invoice">
      <div className="sr-toolbar">
        <span>Proforma Invoice {proforma.number}</span>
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
            <h1>{PROFORMA_COMPANY_NAME}</h1>
          </header>

          <section className="sr-meta">
            <div className="sr-billto">
              <h2>PROFORMA INVOICE</h2>
              <span className="sr-label">Prepared For:</span>
              <strong>{customer.name || "Customer"}</strong>
              {customer.phone ? <span>{customer.phone}</span> : null}
            </div>
            <dl className="sr-meta-list">
              <div><dt>Proforma No.:</dt><dd>{proforma.number}</dd></div>
              <div><dt>Date:</dt><dd>{formatReceiptDate(proforma.date)}</dd></div>
            </dl>
          </section>

          <h3 className="sr-section-title">Items Quoted</h3>
          <table className="sr-table">
            <thead>
              <tr>
                <th className="sr-c">S/N</th>
                <th>Product</th>
                <th className="sr-c">Qty</th>
                <th className="sr-r">Unit Price (NGN)</th>
                <th className="sr-r">Amount (NGN)</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={`${item.product}-${index}`}>
                  <td className="sr-c">{index + 1}</td>
                  <td>{item.product}</td>
                  <td className="sr-c">{item.quantity}</td>
                  <td className="sr-r">₦ {formatNaira(item.unitPrice)}</td>
                  <td className="sr-r">₦ {formatNaira(item.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {addOns.length ? (
                <>
                  <tr>
                    <td colSpan={4} className="sr-r">Subtotal</td>
                    <td className="sr-r">₦ {formatNaira(proforma.subtotal)}</td>
                  </tr>
                  {addOns.map((addOn, index) => (
                    <tr key={`${addOn.description}-${index}`}>
                      <td colSpan={4} className="sr-r">{addOn.description}</td>
                      <td className="sr-r">₦ {formatNaira(addOn.amount)}</td>
                    </tr>
                  ))}
                </>
              ) : null}
              <tr className="sr-total">
                <td colSpan={4}>TOTAL AMOUNT</td>
                <td className="sr-r">₦ {formatNaira(proforma.total)}</td>
              </tr>
            </tfoot>
          </table>

          <p className="sr-words">
            <span className="sr-label">Amount in words: </span>
            <em>{amountToWords(proforma.total)}</em>
          </p>

          <h3 className="sr-section-title">Notes</h3>
          <ul className="sr-notes">
            <li>This is a proforma invoice and not a demand for payment or a receipt.</li>
            <li>Prices are subject to change and availability of stock.</li>
            <li>Please quote proforma number {proforma.number} when making payment.</li>
          </ul>

          <footer className="sr-sign">
            <span>For {PROFORMA_COMPANY_NAME}</span>
            <span className="sr-sign-line">____________________________</span>
            <span>Authorized Signatory</span>
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
};

export default SalesProforma;
