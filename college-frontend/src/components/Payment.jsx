import { useState } from 'react';
import { api, pick } from '../api.js';
import { SHOW_DEV_PAYMENT } from '../config.js';
import { Alert, KeyValues, useAction } from './ui.jsx';

// Two-step payment: create an order on the backend, then (in dev) fire the FakePay webhook.
// createOrder: () => Promise<order>, onPaid: called after a successful simulated payment.
export default function Payment({ label = 'Pay now', createOrder, onPaid }) {
  const [order, setOrder] = useState(null);
  const { busy, error, ok, run } = useAction();

  const start = () => run(async () => setOrder(await createOrder()));
  const orderNo = pick(order, 'orderNo', 'OrderNo');

  const simulate = () =>
    run(async () => {
      await api('/payments/dev/simulate-payment', { method: 'POST', body: { orderNo } });
      // the webhook runs inside that call; give the outbox a moment, then refresh the page data
      await new Promise((r) => setTimeout(r, 400));
      onPaid?.();
    }, 'Payment captured.');

  return (
    <div className="payment">
      {!order ? (
        <button onClick={start} disabled={busy}>{busy ? 'Creating order…' : label}</button>
      ) : (
        <>
          <KeyValues data={order} />
          {SHOW_DEV_PAYMENT ? (
            <button onClick={simulate} disabled={busy || !orderNo}>Simulate payment (FakePay)</button>
          ) : (
            <p className="muted">Redirecting to the payment gateway is not wired up yet.</p>
          )}
        </>
      )}
      <Alert error={error} ok={ok} />
    </div>
  );
}
