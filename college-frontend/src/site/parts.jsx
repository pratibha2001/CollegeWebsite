import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon from './Icon.jsx';
import { PHOTOS } from './content.js';

// Programmes open for applications, loaded once and shared by every page that needs them.
let cache = null;
export function useProgrammes() {
  const [state, setState] = useState(cache ?? { loading: true, data: [], error: '' });
  useEffect(() => {
    if (cache) return;
    api('/admission/programmes')
      .then((data) => { cache = { loading: false, data: Array.isArray(data) ? data : [], error: '' }; setState(cache); })
      .catch((e) => setState({ loading: false, data: [], error: e.message }));
  }, []);
  return state;
}

// A photo slot. If the file is missing from public/images, the gradient underneath shows instead.
// faint arches drawn over the fallback gradient so an empty slot still looks deliberate
const ARCHES = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="160" viewBox="0 0 120 160">' +
  '<path d="M20 160V70a40 40 0 0180 0v90" fill="none" stroke="white" stroke-opacity=".07" stroke-width="2"/>' +
  '<path d="M40 160V80a20 20 0 0140 0v80" fill="none" stroke="white" stroke-opacity=".05" stroke-width="2"/></svg>',
)}")`;
const TONES = {
  green: 'linear-gradient(135deg, #2f7358 0%, #164634 60%, #0f3328 100%)',
  warm: 'linear-gradient(140deg, #c98a4b 0%, #8a4f27 55%, #4f2a14 100%)',
  hero: 'radial-gradient(ellipse at 70% 20%, #2c6b52 0%, #133f30 45%, #0b2a20 100%)',
};
export function Photo({ name, className = '', children, tone = 'green' }) {
  const src = (PHOTOS[name] ?? '').trim();
  // no link yet: show the gradient (with faint arches) on its own
  const layers = src
    ? { backgroundImage: `url("${src}"), ${TONES[tone]}`, backgroundSize: 'cover', backgroundRepeat: 'no-repeat' }
    : tone === 'hero'
      ? { backgroundImage: TONES.hero, backgroundSize: 'cover' }
      : { backgroundImage: `${ARCHES}, ${TONES[tone]}`, backgroundSize: '120px 160px, cover', backgroundRepeat: 'repeat, no-repeat' };
  return (
    <div className={`photo ${className}`} style={layers}>
      {children}
    </div>
  );
}

export function Eyebrow({ children, light }) {
  return <p className={`eyebrow${light ? ' light' : ''}`}>{children}</p>;
}

// "Browse by *department*." — the last word(s) in italic green.
export function Title({ start, accent, end, as: Tag = 'h2', light }) {
  return (
    <Tag className={`display${light ? ' light' : ''}`}>
      {start} {accent && <em>{accent}</em>}{end ? ` ${end}` : ''}
    </Tag>
  );
}

export function ArrowLink({ to, children, className = 'text-link' }) {
  return (
    <Link to={to} className={className}>
      {children} <Icon name="arrowRight" size={15} />
    </Link>
  );
}

export const years = (months) => {
  const y = Number(months) / 12;
  return Number.isFinite(y) ? `${Number.isInteger(y) ? y : y.toFixed(1)} years` : '—';
};

export const shortDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
