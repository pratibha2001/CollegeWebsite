import { useState } from 'react';
import { api } from '../../api.js';
import { Alert, Card, DataTable, Field, KeyValues, Loading, useAction, useLoad } from '../../components/ui.jsx';

export default function MeritLists() {
  const programmes = useLoad(() => api('/admission/programmes'));
  const [programmeId, setProgrammeId] = useState('');
  const [waitlistSize, setWaitlistSize] = useState(10);
  const [listId, setListId] = useState('');
  const [list, setList] = useState(null);
  const { busy, error, ok, run } = useAction();

  const load = (idToLoad = listId) => run(async () => setList(await api(`/admission/merit-lists/${idToLoad}`)));

  const generate = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/admission/merit-lists', { method: 'POST', body: { programmeId: Number(programmeId), waitlistSize: Number(waitlistSize) } });
      setListId(String(r.meritListId));
      setList(await api(`/admission/merit-lists/${r.meritListId}`));
      return r;
    }, (r) => `Round ${r.roundNo} generated: ${r.entries} applicants for ${r.seats} seats. Check it, then publish.`);
  };

  const publish = () => {
    if (!window.confirm('Publishing is final: offers go out and the list can never be changed. Publish?')) return;
    run(async () => {
      const r = await api(`/admission/merit-lists/${listId}/publish`, { method: 'POST', body: {} });
      setList(await api(`/admission/merit-lists/${listId}`));
      return r;
    }, (r) => `Published. ${r.applicationsUpdated} applications updated.`);
  };

  const status = list?.list?.Status;

  return (
    <>
      <Card title="Generate a merit list">
        <form onSubmit={generate} className="grid">
          <Field label="Programme">
            <select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)} required>
              <option value="">Choose…</option>
              {(programmes.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academicYear})</option>)}
            </select>
          </Field>
          <Field label="Waitlist size"><input type="number" min={0} value={waitlistSize} onChange={(e) => setWaitlistSize(e.target.value)} /></Field>
          <div className="span-2"><button disabled={busy}>Generate new round</button></div>
        </form>
        <p className="muted">Uses all shortlisted applicants. Each run creates a new round; published rounds are never changed.</p>
      </Card>

      <Card title="Open a merit list">
        <form onSubmit={(e) => { e.preventDefault(); load(); }} className="row">
          <Field label="Merit list id"><input value={listId} onChange={(e) => setListId(e.target.value)} required /></Field>
          <button disabled={busy}>Open</button>
        </form>
        <Alert error={error} ok={ok} />
      </Card>

      {list && (
        <Card title={`Merit list #${listId}`} actions={status !== 'Published' && <button onClick={publish} disabled={busy}>Publish</button>}>
          <KeyValues data={list.list} />
          <Loading state={{ data: list }}>
            <DataTable rows={list.entries} />
          </Loading>
        </Card>
      )}
    </>
  );
}
