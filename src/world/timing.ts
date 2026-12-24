export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How long the flight into the heart takes; none for people who asked for less motion. */
export const DIVE_SECONDS = calm ? 0 : 2.6;
