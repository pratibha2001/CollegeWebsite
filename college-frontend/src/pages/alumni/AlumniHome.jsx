import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api, asList } from '../../api.js';
import { EMPLOYMENT_TYPES } from '../../config.js';
import Payment from '../../components/Payment.jsx';
import { Alert, Badge, Card, DataTable, Field, Loading, SubNav, useAction, useForm, useLoad } from '../../components/ui.jsx';

export default function AlumniHome() {
  return (
    <>
      <SubNav items={[
        { to: '/alumni/profile', label: 'My profile' },
        { to: '/alumni/directory', label: 'Directory' },
        { to: '/alumni/mentorship', label: 'Mentorship' },
        { to: '/alumni/jobs', label: 'Jobs' },
        { to: '/alumni/events', label: 'Events' },
        { to: '/alumni/give', label: 'Give back' },
      ]} />
      <Routes>
        <Route index element={<Navigate to="profile" replace />} />
        <Route path="profile" element={<Profile />} />
        <Route path="directory" element={<Directory />} />
        <Route path="mentorship" element={<Mentorship />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="events" element={<Events />} />
        <Route path="give" element={<Give />} />
      </Routes>
    </>
  );
}

// ---------- Profile ----------

const PUBLIC_FIELDS = [
  ['currentTitle', 'CurrentTitle', 'Current title', 100],
  ['organisation', 'Organisation', 'Organisation', 150],
  ['industry', 'Industry', 'Industry', 80],
  ['city', 'City', 'City', 80],
  ['country', 'Country', 'Country (2 letters)', 2],
  ['linkedInUrl', 'LinkedInUrl', 'LinkedIn URL', 200],
  ['bio', 'Bio', 'Bio', 2000],
];

function Profile() {
  const profile = useLoad(() => api('/alumni/profile'));
  if (profile.loading && !profile.data) return <p className="muted">Loading…</p>;
  if (profile.error && /activate/i.test(profile.error)) return <Activate onDone={profile.reload} />;
  if (profile.error) return <Alert error={profile.error} />;
  return <EditProfile p={profile.data} onSaved={profile.reload} />;
}

function Activate({ onDone }) {
  const [f] = useForm({ directoryOptIn: true, mentorshipOptIn: false, consent: false });
  const { busy, error, ok, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await api('/alumni/profile/activate', { method: 'POST', body: f.values }); await onDone(); }, 'Profile activated.');
  };
  return (
    <Card title="Activate your alumni profile">
      <p>Join the alumni network to appear in the directory, mentor students, post jobs and attend events.</p>
      <form onSubmit={submit}>
        <label className="checks"><input type="checkbox" {...f.bind('directoryOptIn', { type: 'checkbox' })} /> Show me in the alumni directory</label>
        <label className="checks"><input type="checkbox" {...f.bind('mentorshipOptIn', { type: 'checkbox' })} /> I'm open to mentoring students</label>
        <label className="checks"><input type="checkbox" {...f.bind('consent', { type: 'checkbox' })} required /> I agree to the alumni privacy terms</label>
        <button disabled={busy || !f.values.consent}>Activate</button>
      </form>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function EditProfile({ p, onSaved }) {
  const initial = {
    ...Object.fromEntries(PUBLIC_FIELDS.map(([k, col]) => [k, p[col] ?? ''])),
    directoryOptIn: !!p.DirectoryOptIn,
    mentorshipOptIn: !!p.MentorshipOptIn,
    mentorshipAreas: (p.MentorshipAreas ?? []).join(', '),
  };
  const [f] = useForm(initial);
  const [visible, setVisible] = useState(p.FieldVisibility ?? {});
  const { busy, error, ok, run } = useAction();

  const save = (e) => {
    e.preventDefault();
    const body = { fieldVisibility: Object.fromEntries(PUBLIC_FIELDS.map(([k]) => [k, !!visible[k]])) };
    for (const [k] of PUBLIC_FIELDS) {
      const v = String(f.values[k] ?? '').trim();
      if (v !== String(initial[k] ?? '')) body[k] = v === '' ? null : k === 'country' ? v.toUpperCase() : v;
    }
    body.directoryOptIn = f.values.directoryOptIn;
    body.mentorshipOptIn = f.values.mentorshipOptIn;
    body.mentorshipAreas = f.values.mentorshipAreas.split(',').map((x) => x.trim()).filter(Boolean);
    run(async () => { await api('/alumni/profile', { method: 'PATCH', body }); await onSaved(); }, 'Profile saved.');
  };

  return (
    <Card title={`${p.ProgrammeName} · class of ${p.GraduationYear ?? '—'}`} actions={<Badge value={p.VerificationStatus} />}>
      <form onSubmit={save}>
        <div className="grid">
          {PUBLIC_FIELDS.map(([k, , label, max]) => (
            <Field key={k} label={label}>
              {k === 'bio'
                ? <textarea rows={3} maxLength={max} {...f.bind(k)} />
                : <input maxLength={max} {...f.bind(k)} />}
              <label className="inline-check">
                <input type="checkbox" checked={!!visible[k]} onChange={(e) => setVisible((v) => ({ ...v, [k]: e.target.checked }))} /> show in directory
              </label>
            </Field>
          ))}
          <Field label="Mentoring areas" hint="Comma separated, up to 10"><input {...f.bind('mentorshipAreas')} /></Field>
        </div>
        <label className="checks"><input type="checkbox" {...f.bind('directoryOptIn', { type: 'checkbox' })} /> Listed in the directory</label>
        <label className="checks"><input type="checkbox" {...f.bind('mentorshipOptIn', { type: 'checkbox' })} /> Open to mentoring</label>
        <button disabled={busy}>Save profile</button>
      </form>
      <p className="muted">Only fields you tick are shown to other alumni. Your email and mobile are never shown in the directory.</p>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

// ---------- Directory ----------

function Directory() {
  const [f] = useForm({ q: '', graduationYear: '' });
  const [query, setQuery] = useState({ q: '', graduationYear: '', page: 1 });
  const dir = useLoad(() => {
    const p = new URLSearchParams({ page: String(query.page) });
    if (query.q) p.set('q', query.q);
    if (query.graduationYear) p.set('graduationYear', query.graduationYear);
    return api(`/alumni/directory?${p}`);
  }, [query]);
  const rows = asList(dir.data);

  return (
    <Card title="Alumni directory">
      <form onSubmit={(e) => { e.preventDefault(); setQuery({ ...f.values, page: 1 }); }} className="row wrap">
        <Field label="Name, company or title"><input {...f.bind('q')} /></Field>
        <Field label="Graduation year"><input type="number" {...f.bind('graduationYear')} style={{ maxWidth: 120 }} /></Field>
        <button>Search</button>
      </form>
      <Loading state={dir}>
        <div className="cards">
          {rows.map((c) => (
            <div key={c.alumniProfileId} className="person">
              <b>{c.name}</b>
              <div className="muted">{c.programme} · {c.graduationYear ?? '—'}</div>
              {(c.currentTitle || c.organisation) && <div>{[c.currentTitle, c.organisation].filter(Boolean).join(' at ')}</div>}
              {(c.city || c.country) && <div className="muted">{[c.city, c.country].filter(Boolean).join(', ')}</div>}
              {c.linkedInUrl && <a href={c.linkedInUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
              {c.openToMentoring && <Badge value="Open to mentoring" />}
            </div>
          ))}
        </div>
        {!rows.length && <p className="muted">No one found.</p>}
        <div className="row">
          <button className="secondary" disabled={query.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>← Previous</button>
          <span>Page {query.page}</span>
          <button className="secondary" disabled={rows.length < 20} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>Next →</button>
        </div>
      </Loading>
    </Card>
  );
}

// ---------- Mentorship ----------

function Mentorship() {
  const mentors = useLoad(() => api('/alumni/mentors'));
  const [as, setAs] = useState('mentee');
  const mine = useLoad(() => api(`/alumni/mentorship/requests?as=${as}`), [as]);
  const [asking, setAsking] = useState(null);
  const [f, setForm] = useForm({ topic: '', message: '' });
  const req = useAction();
  const act = useAction();

  const send = (e) => {
    e.preventDefault();
    req.run(async () => {
      await api('/alumni/mentorship/requests', { method: 'POST', body: { alumniProfileId: asking.alumniProfileId, topic: f.values.topic, message: f.values.message || undefined } });
      setAsking(null); setForm({ topic: '', message: '' });
      setAs('mentee'); await mine.reload();
    }, 'Request sent.');
  };
  const move = (r, action) => act.run(async () => {
    await api(`/alumni/mentorship/requests/${r.MentorshipRequestId}/${action}`, { method: 'POST', body: {} });
    await mine.reload();
  }, `Request ${{ accept: 'accepted', decline: 'declined', complete: 'completed', withdraw: 'withdrawn' }[action]}.`);

  return (
    <>
      <Card title="Find a mentor">
        <Loading state={mentors}>
          <DataTable
            rows={mentors.data}
            columns={['name', 'programme', 'graduationYear', 'currentTitle', 'organisation', { key: 'mentorshipAreas', label: 'Areas', render: (m) => (m.mentorshipAreas ?? []).join(', ') }]}
            actions={(m) => <button className="small" onClick={() => setAsking(m)}>Ask</button>}
            empty="No mentors available yet."
          />
        </Loading>
        {asking && (
          <form onSubmit={send} className="subcard">
            <h3>Ask {asking.name}</h3>
            <Field label="Topic"><input {...f.bind('topic')} required maxLength={100} /></Field>
            <Field label="Message"><textarea rows={3} maxLength={500} {...f.bind('message')} /></Field>
            <div className="row">
              <button disabled={req.busy}>Send request</button>
              <button type="button" className="link" onClick={() => setAsking(null)}>Cancel</button>
            </div>
          </form>
        )}
        <Alert error={req.error} ok={req.ok} />
      </Card>

      <Card title="My mentorship" actions={
        <div className="tabs">
          {['mentee', 'mentor'].map((x) => <button key={x} className={x === as ? 'tab active' : 'tab'} onClick={() => setAs(x)}>As {x}</button>)}
        </div>
      }>
        <Loading state={mine}>
          <DataTable
            rows={mine.data}
            columns={['Topic', 'otherPerson', 'Status', 'contact', 'Message', 'CreatedAt']}
            actions={(r) => (
              <div className="row">
                {as === 'mentor' && r.Status === 'Requested' && <>
                  <button className="small" disabled={act.busy} onClick={() => move(r, 'accept')}>Accept</button>
                  <button className="small danger" disabled={act.busy} onClick={() => move(r, 'decline')}>Decline</button>
                </>}
                {as === 'mentor' && r.Status === 'Accepted' && <button className="small" disabled={act.busy} onClick={() => move(r, 'complete')}>Mark complete</button>}
                {as === 'mentee' && ['Requested', 'Accepted'].includes(r.Status) && <button className="small danger" disabled={act.busy} onClick={() => move(r, 'withdraw')}>Withdraw</button>}
              </div>
            )}
            empty="No requests."
          />
        </Loading>
        <p className="muted">Contact details appear once a request is accepted.</p>
        <Alert error={act.error} ok={act.ok} />
      </Card>
    </>
  );
}

// ---------- Jobs ----------

function Jobs() {
  const [filter, setFilter] = useState({ q: '', employmentType: '' });
  const [f] = useForm({ q: '', employmentType: '' });
  const jobs = useLoad(() => {
    const p = new URLSearchParams();
    if (filter.q) p.set('q', filter.q);
    if (filter.employmentType) p.set('employmentType', filter.employmentType);
    return api(`/alumni/jobs?${p}`);
  }, [filter]);
  const mine = useLoad(() => api('/alumni/jobs/mine'));
  const [j] = useForm({ title: '', companyName: '', employmentType: 'FullTime', location: '', applyUrl: '', expiresOn: '', description: '' });
  const post = useAction();

  const submit = (e) => {
    e.preventDefault();
    const v = j.values;
    post.run(async () => {
      const r = await api('/alumni/jobs', {
        method: 'POST',
        body: { ...v, location: v.location || undefined, applyUrl: v.applyUrl || undefined, expiresOn: v.expiresOn || undefined, description: v.description || undefined },
      });
      await mine.reload();
      return r;
    }, 'Job posted. It appears on the board after the office approves it.');
  };

  return (
    <>
      <Card title="Job board">
        <form onSubmit={(e) => { e.preventDefault(); setFilter(f.values); }} className="row wrap">
          <Field label="Search"><input {...f.bind('q')} placeholder="Title or company" /></Field>
          <Field label="Type">
            <select {...f.bind('employmentType')}><option value="">Any</option>{EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </Field>
          <button>Filter</button>
        </form>
        <Loading state={jobs}>
          <DataTable
            rows={jobs.data}
            columns={['Title', 'CompanyName', 'EmploymentType', 'Location', 'ExpiresOn',
              { key: 'ApplyUrl', label: 'Apply', render: (r) => (r.ApplyUrl ? <a href={r.ApplyUrl} target="_blank" rel="noreferrer">Apply</a> : '—') }]}
            empty="No open jobs."
          />
        </Loading>
      </Card>

      <Card title="Post a job (verified alumni)">
        <form onSubmit={submit} className="grid">
          <Field label="Title"><input {...j.bind('title')} required maxLength={150} /></Field>
          <Field label="Company"><input {...j.bind('companyName')} required maxLength={150} /></Field>
          <Field label="Type"><select {...j.bind('employmentType')}>{EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Location"><input {...j.bind('location')} maxLength={100} /></Field>
          <Field label="Apply link (https://)"><input {...j.bind('applyUrl')} maxLength={300} /></Field>
          <Field label="Expires on" hint="Default 30 days, max 90"><input type="date" {...j.bind('expiresOn')} /></Field>
          <Field label="Description"><textarea rows={3} maxLength={5000} {...j.bind('description')} /></Field>
          <div className="span-2"><button disabled={post.busy}>Post job</button></div>
        </form>
        <Alert error={post.error} ok={post.ok} />
      </Card>

      <Card title="My postings">
        <Loading state={mine}><DataTable rows={mine.data} empty="You have not posted a job." /></Loading>
      </Card>
    </>
  );
}

// ---------- Events ----------

function Events() {
  const events = useLoad(() => api('/alumni/events'));
  const mine = useLoad(() => api('/alumni/events/registrations/mine'));
  const [email, setEmail] = useState('');
  const [paying, setPaying] = useState(null);
  const { busy, error, ok, run } = useAction();

  const register = (ev) => run(async () => {
    const r = await api(`/alumni/events/${ev.EventId}/register`, { method: 'POST', body: email ? { email } : {} });
    await Promise.all([events.reload(), mine.reload()]);
    if (r.Status === 'PendingPayment') setPaying(r.EventRegistrationId);
    return r;
  }, (r) => (r.Status === 'Registered' ? `Registered. Ticket: ${r.TicketCode}`
    : r.Status === 'Waitlisted' ? `Event is full. You are #${r.WaitlistPosition} on the waitlist.`
    : `Seat held for you. Pay ₹${r.feeRupees} within ${r.payWithin} below.`));

  const cancel = (r) => {
    if (!window.confirm('Cancel this registration?')) return;
    run(async () => {
      await api(`/alumni/events/registrations/${r.EventRegistrationId}/cancel`, { method: 'POST', body: {} });
      await Promise.all([events.reload(), mine.reload()]);
    }, 'Registration cancelled.');
  };

  return (
    <>
      <Card title="Upcoming events">
        <Field label="Email for your ticket" hint="Only needed if your account has no email."><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ maxWidth: 320 }} /></Field>
        <Loading state={events}>
          <DataTable
            rows={events.data}
            columns={['Title', 'EventType', 'StartsAt', 'Venue', { key: 'feeRupees', label: 'Fee', render: (e) => (e.feeRupees ? `₹${e.feeRupees}` : 'Free') }, { key: 'seatsLeft', label: 'Seats left', render: (e) => (e.seatsLeft ?? 'Unlimited') }]}
            actions={(ev) => <button className="small" disabled={busy} onClick={() => register(ev)}>Register</button>}
            empty="No upcoming events."
          />
        </Loading>
        <Alert error={error} ok={ok} />
      </Card>

      {paying && (
        <Card title="Pay for your seat">
          <Payment
            label="Pay event fee"
            createOrder={() => api('/payments/event-fee', { method: 'POST', body: { registrationId: paying } })}
            onPaid={() => { setPaying(null); mine.reload(); }}
          />
        </Card>
      )}

      <Card title="My registrations">
        <Loading state={mine}>
          <DataTable
            rows={mine.data}
            columns={['RegistrationNo', 'Title', 'StartsAt', 'Status', 'WaitlistPosition', 'TicketCode']}
            actions={(r) => (
              <div className="row">
                {r.Status === 'PendingPayment' && <button className="small" onClick={() => setPaying(r.EventRegistrationId)}>Pay</button>}
                {['Registered', 'Waitlisted', 'PendingPayment'].includes(r.Status) && <button className="small danger" disabled={busy} onClick={() => cancel(r)}>Cancel</button>}
              </div>
            )}
            empty="You have not registered for any event."
          />
        </Loading>
        <p className="muted">Show your ticket code at the door.</p>
      </Card>
    </>
  );
}

// ---------- Donations ----------

function Give() {
  const campaigns = useLoad(() => api('/alumni/campaigns'));
  const mine = useLoad(() => api('/alumni/donations/mine'));
  const [selected, setSelected] = useState(null);
  const [wall, setWall] = useState(null);
  const [f] = useForm({ amountRupees: '1000', isAnonymous: false, message: '' });
  const [order, setOrder] = useState(0); // bump to restart the payment widget
  const wallAction = useAction();

  const showWall = (c) => wallAction.run(async () => setWall({ title: c.Title, rows: await api(`/alumni/campaigns/${c.DonationCampaignId}/donors`) }));

  return (
    <>
      <Card title="Campaigns">
        <Loading state={campaigns}>
          <div className="cards">
            {(campaigns.data ?? []).map((c) => (
              <div key={c.DonationCampaignId} className="person">
                <b>{c.Title}</b>
                {c.Description && <p>{c.Description}</p>}
                <Progress raised={c.raisedRupees} target={c.targetRupees} />
                <div className="muted">₹{c.raisedRupees.toLocaleString('en-IN')} from {c.donors} donors{c.targetRupees ? ` of ₹${c.targetRupees.toLocaleString('en-IN')}` : ''}{c.Is80GEligible ? ' · 80G receipt' : ''}</div>
                <div className="row">
                  <button className="small" onClick={() => { setSelected(c); setOrder((n) => n + 1); }}>Donate</button>
                  <button className="small secondary" onClick={() => showWall(c)}>Donor wall</button>
                </div>
              </div>
            ))}
          </div>
          {!campaigns.data?.length && <p className="muted">No active campaigns.</p>}
        </Loading>
        <Alert error={wallAction.error} />
      </Card>

      {selected && (
        <Card title={`Donate to ${selected.Title}`}>
          <div className="grid">
            <Field label="Amount (₹)" hint="Whole rupees, minimum ₹100"><input type="number" min={100} step={1} {...f.bind('amountRupees')} /></Field>
            <Field label="Message (optional)"><input {...f.bind('message')} maxLength={300} /></Field>
          </div>
          <label className="checks"><input type="checkbox" {...f.bind('isAnonymous', { type: 'checkbox' })} /> Hide my name on the donor wall</label>
          <Payment
            key={order}
            label={`Donate ₹${f.values.amountRupees || 0}`}
            createOrder={() => api('/payments/donation', {
              method: 'POST',
              body: { campaignId: selected.DonationCampaignId, amountRupees: Number(f.values.amountRupees), isAnonymous: f.values.isAnonymous, message: f.values.message || undefined },
            })}
            onPaid={() => { campaigns.reload(); mine.reload(); }}
          />
        </Card>
      )}

      {wall && (
        <Card title={`Donor wall · ${wall.title}`} actions={<button className="link" onClick={() => setWall(null)}>Close</button>}>
          <DataTable rows={asList(wall.rows)} empty="Be the first to donate!" />
        </Card>
      )}

      <Card title="My donations">
        <Loading state={mine}>
          <DataTable rows={mine.data} columns={['Title', { key: 'amountRupees', label: 'Amount', render: (d) => `₹${d.amountRupees}` }, 'IsAnonymous', 'Receipt80GNo', 'CreatedAt']} empty="No donations yet." />
        </Loading>
      </Card>
    </>
  );
}

function Progress({ raised, target }) {
  if (!target) return null;
  const pct = Math.min(100, Math.round((raised / target) * 100));
  return <div className="progress" title={`${pct}%`}><span style={{ width: `${pct}%` }} /></div>;
}
