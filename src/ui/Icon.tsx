/** One family of line icons: a 24 grid, a 1.6 line, round ends. */
const PATHS = {
  portfolio: <><rect x="2.8" y="6" width="18.4" height="12" rx="2.6" /><circle cx="12" cy="12" r="2.7" /><path d="M6.3 12h.01M17.7 12h.01" /></>,
  add: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  compare: <><path d="M3.5 17.5 9 12l3.6 2.8L20.5 6" /><path d="M15.8 6h4.7v4.7" /><path d="M3.5 20.5h17" strokeDasharray="1.6 3.2" /></>,
  settings: <><path d="M3.5 8h9M18.5 8h2M3.5 16h2M11.5 16h9" /><circle cx="15.5" cy="8" r="2.8" /><circle cx="8.5" cy="16" r="2.8" /></>,
  buy: <><path d="M12 3.5v10M8 9.8l4 4 4-4" /><path d="M4 14.5v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" /></>,
  sell: <><path d="M12 13.8v-10M8 7.5l4-4 4 4" /><path d="M4 14.5v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" /></>,
  dividend: <><ellipse cx="12" cy="7" rx="7.5" ry="3.2" /><path d="M4.5 7v5c0 1.8 3.4 3.2 7.5 3.200s7.5-1.4 7.5-3.200V7M4.5 12v5c0 1.8 3.4 3.2 7.5 3.200s7.5-1.4 7.5-3.200v-5" /></>,
  split: <><path d="M12 20.500V14L5 6M12 14l7-8" /><path d="M5 10.500V6h4.500M14.5 6H19v4.5" /></>,
  fee: <><path d="M5.5 3.500h13v17l-2.6-1.7-2.2 1.7-1.7-1.7-1.7 1.7-2.2-1.7-2.6 1.700z" /><path d="M9 8.500h6M9 12.500h6" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.500v5.500M12 16.500h.01" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>
);
