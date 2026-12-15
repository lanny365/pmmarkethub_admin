import React, { useEffect, useState } from "react";
import {
  EXCHANGE_TOP_UP_METHODS,
  completeExchange,
  payExchangeTopUpViaPaystack,
  quoteExchange,
  verifyExchangePaystack,
} from "../../../../../lib/returnsApi";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const TOP_UP_LABELS = Object.fromEntries(EXCHANGE_TOP_UP_METHODS.map((m) => [m.value, m.label]));

// Settles an approved return by exchanging it for another product. The returned order's
// paid amount is the customer's credit (priced server-side): when the replacement costs
// more they top up by cash/transfer, wallet or Paystack; when it costs less the balance is
// credited to their wallet. See ReturnExchangeService on the backend.
const ExchangePanel = ({ request, products, user, onCompleted }) => {
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [topUpMethod, setTopUpMethod] = useState("CASH");
  const [cashReference, setCashReference] = useState("");
  const [email, setEmail] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState("PICKUP");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A Paystack top-up started earlier that may have been paid after its popup closed.
  const [pendingReference, setPendingReference] = useState("");

  useEffect(() => {
    setPendingReference(request?.raw?.exchangePaymentReference || "");
    setProductId(request?.raw?.replacementProductId ? String(request.raw.replacementProductId) : "");
    setQuantity(1);
    setTopUpMethod("CASH");
    setCashReference("");
    setEmail("");
    setFulfillmentType("PICKUP");
    setError("");
  }, [request?.id]);

  useEffect(() => {
    if (!request?.id || !productId || request.exchange) {
      setQuote(null);
      return undefined;
    }
    let cancelled = false;
    setQuoting(true);
    setError("");
    quoteExchange(request.id, productId, quantity)
      .then((result) => {
        if (!cancelled) setQuote(result);
      })
      .catch((quoteError) => {
        if (cancelled) return;
        setQuote(null);
        setError(quoteError?.message || "Unable to price this exchange.");
      })
      .finally(() => {
        if (!cancelled) setQuoting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [request?.id, request?.exchange, productId, quantity]);

  if (!request) return null;

  // Already exchanged: show what happened.
  if (request.exchange) {
    const done = request.exchange;
    return (
      <section className="return-exchange">
        <h3>Exchange completed</h3>
        <div className="return-admin-detail">
          <div>
            <span>Replacement</span>
            <strong>{done.replacementProductName} x{done.quantity}</strong>
          </div>
          <div>
            <span>Credit from return</span>
            <strong>{formatCurrency(done.creditAmount)}</strong>
          </div>
          <div>
            <span>Replacement price</span>
            <strong>{formatCurrency(done.replacementAmount)}</strong>
          </div>
          <div>
            {done.topUpAmount > 0 ? (
              <>
                <span>Customer paid</span>
                <strong>{formatCurrency(done.topUpAmount)} ({TOP_UP_LABELS[done.topUpMethod] || done.topUpMethod})</strong>
              </>
            ) : done.walletRefundAmount > 0 ? (
              <>
                <span>Balance to wallet</span>
                <strong>{formatCurrency(done.walletRefundAmount)}</strong>
              </>
            ) : (
              <>
                <span>Difference</span>
                <strong>None</strong>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  const amountToPay = Number(quote?.amountToPay || 0);
  const balanceToWallet = Number(quote?.balanceToWallet || 0);
  const availableStock = quote ? Number(quote.availableStock || 0) : null;
  const shortOfStock = availableStock !== null && availableStock < quantity;
  const staffId = user?.id || user?.userId;

  const handleComplete = async () => {
    if (!quote || !productId) return;
    setError("");

    const outcomeText =
      amountToPay > 0
        ? `The customer pays ${formatCurrency(amountToPay)} by ${TOP_UP_LABELS[topUpMethod]}.`
        : balanceToWallet > 0
          ? `${formatCurrency(balanceToWallet)} will be credited to the customer's wallet.`
          : "There is no price difference.";
    const confirmed = window.confirm(
      `Exchange ${quote.originalProductName || "the returned product"} for ${quote.replacementProductName} x${quantity}?\n\n` +
        `Credit: ${formatCurrency(quote.creditAmount)}\nNew price: ${formatCurrency(quote.replacementAmount)}\n${outcomeText}`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const body = {
        replacementProductId: Number(productId),
        quantity,
        fulfillmentType,
        completedBy: staffId != null ? Number(staffId) : null,
      };

      if (amountToPay > 0 && topUpMethod === "PAYSTACK") {
        const outcome = await payExchangeTopUpViaPaystack(request.id, { ...body, email: email.trim() || null });
        if (!outcome.settled) {
          setPendingReference(outcome.reference);
          setError(`${outcome.message} Reference: ${outcome.reference}. Use "Check Paystack payment" once the customer has paid.`);
          return;
        }
      } else {
        await completeExchange(request.id, {
          ...body,
          topUpMethod: amountToPay > 0 ? topUpMethod : null,
          topUpReference: topUpMethod === "CASH" ? cashReference.trim() || null : null,
        });
      }
      onCompleted?.(`Exchange completed for ${request.referenceNo}. ${outcomeText}`);
    } catch (completeError) {
      setError(completeError?.message || "Unable to complete the exchange.");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckPending = async () => {
    setError("");
    setBusy(true);
    try {
      const result = await verifyExchangePaystack(pendingReference);
      if (result?.status === "success") {
        onCompleted?.(`Exchange completed for ${request.referenceNo} (Paystack ${pendingReference}).`);
      } else {
        setError(result?.message || "Payment has not been confirmed yet.");
      }
    } catch (checkError) {
      setError(checkError?.message || "Unable to check the Paystack payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="return-exchange">
      <h3>Exchange for another product</h3>
      {error && <div className="return-alert return-alert-error">{error}</div>}
      {pendingReference && (
        <div className="return-actions">
          <button type="button" className="return-secondary-btn" onClick={handleCheckPending} disabled={busy}>
            Check Paystack payment ({pendingReference})
          </button>
        </div>
      )}

      <div className="return-form-grid">
        <label className="return-field">
          <span>Replacement product</span>
          <select value={productId} onChange={(event) => setProductId(event.target.value)} disabled={busy}>
            <option value="">Select product</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} - {formatCurrency(product.price)}
              </option>
            ))}
          </select>
        </label>

        <label className="return-field">
          <span>Quantity</span>
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
            disabled={busy}
          />
        </label>
      </div>

      {quoting && <div className="return-loading">Pricing exchange...</div>}

      {quote && !quoting && (
        <>
          <div className="return-admin-detail">
            <div>
              <span>Credit from return</span>
              <strong>{formatCurrency(quote.creditAmount)}</strong>
            </div>
            <div>
              <span>Replacement price</span>
              <strong>{formatCurrency(quote.replacementAmount)}</strong>
            </div>
            <div className={`return-exchange-outcome ${amountToPay > 0 ? "pay" : balanceToWallet > 0 ? "refund" : ""}`}>
              <span>{amountToPay > 0 ? "Customer adds" : balanceToWallet > 0 ? "Balance to wallet" : "Difference"}</span>
              <strong>{formatCurrency(amountToPay || balanceToWallet)}</strong>
            </div>
            <div>
              <span>Stock available</span>
              <strong className={shortOfStock ? "return-exchange-short" : ""}>{availableStock}</strong>
            </div>
          </div>

          {amountToPay > 0 && (
            <div className="return-form-grid">
              <label className="return-field">
                <span>How the customer pays</span>
                <select value={topUpMethod} onChange={(event) => setTopUpMethod(event.target.value)} disabled={busy}>
                  {EXCHANGE_TOP_UP_METHODS.map((method) => (
                    <option key={method.value} value={method.value}>{method.label}</option>
                  ))}
                </select>
              </label>
              {topUpMethod === "CASH" && (
                <label className="return-field">
                  <span>Receipt / transfer ref (optional)</span>
                  <input type="text" value={cashReference} onChange={(event) => setCashReference(event.target.value)} disabled={busy} />
                </label>
              )}
              {topUpMethod === "PAYSTACK" && (
                <label className="return-field">
                  <span>Customer email (optional)</span>
                  <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} />
                </label>
              )}
            </div>
          )}

          <label className="return-field">
            <span>Replacement handover</span>
            <select value={fulfillmentType} onChange={(event) => setFulfillmentType(event.target.value)} disabled={busy}>
              <option value="PICKUP">Collected at the counter</option>
              <option value="DELIVERY">Delivered to the customer</option>
            </select>
          </label>
        </>
      )}

      <div className="return-actions">
        <button
          type="button"
          className="return-primary-btn"
          onClick={handleComplete}
          disabled={busy || quoting || !quote || shortOfStock}
        >
          {busy
            ? "Processing..."
            : amountToPay > 0 && topUpMethod === "PAYSTACK"
              ? `Collect ${formatCurrency(amountToPay)} via Paystack`
              : "Complete Exchange"}
        </button>
      </div>
    </section>
  );
};

export default ExchangePanel;
