import { useState } from 'react';
import { api } from '../../api.js';
import { Card, DataTable, Field, Loading, useForm, useLoad } from '../../components/ui.jsx';

export default function AuditLog() {
  const [f] = useForm({ entityType: '', entityId: '', actorUserId: '', limit: '50' });
  const [query, setQuery] = useState('limit=50');
  const log = useLoad(() => api(`/audit?${query}`), [query]);

  const search = (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f.values)) if (v) p.set(k, v);
    setQuery(p.toString());
  };

  return (
    <Card title="Audit log">
      <form onSubmit={search} className="grid four">
        <Field label="Entity type"><input {...f.bind('entityType')} placeholder="PaymentOrder, Refund…" /></Field>
        <Field label="Entity id"><input {...f.bind('entityId')} /></Field>
        <Field label="Actor user id"><input {...f.bind('actorUserId')} /></Field>
        <Field label="Max rows"><input type="number" min={1} max={200} {...f.bind('limit')} /></Field>
        <div><button>Search</button></div>
      </form>
      <Loading state={log}>
        <DataTable rows={log.data} columns={['AuditLogId', 'OccurredAt', 'Action', 'EntityType', 'EntityId', 'actorName', 'ActorType', 'Summary', 'Diff', 'RequestId']} />
      </Loading>
    </Card>
  );
}
