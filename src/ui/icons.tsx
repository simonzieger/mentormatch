/** Line icons, drawn for this app on a 20 × 20 grid. They take the colour of the text around them. */
import type { ComponentChildren } from "preact";

const P: Record<string, ComponentChildren> = {
  // tasks
  pair: <><circle cx="7.6" cy="10" r="4.6" /><circle cx="12.4" cy="10" r="4.6" /></>,
  personAdd: <><circle cx="8" cy="6.8" r="3" /><path d="M2.6 16.2c.5-3 2.6-4.7 5.4-4.7 1.3 0 2.4.3 3.3 1" /><path d="M15 11.6v5M12.5 14.1h5" /></>,
  mail: <><rect x="2.6" y="4.6" width="14.8" height="10.8" rx="2" /><path d="m3.2 6 5.6 4.5a2 2 0 0 0 2.4 0L16.8 6" /></>,
  seal: <><circle cx="10" cy="7.8" r="4.8" /><path d="m7.2 11.9-1.3 5.300L10 15.200l4.1 2-1.3-5.3" /><path d="m8.2 7.9 1.3 1.3 2.4-2.6" /></>,
  // files
  doc: <><path d="M5.6 2.800h5.600l3.6 3.700v9.300a1.5 1.5 0 0 1-1.5 1.5H5.600a1.5 1.5 0 0 1-1.5-1.500V4.300a1.5 1.5 0 0 1 1.5-1.500Z" /><path d="M11 3v3.800h3.7" /></>,
  sheet: <><rect x="3" y="3.6" width="14" height="12.8" rx="2" /><path d="M3 8h14M3 12.200h14M8 8v8.4" /></>,
  // states
  check: <path d="m4.5 10.6 3.6 3.7 7.4-8.3" />,
  checkCircle: <><circle cx="10" cy="10" r="7.2" /><path d="m6.8 10.3 2.3 2.3 4.2-4.9" /></>,
  circle: <circle cx="10" cy="10" r="7.2" />,
  warn: <><path d="M10 3.2 17.3 16H2.700L10 3.200Z" /><path d="M10 8.200v3.600M10 13.800v.1" /></>,
  info: <><circle cx="10" cy="10" r="7.2" /><path d="M10 9.200v4.300M10 6.500v.1" /></>,
  lock: <><rect x="4.6" y="8.8" width="10.8" height="7.8" rx="1.8" /><path d="M6.9 8.600V6.500a3.1 3.1 0 0 1 6.2 0v2.1" /></>,
  pin: <><path d="M7.2 3h5.600M8 3.200v4.600L5.6 10.600v1.200h8.800v-1.200L12 7.800V3.200M10 12v5" /></>,
  comment: <path d="M4.6 4h10.800A1.6 1.6 0 0 1 17 5.600v6.200a1.6 1.6 0 0 1-1.6 1.600H9.800L6.4 16.600v-3.200H4.600A1.6 1.6 0 0 1 3 11.800V5.600A1.6 1.6 0 0 1 4.6 4Z" />,
  // actions
  back: <path d="M12.3 4.2 6.5 10l5.8 5.8" />,
  forward: <path d="M7.7 4.2 13.5 10l-5.8 5.8" />,
  down: <path d="m5 7.8 5 5 5-5" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  search: <><circle cx="8.8" cy="8.8" r="5.2" /><path d="m12.7 12.7 4 4" /></>,
  more: <><circle cx="4.5" cy="10" r=".9" fill="currentColor" /><circle cx="10" cy="10" r=".9" fill="currentColor" /><circle cx="15.5" cy="10" r=".9" fill="currentColor" /></>,
  undo: <path d="M7.2 4 3.6 7.600l3.6 3.600M4 7.600h7.600a4.4 4.4 0 0 1 0 8.800H8.4" />,
  download: <path d="M10 3.200v9M6.3 8.8 10 12.500l3.7-3.700M3.8 13.600v1.600a1.6 1.6 0 0 0 1.6 1.600h9.200a1.6 1.6 0 0 0 1.6-1.600v-1.6" />,
  play: <path d="M6.5 4.200v11.600l9-5.8-9-5.800Z" />,
  book: <path d="M10 5.400C8.3 4.3 6 4 3.2 4.200v11c2.8-.2 5.1.1 6.8 1.2 1.7-1.1 4-1.4 6.8-1.200v-11C14 4 11.7 4.3 10 5.400Zm0 0v11" />,
};
export type IconName =
  | "pair" | "personAdd" | "mail" | "seal" | "doc" | "sheet" | "check" | "checkCircle" | "circle" | "warn" | "info" | "lock" | "pin"
  | "comment" | "back" | "forward" | "down" | "close" | "search" | "more" | "undo" | "download" | "play" | "book";

export function Icon({ name, size = 18, title }: { name: IconName; size?: number; title?: string }) {
  return (
    <svg
      class="icon" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor"
      stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
      role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : "true"}
    >
      {title && <title>{title}</title>}
      {P[name]}
    </svg>
  );
}
