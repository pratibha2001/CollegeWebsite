import { Link } from 'react-router-dom';
import { NAV, navFor } from '../nav.js';
import Icon from '../site/Icon.jsx';

const HINTS = {
  '/applications': 'Start, finish and track your applications.',
  '/review': 'Check documents and complete reviews.',
  '/merit-lists': 'Generate and publish merit lists.',
  '/refunds': 'Request and approve fee refunds.',
  '/student': 'Courses, timetable, attendance, results and fees.',
  '/faculty': 'Your classes, attendance and marks.',
  '/office': 'Timetables, requests, events, graduation.',
  '/alumni': 'Profile, directory, mentoring, jobs and giving.',
  '/audit': 'Who changed what, and when.',
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Home({ user }) {
  const mine = navFor(user);
  const others = NAV.filter((n) => !mine.includes(n));
  // the backend names new sign-ups "New Applicant" until they fill the form
  const first = user.fullName && user.fullName !== 'New Applicant' ? user.fullName.split(' ')[0] : '';
  return (
    <>
      <section className="welcome">
        <p className="eyebrow light">Your portal</p>
        <h1>{greeting()}{first ? <>, <em>{first}.</em></> : '.'}</h1>
        <p>{mine.length ? 'Pick up where you left off.' : 'No areas are linked to your roles yet.'}</p>
      </section>

      {mine.length > 0 && (
        <div className="area-grid">
          {mine.map((n) => <AreaCard key={n.to} item={n} />)}
        </div>
      )}

      {others.length > 0 && (
        <section className="card" style={{ marginTop: 28 }}>
          <h2>Other areas</h2>
          <p className="muted">Hidden from your menu. The server decides if you may use them.</p>
          <div className="tiles small">
            {others.map((n) => <Link key={n.to} to={n.to} className="tile">{n.label}</Link>)}
          </div>
        </section>
      )}
    </>
  );
}

function AreaCard({ item }) {
  return (
    <Link to={item.to} className="area-card">
      <h3>{item.label}</h3>
      <p>{HINTS[item.to]}</p>
      <span className="round-arrow"><Icon name="arrowUpRight" size={15} /></span>
    </Link>
  );
}
