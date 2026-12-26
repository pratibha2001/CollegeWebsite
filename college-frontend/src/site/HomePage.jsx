import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SiteLayout from './Layout.jsx';
import Icon from './Icon.jsx';
import { ArrowLink, Eyebrow, Photo, Title, shortDate, useProgrammes, years } from './parts.jsx';
import { CAMPUS, HERO, NEWS, OPEN_DAY, QUICK_LINKS, SITE, STEPS, STORY } from './content.js';

export default function HomePage({ user }) {
  const programmes = useProgrammes();
  return (
    <SiteLayout user={user} overlay>
      <Hero programmes={programmes} />
      <QuickLinks />
      <Departments programmes={programmes} />
      <Story />
      <Campus />
      <News />
      <HowToApply />
      <OpenDay />
    </SiteLayout>
  );
}

function Hero({ programmes }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const levels = useMemo(() => [...new Set(programmes.data.map((p) => p.level))], [programmes.data]);
  const [level, setLevel] = useState('');
  const year = programmes.data[0]?.academicYear;

  const search = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (level) params.set('level', level);
    navigate(`/programmes${params.size ? `?${params}` : ''}`);
  };

  return (
    <Photo name="hero" className="hero" tone="hero">
      <div className="hero-shade" />
      <div className="site-wrap hero-inner">
        {year && (
          <Link to="/programmes" className="pill">
            <span className="pill-dot" /> Applications for {year} are open
          </Link>
        )}
        <h1 className="display hero-title">
          {HERO.titleStart}<br /><em>{HERO.titleAccent}</em> {HERO.titleEnd}
        </h1>
        <p className="hero-sub">{HERO.subtitle}</p>
        <form className="search-bar" onSubmit={search}>
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What do you want to study?" aria-label="Search programmes" />
          <span className="search-split" />
          <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level">
            <option value="">All levels</option>
            {levels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <button className="btn btn-green">Find programmes</button>
        </form>
        {programmes.data.length > 0 && (
          <p className="popular">
            Popular:{' '}
            {programmes.data.slice(0, 4).map((p) => (
              <Link key={p.id} to={`/programmes?q=${encodeURIComponent(p.name)}`}>{p.name}</Link>
            ))}
          </p>
        )}
      </div>
    </Photo>
  );
}

function QuickLinks() {
  return (
    <section className="site-wrap quick">
      {QUICK_LINKS.map((c) => (
        <Link key={c.title} to={c.to} className="quick-card">
          <span className="quick-top">
            <span className="icon-box"><Icon name={c.icon} /></span>
            <span className="round-arrow"><Icon name="arrowUpRight" size={15} /></span>
          </span>
          <h3>{c.title}</h3>
          <p>{c.text}</p>
        </Link>
      ))}
    </section>
  );
}

