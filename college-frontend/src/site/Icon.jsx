// Small line icons drawn for this site (24x24, stroke uses currentColor).
const PATHS = {
  cap: 'M2 9l10-5 10 5-10 5L2 9zm4 2.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6',
  book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zm0 16a2 2 0 012-2h13M8 7h7',
  rupee: 'M7 4h10M7 8h10M7 4c5 0 6 2 6 4s-1 4-6 4h-1l7 8',
  calendar: 'M4 6a2 2 0 012-2h12a2 2 0 012 2v13a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm0 4h16M8 2v4M16 2v4',
  arrowUpRight: 'M7 17L17 7M8 7h9v9',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4',
  play: 'M8 5v14l11-7L8 5z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  chevron: 'M6 9l6 6 6-6',
};

export default function Icon({ name, size = 18, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
