import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api } from '../../api.js';
import { GRADUATION_AREAS, WEEKDAYS } from '../../config.js';
import { Alert, Card, DataTable, Field, KeyValues, Loading, SubNav, useAction, useForm, useLoad } from '../../components/ui.jsx';

export default function OfficeHome() {
  return (
    <>
      <SubNav items={[
        { to: '/office/timetable', label: 'Timetable' },
        { to: '/office/requests', label: 'Service requests' },
        { to: '/office/jobs', label: 'Job moderation' },
        { to: '/office/events', label: 'Events' },
        { to: '/office/campaigns', label: 'Campaigns' },
        { to: '/office/graduation', label: 'Graduation' },
        { to: '/office/grade-sheets', label: 'Grade sheets' },
      ]} />
      <p className="muted">Each tab needs its own permission; you will see “Not allowed” on tabs your role cannot use.</p>
      <Routes>
        <Route index element={<Navigate to="timetable" replace />} />
        <Route path="timetable" element={<TimetableSlots />} />
        <Route path="requests" element={<ServiceRequests />} />
        <Route path="jobs" element={<JobModeration />} />
        <Route path="events" element={<Events />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="graduation" element={<Graduation />} />
        <Route path="grade-sheets" element={<GradeSheets />} />
      </Routes>
    </>
  );
}

function TimetableSlots() {
  const [f] = useForm({ semesterCourseId: '', weekday: '1', startTime: '09:00', endTime: '10:00', room: '' });
  const [slotId, setSlotId] = useState('');
  const add = useAction();
  const del = useAction();

  const submit = (e) => {
    e.preventDefault();
    add.run(() => api('/student/staff/timetable', {
      method: 'POST',
      body: { ...f.values, semesterCourseId: Number(f.values.semesterCourseId), weekday: Number(f.values.weekday), room: f.values.room || undefined },
    }), (r) => `Slot #${r.slotId} added: ${r.day} ${r.startTime}–${r.endTime}${r.room ? ` in ${r.room}` : ''}.`);
  };
  const remove = (e) => {
    e.preventDefault();
    del.run(() => api(`/student/staff/timetable/${slotId}`, { method: 'DELETE' }), `Slot #${slotId} removed.`);
  };

  return (
    <>
      <Card title="Add a weekly class slot">
        <form onSubmit={submit} className="grid four">
          <Field label="Semester course id"><input type="number" min={1} {...f.bind('semesterCourseId')} required /></Field>
          <Field label="Day"><select {...f.bind('weekday')}>{WEEKDAYS.slice(1).map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></Field>
          <Field label="Start"><input type="time" {...f.bind('startTime')} required /></Field>
          <Field label="End"><input type="time" {...f.bind('endTime')} required /></Field>
          <Field label="Room"><input {...f.bind('room')} placeholder="LH-101" maxLength={30} /></Field>
          <div><button disabled={add.busy}>Add slot</button></div>
        </form>
        <p className="muted">Refused if the room, the teacher or the same semester's students are busy at an overlapping time.</p>
        <Alert error={add.error} ok={add.ok} />
      </Card>
      <Card title="Remove a slot">
        <form onSubmit={remove} className="row">
          <Field label="Slot id"><input type="number" min={1} value={slotId} onChange={(e) => setSlotId(e.target.value)} required /></Field>
          <button className="danger" disabled={del.busy}>Remove</button>
        </form>
        <Alert error={del.error} ok={del.ok} />
      </Card>
    </>
  );
}

function ServiceRequests() {
  const [status, setStatus] = useState('Submitted');
  const queue = useLoad(() => api(`/student/staff/service-requests?status=${status}`), [status]);
  const [notes, setNotes] = useState({});
  const { busy, error, ok, run } = useAction();

  const act = (r, action) => run(async () => {
    await api(`/student/staff/service-requests/${r.ServiceRequestId}/action`, { method: 'POST', body: { action, note: notes[r.ServiceRequestId] || undefined } });
    await queue.reload();
  }, `${r.RequestNo}: ${action} done.`);

  return (
    <Card title="Service requests" actions={
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        {['Submitted', 'InProgress', 'Completed', 'Rejected', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
      </select>
    }>
      <Loading state={queue}>
        <DataTable
          rows={queue.data}
          columns={['RequestNo', 'RequestType', 'FullName', 'EnrolmentNo', 'Details', 'DueAt', 'overdue']}
          actions={(r) => ['Submitted', 'InProgress'].includes(r.Status) && (
            <div className="row">
              <input className="small" placeholder="Note" value={notes[r.ServiceRequestId] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [r.ServiceRequestId]: e.target.value }))} />
              {r.Status === 'Submitted' && <button className="small" disabled={busy} onClick={() => act(r, 'start')}>Start</button>}
              {r.Status === 'InProgress' && <button className="small" disabled={busy} onClick={() => act(r, 'complete')}>Complete</button>}
              <button className="small danger" disabled={busy || !notes[r.ServiceRequestId]?.trim()} onClick={() => act(r, 'reject')}>Reject</button>
            </div>
          )}
          empty="No requests."
        />
      </Loading>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function JobModeration() {
  const queue = useLoad(() => api('/alumni/staff/jobs'));
  const { busy, error, ok, run } = useAction();
  const decide = (j, decision) => run(async () => {
    await api(`/alumni/staff/jobs/${j.JobPostingId}/${decision}`, { method: 'POST', body: {} });
    await queue.reload();
  }, `${j.Title}: ${decision === 'approve' ? 'approved' : 'rejected'}.`);

  return (
    <Card title="Jobs waiting for approval">
      <Loading state={queue}>
        <DataTable
          rows={queue.data}
          columns={['Title', 'CompanyName', 'EmploymentType', 'Location', 'ApplyUrl', 'ExpiresOn', 'postedBy', 'CreatedAt']}
          actions={(j) => (
            <div className="row">
              <button className="small" disabled={busy} onClick={() => decide(j, 'approve')}>Approve</button>
              <button className="small danger" disabled={busy} onClick={() => decide(j, 'reject')}>Reject</button>
            </div>
          )}
          empty="Nothing to moderate."
        />
      </Loading>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

// datetime-local gives "2026-12-20T17:00"; the API wants an offset, so add the browser's.
function withOffset(local) {
  if (!local) return local;
  const m = -new Date(local).getTimezoneOffset();
  const sign = m >= 0 ? '+' : '-';
  const hh = String(Math.floor(Math.abs(m) / 60)).padStart(2, '0');
  const mm = String(Math.abs(m) % 60).padStart(2, '0');
  return `${local}:00${sign}${hh}:${mm}`;
}

function Events() {
  const [f] = useForm({ title: '', eventType: 'Reunion', startsAt: '', endsAt: '', venue: '', onlineUrl: '', capacity: '', feeRupees: '0' });
  const create = useAction();
  const [eventId, setEventId] = useState('');
  const [ticket, setTicket] = useState('');
  const check = useAction();
  const upcoming = useLoad(() => api('/alumni/events'));

  const submit = (e) => {
    e.preventDefault();
    const v = f.values;
    create.run(async () => {
      const r = await api('/alumni/staff/events', {
        method: 'POST',
        body: {
          title: v.title, eventType: v.eventType,
          startsAt: withOffset(v.startsAt), endsAt: withOffset(v.endsAt),
          venue: v.venue || undefined, onlineUrl: v.onlineUrl || undefined,
          capacity: v.capacity ? Number(v.capacity) : undefined, feeRupees: Number(v.feeRupees || 0),
        },
      });
      await upcoming.reload();
      return r;
    }, 'Event created.');
  };
  const checkIn = (e) => {
    e.preventDefault();
    check.run(async () => {
      const r = await api(`/alumni/staff/events/${eventId}/check-in`, { method: 'POST', body: { ticketCode: ticket } });
      setTicket('');
      return r;
    }, (r) => `✅ ${r.FullName} (${r.RegistrationNo}) checked in.`);
  };

  return (
    <>
      <Card title="Create an event">
        <form onSubmit={submit} className="grid">
          <Field label="Title"><input {...f.bind('title')} required maxLength={200} /></Field>
          <Field label="Type"><input {...f.bind('eventType')} required maxLength={20} placeholder="Reunion, Webinar…" /></Field>
          <Field label="Starts"><input type="datetime-local" {...f.bind('startsAt')} required /></Field>
          <Field label="Ends"><input type="datetime-local" {...f.bind('endsAt')} required /></Field>
          <Field label="Venue"><input {...f.bind('venue')} /></Field>
          <Field label="Online link (https://)"><input {...f.bind('onlineUrl')} /></Field>
          <Field label="Capacity"><input type="number" min={1} {...f.bind('capacity')} /></Field>
          <Field label="Fee (₹, 0 = free)"><input type="number" min={0} {...f.bind('feeRupees')} /></Field>
          <div className="span-2"><button disabled={create.busy}>Create event</button></div>
        </form>
        <Alert error={create.error} ok={create.ok} />
      </Card>
      <Card title="Check in at the door">
        <form onSubmit={checkIn} className="row">
          <Field label="Event">
            <select value={eventId} onChange={(e) => setEventId(e.target.value)} required>
              <option value="">Choose…</option>
              {(upcoming.data ?? []).map((ev) => <option key={ev.EventId} value={ev.EventId}>{ev.Title} · {new Date(ev.StartsAt).toLocaleString()}</option>)}
            </select>
          </Field>
          <Field label="Ticket code"><input value={ticket} onChange={(e) => setTicket(e.target.value.toUpperCase())} maxLength={12} required /></Field>
          <button disabled={check.busy || !eventId}>Check in</button>
        </form>
        <Alert error={check.error || upcoming.error} ok={check.ok} />
      </Card>
    </>
  );
}

function Campaigns() {
  const [f] = useForm({ campaignCode: '', title: '', description: '', targetRupees: '', startsOn: new Date().toISOString().slice(0, 10), endsOn: '', is80GEligible: true });
  const { busy, error, ok, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const v = f.values;
    run(() => api('/alumni/staff/campaigns', {
      method: 'POST',
      body: {
        campaignCode: v.campaignCode.trim().toUpperCase(), title: v.title, description: v.description || undefined,
        targetRupees: v.targetRupees ? Number(v.targetRupees) : undefined,
        startsOn: v.startsOn, endsOn: v.endsOn || undefined, is80GEligible: v.is80GEligible,
      },
    }), 'Campaign created.');
  };
  return (
    <Card title="Create a donation campaign">
      <form onSubmit={submit} className="grid">
        <Field label="Code" hint="3–30 capital letters, digits, - or _"><input {...f.bind('campaignCode')} required /></Field>
        <Field label="Title"><input {...f.bind('title')} required maxLength={200} /></Field>
        <Field label="Target (₹)"><input type="number" min={1} {...f.bind('targetRupees')} /></Field>
        <Field label="Starts on"><input type="date" {...f.bind('startsOn')} required /></Field>
        <Field label="Ends on"><input type="date" {...f.bind('endsOn')} /></Field>
        <Field label="Description"><textarea rows={2} {...f.bind('description')} /></Field>
        <label className="checks"><input type="checkbox" {...f.bind('is80GEligible', { type: 'checkbox' })} /> 80G tax receipt</label>
        <div className="span-2"><button disabled={busy}>Create campaign</button></div>
      </form>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function Graduation() {
  const [studentId, setStudentId] = useState('');
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(null);
  const { busy, error, ok, run } = useAction();
  const verify = useAction();

  const clear = (area) => run(() => api(`/student/staff/graduation/${studentId}/clear`, { method: 'POST', body: { area } }), `${area} cleared.`);
  const issue = () => {
    if (!window.confirm('Issue the degree? The student becomes a graduate and an alumni profile is offered.')) return;
    run(() => api(`/student/staff/graduation/${studentId}/issue-degree`, { method: 'POST', body: {} }), (r) => `Degree issued. Verification code: ${r.verificationCode}`);
  };
  const check = (e) => {
    e.preventDefault();
    verify.run(async () => setVerified(await api(`/student/verify-degree/${encodeURIComponent(code.trim())}`)));
  };

  return (
    <>
      <Card title="Clearances and degree">
        <Field label="Student id"><input type="number" min={1} value={studentId} onChange={(e) => setStudentId(e.target.value)} style={{ maxWidth: 160 }} /></Field>
        <div className="row wrap">
          {GRADUATION_AREAS.map((a) => <button key={a} className="secondary" disabled={busy || !studentId} onClick={() => clear(a)}>Clear {a}</button>)}
          <button disabled={busy || !studentId} onClick={issue}>Issue degree</button>
        </div>
        <Alert error={error} ok={ok} />
      </Card>
      <Card title="Verify a degree (public)">
        <form onSubmit={check} className="row">
          <Field label="Verification code"><input value={code} onChange={(e) => setCode(e.target.value)} required /></Field>
          <button disabled={verify.busy}>Verify</button>
        </form>
        {verified && <KeyValues data={verified} />}
        <Alert error={verify.error} />
      </Card>
    </>
  );
}

function GradeSheets() {
  const [semesterId, setSemesterId] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, ok, run } = useAction();
  const generate = () => run(() => api(`/student/exams/semesters/${semesterId}/grade-sheets`, { method: 'POST', body: {} }),
    (r) => `Drafts generated: ${JSON.stringify(r)}`);
  const publish = () => run(() => api(`/student/exams/semesters/${semesterId}/grade-sheets/publish`, { method: 'POST', body: { reason: reason || undefined } }),
    (r) => `Published ${r.published}, superseded ${r.superseded}.`);
  return (
    <Card title="Semester grade sheets (exam controller)">
      <div className="row wrap">
        <Field label="Semester id"><input type="number" min={1} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} style={{ maxWidth: 160 }} /></Field>
        <Field label="Reason (needed when republishing)"><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
      <div className="row">
        <button className="secondary" disabled={busy || !semesterId} onClick={generate}>Generate drafts</button>
        <button disabled={busy || !semesterId} onClick={publish}>Publish</button>
      </div>
      <Alert error={error} ok={ok} />
    </Card>
  );
}
