/**
 * Single Source of Truth for 2027 Federal + California Tax Constants.
 *
 * Update this file when California FTB releases official 2027 indexed brackets
 * (typically in October 2027) or if IRS / SSA / EDD publishes revisions.
 */

export const TAX_YEAR = 2027;

export const FILING_STATUSES = [
  { id: 'single', label: 'Single', shortLabel: 'Single' },
  { id: 'mfj', label: 'Married Filing Jointly', shortLabel: 'MFJ' },
  { id: 'hoh', label: 'Head of Household', shortLabel: 'HoH' },
];

export const PAY_FREQUENCIES = [
  { id: 'biweekly', label: 'Bi-Weekly (26)', periods: 26 },
  { id: 'semimonthly', label: 'Semi-Monthly (24)', periods: 24 },
  { id: 'monthly', label: 'Monthly (12)', periods: 12 },
  { id: 'weekly', label: 'Weekly (52)', periods: 52 },
];

export const DEFAULT_PROFILE = {
  filingStatus: 'single',
  w2: 185000,
  income1099: 0,
  ltcg: 25000,
  k401: 15500,
  hsa: 4500,
  payFrequency: 'biweekly',
  ssCapReached: false,
};

export const TAX_CONFIG_2027 = {
  year: TAX_YEAR,
  sources: {
    federal: 'IRS Rev. Proc. 2026-35 (2027 Tax Year)',
    payroll: 'SSA 2027 Wage Base & CA EDD 2027 SDI Rate',
    california: 'CA FTB Form 540 (2026 official baseline; 2027 indexing releases Oct 2027)',
  },

  limits: {
    k401: 25500,
    hsa: {
      single: 4500,
      mfj: 9000,
      hoh: 9000,
      family: 9000,
    },
  },

  federal: {
    standardDeduction: {
      single: 16600,
      mfj: 33200,
      hoh: 24925,
    },
    ordinaryBrackets: {
      single: [
        { rate: 0.10, min: 0, max: 12800 },
        { rate: 0.12, min: 12800, max: 52025 },
        { rate: 0.22, min: 52025, max: 109125 },
        { rate: 0.24, min: 109125, max: 208325 },
        { rate: 0.32, min: 208325, max: 264550 },
        { rate: 0.35, min: 264550, max: 661375 },
        { rate: 0.37, min: 661375, max: Infinity },
      ],
      mfj: [
        { rate: 0.10, min: 0, max: 25600 },
        { rate: 0.12, min: 25600, max: 104050 },
        { rate: 0.22, min: 104050, max: 218250 },
        { rate: 0.24, min: 218250, max: 416650 },
        { rate: 0.32, min: 416650, max: 529100 },
        { rate: 0.35, min: 529100, max: 793650 },
        { rate: 0.37, min: 793650, max: Infinity },
      ],
      hoh: [
        { rate: 0.10, min: 0, max: 18250 },
        { rate: 0.12, min: 18250, max: 69650 },
        { rate: 0.22, min: 69650, max: 109100 },
        { rate: 0.24, min: 109100, max: 208300 },
        { rate: 0.32, min: 208300, max: 264550 },
        { rate: 0.35, min: 264550, max: 661350 },
        { rate: 0.37, min: 661350, max: Infinity },
      ],
    },
    ltcgBrackets: {
      single: [
        { rate: 0.0, min: 0, max: 51050 },
        { rate: 0.15, min: 51050, max: 563200 },
        { rate: 0.20, min: 563200, max: Infinity },
      ],
      mfj: [
        { rate: 0.0, min: 0, max: 102100 },
        { rate: 0.15, min: 102100, max: 633600 },
        { rate: 0.20, min: 633600, max: Infinity },
      ],
      hoh: [
        { rate: 0.0, min: 0, max: 68350 },
        { rate: 0.15, min: 68350, max: 598400 },
        { rate: 0.20, min: 598400, max: Infinity },
      ],
    },
    niit: {
      rate: 0.038,
      thresholds: {
        single: 200000,
        mfj: 250000,
        hoh: 200000,
      },
    },
  },

  payroll: {
    socialSecurity: {
      rate: 0.062,
      wageBaseCap: 192300,
    },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      additionalThresholds: {
        single: 200000,
        mfj: 250000,
        hoh: 200000,
      },
    },
    selfEmployment: {
      netEarningsFactor: 0.9235,
      ssRate: 0.124,
      medicareRate: 0.029,
      deductibleFraction: 0.5,
    },
    caSdi: {
      rate: 0.014,
      wageBaseCap: Infinity, // Uncapped in 2027
    },
  },

  california: {
    standardDeduction: {
      single: 5900,
      mfj: 11800,
      hoh: 11800,
    },
    exemptionCredit: {
      single: 158,
      mfj: 316,
      hoh: 158,
    },
    behavioralHealthSurcharge: {
      rate: 0.01,
      threshold: 1000000,
    },
    // Official FTB Form 540 2026 baseline schedules (Schedule X, Y, Z)
    brackets: {
      single: [
        { rate: 0.01, min: 0, max: 11456 },
        { rate: 0.02, min: 11456, max: 27157 },
        { rate: 0.04, min: 27157, max: 42861 },
        { rate: 0.06, min: 42861, max: 59498 },
        { rate: 0.08, min: 59498, max: 75197 },
        { rate: 0.093, min: 75197, max: 384109 },
        { rate: 0.103, min: 384109, max: 460927 },
        { rate: 0.113, min: 460927, max: 768213 },
        { rate: 0.123, min: 768213, max: Infinity },
      ],
      mfj: [
        { rate: 0.01, min: 0, max: 22912 },
        { rate: 0.02, min: 22912, max: 54314 },
        { rate: 0.04, min: 54314, max: 85722 },
        { rate: 0.06, min: 85722, max: 118996 },
        { rate: 0.08, min: 118996, max: 150394 },
        { rate: 0.093, min: 150394, max: 768218 },
        { rate: 0.103, min: 768218, max: 921854 },
        { rate: 0.113, min: 921854, max: 1536426 },
        { rate: 0.123, min: 1536426, max: Infinity },
      ],
      hoh: [
        { rate: 0.01, min: 0, max: 22927 },
        { rate: 0.02, min: 22927, max: 54316 },
        { rate: 0.04, min: 54316, max: 70018 },
        { rate: 0.06, min: 70018, max: 86654 },
        { rate: 0.08, min: 86654, max: 102356 },
        { rate: 0.093, min: 102356, max: 522385 },
        { rate: 0.103, min: 522385, max: 626864 },
        { rate: 0.113, min: 626864, max: 1044771 },
        { rate: 0.123, min: 1044771, max: Infinity },
      ],
    },
  },
};
