import { Link } from 'react-router-dom';
import { SITE } from './content.js';

// An arch (the college gate) over a leaf, in gold.
export function Emblem({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="10" fill="#c9a13b" />
      <path d="M10 31V19a10 10 0 0120 0v12" fill="none" stroke="#0f3328" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M20 31c-4-3-5-7-3.5-11 3 1.5 5 4.5 3.5 11zm0 0c4-3 5-7 3.5-11-3 1.5-5 4.5-3.5 11z" fill="#0f3328" />
    </svg>
  );
}

export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo">
      <Emblem />
      <span>
        <strong>{SITE.name}</strong>
        <small>{SITE.kind}</small>
      </span>
    </Link>
  );
}
