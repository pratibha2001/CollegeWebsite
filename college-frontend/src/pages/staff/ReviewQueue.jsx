import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Card, DataTable, Loading, useLoad } from '../../components/ui.jsx';

export default function ReviewQueue() {
  const [status, setStatus] = useState('Submitted');
  const queue = useLoad(() => api(`/admission/review/queue?status=${status}`), [status]);

  return (
    <Card
      title="Review queue"
      actions={
        <div className="tabs">
          {['Submitted', 'UnderReview'].map((s) => (
            <button key={s} className={s === status ? 'tab active' : 'tab'} onClick={() => setStatus(s)}>
              {s === 'Submitted' ? 'New' : 'Under review'}
            </button>
          ))}
        </div>
      }
    >
      <p className="muted">Only applications whose fee is paid (or waived) appear here.</p>
      <Loading state={queue}>
        <DataTable
          rows={queue.data}
          columns={['applicationNo', 'applicantName', 'programme', 'class10Percentage', 'submittedAt', 'assignedReviewerId']}
          actions={(a) => <Link to={`/review/${a.id}`}>Review</Link>}
          empty="Queue is empty."
        />
      </Loading>
    </Card>
  );
}
