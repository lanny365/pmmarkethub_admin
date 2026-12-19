import { useEffect } from "react";

// Paystack return page for an exchange top-up. It only ever opens inside the popup started
// by payExchangeTopUpViaPaystack (returnsApi.js); the return screen in the main tab verifies
// the payment itself, so this page just closes the popup to hand focus back.
const ExchangePaymentCallback = () => {
  useEffect(() => {
    const timer = setTimeout(() => window.close(), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div style={{ padding: "2rem", textAlign: "center", fontFamily: "inherit", fontSize: "1.4rem" }}>
      <h2>Payment submitted</h2>
      <p>Returning you to the exchange screen... You can close this window if it stays open.</p>
    </div>
  );
};

export default ExchangePaymentCallback;
