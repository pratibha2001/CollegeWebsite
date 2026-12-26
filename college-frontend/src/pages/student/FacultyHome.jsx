import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api } from '../../api.js';
import { ASSESSMENT_TYPES, ATTENDANCE_STATUSES } from '../../config.js';
import { Alert, Card, Field, Loading, SubNav, WeekView, useAction, useForm, useLoad } from '../../components/ui.jsx';
import { SemesterPicker } from './StudentHome.jsx';

export default function FacultyHome() {
  return (
    <>
      <SubNav items={[
        { to: '/faculty/timetable', label: 'My timetable' },
        { to: '/faculty/attendance', label: 'Mark attendance' },
        { to: '/faculty/marks', label: 'Assessments & marks' },
      ]} />
      <Routes>
        <Route index element={<Navigate to="timetable" replace />} />
        <Route path="timetable" element={<Timetable />} />
        <Route path="attendance" element={<MarkAttendance />} />
        <Route path="marks" element={<Marks />} />
      </Routes>
    </>
  );
}

function Timetable() {
  const [semesterId, setSemesterId] = useState('');
  const week = useLoad(() => api(`/student/faculty/timetable${semesterId ? `?semesterId=${semesterId}` : ''}`), [semesterId]);
  return (
    <Card title="My teaching timetable">
      <SemesterPicker value={semesterId} onChange={setSemesterId} />
      <Loading state={week}><WeekView week={week.data} /></Loading>
    </Card>
  );
}

// Loads the roster of one semester course the faculty member teaches.
function useRoster() {
  const [courseId, setCourseId] = useState('');
  const [roster, setRoster] = useState(null);
  const action = useAction();
  const load = (e) => {
    e?.preventDefault();
    action.run(async () => setRoster(await api(`/student/faculty/courses/${courseId}/roster`)));
  };
  const picker = (
    <form onSubmit={load} className="row">
      <Field label="Semester course id" hint="From the timetable or the office (e.g. CS101 this semester).">
        <input type="number" min={1} value={courseId} onChange={(e) => setCourseId(e.target.value)} required style={{ maxWidth: 160 }} />
      </Field>
      <button disabled={action.busy}>Load students</button>
    </form>
  );
  return { courseId, roster, picker, loadError: action.error };
}

const today = () => new Date().toISOString().slice(0, 10);

