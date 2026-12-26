import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Card, DataTable, Field, Loading, useAction, useLoad } from '../../components/ui.jsx';

export default function MyApplications() {
  const apps = useLoad(() => api('/admission/applications/mine'));
  const programmes = useLoad(() => api('/admission/programmes'));
  // the website's Apply buttons link here with ?programmeId=
  const [params] = useSearchParams();
  const [programmeId, setProgrammeId] = useState(params.get('programmeId') ?? '');
  const { busy, error, run } = useAction();
  const navigate = useNavigate();

  const start = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/admission/applications', { method: 'POST', body: { programmeId: Number(programmeId) } });
      navigate(`/applications/${r.applicationId}`);
    });
  };

  return (
    <>
      <Card title="My applications">
        <Loading state={apps}>
          <DataTable
            rows={apps.data}
            columns={['applicationNo', 'programme', 'academicYear', 'status', 'updatedAt']}
            actions={(a) => <Link to={`/applications/${a.id}`}>Open</Link>}
            empty="You have not started an application yet."
          />
        </Loading>
      </Card>

      <Card title="Start a new application">
        <Loading state={programmes}>
          {programmes.data?.length ? (
            <form onSubmit={start}>
              <Field label="Programme (open for applications)">
                <select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)} required>
                  <option value="">Choose…</option>
                  {programmes.data.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code}) · {p.academicYear} · fee ₹{Number(p.applicationFeeRupees)} · closes {new Date(p.closesAt).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </Field>
              <button disabled={busy || !programmeId}>{busy ? 'Starting…' : 'Start application'}</button>
              <p className="muted">If you already have a draft for this programme, it opens instead of a new one.</p>
            </form>
          ) : (
            <p className="muted">No programme is open for applications right now.</p>
          )}
        </Loading>
        <Alert error={error} />
      </Card>
    </>
  );
}
