import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api } from '../../api.js';
import { SERVICE_REQUEST_TYPES } from '../../config.js';
import Payment from '../../components/Payment.jsx';
import { Alert, Badge, Card, DataTable, Field, KeyValues, Loading, SubNav, WeekView, useAction, useForm, useLoad } from '../../components/ui.jsx';

export default function StudentHome() {
  return (
    <>
      <SubNav items={[
        { to: '/student/overview', label: 'Overview' },
        { to: '/student/courses', label: 'Courses' },
        { to: '/student/timetable', label: 'Timetable' },
        { to: '/student/attendance', label: 'Attendance' },
        { to: '/student/results', label: 'Results' },
        { to: '/student/fees', label: 'Fees' },
        { to: '/student/requests', label: 'Requests' },
      ]} />
      <Routes>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<Overview />} />
        <Route path="courses" element={<Courses />} />
        <Route path="timetable" element={<Timetable />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="results" element={<Results />} />
        <Route path="fees" element={<Fees />} />
        <Route path="requests" element={<Requests />} />
      </Routes>
    </>
  );
}

function Overview() {
  const me = useLoad(() => api('/student/me'));
  const grad = useLoad(() => api('/student/graduation'));
  return (
    <>
      <Card title="My student record">
        <Loading state={me}><KeyValues data={me.data} /></Loading>
      </Card>
      <Card title="Graduation clearance">
        <Loading state={grad}>
          {grad.data && (
            <ul className="clearance">
              {['Academics', 'Library', 'Hostel', 'Finance'].map((a) => (
                <li key={a}>{grad.data[`${a}Cleared`] ? '✅' : '⏳'} {a}</li>
              ))}
            </ul>
          )}
        </Loading>
      </Card>
    </>
  );
}

function Courses() {
  const courses = useLoad(() => api('/student/courses'));
  const { busy, error, ok, run } = useAction();
  const register = (c) => run(async () => {
    await api(`/student/courses/${c.SemesterCourseId}/register`, { method: 'POST', body: {} });
    await courses.reload();
  }, `Registered for ${c.CourseCode}.`);

  return (
    <Card title="Courses this semester">
      <Loading state={courses}>
        <DataTable
          rows={courses.data}
          columns={['CourseCode', 'CourseName', 'Credits', 'IsElective', 'SeatLimit', 'Registered']}
          actions={(c) => !c.Registered && <button className="small" disabled={busy} onClick={() => register(c)}>Register</button>}
          empty="No semester is running for your batch right now."
        />
      </Loading>
      <Alert error={error} ok={ok} />
    </Card>
  );
}

export function SemesterPicker({ value, onChange, hint = 'Leave empty for the semester running today.' }) {
  return (
    <Field label="Semester id" hint={hint}>
      <input type="number" min={1} value={value} onChange={(e) => onChange(e.target.value)} style={{ maxWidth: 160 }} />
    </Field>
  );
}

function Timetable() {
  const [semesterId, setSemesterId] = useState('');
  const week = useLoad(() => api(`/student/timetable${semesterId ? `?semesterId=${semesterId}` : ''}`), [semesterId]);
  return (
    <Card title="My timetable">
      <SemesterPicker value={semesterId} onChange={setSemesterId} />
      <Loading state={week}><WeekView week={week.data} showTeacher /></Loading>
    </Card>
  );
}

function Attendance() {
  const att = useLoad(() => api('/student/attendance'));
  return (
    <Card title="Attendance">
      <Loading state={att}>
        <DataTable
          rows={att.data}
          columns={['CourseCode', 'CourseName', 'held', 'attended',
            { key: 'percent', label: '%', render: (r) => (r.percent == null ? '—' : <span className={r.shortage ? 'text-bad' : ''}>{r.percent}%</span>) },
            { key: 'shortage', label: 'Below 75%', render: (r) => (r.shortage ? <Badge value="Shortage" /> : '') }]}
          empty="You are not registered for any course."
        />
      </Loading>
    </Card>
  );
}

function Results() {
  const results = useLoad(() => api('/student/results'));
  const sheets = useLoad(() => api('/student/grade-sheets'));
  return (
    <>
      <Card title="Published marks">
        <Loading state={results}>
          {results.data?.length ? results.data.map((c) => (
            <div key={c.courseCode} className="subcard">
              <h3>{c.courseCode} · {c.courseName} <span className="muted">weighted score {c.weightedScore}</span></h3>
              <DataTable rows={c.assessments} columns={['name', 'type', { key: 'marks', label: 'Marks', render: (a) => (a.isAbsent ? 'Absent' : a.marks ?? '—') }, 'maxMarks', 'weightage']} />
            </div>
          )) : <p className="muted">No marks published yet.</p>}
        </Loading>
      </Card>
      <Card title="Grade sheets">
        <Loading state={sheets}>
          {sheets.data?.length ? sheets.data.map((g) => (
            <div key={`${g.semesterNo}-${g.versionNo}`} className="subcard">
              <h3>Semester {g.semesterNo} <span className="muted">version {g.versionNo} · SGPA {g.sgpa} · CGPA {g.cgpa}</span></h3>
              <DataTable rows={g.courses} />
            </div>
          )) : <p className="muted">No grade sheet published yet.</p>}
        </Loading>
      </Card>
    </>
  );
}

function Fees() {
  const [semesterId, setSemesterId] = useState('1');
  const fee = useLoad(() => (semesterId ? api(`/payments/semester-fee/${semesterId}`) : Promise.resolve(null)), [semesterId]);
  return (
    <Card title="Semester fee">
      <SemesterPicker value={semesterId} onChange={setSemesterId} hint="Your semester's id (ask the office if unsure)." />
      <Loading state={fee}>
        {fee.data && (
          <>
            <KeyValues data={fee.data} skip={['items', 'totalPaise']} />
            {Array.isArray(fee.data.items) && <DataTable rows={fee.data.items} />}
            {fee.data.status !== 'Paid' && (
              <Payment
                label={`Pay ₹${fee.data.totalRupees}`}
                createOrder={() => api('/payments/semester-fee', { method: 'POST', body: { semesterId: Number(semesterId) } })}
                onPaid={fee.reload}
              />
            )}
          </>
        )}
      </Loading>
    </Card>
  );
}

function Requests() {
  const list = useLoad(() => api('/student/service-requests'));
  const [f] = useForm({ type: 'Bonafide', details: '' });
  const { busy, error, ok, run } = useAction();

  const create = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/student/service-requests', { method: 'POST', body: f.values });
      await list.reload();
      return r;
    }, 'Request submitted.');
  };
  const cancel = (r) => run(async () => {
    await api(`/student/service-requests/${r.ServiceRequestId ?? r.id}/cancel`, { method: 'POST', body: {} });
    await list.reload();
  }, 'Request cancelled.');

  return (
    <>
      <Card title="New request">
        <form onSubmit={create} className="grid">
          <Field label="Type"><select {...f.bind('type')}>{SERVICE_REQUEST_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Details"><textarea rows={2} maxLength={2000} {...f.bind('details')} /></Field>
          <div className="span-2"><button disabled={busy}>Submit request</button></div>
        </form>
        <Alert error={error} ok={ok} />
      </Card>
      <Card title="My requests">
        <Loading state={list}>
          <DataTable
            rows={list.data}
            actions={(r) => ['Submitted', 'InProgress'].includes(r.Status ?? r.status) && (
              <button className="small danger" disabled={busy} onClick={() => cancel(r)}>Cancel</button>
            )}
          />
        </Loading>
      </Card>
    </>
  );
}
