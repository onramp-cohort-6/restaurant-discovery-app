// The design's buttons, for links and buttons alike
const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-5 text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-terracotta/40 disabled:pointer-events-none disabled:opacity-50';

export const PRIMARY_BUTTON = `${BUTTON} border-transparent bg-terracotta text-white hover:bg-terracotta-dark`;
export const GHOST_BUTTON = `${BUTTON} border-line-strong bg-white text-ink hover:border-ink`;
