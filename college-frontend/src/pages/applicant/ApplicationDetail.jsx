import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { ACADEMIC_LEVELS, CATEGORIES, DOCUMENT_TYPES } from '../../config.js';
import Payment from '../../components/Payment.jsx';
import { Alert, Badge, Card, Field, Loading, useAction, useForm, useLoad } from '../../components/ui.jsx';

// The backend has no "get one application" endpoint for applicants, so we read it from /mine.
export default function ApplicationDetail() {
  const id = Number(useParams().id);
  const state = useLoad(async () => {
    const all = await api('/admission/applications/mine');
    const app = all.find((a) => a.id === id);
    if (!app) throw new Error('Application not found');
    return app;
  }, [id]);
  const app = state.data;

  return (
    <Loading state={state}>
      {app && (
        <>
          <Card title={app.programme} actions={<Link to="/applications">← All applications</Link>}>
            <div className="row wrap">
              <Badge value={app.status} />
              {app.applicationNo && <span>Application no. <b>{app.applicationNo}</b></span>}
              <span className="muted">{app.academicYear}</span>
            </div>
            <Steps status={app.status} />
          </Card>

          {app.status === 'Draft' && <DraftSections id={id} onSubmitted={state.reload} />}
          {app.status === 'Submitted' && <FeeSection id={id} onPaid={state.reload} />}
          {app.status === 'UnderReview' && <Card title="Under review"><p>An admissions officer is checking your application. You will be notified of the result.</p></Card>}
          {app.status === 'DocumentsPending' && <ReuploadSection id={id} onDone={state.reload} />}
          {app.status === 'Shortlisted' && <Card title="Shortlisted"><p>You are shortlisted. Offers are made when the merit list is published.</p></Card>}
          {app.status === 'Offered' && <OfferSection id={id} onDone={state.reload} />}
          {app.status === 'Waitlisted' && <Card title="Waitlisted"><p>You are on the waitlist. If a seat opens up you will receive an offer.</p></Card>}
          {app.status === 'Accepted' && (
            <Card title="Admission confirmed 🎉">
              <p>Your student record is created automatically within a minute. Log out and log in again with your college email or mobile to open <b>My studies</b>.</p>
            </Card>
          )}
          {['Rejected', 'Withdrawn', 'Expired'].includes(app.status) && <Card title="Closed"><p>This application is {app.status.toLowerCase()}.</p></Card>}
        </>
      )}
    </Loading>
  );
}

const FLOW = ['Draft', 'Submitted', 'UnderReview', 'Shortlisted', 'Offered', 'Accepted'];
function Steps({ status }) {
  const at = FLOW.indexOf(status === 'DocumentsPending' ? 'UnderReview' : status === 'Waitlisted' ? 'Offered' : status);
  return (
    <ol className="steps">
      {FLOW.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'current' : ''}>{s.replace(/([a-z])([A-Z])/g, '$1 $2')}</li>)}
    </ol>
  );
}

// ---------- Draft: personal, academics, documents, guardian consent, submit ----------

function DraftSections({ id, onSubmitted }) {
  const [isMinor, setIsMinor] = useState(() => localStorage.getItem(`app-${id}-minor`) === 'true');
  return (
    <>
      <PersonalForm id={id} onSaved={(r) => { setIsMinor(!!r?.isMinor); localStorage.setItem(`app-${id}-minor`, String(!!r?.isMinor)); }} />
      <AcademicsForm id={id} />
      <DocumentsForm id={id} />
      {isMinor && <GuardianConsent id={id} />}
      <SubmitSection id={id} onSubmitted={onSubmitted} />
    </>
  );
}

const loadSaved = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