function MarkAttendance() {
  const { courseId, roster, picker, loadError } = useRoster();
  const [sessionDate, setSessionDate] = useState(today());
  const [startTime, setStartTime] = useState('09:00');
  const [marks, setMarks] = useState({});
  const { busy, error, ok, run } = useAction();

  const status = (id) => marks[id] ?? 'Present';
  const save = (e) => {
    e.preventDefault();
    run(() => api(`/student/faculty/courses/${courseId}/attendance`, {
      method: 'POST',
      body: { sessionDate, startTime, records: roster.map((s) => ({ studentId: s.StudentId, status: status(s.StudentId) })) },
    }), (r) => `Attendance saved for ${r.marked} students.`);
  };

  return (
    <Card title="Mark attendance">
      {picker}
      <Alert error={loadError} />
      {roster && (
        roster.length === 0 ? <p className="muted">No students registered for this course.</p> : (
          <form onSubmit={save}>
            <div className="row">
              <Field label="Date"><input type="date" value={sessionDate} max={today()} onChange={(e) => setSessionDate(e.target.value)} required /></Field>
              <Field label="Class start time"><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required /></Field>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Enrolment no.</th><th>Name</th><th>Status</th></tr></thead>
                <tbody>
                  {roster.map((s) => (
                    <tr key={s.StudentId}>
                      <td>{s.EnrolmentNo}</td><td>{s.FullName}</td>
                      <td>
                        <div className="seg">
                          {ATTENDANCE_STATUSES.map((st) => (
                            <button type="button" key={st} className={status(s.StudentId) === st ? 'on' : ''}
                              onClick={() => setMarks((m) => ({ ...m, [s.StudentId]: st }))}>{st}</button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button disabled={busy}>Save attendance</button>
          </form>
        )
      )}
      <Alert error={error} ok={ok} />
    </Card>
  );
}

function Marks() {
  const { courseId, roster, picker, loadError } = useRoster();
  const [f] = useForm({ name: '', type: 'Quiz', maxMarks: '10', weightage: '10' });
  const [assessmentId, setAssessmentId] = useState('');
  const [maxMarks, setMaxMarks] = useState(null);
  const [entries, setEntries] = useState({});
  const [reason, setReason] = useState('');
  const { busy, error, ok, run } = useAction();

  const create = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api(`/student/faculty/courses/${courseId}/assessments`, {
        method: 'POST',
        body: { name: f.values.name, type: f.values.type, maxMarks: Number(f.values.maxMarks), weightage: Number(f.values.weightage) },
      });
      setAssessmentId(String(r.assessmentId));
      setMaxMarks(Number(f.values.maxMarks));
      return r;
    }, (r) => `Assessment #${r.assessmentId} created. Enter marks below.`);
  };

  const save = (e) => {
    e.preventDefault();
    run(() => api(`/student/faculty/assessments/${assessmentId}/marks`, {
      method: 'POST',
      body: {
        reason: reason || undefined,
        entries: roster
          .filter((s) => entries[s.StudentId] !== undefined && entries[s.StudentId] !== '')
          .map((s) => (entries[s.StudentId] === 'AB'
            ? { studentId: s.StudentId, isAbsent: true }
            : { studentId: s.StudentId, marks: Number(entries[s.StudentId]) })),
      },
    }), (r) => `Saved ${r.saved}, unchanged ${r.unchanged}.`);
  };

  const publish = () => {
    if (!window.confirm('Publish these marks to students? After publishing they are locked.')) return;
    run(() => api(`/student/faculty/assessments/${assessmentId}/publish`, { method: 'POST', body: {} }), 'Published to students.');
  };

  return (
    <>
      <Card title="1. Choose course">{picker}<Alert error={loadError} /></Card>
      {roster && (
        <>
          <Card title="2. Create an assessment (or enter an existing id)">
            <form onSubmit={create} className="grid four">
              <Field label="Name"><input {...f.bind('name')} required placeholder="Quiz 1" /></Field>
              <Field label="Type"><select {...f.bind('type')}>{ASSESSMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
              <Field label="Max marks"><input type="number" min={1} {...f.bind('maxMarks')} required /></Field>
              <Field label="Weightage %"><input type="number" min={0} max={100} {...f.bind('weightage')} required /></Field>
              <div><button disabled={busy}>Create</button></div>
            </form>
            <Field label="…or existing assessment id">
              <input type="number" value={assessmentId} onChange={(e) => setAssessmentId(e.target.value)} style={{ maxWidth: 160 }} />
            </Field>
          </Card>

          {assessmentId && (
            <Card title={`3. Marks for assessment #${assessmentId}`} actions={<button className="secondary" onClick={publish} disabled={busy}>Publish</button>}>
              <form onSubmit={save}>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Enrolment no.</th><th>Name</th><th>Marks{maxMarks ? ` / ${maxMarks}` : ''} (AB = absent)</th></tr></thead>
                    <tbody>
                      {roster.map((s) => (
                        <tr key={s.StudentId}>
                          <td>{s.EnrolmentNo}</td><td>{s.FullName}</td>
                          <td><input className="small" value={entries[s.StudentId] ?? ''} onChange={(e) => setEntries((x) => ({ ...x, [s.StudentId]: e.target.value.toUpperCase() }))} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Field label="Reason (required when changing marks already entered)"><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <button disabled={busy}>Save marks</button>
              </form>
            </Card>
          )}
        </>
      )}
      <Alert error={error} ok={ok} />
    </>
  );
}
