import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Logo from './Logo.jsx';
import Icon from './Icon.jsx';
import { FOOTER, SITE } from './content.js';
import './site.css';

const MENU = [
  ['Programmes', '/programmes'],
  ['Admissions', '/#apply'],
  ['Campus life', '/#campus'],
  ['News', '/#news'],
  ['Alumni', '/alumni'],
];

// Public pages: site header, page, footer. `overlay` puts a see-through header over a hero image.
export default function SiteLayout({ user, overlay = false, children }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // React Router does not scroll to #anchors on its own
  useEffect(() => {
    setOpen(false);
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) { setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 50); return; }
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const solid = !overlay || scrolled || open;
  return (
    <div className="site">
      <header className={`site-header${solid ? ' solid' : ''}`}>
        <div className="site-wrap site-header-row">
          <Logo />
          <nav className={`site-nav${open ? ' open' : ''}`}>
            {MENU.map(([label, to]) => (to.includes('#')
              ? <Link key={to} to={to}>{label}</Link>
              : <NavLink key={to} to={to}>{label}</NavLink>))}
            <div className="site-actions">
              {user ? (
                <Link to="/portal" className="btn btn-gold">My portal</Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-ghost">Sign in</Link>
                  <Link to="/applications" className="btn btn-gold">Apply now</Link>
                </>
              )}
            </div>
          </nav>
          <button className="menu-toggle" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            <Icon name="menu" size={22} />
          </button>
        </div>
      </header>
      {children}
      <SiteFooter />
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-wrap footer-grid">
        <div>
          <Logo />
          <p className="footer-address">{SITE.address.map((l) => <span key={l}>{l}</span>)}</p>
        </div>
        {FOOTER.map((col) => (
          <div key={col.title}>
            <p className="eyebrow light">{col.title}</p>
            <ul>
              {col.links.map(([label, to]) => <li key={label}><Link to={to}>{label}</Link></li>)}
            </ul>
          </div>
        ))}
        <div>
          <p className="eyebrow light">Contact</p>
          <ul>
            <li><a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a></li>
            <li><a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>
          </ul>
        </div>
      </div>
      <div className="site-wrap footer-base">
        <span>© {new Date().getFullYear()} {SITE.name} {SITE.kind}</span>
        <span>{SITE.tagline}</span>
      </div>
    </footer>
  );
}
