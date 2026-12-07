// SF Symbols–style glyphs drawn on a 24 pt grid. `fill` variants are used for
// selected tab bar items, as iOS does.

const STROKE = {
  bolt: <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" />,
  trophy: <><path d="M8 21h8M12 17v4M7 3.5h10V9a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></>,
  timer: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M9.9 5.2A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.6M6.2 6.6A17.2 17.2 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></>,
  minus: <path d="M5 12h14" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  chevronLeft: <path d="m15 4.5-7.5 7.5 7.5 7.5" />,
  chevronRight: <path d="m9 4.5 7.5 7.5L9 19.5" />,
  chevronDown: <path d="m4.5 9 7.5 7.5L19.5 9" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  pencil: <><path d="M13 20h8" /><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z" /></>,
  check: <path d="m4.5 12.5 5 5 10-11" />,
  xmark: <path d="M6 6l12 12M18 6 6 18" />,
  number: <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />,
  barbell: <path d="M6.5 6v12M3 9v6M17.5 6v12M21 9v6M6.5 12h11" />,
  // Equipment of a programmed line (issue #139): drawn like the barbell, with a pair for two units.
  dumbbell: <><rect x="3" y="7" width="4.5" height="10" rx="1.6" /><rect x="16.5" y="7" width="4.5" height="10" rx="1.6" /><path d="M7.5 12h9" /></>,
  dumbbellPair: <><rect x="3" y="3" width="4" height="7.5" rx="1.4" /><rect x="17" y="3" width="4" height="7.5" rx="1.4" /><path d="M7 6.75h10" /><rect x="3" y="13.5" width="4" height="7.5" rx="1.4" /><rect x="17" y="13.5" width="4" height="7.5" rx="1.4" /><path d="M7 17.25h10" /></>,
  kettlebell: <><path d="M8.7 10.8 8 7.2a4 4 0 0 1 8 0l-.7 3.6" /><path d="M7.3 20.5h9.4a6.4 6.4 0 1 0-9.4 0z" /></>,
  kettlebellPair: <><path d="M3.9 12.4 3.5 10.2a2.5 2.5 0 0 1 5 0l-.4 2.2" /><path d="M3 18.5h5.8a4 4 0 1 0-5.8 0z" /><path d="M15.9 12.4l-.4-2.2a2.5 2.5 0 0 1 5 0l-.4 2.2" /><path d="M15.1 18.5h5.8a4 4 0 1 0-5.8 0z" /></>,
  vest: <><path d="M8.5 3 5 5v14.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5l-3.5-2" /><path d="M8.5 3c0 2.4 1.3 4.3 3.5 5.2 2.2-.9 3.5-2.8 3.5-5.2" /><path d="M5 13h14" /><path d="M8 15.5v2.5M16 15.5v2.5" /></>,
  rower: <><circle cx="18" cy="11.5" r="3.5" /><path d="M2.5 20h19" /><path d="M4 20l12.2-5.4" /><path d="M6.5 16.2h4.5" /><path d="M14.6 11.2H10" /></>,
  skiErg: <><circle cx="12" cy="5" r="2.5" /><path d="M12 7.5V21M8.5 21h7" /><path d="M10.3 6.8 6.5 14M13.7 6.8l3.8 7.2" /><path d="M5 14h3M16 14h3" /></>,
  bike: <><circle cx="17" cy="15" r="3.5" /><path d="M3 20.5h18" /><path d="M7 20.5V9" /><path d="M4.5 9h5" /><path d="M7 15h6.5" /><path d="M14 6h3.5l-1 5.5" /></>,
  airBike: <><circle cx="15.5" cy="14.5" r="5.5" /><path d="M15.5 10.5v8M11.5 14.5h8" /><path d="M5.5 21V10" /><path d="M3.5 10h4" /><path d="M5.5 14.5H10" /><path d="M10.5 4l3.5 6.2M9 4h3" /></>,
  flame: <path d="M12 21.5c3.9 0 6.5-2.6 6.5-6.3 0-3.4-2.4-5.6-4-8.2-.5 2-1.6 3.1-2.7 3.5C12.2 7.4 10.9 4.6 8.5 2.5c.3 3.4-3 6.3-3 11 0 4.4 2.6 8 6.5 8z" />,
  arrowUpRight: <path d="M7 17 17 7M8.5 7H17v8.5" />,
  arrowUp: <path d="M12 19.5v-15M5.5 11 12 4.5 18.5 11" />,
  arrowDown: <path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5" />,
  play: <path d="M7 4.5v15l12.5-7.5z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  stop: <rect x="5.5" y="5.5" width="13" height="13" rx="2" />,
  flag: <path d="M5 21V4m0 0h11l-2 4 2 4H5" />,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  broadcast: <><circle cx="12" cy="12" r="2" /><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.6v.1" /></>,
  // Lucide (ISC) "coffee": the rest between rounds.
  coffee: <><path d="M10 2v2M14 2v2M6 2v2" /><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" /></>,
  stairs: <path d="M3 20h5v-5h5v-5h5V5h3" />,
  repeat: <><path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3" /><path d="M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  simple: <><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M8 12h8" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.3A6.5 6.5 0 0 1 21.5 20" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  chart: <path d="M4 20V4M4 20h16M8 15l3.5-4 3 2.5L20 7" />,
  sparkles: <path d="M10 3.5 11.6 8.4 16.5 10l-4.9 1.6L10 16.5 8.4 11.6 3.5 10l4.9-1.6zM18 14l.8 2.2 2.2.8-2.2.8L18 20l-.8-2.2-2.2-.8 2.2-.8z" />,
  bell: <><path d="M6 10a6 6 0 0 1 12 0c0 4.6 1.4 6.6 2.5 7.5h-17C4.6 16.6 6 14.6 6 10z" /><path d="M10 20.5a2.3 2.3 0 0 0 4 0" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3.5 7.5 8.5 6 8.5-6" /></>,
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></>,
};

const FILL = {
  bolt: <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" fill="currentColor" />,
  trophy: <><path d="M8 21h8M12 17v4M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /><path d="M7 3.5h10V9a5 5 0 0 1-10 0z" fill="currentColor" /></>,
  timer: <><circle cx="12" cy="13.5" r="7.5" fill="currentColor" /><path d="M9.5 2.5h5" /><path d="M12 9.5v4l2.5 2" stroke="var(--icon-knockout, #000)" /></>,
  play: <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />,
  stop: <rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor" />,
  flame: <path d="M12 21.5c3.9 0 6.5-2.6 6.5-6.3 0-3.4-2.4-5.6-4-8.2-.5 2-1.6 3.1-2.7 3.5C12.2 7.4 10.9 4.6 8.5 2.5c.3 3.4-3 6.3-3 11 0 4.4 2.6 8 6.5 8z" fill="currentColor" />,
};

export default function Icon({ name, fill = false, size, weight = 2, className, style }) {
  const glyph = (fill && FILL[name]) || STROKE[name];
  return <svg
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round"
    width={size} height={size} className={className} style={style} aria-hidden="true" focusable="false"
  >{glyph}</svg>;
}
