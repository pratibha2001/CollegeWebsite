import { NavLink } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';

// Load data on mount (and when deps change). Returns { data, error, loading, reload }.
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await fnRef.current();
      setState({ data, error: '', loading: false });
    } catch (e) {
      setState({ data: null, error: e.message, loading: false });
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, deps);
  return { ...state, reload };
}

// Run a button/form action with busy + message state.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const run = useCallback(async (fn, successText) => {
    setBusy(true); setError(''); setOk('');
    try {
      const result = await fn();
      if (successText) setOk(typeof successText === 'function' ? successText(result) : successText);
      return result;
    } catch (e) {
      setError(e.message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, ok, run, setError, setOk };
}

export function Alert({ error, ok }) {
  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (ok) return <p className="alert alert-ok">{ok}</p>;
  return null;
}

export function Card({ title, actions, children }) {
  return (
    <section className="card">
      {(title || actions) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Loading({ state, children }) {
  if (state.loading && !state.data) return <p className="muted">Loading…</p>;
  if (state.error) return <Alert error={state.error} />;
  return children;
}

const STATUS_TONE = {
  good: ['Paid', 'Verified', 'Accepted', 'Approved', 'Completed', 'Registered', 'Shortlisted', 'Offered', 'Active', 'CheckedIn', 'Published', 'Present', 'Graduated'],
  warn: ['Pending', 'Draft', 'Submitted', 'UnderReview', 'Requested', 'Waitlisted', 'PendingPayment', 'DocumentsPending', 'Processing', 'PartiallyRefunded', 'Open'],
  bad: ['Rejected', 'Failed', 'Cancelled', 'Declined', 'Withdrawn', 'Expired', 'Refunded', 'Absent'],
};
export function Badge({ value }) {
  if (value === undefined || value === null || value === '') return null;
  const v = String(value);
  const tone = Object.keys(STATUS_TONE).find((k) => STATUS_TONE[k].includes(v)) ?? 'neutral';
  return <span className={`badge badge-${tone}`}>{v}</span>;
}

// "ApplicationNo" / "applicationNo" / "application_no" -> "Application no"
export function labelOf(key) {
  const words = String(key).replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
export function formatValue(key, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (/status|decision|outcome/i.test(key) && typeof v === 'string') return <Badge value={v} />;
  if (typeof v === 'string' && ISO.test(v)) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return v.length <= 10 ? d.toLocaleDateString() : d.toLocaleString();
  }
  if (typeof v === 'object') return <code className="json">{JSON.stringify(v)}</code>;
  return String(v);
}

const HIDDEN = /^(rowversion|passwordhash|codehash|subjecthash|recipienthash|storagekey|checksumsha256|answers|payload|rawresponse)$/i;

// Table for any list of row objects. columns: optional [key | {key,label,render}].
// actions: optional (row) => JSX for a last column.
export function DataTable({ rows, columns, actions, empty = 'Nothing here yet.' }) {
  if (!rows || rows.length === 0) return <p className="muted">{empty}</p>;
  const cols = (columns ?? Object.keys(rows[0]).filter((k) => !HIDDEN.test(k)))
    .map((c) => (typeof c === 'string' ? { key: c } : c));
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {cols.map((c) => <th key={c.key}>{c.label ?? labelOf(c.key)}</th>)}
            {actions && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => <td key={c.key}>{c.render ? c.render(r) : formatValue(c.key, r[c.key])}</td>)}
              {actions && <td className="row-actions">{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Label/value list for a single object (nested objects/arrays are skipped unless asked).
export function KeyValues({ data, skip = [] }) {
  if (!data || typeof data !== 'object') return null;
  const entries = Object.entries(data).filter(
    ([k, v]) => !HIDDEN.test(k) && !skip.includes(k) && !(v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 6) && !Array.isArray(v)
  );
  return (
    <dl className="kv">
      {entries.map(([k, v]) => (
        <div key={k}><dt>{labelOf(k)}</dt><dd>{formatValue(k, v)}</dd></div>
      ))}
    </dl>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

// Controlled form state helper: const [f, set] = useForm({...}); <input {...f.bind('name')} />
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const bind = (name, { type } = {}) =>
    type === 'checkbox'
      ? { checked: !!values[name], onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.checked })) }
      : { value: values[name] ?? '', onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.value })) };
  return [{ values, bind, setValues }, setValues];
}

export const rupees = (paise) =>
  paise === undefined || paise === null ? '—' : `₹${(Number(paise) / 100).toLocaleString('en-IN')}`;

// Sub-navigation for a section: [{ to: 'courses', label: 'Courses' }]; paths are relative to the section.
export function SubNav({ items }) {
  return (
    <nav className="subnav">
      {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end}>{i.label}</NavLink>)}
    </nav>
  );
}

// { Mon: [slot, ...], Tue: [...] } -> a week grid
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function WeekView({ week, showTeacher, onDelete }) {
  const days = DAYS.filter((d) => week?.[d]?.length);
  if (!days.length) return <p className="muted">No classes scheduled.</p>;
  return (
    <div className="week">
      {days.map((d) => (
        <div key={d} className="day">
          <h3>{d}</h3>
          {week[d].map((s) => (
            <div key={s.TimetableSlotId} className="slot">
              <b>{s.StartTime}–{s.EndTime}</b> {s.CourseCode}
              <div className="muted">{s.CourseName}{s.Room ? ` · ${s.Room}` : ''}{showTeacher && s.Teacher ? ` · ${s.Teacher}` : ''}</div>
              {onDelete && <button className="link small" onClick={() => onDelete(s)}>Remove (#{s.TimetableSlotId})</button>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
