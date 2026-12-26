import { useState } from 'react';
import { api } from '../../api.js';
import { REFUND_REASONS } from '../../config.js';
import { Alert, Card, DataTable, Field, Loading, useAction, useForm, useLoad } from '../../components/ui.jsx';

export default function Refunds() {
  return (
    <>
      <RequestRefund />
      <ApproveRefunds />
    </>
  );
}

function RequestRefund() {
  const [f] = useForm({ orderNo: '', amountRupees: '', reasonCode: 'ApplicantRequest', note: '' });
  const { busy, error, ok, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(() => api('/payments/refunds', {
      method: 'POST',
      body: {
        orderNo: f.values.orderNo.trim(),
        amountRupees: f.values.amountRupees === '' ? undefined : Number(f.values.amountRupees),
        reasonCode: f.values.reasonCode,
        note: f.values.note || undefined,
      },
    }), (r) => `Refund ${r.refundNo} for ₹${r.amountRupees} requested. Someone else must approve it.`);
  };
  return (
    <Card title="Request a refund">
      <form onSubmit={submit} className="grid">
        <Field label="Order no."><input {...f.bind('orderNo')} required placeholder="ORD…" /></Field>
        <Field label="Amount (₹)" hint="Leave empty to refund everything that is left."><input type="number" min={1} step="0.01" {...f.bind('amountRupees')} /></Field>
        <Field label="Reason">
          <select {...f.bind('reasonCode')}>{REFUND_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
        </Field>
        <Field label="Note"><input {...f.bind('note')} maxLength={300} /></Field>
        <div className="span-2"><button disabled={busy}>Request refund</button></div>
      </form>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function ApproveRefunds() {
  const [status, setStatus] = useState('Requested');
  const list = useLoad(() => api(`/payments/refunds${status ? `?status=${status}` : ''}`), [status]);
  const { busy, error, ok, run } = useAction();

  const decide = (r, decision) => run(async () => {
    const res = await api(`/payments/refunds/${r.RefundId}/${decision}`, { method: 'POST', body: {} });
    await list.reload();
    return res;
  }, (res) => `${res.refundNo}: ${res.status}${res.orderStatus ? ` (order ${res.orderStatus})` : ''}`);

  return (
    <Card
      title="Refund approvals"
      actions={
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="Requested">Waiting for approval</option>
          <option value="Completed">Completed</option>
          <option value="Rejected">Rejected</option>
          <option value="">All</option>
        </select>
      }
    >
      <Loading state={list}>
        <DataTable
          rows={list.data}
          actions={(r) => r.Status === 'Requested' && (
            <div className="row">
              <button className="small" disabled={busy} onClick={() => decide(r, 'approve')}>Approve</button>
              <button className="small danger" disabled={busy} onClick={() => decide(r, 'reject')}>Reject</button>
            </div>
          )}
          empty="No refunds."
        />
      </Loading>
      <p className="muted">Only Head of Admissions can approve, and never their own request.</p>
      <Alert error={error} ok={ok} />
    </Card>
  );
}
