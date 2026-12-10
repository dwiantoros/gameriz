// Language of the page a browser bundle runs on (the 3D party games and their phone pads): pages under /en render
// <html lang="en">. Import only from client code; at build time (no document) everything stays Indonesian.

export const EN = typeof document !== 'undefined' && document.documentElement.lang === 'en';

/** Text for the page's language: L('Jeda', 'Pause'). */
export const L = (id: string, en: string): string => (EN ? en : id);

/** Number/date locale for the page's language. */
export const LOCALE = EN ? 'en-US' : 'id-ID';

/** Phone pad pages: /pad, /pad-bola, /pad-tenis, /pad-party and their English twins (keep in step with padPath in games.ts). */
export const PAD_PATH = {
  kart: EN ? '/en/pad' : '/pad',
  bola: EN ? '/en/pad-football' : '/pad-bola',
  tenis: EN ? '/en/pad-tennis' : '/pad-tenis',
  kit: EN ? '/en/pad-party' : '/pad-party',
} as const;

/** English ordinal: 1st, 2nd, 3rd, 4th, 11th, 21st. */
export const ordinal = (n: number) => {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');
};