function PersonalForm({ id, onSaved }) {
  const key = `app-${id}-personal`;
  const [f] = useForm(loadSaved(key, {
    fullName: '', dateOfBirth: '', gender: '', category: 'General', isPwd: false, nationality: 'IN', homeState: '',
    guardianName: '', guardianRelation: '', guardianMobile: '', guardianEmail: '',
    addressCurrent: '', addressPermanent: '', needsHostel: false, needsTransport: false,
  }));
  const { busy, error, ok, run } = useAction();

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api(`/admission/applications/${id}/personal`, { method: 'PUT', body: f.values });
      localStorage.setItem(key, JSON.stringify(f.values));
      onSaved(r);
      return r;
    }, (r) => (r?.isMinor ? 'Saved. You are under 18, so guardian consent is needed below.' : 'Personal details saved.'));
  };

  return (
    <Card title="1. Personal and guardian details">
      <form onSubmit={save} className="grid">
        <Field label="Full name (as on marksheet)"><input {...f.bind('fullName')} required maxLength={150} /></Field>
        <Field label="Date of birth"><input type="date" {...f.bind('dateOfBirth')} required /></Field>
        <Field label="Gender">
          <select {...f.bind('gender')}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select>
        </Field>
        <Field label="Category">
          <select {...f.bind('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Nationality (2-letter code)"><input {...f.bind('nationality')} maxLength={2} /></Field>
        <Field label="Home state"><input {...f.bind('homeState')} maxLength={60} /></Field>
        <Field label="Guardian name"><input {...f.bind('guardianName')} required maxLength={150} /></Field>
        <Field label="Guardian relation"><input {...f.bind('guardianRelation')} maxLength={20} placeholder="Father, Mother…" /></Field>
        <Field label="Guardian mobile"><input {...f.bind('guardianMobile')} required inputMode="tel" placeholder="10–15 digits" /></Field>
        <Field label="Guardian email"><input type="email" {...f.bind('guardianEmail')} /></Field>
        <Field label="Current address"><textarea rows={2} {...f.bind('addressCurrent')} /></Field>
        <Field label="Permanent address"><textarea rows={2} {...f.bind('addressPermanent')} /></Field>
        <div className="checks span-2">
          <label><input type="checkbox" {...f.bind('isPwd', { type: 'checkbox' })} /> Person with disability</label>
          <label><input type="checkbox" {...f.bind('needsHostel', { type: 'checkbox' })} /> Needs hostel</label>
          <label><input type="checkbox" {...f.bind('needsTransport', { type: 'checkbox' })} /> Needs transport</label>
        </div>
        <div className="span-2"><button disabled={busy}>{busy ? 'Saving…' : 'Save personal details'}</button></div>
      </form>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

const emptyRecord = (level) => ({ level, boardOrUniversity: '', institution: '', yearOfPassing: '', marksObtained: '', marksTotal: '' });

function AcademicsForm({ id }) {
  const key = `app-${id}-academics`;
  const [records, setRecords] = useState(() => loadSaved(key, [emptyRecord('Secondary'), emptyRecord('SeniorSecondary')]));
  const { busy, error, ok, run } = useAction();

  const update = (i, field, value) => setRecords((rs) => rs.map((r, j) => (j === i ? { ...r, [field]: value } : r)));
  const num = (v) => (v === '' || v === null ? undefined : Number(v));

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = {
        records: records.map((r) => ({
          level: r.level,
          boardOrUniversity: r.boardOrUniversity,
          institution: r.institution || undefined,
          yearOfPassing: num(r.yearOfPassing),
          marksObtained: num(r.marksObtained),
          marksTotal: num(r.marksTotal),
        })),
      };
      await api(`/admission/applications/${id}/academics`, { method: 'PUT', body });
      localStorage.setItem(key, JSON.stringify(records));
    }, 'Academic records saved.');
  };

  const used = records.map((r) => r.level);
  const free = ACADEMIC_LEVELS.filter((l) => !used.includes(l));

  return (
    <Card title="2. Academic records">
      <form onSubmit={save}>
        <div className="table-wrap">
          <table className="form-table">
            <thead><tr><th>Level</th><th>Board / university</th><th>Institution</th><th>Year</th><th>Marks</th><th>Out of</th><th /></tr></thead>
            <tbody>
              {records.map((r, i) => (
                <tr key={i}>
                  <td>
                    <select value={r.level} onChange={(e) => update(i, 'level', e.target.value)}>
                      {[r.level, ...free].map((l) => <option key={l}>{l}</option>)}
                    </select>
                  </td>
                  <td><input value={r.boardOrUniversity} onChange={(e) => update(i, 'boardOrUniversity', e.target.value)} required /></td>
                  <td><input value={r.institution} onChange={(e) => update(i, 'institution', e.target.value)} /></td>
                  <td><input type="number" value={r.yearOfPassing} onChange={(e) => update(i, 'yearOfPassing', e.target.value)} required min={1980} /></td>
                  <td><input type="number" step="0.01" value={r.marksObtained} onChange={(e) => update(i, 'marksObtained', e.target.value)} /></td>
                  <td><input type="number" step="0.01" value={r.marksTotal} onChange={(e) => update(i, 'marksTotal', e.target.value)} /></td>
                  <td>
                    {!['Secondary', 'SeniorSecondary'].includes(r.level) && (
                      <button type="button" className="link" onClick={() => setRecords((rs) => rs.filter((_, j) => j !== i))}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row">
          {free.length > 0 && <button type="button" className="secondary" onClick={() => setRecords((rs) => [...rs, emptyRecord(free[0])])}>Add another qualification</button>}
          <button disabled={busy}>{busy ? 'Saving…' : 'Save academic records'}</button>
        </div>
        <p className="muted">Class 10 (Secondary) and Class 12 (SeniorSecondary) are required. Your merit score uses the Class 12 percentage.</p>
      </form>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

export function DocumentsForm({ id, types = DOCUMENT_TYPES, title = '3. Documents', note }) {
  const key = `app-${id}-docs`;
  const [uploaded, setUploaded] = useState(() => loadSaved(key, {}));
  const [files, setFiles] = useState({});
  const { busy, error, ok, run } = useAction();

  const upload = (code) =>
    run(async () => {
      const form = new FormData();
      form.append('typeCode', code);
      form.append('file', files[code]);
      const r = await api(`/admission/applications/${id}/documents`, { method: 'POST', form });
      const next = { ...uploaded, [code]: { name: files[code].name, at: new Date().toISOString(), documentId: r.documentId } };
      setUploaded(next);
      localStorage.setItem(key, JSON.stringify(next));
      setFiles((f) => ({ ...f, [code]: undefined }));
    }, 'Uploaded.');

  return (
    <Card title={title}>
      {note && <p>{note}</p>}
      <ul className="doc-list">
        {types.map((t) => (
          <li key={t.code}>
            <div>
              <b>{t.label}</b>
              {uploaded[t.code] && <div className="muted">✓ {uploaded[t.code].name}</div>}
            </div>
            <input type="file" accept="image/jpeg,image/png,application/pdf"
              onChange={(e) => setFiles((f) => ({ ...f, [t.code]: e.target.files[0] }))} />
            <button type="button" disabled={busy || !files[t.code]} onClick={() => upload(t.code)}>
              {uploaded[t.code] ? 'Replace' : 'Upload'}
            </button>
          </li>
        ))}
      </ul>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function GuardianConsent({ id }) {
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, ok, run } = useAction();

  const request = () => run(async () => {
    const r = await api(`/admission/applications/${id}/guardian-consent/request`, { method: 'POST', body: {} });
    setSentTo(r.sentTo);
  }, 'OTP sent to your guardian.');
  const verify = (e) => {
    e.preventDefault();
    run(() => api(`/admission/applications/${id}/guardian-consent/verify`, { method: 'POST', body: { code } }), 'Guardian consent recorded.');
  };

  return (
    <Card title="4. Guardian consent (under 18)">
      <p>Because you are under 18, your guardian must approve this application with an OTP sent to their mobile.</p>
      <button className="secondary" onClick={request} disabled={busy}>Send OTP to guardian</button>
      {sentTo && (
        <form onSubmit={verify} className="row">
          <Field label={`OTP sent to ${sentTo}`}>
            <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} inputMode="numeric" required />
          </Field>
          <button disabled={busy}>Confirm consent</button>
        </form>
      )}
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function SubmitSection({ id, onSubmitted }) {
  const [agree, setAgree] = useState(false);
  const { busy, error, ok, run } = useAction();
  const submit = () => run(async () => {
    const r = await api(`/admission/applications/${id}/submit`, { method: 'POST', body: { declarationAccepted: true } });
    setTimeout(onSubmitted, 800);
    return r;
  }, (r) => `Submitted as ${r.applicationNo}.${r.amountDueRupees ? ` Application fee due: ₹${r.amountDueRupees}.` : ''}`);

  return (
    <Card title="Submit">
      <label className="checks">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        I declare that the information I have given is true and complete.
      </label>
      <button onClick={submit} disabled={busy || !agree}>{busy ? 'Submitting…' : 'Submit application'}</button>
      <p className="muted">After submitting you can no longer edit the form.</p>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

// ---------- After submit ----------

function FeeSection({ id, onPaid }) {
  return (
    <Card title="Application fee">
      <p>Your application reaches the admissions office once the fee is paid.</p>
      <Payment
        label="Pay application fee"
        createOrder={() => api('/payments/application-fee', { method: 'POST', body: { applicationId: id } })}
        onPaid={onPaid}
      />
    </Card>
  );
}

function ReuploadSection({ id, onDone }) {
  const { busy, error, ok, run } = useAction();
  const resubmit = () => run(async () => {
    await api(`/admission/applications/${id}/resubmit`, { method: 'POST', body: {} });
    setTimeout(onDone, 800);
  }, 'Sent back for review.');
  return (
    <>
      <DocumentsForm
        id={id}
        title="Documents need attention"
        note="The admissions office rejected one or more documents. Upload a new file for each rejected document (only rejected ones are accepted), then send the application back."
      />
      <Card title="Send back for review">
        <button onClick={resubmit} disabled={busy}>Resubmit for review</button>
        <Alert error={error} ok={ok} />
      </Card>
    </>
  );
}

function OfferSection({ id, onDone }) {
  const { busy, error, ok, run } = useAction();
  const respond = (decision) => {
    if (decision === 'Decline' && !window.confirm('Decline this offer? This cannot be undone.')) return;
    run(async () => {
      await api(`/admission/applications/${id}/offer-response`, { method: 'POST', body: { decision } });
      setTimeout(onDone, 800);
    }, decision === 'Accept' ? 'Offer accepted.' : 'Offer declined.');
  };
  return (
    <Card title="You have an offer 🎓">
      <p>Congratulations! Please accept or decline your seat.</p>
      <div className="row">
        <button onClick={() => respond('Accept')} disabled={busy}>Accept offer</button>
        <button className="danger" onClick={() => respond('Decline')} disabled={busy}>Decline</button>
      </div>
      <Alert error={error} ok={ok} />
    </Card>
  );
}
