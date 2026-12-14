import { TAX_CONFIG_2027, PAY_FREQUENCIES } from '../data/taxConfig2027.js';

/**
 * Pure JavaScript 2027 Federal + California Tax Calculation Engine.
 * Zero React dependencies.
 */

function clampPositive(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Computes progressive bracket breakdown for a given taxable income.
 */
export function computeProgressiveBrackets(taxableIncome, brackets) {
  const income = clampPositive(taxableIncome);
  let totalTax = 0;
  let marginalRate = 0;

  const slices = brackets.map((bracket) => {
    const span = bracket.max === Infinity ? Infinity : bracket.max - bracket.min;
    const taxableInBracket =
      income > bracket.min
        ? Math.min(income - bracket.min, span)
        : 0;
    const taxInBracket = taxableInBracket * bracket.rate;
    totalTax += taxInBracket;

    if (income > bracket.min) {
      marginalRate = bracket.rate;
    }

    const fillPct =
      span === Infinity
        ? taxableInBracket > 0
          ? 100
          : 0
        : Math.min(100, (taxableInBracket / span) * 100);

    return {
      rate: bracket.rate,
      min: bracket.min,
      max: bracket.max,
      taxableInBracket,
      taxInBracket,
      fillPct,
      isActive: income > bracket.min && (bracket.max === Infinity || income <= bracket.max),
    };
  });

  if (income === 0) {
    marginalRate = 0;
  }

  return { totalTax, marginalRate, slices };
}

/**
 * Computes stacked Federal Long-Term Capital Gains tax.
 * LTCG sits on top of ordinary taxable income across 0% / 15% / 20% tiers.
 */
export function computeStackedLtcg(ordinaryTaxable, ltcgTaxable, ltcgBrackets) {
  const base = clampPositive(ordinaryTaxable);
  const gains = clampPositive(ltcgTaxable);
  const top = base + gains;
  let totalTax = 0;

  const slices = ltcgBrackets.map((bracket) => {
    const overlapStart = Math.max(base, bracket.min);
    const overlapEnd = Math.min(top, bracket.max);
    const taxableInBracket = Math.max(0, overlapEnd - overlapStart);
    const taxInBracket = taxableInBracket * bracket.rate;
    totalTax += taxInBracket;

    return {
      rate: bracket.rate,
      min: bracket.min,
      max: bracket.max,
      taxableInBracket,
      taxInBracket,
    };
  });

  return { totalTax, slices };
}

/**
 * Main 2027 tax calculation function.
 * @param {object} profile
 * @param {object} [options]
 * @param {boolean} [options.skipFiniteDiff] - Internal flag to avoid recursion.
 */
export function calculateTaxes(profile, options = {}) {
  const cfg = TAX_CONFIG_2027;
  const status = cfg.federal.standardDeduction[profile?.filingStatus]
    ? profile.filingStatus
    : 'single';

  const w2 = clampPositive(profile?.w2);
  const income1099 = clampPositive(profile?.income1099);
  const ltcg = clampPositive(profile?.ltcg);
  const grossIncome = w2 + income1099 + ltcg;
  const earnedIncome = w2 + income1099;

  // Pre-tax limits for 2027 (cannot exceed earned income or statutory 2027 limits)
  const hsaLimit = cfg.limits.hsa[status] ?? cfg.limits.hsa.single;
  const requestedK401 = clampPositive(profile?.k401);
  const requestedHsa = clampPositive(profile?.hsa);

  const effectiveK401 = Math.min(requestedK401, cfg.limits.k401, earnedIncome);
  const effectiveHsa = Math.min(requestedHsa, hsaLimit, Math.max(0, grossIncome - effectiveK401));
  const preTaxTotal = effectiveK401 + effectiveHsa;

  // --- 1. Payroll & Self-Employment Taxes (2027 SSA + CA EDD) ---
  const ssCap = cfg.payroll.socialSecurity.wageBaseCap;
  const ssTaxW2 = Math.min(w2, ssCap) * cfg.payroll.socialSecurity.rate;
  const medicareTaxW2 = w2 * cfg.payroll.medicare.rate;

  const seNetEarnings = income1099 * cfg.payroll.selfEmployment.netEarningsFactor;
  const remainingSsCapAfterW2 = Math.max(0, ssCap - w2);
  const seSsTax =
    Math.min(seNetEarnings, remainingSsCapAfterW2) * cfg.payroll.selfEmployment.ssRate;
  const seMedicareTax = seNetEarnings * cfg.payroll.selfEmployment.medicareRate;
  const seTax = seSsTax + seMedicareTax;
  const halfSeTaxDeduction = seTax * cfg.payroll.selfEmployment.deductibleFraction;

  const addlMedicareThreshold = cfg.payroll.medicare.additionalThresholds[status];
  const combinedMedicareEarnings = w2 + seNetEarnings;
  const addlMedicareTax =
    Math.max(0, combinedMedicareEarnings - addlMedicareThreshold) *
    cfg.payroll.medicare.additionalRate;

  // California SDI: 1.4% uncapped on all W-2 wages in 2027
  const caSdiTax = w2 * cfg.payroll.caSdi.rate;

  const totalPayrollTax = ssTaxW2 + medicareTaxW2 + addlMedicareTax + seTax + caSdiTax;
  const ssCapRemaining = Math.max(0, ssCap - w2);
  const ssCapReachedByW2 = w2 >= ssCap;

  // --- 2. Federal Income Tax (2027 IRS Rev. Proc. 2026-35) ---
  const fedAGI = Math.max(0, grossIncome - effectiveK401 - effectiveHsa - halfSeTaxDeduction);
  const fedStdDeduction = cfg.federal.standardDeduction[status];
  const fedTaxableIncome = Math.max(0, fedAGI - fedStdDeduction);

  // Split Federal Taxable Income into Ordinary vs. Stacked LTCG
  const fedLtcgTaxable = Math.min(ltcg, fedTaxableIncome);
  const fedOrdinaryTaxable = Math.max(0, fedTaxableIncome - fedLtcgTaxable);

  const fedOrdinary = computeProgressiveBrackets(
    fedOrdinaryTaxable,
    cfg.federal.ordinaryBrackets[status]
  );
  const fedLtcg = computeStackedLtcg(
    fedOrdinaryTaxable,
    fedLtcgTaxable,
    cfg.federal.ltcgBrackets[status]
  );

  // NIIT: 3.8% on lesser of LTCG or Federal AGI above $200k/$250k
  const niitThreshold = cfg.federal.niit.thresholds[status];
  const niitTaxableBase = Math.min(ltcg, Math.max(0, fedAGI - niitThreshold));
  const niitTax = niitTaxableBase * cfg.federal.niit.rate;

  const fedTotalIncomeTax = fedOrdinary.totalTax + fedLtcg.totalTax + niitTax;

  // --- 3. California Form 540 (2026 Official FTB Baseline) ---
  // CA Non-Conformity:
  //   1. LTCG is taxed as ordinary income (already inside grossIncome / caAGI).
  //   2. CA does NOT conform to Federal HSA deductions -> add HSA back into CA AGI.
  const caAGI = Math.max(0, fedAGI + effectiveHsa);
  const caStdDeduction = cfg.california.standardDeduction[status];
  const caTaxableIncome = Math.max(0, caAGI - caStdDeduction);

  const caProgressive = computeProgressiveBrackets(
    caTaxableIncome,
    cfg.california.brackets[status]
  );
  const bhstThreshold = cfg.california.behavioralHealthSurcharge.threshold;
  const caBhstTax =
    Math.max(0, caTaxableIncome - bhstThreshold) *
    cfg.california.behavioralHealthSurcharge.rate;

  const caExemptionCredit = cfg.california.exemptionCredit[status];
  const caGrossTaxBeforeCredit = caProgressive.totalTax + caBhstTax;
  const caTotalIncomeTax =
    caTaxableIncome > 0 ? Math.max(0, caGrossTaxBeforeCredit - caExemptionCredit) : 0;

  const marginalCaRate =
    caTaxableIncome > 0
      ? caProgressive.marginalRate +
        (caTaxableIncome > bhstThreshold ? cfg.california.behavioralHealthSurcharge.rate : 0)
      : 0;

  // --- 4. Totals & Effective Rates ---
  const totalTax = fedTotalIncomeTax + caTotalIncomeTax + totalPayrollTax;
  const netTakeHome = Math.max(0, grossIncome - preTaxTotal - totalTax);

  const safeDiv = (num, den) => (den > 0 ? num / den : 0);
  const effectiveFedRate = safeDiv(fedTotalIncomeTax, grossIncome);
  const effectiveCaRate = safeDiv(caTotalIncomeTax, grossIncome);
  const effectivePayrollRate = safeDiv(totalPayrollTax, grossIncome);
  const effectiveTotalRate = safeDiv(totalTax, grossIncome);
  const keepRate = safeDiv(netTakeHome, grossIncome);

  // --- 5. Next-$1,000 Combined Marginal Rate (Finite Difference on W-2) ---
  let next1kMarginalRate = 0;
  let next1kBreakdown = { fed: 0, ca: 0, payroll: 0, total: 0 };

  if (!options.skipFiniteDiff) {
    const delta = 1000;
    const bumped = calculateTaxes(
      {
        ...profile,
        filingStatus: status,
        w2: w2 + delta,
      },
      { skipFiniteDiff: true }
    );
    const dFed = bumped.fedTotalIncomeTax - fedTotalIncomeTax;
    const dCa = bumped.caTotalIncomeTax - caTotalIncomeTax;
    const dPayroll = bumped.totalPayrollTax - totalPayrollTax;
    const dTotal = bumped.totalTax - totalTax;

    next1kMarginalRate = dTotal / delta;
    next1kBreakdown = {
      fed: dFed / delta,
      ca: dCa / delta,
      payroll: dPayroll / delta,
      total: dTotal / delta,
    };
  }

  return {
    filingStatus: status,
    inputs: {
      w2,
      income1099,
      ltcg,
      requestedK401,
      requestedHsa,
    },
    limits: {
      k401: cfg.limits.k401,
      hsa: hsaLimit,
      ssCap,
      addlMedicareThreshold,
      niitThreshold,
    },
    grossIncome,
    effectiveK401,
    effectiveHsa,
    preTaxTotal,

    // Federal
    fedAGI,
    fedStdDeduction,
    fedTaxableIncome,
    fedOrdinaryTaxable,
    fedLtcgTaxable,
    fedOrdinaryTax: fedOrdinary.totalTax,
    fedOrdinarySlices: fedOrdinary.slices,
    fedLtcgTax: fedLtcg.totalTax,
    fedLtcgSlices: fedLtcg.slices,
    niitTax,
    fedTotalIncomeTax,
    marginalFedOrdinaryRate: fedOrdinary.marginalRate,

    // California
    caAGI,
    caStdDeduction,
    caTaxableIncome,
    caProgressiveTax: caProgressive.totalTax,
    caSlices: caProgressive.slices,
    caBhstTax,
    caExemptionCredit,
    caTotalIncomeTax,
    marginalCaRate,

    // Payroll
    ssTaxW2,
    medicareTaxW2,
    addlMedicareTax,
    seNetEarnings,
    seSsTax,
    seMedicareTax,
    seTax,
    halfSeTaxDeduction,
    caSdiTax,
    totalPayrollTax,
    ssCapRemaining,
    ssCapReachedByW2,

    // Totals & Rates
    totalTax,
    netTakeHome,
    effectiveFedRate,
    effectiveCaRate,
    effectivePayrollRate,
    effectiveTotalRate,
    keepRate,
    next1kMarginalRate,
    next1kBreakdown,
  };
}

/**
 * Generates rate-curve sweep data across W-2 incomes from $0 to maxIncome.
 * @param {object} profile
 * @param {number} [maxIncome=500000]
 * @param {number} [step=10000]
 */
export function generateSweepData(profile, maxIncome = 500000, step = 10000) {
  const points = [];
  const safeStep = Math.max(1000, Number(step) || 10000);
  const safeMax = Math.max(safeStep, Number(maxIncome) || 500000);

  // Build sorted unique income coordinates including key 2027 cliff boundaries
  const cfg = TAX_CONFIG_2027;
  const status = cfg.federal.standardDeduction[profile?.filingStatus]
    ? profile.filingStatus
    : 'single';
  const ssCap = cfg.payroll.socialSecurity.wageBaseCap;
  const addlMedThreshold = cfg.payroll.medicare.additionalThresholds[status];

  const incomeSet = new Set();
  for (let inc = 0; inc <= safeMax; inc += safeStep) {
    incomeSet.add(inc);
  }
  incomeSet.add(safeMax);

  // Add cliff-adjacent samples so the -6.2% SS drop & +0.9% Addl Medicare jump render sharply
  [ssCap - 1000, ssCap, addlMedThreshold - 1000, addlMedThreshold].forEach((m) => {
    if (m >= 0 && m <= safeMax) {
      incomeSet.add(m);
    }
  });

  const sortedIncomes = Array.from(incomeSet).sort((a, b) => a - b);

  for (const w2 of sortedIncomes) {
    const res = calculateTaxes({
      ...profile,
      w2,
    });
    points.push({
      income: w2,
      marginalRate: res.next1kMarginalRate,
      effectiveRate: res.effectiveTotalRate,
      fedMarginalRate: res.marginalFedOrdinaryRate,
      caMarginalRate: res.marginalCaRate,
      totalTax: res.totalTax,
      netTakeHome: res.netTakeHome,
    });
  }

  return points;
}

/**
 * Computes a realistic per-paycheck California Earnings Statement estimate (W-2 only).
 */
export function calculatePaystub(profile) {
  const cfg = TAX_CONFIG_2027;
  const freq =
    PAY_FREQUENCIES.find((f) => f.id === profile?.payFrequency) || PAY_FREQUENCIES[0];
  const periods = freq.periods;

  // Estimate W-2 payroll withholding independent of 1099 / LTCG
  const w2Annual = calculateTaxes(
    {
      ...profile,
      income1099: 0,
      ltcg: 0,
    },
    { skipFiniteDiff: true }
  );

  const grossPerCheck = w2Annual.inputs.w2 / periods;
  const k401PerCheck = w2Annual.effectiveK401 / periods;
  const hsaPerCheck = w2Annual.effectiveHsa / periods;
  const fedWithholdingPerCheck = w2Annual.fedTotalIncomeTax / periods;
  const caTaxPerCheck = w2Annual.caTotalIncomeTax / periods;

  // Social Security: 6.2% of gross pay until YTD reaches $192,300, then $0
  const ssPerCheck = profile?.ssCapReached
    ? 0
    : grossPerCheck * cfg.payroll.socialSecurity.rate;

  // Medicare: 1.45% base + prorated Additional Medicare above $200k/$250k
  const baseMedicarePerCheck = grossPerCheck * cfg.payroll.medicare.rate;
  const addlMedicarePerCheck = w2Annual.addlMedicareTax / periods;
  const medicareTotalPerCheck = baseMedicarePerCheck + addlMedicarePerCheck;

  // CA SDI: 1.4% uncapped on every paycheck (never drops to $0)
  const caSdiPerCheck = grossPerCheck * cfg.payroll.caSdi.rate;

  const totalDeductionsPerCheck =
    k401PerCheck +
    hsaPerCheck +
    fedWithholdingPerCheck +
    caTaxPerCheck +
    ssPerCheck +
    medicareTotalPerCheck +
    caSdiPerCheck;

  const netPerCheck = Math.max(0, grossPerCheck - totalDeductionsPerCheck);
  const k401CapPct = Math.min(100, (w2Annual.effectiveK401 / cfg.limits.k401) * 100);
  const paychecksToSsCap =
    grossPerCheck > 0
      ? Math.ceil(cfg.payroll.socialSecurity.wageBaseCap / grossPerCheck)
      : null;

  return {
    frequency: freq,
    periods,
    grossPerCheck,
    k401PerCheck,
    hsaPerCheck,
    fedWithholdingPerCheck,
    caTaxPerCheck,
    ssPerCheck,
    baseMedicarePerCheck,
    addlMedicarePerCheck,
    medicareTotalPerCheck,
    caSdiPerCheck,
    totalTaxesPerCheck:
      fedWithholdingPerCheck +
      caTaxPerCheck +
      ssPerCheck +
      medicareTotalPerCheck +
      caSdiPerCheck,
    netPerCheck,
    annualW2: w2Annual.inputs.w2,
    annualK401: w2Annual.effectiveK401,
    k401Limit: cfg.limits.k401,
    k401CapPct,
    ssCapReached: Boolean(profile?.ssCapReached),
    paychecksToSsCap,
  };
}

/**
 * Formatting helpers shared across UI views.
 */
export function formatCurrency(value, { decimals = 0, signed = false } = {}) {
  const n = Number.isFinite(value) ? value : 0;
  const absFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(n));

  if (n < 0) return `-${absFormatted}`;
  if (signed && n > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatPercent(rate, decimals = 1) {
  const n = Number.isFinite(rate) ? rate : 0;
  return `${(n * 100).toFixed(decimals)}%`;
}
