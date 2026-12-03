// PPh 21 for permanent employees (pegawai tetap): monthly TER from PP 58/2023 (Lampiran, tarif efektif bulanan),
// annual recalculation with Pasal 17 UU HPP rates. Pure functions so they can be checked outside the browser.

/** [upper bound of monthly gross (inclusive), rate %]. The last row has no upper bound. */
type Table = [number, number][];
const jt = 1_000_000;

const TER_A: Table = [
  [5.4 * jt, 0], [5.65 * jt, 0.25], [5.95 * jt, 0.5], [6.3 * jt, 0.75], [6.75 * jt, 1], [7.5 * jt, 1.25], [8.55 * jt, 1.5],
  [9.65 * jt, 1.75], [10.05 * jt, 2], [10.35 * jt, 2.25], [10.7 * jt, 2.5], [11.05 * jt, 3], [11.6 * jt, 3.5], [12.5 * jt, 4],
  [13.75 * jt, 5], [15.1 * jt, 6], [16.95 * jt, 7], [19.75 * jt, 8], [24.15 * jt, 9], [26.45 * jt, 10], [28 * jt, 11],
  [30.05 * jt, 12], [32.4 * jt, 13], [35.4 * jt, 14], [39.1 * jt, 15], [43.85 * jt, 16], [47.8 * jt, 17], [51.4 * jt, 18],
  [56.3 * jt, 19], [62.2 * jt, 20], [68.6 * jt, 21], [77.5 * jt, 22], [89 * jt, 23], [103 * jt, 24], [125 * jt, 25],
  [157 * jt, 26], [206 * jt, 27], [337 * jt, 28], [454 * jt, 29], [550 * jt, 30], [695 * jt, 31], [910 * jt, 32],
  [1400 * jt, 33], [Infinity, 34],
];
const TER_B: Table = [
  [6.2 * jt, 0], [6.5 * jt, 0.25], [6.85 * jt, 0.5], [7.3 * jt, 0.75], [9.2 * jt, 1], [10.75 * jt, 1.5], [11.25 * jt, 2],
  [11.6 * jt, 2.5], [12.6 * jt, 3], [13.6 * jt, 4], [14.95 * jt, 5], [16.4 * jt, 6], [18.45 * jt, 7], [21.85 * jt, 8],
  [26 * jt, 9], [27.7 * jt, 10], [29.35 * jt, 11], [31.45 * jt, 12], [33.95 * jt, 13], [37.1 * jt, 14], [41.1 * jt, 15],
  [45.8 * jt, 16], [49.5 * jt, 17], [53.8 * jt, 18], [58.5 * jt, 19], [64 * jt, 20], [71 * jt, 21], [80 * jt, 22],
  [93 * jt, 23], [109 * jt, 24], [129 * jt, 25], [163 * jt, 26], [211 * jt, 27], [374 * jt, 28], [459 * jt, 29],
  [555 * jt, 30], [704 * jt, 31], [957 * jt, 32], [1405 * jt, 33], [Infinity, 34],
];
const TER_C: Table = [
  [6.6 * jt, 0], [6.95 * jt, 0.25], [7.35 * jt, 0.5], [7.8 * jt, 0.75], [8.85 * jt, 1], [9.8 * jt, 1.25], [10.95 * jt, 1.5],
  [11.2 * jt, 1.75], [12.05 * jt, 2], [12.95 * jt, 3], [14.15 * jt, 4], [15.55 * jt, 5], [17.05 * jt, 6], [19.5 * jt, 7],
  [22.7 * jt, 8], [26.6 * jt, 9], [28.1 * jt, 10], [30.1 * jt, 11], [32.6 * jt, 12], [35.4 * jt, 13], [38.9 * jt, 14],
  [43 * jt, 15], [47.4 * jt, 16], [51.2 * jt, 17], [55.8 * jt, 18], [60.4 * jt, 19], [66.7 * jt, 20], [74.5 * jt, 21],
  [83.2 * jt, 22], [95.6 * jt, 23], [110 * jt, 24], [134 * jt, 25], [169 * jt, 26], [221 * jt, 27], [390 * jt, 28],
  [463 * jt, 29], [561 * jt, 30], [709 * jt, 31], [965 * jt, 32], [1419 * jt, 33], [Infinity, 34],
];

export type Ptkp = 'TK/0' | 'TK/1' | 'TK/2' | 'TK/3' | 'K/0' | 'K/1' | 'K/2' | 'K/3';
export const PTKP_STATUSES: Ptkp[] = ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'];

export function terCategory(s: Ptkp): 'A' | 'B' | 'C' {
  if (s === 'TK/0' || s === 'TK/1' || s === 'K/0') return 'A';
  if (s === 'K/3') return 'C';
  return 'B';
}

