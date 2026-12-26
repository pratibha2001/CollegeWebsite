import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteLayout from './Layout.jsx';
import Icon from './Icon.jsx';
import { Eyebrow, Title, shortDate, useProgrammes, years } from './parts.jsx';

export default function ProgrammesPage({ user }) {
  const programmes = useProgrammes();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const level = params.get('level') ?? '';
  const department = params.get('department') ?? '';

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const levels = useMemo(() => [...new Set(programmes.data.map((p) => p.level))], [programmes.data]);
  const departments = useMemo(() => [...new Set(programmes.data.map((p) => p.department))], [programmes.data]);
  const shown = programmes.data.filter((p) => {
    const text = `${p.name} ${p.code} ${p.department}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase())) && (!level || p.level === level) && (!department || p.department === department);
  });

  return (
    <SiteLayout user={user}>
      <section className="page-band">
        <div className="site-wrap">
          <Eyebrow light>Programmes</Eyebrow>
          <Title as="h1" start="Find your" accent="programme." light />
          <p>Every programme listed here is taking applications now. Fees shown are the one-time application fee.</p>
        </div>
      </section>

      <section className="site-wrap section tight">
        <div className="filters">
          <label className="filter-search">
            <Icon name="search" />
            <input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Search by name or code" />
          </label>
          <select value={level} onChange={(e) => set('level', e.target.value)} aria-label="Level">
            <option value="">All levels</option>
            {levels.map((l) => <option key={l}>{l}</option>)}
          </select>
          <select value={department} onChange={(e) => set('department', e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>

        {programmes.loading ? (
          <p className="muted">Loading programmes…</p>
        ) : shown.length === 0 ? (
          <div className="empty-panel">
            <h3>No programmes match.</h3>
            <p>{programmes.data.length ? 'Try a different search or clear the filters.' : 'No programme is taking applications right now.'}</p>
          </div>
        ) : (
          <div className="prog-grid">
            {shown.map((p) => (
              <article key={p.id} className="prog-card">
                <p className="news-meta"><span className="tag">{p.level}</span><span>{p.code}</span></p>
                <h3>{p.name}</h3>
                <p className="prog-dept">{p.department}</p>
                <dl className="prog-facts">
                  <div><dt>Length</dt><dd>{years(p.durationMonths)}</dd></div>
                  <div><dt>Intake</dt><dd>{p.academicYear}</dd></div>
                  <div><dt>Application fee</dt><dd>₹{Number(p.applicationFeeRupees).toLocaleString('en-IN')}</dd></div>
                  <div><dt>Closes</dt><dd>{shortDate(p.closesAt)}</dd></div>
                </dl>
                <Link to={`/applications?programmeId=${p.id}`} className="btn btn-green full">
                  Apply now <Icon name="arrowRight" size={15} />
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
