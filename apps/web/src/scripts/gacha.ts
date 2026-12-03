// Exact odds of getting the rate-up 5★ on a HoYoverse-style limited banner (soft pity, hard pity, 50:50 + guarantee).
// Dynamic programming over (pulls since last 5★, guaranteed?) instead of a random simulation, so results are stable.

export interface Banner {
  /** Base 5★ rate per pull (0.006 = 0,6%). */
  base: number;
  /** First pull number with a raised rate. */
  softStart: number;
  /** Rate added per pull from softStart on (0.06 = +6 points). */
  softStep: number;
  /** Pull number that always gives a 5★. */
  hard: number;
  /** Chance a non-guaranteed 5★ is the rate-up one. */
  win: number;
}

export function rateAt(b: Banner, pullNo: number): number {
  if (pullNo >= b.hard) return 1;
  if (pullNo < b.softStart) return b.base;
  return Math.min(1, b.base + b.softStep * (pullNo - b.softStart + 1));
}

/**
 * cumulative[n] = chance of having the rate-up 5★ within n pulls (n = 0..max), starting `pity` pulls after the last 5★.
 * max is the worst case: finish this pity, lose the 50:50, then a full pity to the guarantee.
 */
export function odds(b: Banner, pity: number, guaranteed: boolean) {
  const p0 = Math.min(Math.max(0, Math.floor(pity)), b.hard - 1);
  const max = b.hard - p0 + (guaranteed ? 0 : b.hard);
  let state = [new Float64Array(b.hard), new Float64Array(b.hard)]; // [g][pity]
  state[guaranteed ? 1 : 0][p0] = 1;
  const cumulative = [0];
  let done = 0;
  for (let n = 1; n <= max; n++) {
    const next = [new Float64Array(b.hard), new Float64Array(b.hard)];
    for (let g = 0; g < 2; g++) {
      for (let c = 0; c < b.hard; c++) {
        const m = state[g][c];
        if (!m) continue;
        const r = rateAt(b, c + 1);
        if (c + 1 < b.hard) next[g][c + 1] += m * (1 - r);
        if (g === 1) done += m * r;
        else {
          done += m * r * b.win;
          next[1][0] += m * r * (1 - b.win);
        }
      }
    }
    state = next;
    cumulative.push(Math.min(1, done));
  }
  cumulative[max] = 1;
  const expected = cumulative.reduce((s, p, n) => (n < max ? s + (1 - p) : s), 0);
  const pullsFor = (target: number) => cumulative.findIndex((p) => p >= target - 1e-12);
  return { cumulative, max, expected, pullsFor };
}

export const BANNERS: Record<string, { label: string; short: string; currency: string; banner: Banner }> = {
  genshin: { label: 'Genshin Impact (banner karakter)', short: 'Genshin', currency: 'Primogem', banner: { base: 0.006, softStart: 74, softStep: 0.06, hard: 90, win: 0.5 } },
  hsr: { label: 'Honkai: Star Rail (warp karakter)', short: 'Star Rail', currency: 'Stellar Jade', banner: { base: 0.006, softStart: 74, softStep: 0.06, hard: 90, win: 0.5 } },
  zzz: { label: 'Zenless Zone Zero (signal search agen)', short: 'ZZZ', currency: 'Polychrome', banner: { base: 0.006, softStart: 74, softStep: 0.06, hard: 90, win: 0.5 } },
};
export const PULL_COST = 160;