/** Monthly TER rate (%) for a monthly gross income. */
export function terRate(s: Ptkp, gross: number): number {
  const table = { A: TER_A, B: TER_B, C: TER_C }[terCategory(s)];
  // Bounds are whole rupiah: "Rp5.400.001 s.d. Rp5.650.000" → a gross of 5.400.000,50 still belongs to the first row.
  const g = Math.floor(gross);
  return table.find(([max]) => g <= Math.round(max))![1]; // round: 10.05 * 1e6 is not exactly 10050000 in floating point
}

/** Annual PTKP: Rp54 juta, + Rp4,5 juta when married, + Rp4,5 juta per dependent (max 3). */
export function ptkp(s: Ptkp): number {
  const [kind, n] = s.split('/');
  return 54 * jt + (kind === 'K' ? 4.5 * jt : 0) + Number(n) * 4.5 * jt;
}

/** Pasal 17 UU HPP brackets on annual taxable income (PKP). */
export function pasal17(pkp: number): number {
  const brackets: [number, number][] = [[60 * jt, 5], [250 * jt, 15], [500 * jt, 25], [5000 * jt, 30], [Infinity, 35]];
  let tax = 0;
  let prev = 0;
  for (const [max, rate] of brackets) {
    if (pkp <= prev) break;
    tax += ((Math.min(pkp, max) - prev) * rate) / 100;
    prev = max;
  }
  return tax;
}

export interface Pph21Input {
  status: Ptkp;
  /** Monthly salary + fixed allowances (gaji pokok + tunjangan tetap). */
  salary: number;
  /** Bonus/THR paid once a year (in one month, January–November). */
  bonus: number;
  /** Count employer-paid JKK (0,24%), JKM (0,3%), and BPJS Kesehatan (4%, wage capped at Rp12 juta) as income. */
  employerPremiums: boolean;
  /** Employee contributions: JHT 2%, JP 1% (wage capped), BPJS Kesehatan 1% (wage capped at Rp12 juta). */
  employeeContributions: boolean;
  /** Wage cap for JP (Jaminan Pensiun). */
  jpCap: number;
}

export const BPJS_KES_CAP = 12 * jt;

export function pph21(i: Pph21Input) {
  const kesWage = Math.min(i.salary, BPJS_KES_CAP);
  const premiums = i.employerPremiums ? i.salary * (0.0024 + 0.003) + kesWage * 0.04 : 0;
  const gross = i.salary + premiums;
  const rate = terRate(i.status, gross);
  const monthly = Math.floor((gross * rate) / 100);
  const bonusRate = terRate(i.status, gross + i.bonus);
  const bonusMonth = Math.floor(((gross + i.bonus) * bonusRate) / 100);

  const jht = i.employeeContributions ? i.salary * 0.02 : 0;
  const jp = i.employeeContributions ? Math.min(i.salary, i.jpCap) * 0.01 : 0;
  const kes = i.employeeContributions ? kesWage * 0.01 : 0;

  // Annual (December) recalculation.
  const annualGross = gross * 12 + i.bonus;
  const jobCost = Math.min(annualGross * 0.05, 6 * jt);
  const pension = (jht + jp) * 12; // iuran JHT + JP paid by the employee are deductible; BPJS Kesehatan is not
  const net = annualGross - jobCost - pension;
  const pkp = Math.max(0, Math.floor((net - ptkp(i.status)) / 1000) * 1000);
  const annualTax = Math.floor(pasal17(pkp));
  const janNov = i.bonus > 0 ? monthly * 10 + bonusMonth : monthly * 11;
  const december = annualTax - janNov;

  return {
    category: terCategory(i.status),
    premiums, gross, rate, monthly, bonusRate, bonusMonth,
    deductions: { jht, jp, kes },
    takeHome: i.salary - monthly - jht - jp - kes,
    annualGross, jobCost, pension, net, ptkp: ptkp(i.status), pkp, annualTax, janNov, december,
  };
}

/** The three monthly TER tables as rows [from, to | null, rate %], for printing on the page. */
export const TER_TABLES = Object.fromEntries(
  (Object.entries({ A: TER_A, B: TER_B, C: TER_C }) as ['A' | 'B' | 'C', Table][]).map(([k, t]) => [
    k,
    t.map(([max, rate], i) => [i === 0 ? 0 : Math.round(t[i - 1][0]) + 1, Number.isFinite(max) ? Math.round(max) : null, rate] as const),
  ]),
) as Record<'A' | 'B' | 'C', (readonly [number, number | null, number])[]>;
