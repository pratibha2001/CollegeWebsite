import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Badge, Card, DataTable, Field, KeyValues, Loading, useAction, useLoad } from '../../components/ui.jsx';

export default function ReviewDetail() {
  const id = Number(useParams().id);
  const detail = useLoad(() => api(`/admission/review/applications/${id}`), [id]);
  const action = useAction();
  const [note, setNote] = useState('');
  const d = detail.data;
  const a = d?.application;

  const start = () => action.run(async () => { await api(`/admission/review/applications/${id}/start`, { method: 'POST', body: {} }); await detail.reload(); }, 'Review started. It is assigned to you.');
  const complete = () => action.run(async () => {
    const r = await api(`/admission/review/applications/${id}/complete`, { method: 'POST', body: { note: note || undefined } });
    await detail.reload();
    return r;
  }, (r) => `Review completed → ${r.status}`);

  return (
    <Loading state={detail}>
      {a && (
        <>
          <Card title={`${a.ApplicationNo ?? 'Application'} · ${a.applicantName}`} actions={<Link to="/review">← Queue</Link>}>
            <div className="row wrap">
              <Badge value={a.Status} /> <span>Fee: <Badge value={a.FeeStatus} /></span>
              {a.MeritScore != null && <span>Merit score: <b>{a.MeritScore}</b></span>}
              <span className="muted">{a.Mobile ?? ''} {a.Email ?? ''}</span>
            </div>
            {a.Status === 'Submitted' && <p><button onClick={start} disabled={action.busy}>Start review</button></p>}
            <Alert error={action.error} ok={action.ok} />
          </Card>

          <Card title="Documents">
            <DocumentReview docs={d.documents} canAct={a.Status === 'UnderReview'} onChange={detail.reload} />
          </Card>

          <Card title="Personal details">
            {d.personal ? <KeyValues data={d.personal} skip={['ApplicationId']} /> : <p className="muted">Not filled.</p>}
          </Card>

          <Card title="Academic records">
            <DataTable rows={d.academics} columns={['Level', 'BoardOrUniversity', 'Institution', 'YearOfPassing', 'MarksObtained', 'MarksTotal', 'Percentage']} />
          </Card>

          {a.Status === 'UnderReview' && (
            <Card title="Complete review">
              <p className="muted">All documents must be verified or rejected. Any rejection sends the application back to the applicant (Documents pending); otherwise it is shortlisted with a merit score.</p>
              <Field label="Note (optional)"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <button onClick={complete} disabled={action.busy}>Complete review</button>
            </Card>
          )}

          <Card title="History">
            <DataTable rows={d.history} />
          </Card>
        </>
      )}
    </Loading>
  );
}

function DocumentReview({ docs, canAct, onChange }) {
  const { busy, error, ok, run } = useAction();
  const [reasons, setReasons] = useState({});

  const decide = (doc, decision) =>
    run(async () => {
      await api(`/admission/review/documents/${doc.DocumentId}/verify`, {
        method: 'POST',
        body: { decision, reason: decision === 'Rejected' ? reasons[doc.DocumentId] : undefined },
      });
      await onChange();
    }, `${doc.TypeCode} ${decision.toLowerCase()}.`);

  return (
    <>
      <DataTable
        rows={docs}
        columns={['TypeCode', 'OriginalFileName', 'MimeType', { key: 'SizeBytes', label: 'Size', render: (r) => `${Math.round(r.SizeBytes / 1024)} KB` }, 'VerificationStatus']}
        actions={
          canAct
            ? (doc) => (
                <div className="row">
                  <button className="small" disabled={busy} onClick={() => decide(doc, 'Verified')}>Verify</button>
                  <input className="small" placeholder="Reason to reject" value={reasons[doc.DocumentId] ?? ''}
                    onChange={(e) => setReasons((r) => ({ ...r, [doc.DocumentId]: e.target.value }))} />
                  <button className="small danger" disabled={busy || !reasons[doc.DocumentId]?.trim()} onClick={() => decide(doc, 'Rejected')}>Reject</button>
                </div>
              )
            : undefined
        }
        empty="No documents uploaded."
      />
      {!canAct && <p className="muted">Start the review to verify documents.</p>}
      <Alert error={error} ok={ok} />
    </>
  );
}