function Departments({ programmes }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const p of programmes.data) {
      const key = p.department || 'Other';
      map.set(key, [...(map.get(key) ?? []), p]);
    }
    return [...map.entries()];
  }, [programmes.data]);
  const [picked, setPicked] = useState(null);
  const active = groups.find(([d]) => d === picked) ?? groups[0];

  return (
    <section className="site-wrap section" id="programmes">
      <div className="section-head">
        <div>
          <Eyebrow>Programmes</Eyebrow>
          <Title start="Browse by" accent="department." />
        </div>
        <p className="section-note">Pick a department to see what it offers, how long each programme takes and when applications close.</p>
      </div>

      {programmes.loading ? (
        <p className="muted">Loading programmes…</p>
      ) : groups.length === 0 ? (
        <div className="empty-panel">
          <h3>Applications for the next intake open soon.</h3>
          <p>{programmes.error ? 'We could not load programmes right now.' : 'No programme is taking applications today.'} Check back, or come to our open campus day.</p>
        </div>
      ) : (
        <div className="dept">
          <ul className="dept-list">
            {groups.map(([d, list]) => (
              <li key={d}>
                <button className={active[0] === d ? 'on' : ''} onClick={() => setPicked(d)}>
                  <span>{d}</span><span className="count">{list.length}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="dept-table">
            <table>
              <thead><tr><th>Programme</th><th>Level</th><th>Length</th><th>Applications close</th><th /></tr></thead>
              <tbody>
                {active[1].map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><span className="code">{p.code}</span></td>
                    <td>{p.level}</td>
                    <td>{years(p.durationMonths)}</td>
                    <td>{shortDate(p.closesAt)}</td>
                    <td className="go">
                      <Link to={`/applications?programmeId=${p.id}`} className="round-arrow" aria-label={`Apply for ${p.name}`}>
                        <Icon name="arrowRight" size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ArrowLink to="/programmes">See all programmes</ArrowLink>
          </div>
        </div>
      )}
    </section>
  );
}

function Story() {
  return (
    <section className="story">
      <Photo name="story" className="story-photo" tone="warm" />
      <div className="story-panel">
        <Eyebrow light>Student story</Eyebrow>
        <blockquote className="display light">
          “{STORY.quoteStart} <em>{STORY.quoteAccent}</em>”
        </blockquote>
        <p className="story-who"><strong>{STORY.name}</strong> · {STORY.detail}</p>
        <div className="stats">
          {STORY.stats.map((s) => (
            <div key={s.label}><span className="stat">{s.value}</span><span>{s.label}</span></div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Campus() {
  const [main, ...side] = CAMPUS;
  const Tile = ({ c, className }) => (
    <Photo name={c.photo} className={`campus-tile ${className}`} tone={className === 'big' ? 'warm' : 'green'}>
      <div className="campus-caption"><h3>{c.title}</h3><p>{c.text}</p></div>
    </Photo>
  );
  return (
    <section className="site-wrap section" id="campus">
      <div className="section-head">
        <div>
          <Eyebrow>Campus life</Eyebrow>
          <Title start="Life beyond" accent="the classroom." />
        </div>
        <ArrowLink to="/#visit" className="btn btn-outline">Plan a visit</ArrowLink>
      </div>
      <div className="campus-grid">
        <Tile c={main} className="big" />
        {side.map((c) => <Tile key={c.title} c={c} className="small" />)}
      </div>
    </section>
  );
}

function News() {
  return (
    <section className="site-wrap section" id="news">
      <div className="section-head">
        <div>
          <Eyebrow>News</Eyebrow>
          <Title start="Latest from" accent="campus." />
        </div>
      </div>
      <div className="news-grid">
        {NEWS.map((n) => (
          <article key={n.title} className="news-card">
            <p className="news-meta"><span className="tag">{n.tag}</span><span>{n.date}</span></p>
            <h3>{n.title}</h3>
            <p>{n.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function HowToApply() {
  return (
    <section className="site-wrap section" id="apply">
      <div className="apply-card">
        <div className="section-head">
          <div>
            <Eyebrow>How to apply</Eyebrow>
            <Title start="Four steps to" accent="your seat." />
          </div>
          <ArrowLink to="/applications" className="btn btn-green">Start your application</ArrowLink>
        </div>
        <ol className="apply-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={i === 1 ? 'current' : ''}>
              <span className="step-no">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <span className="step-when">{s.when}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function OpenDay() {
  return (
    <section className="site-wrap section" id="visit">
      <div className="openday">
        <div className="date-tile"><strong>{OPEN_DAY.day}</strong><span>{OPEN_DAY.month}</span></div>
        <div className="openday-text">
          <p className="eyebrow dark">{OPEN_DAY.label}</p>
          <h2 className="display">{OPEN_DAY.title}</h2>
          <p>{OPEN_DAY.text}</p>
        </div>
        <a href={`mailto:${SITE.email}?subject=${encodeURIComponent('Open campus day booking')}`} className="btn btn-green">
          Book your place <Icon name="arrowRight" size={15} />
        </a>
      </div>
    </section>
  );
}
