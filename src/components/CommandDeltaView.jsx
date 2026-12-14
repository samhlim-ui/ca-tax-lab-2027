import React, { useState, useMemo, useRef, useEffect, memo } from 'react';
import {
  Terminal,
  Sparkles,
  TrendingUp,
  Briefcase,
  PiggyBank,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { DEFAULT_PROFILE, TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import { calculateTaxes, formatCurrency, formatPercent } from '../engine/taxEngine.js';
import CurrencyInput from './CurrencyInput.jsx';

const MOVE_OPTIONS = [
  {
    id: 'bonus',
    label: '+ Cash Bonus',
    shortLabel: 'W-2 Bonus',
    icon: Sparkles,
  },
  {
    id: 'ltcg',
    label: '+ LTCG Sale',
    shortLabel: 'Long-Term Cap Gain',
    icon: TrendingUp,
  },
  {
    id: 'side1099',
    label: '+ 1099 Side',
    shortLabel: '1099 / SE Income',
    icon: Briefcase,
  },
  {
    id: 'k401',
    label: '+ 401(k) Save',
    shortLabel: 'Pre-Tax 401(k)',
    icon: PiggyBank,
  },
];

const QUICK_PRESETS = [
  {
    label: '$120k Single',
    patch: { filingStatus: 'single', w2: 120000, income1099: 0, ltcg: 0, k401: 12000, hsa: 4500 },
  },
  {
    label: '$185k + LTCG',
    patch: { filingStatus: 'single', w2: 185000, income1099: 0, ltcg: 25000, k401: 15500, hsa: 4500 },
  },
  {
    label: '$350k MFJ',
    patch: { filingStatus: 'mfj', w2: 350000, income1099: 0, ltcg: 40000, k401: 25500, hsa: 9000 },
  },
];

const QUICK_COMMANDS = [
  'w2 240k',
  'ltcg 50k',
  '1099 20k',
  '401k 25500',
  'hsa 4500',
  'mfj',
  'single',
  'hoh',
  'reset',
];

function parseAmountToken(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,_]/g, '').trim().toLowerCase();
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!match) return null;
  let value = parseFloat(match[1]);
  if (match[2] === 'k') value *= 1000;
  if (match[2] === 'm') value *= 1000000;
  return Math.round(value);
}

function CommandDeltaView({ profile, updateProfile, resetProfile, taxResult }) {
  const [commandInput, setCommandInput] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [selectedMove, setSelectedMove] = useState('bonus');
  const [moveAmount, setMoveAmount] = useState(25000);
  const inputRef = useRef(null);

  const hsaMax = taxResult.limits.hsa;
  const k401Max = TAX_CONFIG_2027.limits.k401;

  // Keyboard shortcut "/" focuses the optional command bar
  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const executeCommand = (rawCommand) => {
    const text = rawCommand.trim();
    if (!text) return;

    const tokens = text.toLowerCase().split(/\s+/);
    const changes = {};
    const messages = [];
    let didReset = false;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === 'reset' || tok === 'clear') {
        didReset = true;
        messages.push('Reset baseline to 2027 defaults');
        continue;
      }
      if (tok === 'single' || tok === 's') {
        changes.filingStatus = 'single';
        messages.push('Filing Status -> Single');
        continue;
      }
      if (tok === 'mfj' || tok === 'married') {
        changes.filingStatus = 'mfj';
        messages.push('Filing Status -> MFJ');
        continue;
      }
      if (tok === 'hoh' || tok === 'head') {
        changes.filingStatus = 'hoh';
        messages.push('Filing Status -> HoH');
        continue;
      }

      const nextAmt = parseAmountToken(tokens[i + 1]);
      if ((tok === 'w2' || tok === 'salary' || tok === 'wages') && nextAmt !== null) {
        changes.w2 = nextAmt;
        messages.push(`W-2 -> ${formatCurrency(nextAmt)}`);
        i++;
        continue;
      }
      if ((tok === '1099' || tok === 'se' || tok === 'side') && nextAmt !== null) {
        changes.income1099 = nextAmt;
        messages.push(`1099/SE -> ${formatCurrency(nextAmt)}`);
        i++;
        continue;
      }
      if ((tok === 'ltcg' || tok === 'capgains' || tok === 'cg') && nextAmt !== null) {
        changes.ltcg = nextAmt;
        messages.push(`LTCG -> ${formatCurrency(nextAmt)}`);
        i++;
        continue;
      }
      if ((tok === '401k' || tok === 'k401') && nextAmt !== null) {
        const capped = Math.min(nextAmt, k401Max);
        changes.k401 = capped;
        messages.push(
          nextAmt > k401Max
            ? `401(k) -> ${formatCurrency(capped)} (2027 cap)`
            : `401(k) -> ${formatCurrency(capped)}`
        );
        i++;
        continue;
      }
      if (tok === 'hsa' && nextAmt !== null) {
        const statusForLimit = changes.filingStatus || profile.filingStatus;
        const hsaCap = TAX_CONFIG_2027.limits.hsa[statusForLimit] ?? 4500;
        const capped = Math.min(nextAmt, hsaCap);
        changes.hsa = capped;
        messages.push(
          nextAmt > hsaCap
            ? `HSA -> ${formatCurrency(capped)} (2027 ${statusForLimit.toUpperCase()} cap)`
            : `HSA -> ${formatCurrency(capped)}`
        );
        i++;
        continue;
      }
    }

    if (didReset) {
      resetProfile();
      if (Object.keys(changes).length > 0) {
        updateProfile({ ...DEFAULT_PROFILE, ...changes });
      }
      setFeedback({ ok: true, text: messages.join(' · ') });
      setCommandInput('');
      return;
    }

    if (messages.length === 0) {
      setFeedback({
        ok: false,
        text: 'Try: w2 240k, ltcg 50k, 1099 20k, 401k 25500, hsa 4500, mfj, single, hoh, or reset',
      });
      return;
    }

    updateProfile(changes);
    setFeedback({ ok: true, text: messages.join(' · ') });
    setCommandInput('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeCommand(commandInput);
  };

  // Compute What-If Scenario Delta
  const scenario = useMemo(() => {
    const k401Remaining = Math.max(0, k401Max - taxResult.effectiveK401);
    const nextProfile = { ...profile };
    let appliedAmount = moveAmount;

    if (selectedMove === 'bonus') {
      nextProfile.w2 = (Number(profile.w2) || 0) + moveAmount;
    } else if (selectedMove === 'ltcg') {
      nextProfile.ltcg = (Number(profile.ltcg) || 0) + moveAmount;
    } else if (selectedMove === 'side1099') {
      nextProfile.income1099 = (Number(profile.income1099) || 0) + moveAmount;
    } else if (selectedMove === 'k401') {
      appliedAmount = Math.min(moveAmount, k401Remaining);
      nextProfile.k401 = taxResult.effectiveK401 + appliedAmount;
    }

    const after = calculateTaxes(nextProfile, { skipFiniteDiff: true, includeSlices: false });
    const fedDelta = after.fedTotalIncomeTax - taxResult.fedTotalIncomeTax;
    const caDelta = after.caTotalIncomeTax - taxResult.caTotalIncomeTax;
    const payrollDelta = after.totalPayrollTax - taxResult.totalPayrollTax;
    const totalTaxDelta = after.totalTax - taxResult.totalTax;
    const netDelta = after.netTakeHome - taxResult.netTakeHome;

    const isK401 = selectedMove === 'k401';
    const taxSaved = isK401 ? -totalTaxDelta : 0;
    const trueMarginalRate =
      appliedAmount > 0
        ? isK401
          ? taxSaved / appliedAmount
          : totalTaxDelta / appliedAmount
        : 0;

    return {
      after,
      appliedAmount,
      k401Remaining,
      fedDelta,
      caDelta,
      payrollDelta,
      totalTaxDelta,
      netDelta,
      isK401,
      taxSaved,
      trueMarginalRate,
    };
  }, [profile, taxResult, selectedMove, moveAmount, k401Max]);

  const activeMoveMeta = MOVE_OPTIONS.find((m) => m.id === selectedMove) || MOVE_OPTIONS[0];

  const moveInsight = useMemo(() => {
    if (scenario.isK401) {
      if (scenario.appliedAmount === 0) {
        return `You have already maxed out the $25,500 2027 401(k) cap. Lower your 401(k) input above to model adding headroom.`;
      }
      return `Contributing ${formatCurrency(scenario.appliedAmount)} more to your 401(k) saves ${formatCurrency(scenario.taxSaved)} in Fed + CA tax—so it only costs ${formatCurrency(Math.abs(scenario.netDelta))} in spendable paycheck cash.`;
    }
    if (selectedMove === 'ltcg') {
      const niitDelta = scenario.after.niitTax - taxResult.niitTax;
      return niitDelta > 1
        ? `Includes ${formatCurrency(niitDelta)} in 3.8% Federal NIIT. California taxes the full ${formatCurrency(moveAmount)} gain as ordinary income (${formatPercent(scenario.caDelta / moveAmount)} effective CA bite).`
        : `California has no preferential LTCG rate—this sale is taxed at ${formatPercent(scenario.caDelta / moveAmount)} by CA while Federal uses stacked 0%/15%/20% tiers.`;
    }
    if (selectedMove === 'bonus') {
      const crossedSs = !taxResult.ssCapReachedByW2 && scenario.after.ssCapReachedByW2;
      if (crossedSs) {
        return `This bonus crosses the $192,300 2027 Social Security cap (saving 6.2% on dollars above the cap), while CA SDI continues at 1.4% uncapped.`;
      }
      if (taxResult.ssCapReachedByW2) {
        return `Your baseline W-2 is already past the $192,300 SS cap, so Social Security adds $0—only Medicare (+Addl Medicare) and uncapped 1.4% CA SDI apply.`;
      }
      return `Includes Federal & CA marginal income taxes plus 6.2% SS, 1.45% Medicare, and 1.4% uncapped CA SDI.`;
    }
    return `1099 income triggers Self-Employment tax on 92.35% of net profit (capped for SS after W-2 wages) with 50% of SE tax deducted above the line.`;
  }, [scenario, selectedMove, moveAmount, taxResult]);

  return (
    <div className="space-y-6">
      {/* Section 1: Clear, Direct 2027 Income & Deductions Inputs */}
      <section className="rounded-2xl border border-sky-500/25 bg-slate-900 p-5 sm:p-6 shadow-lg shadow-black/20">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-100">
                1. Enter Your 2027 Income &amp; Deductions
              </h2>
              <p className="text-xs text-slate-400">
                Click any box to edit — all numbers and tabs update live and auto-save
              </p>
            </div>
          </div>

          {/* Quick Sample Presets + Reset */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Presets:</span>
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => updateProfile(preset.patch)}
                className="rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-sky-500/60 hover:text-sky-300 transition-colors"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={resetProfile}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-slate-100 hover:border-slate-700 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <CurrencyInput
            id="base-w2"
            label="W-2 Salary / Wages"
            hint="Base salary, bonus, RSU wages"
            value={profile.w2}
            onChange={(val) => updateProfile({ w2: val })}
          />
          <CurrencyInput
            id="base-1099"
            label="1099 / Side Income"
            hint="Net self-employment profit"
            value={profile.income1099}
            onChange={(val) => updateProfile({ income1099: val })}
          />
          <CurrencyInput
            id="base-ltcg"
            label="Long-Term Cap Gains"
            hint="Held >1 yr (ordinary in CA)"
            value={profile.ltcg}
            onChange={(val) => updateProfile({ ltcg: val })}
            accentClass="focus:border-emerald-400 focus:ring-emerald-500/25"
          />
          <CurrencyInput
            id="base-401k"
            label="401(k) Pre-Tax"
            hint="Reduces Fed & CA tax"
            value={profile.k401}
            max={k401Max}
            maxLabel="Max $25.5k"
            onChange={(val) => updateProfile({ k401: val })}
            accentClass="focus:border-violet-400 focus:ring-violet-500/25"
          />
          <CurrencyInput
            id="base-hsa"
            label="HSA Contribution"
            hint="Fed pre-tax (CA adds back)"
            value={profile.hsa}
            max={hsaMax}
            maxLabel={`Max $${hsaMax / 1000}k`}
            onChange={(val) => updateProfile({ hsa: val })}
            accentClass="focus:border-amber-400 focus:ring-amber-500/25"
          />
        </div>
      </section>

      {/* Section 2: Split Screen — 2027 Tax Breakdown vs. What-If Move */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Locked 2027 Baseline Summary */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  2. Your 2027 Tax Summary (Baseline)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filing{' '}
                  <span className="text-slate-300 font-medium uppercase">
                    {taxResult.filingStatus}
                  </span>{' '}
                  · Fed Std Ded {formatCurrency(taxResult.fedStdDeduction)} · CA Std Ded{' '}
                  {formatCurrency(taxResult.caStdDeduction)}
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-300">
                {formatPercent(taxResult.keepRate)} kept
              </span>
            </div>

            {/* Hero Net Take-Home */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 mb-5">
              <div className="text-xs uppercase tracking-wider text-slate-400">
                Estimated Annual Net Take-Home
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <span className="font-mono text-3xl sm:text-4xl font-bold text-emerald-400 tracking-tight">
                  {formatCurrency(taxResult.netTakeHome)}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  {formatCurrency(taxResult.netTakeHome / 12)}/mo
                </span>
              </div>
            </div>

            {/* Key Baseline Rows */}
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Total Gross Income</span>
                <span className="font-mono font-semibold text-slate-100">
                  {formatCurrency(taxResult.grossIncome)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 text-xs text-slate-500 pl-2">
                <span>
                  W-2 {formatCurrency(taxResult.inputs.w2)} · 1099{' '}
                  {formatCurrency(taxResult.inputs.income1099)} · LTCG{' '}
                  {formatCurrency(taxResult.inputs.ltcg)}
                </span>
                <span>Pre-Tax {formatCurrency(taxResult.preTaxTotal)}</span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Federal Income Tax
                  {taxResult.niitTax > 0 && (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-mono text-sky-300">
                      incl. NIIT
                    </span>
                  )}
                </span>
                <span className="font-mono font-semibold text-sky-300">
                  {formatCurrency(taxResult.fedTotalIncomeTax)}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  California Tax (Form 540)
                  {taxResult.effectiveHsa > 0 && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                      +HSA add-back
                    </span>
                  )}
                </span>
                <span className="font-mono font-semibold text-amber-300">
                  {formatCurrency(taxResult.caTotalIncomeTax)}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  FICA + CA SDI (1.4%)
                </span>
                <span className="font-mono font-semibold text-rose-300">
                  {formatCurrency(taxResult.totalPayrollTax)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-300 font-medium">Total Tax &amp; Effective Rate</span>
                <div className="text-right font-mono">
                  <span className="font-semibold text-slate-100">
                    {formatCurrency(taxResult.totalTax)}
                  </span>
                  <span className="ml-2 rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                    {formatPercent(taxResult.effectiveTotalRate)} eff
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Next-$1k Combined Marginal Rate</span>
            <span className="font-mono font-semibold text-sky-300">
              {formatPercent(taxResult.next1kMarginalRate)}
            </span>
          </div>
        </section>

        {/* Right: Isolate a What-If Move */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                  3. Test a What-If Move
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  See the exact tax impact of an extra bonus, stock sale, side income, or 401(k)
                  boost
                </p>
              </div>
            </div>

            {/* 4 Move Selector Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
              {MOVE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedMove === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedMove(opt.id)}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all ${
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-200 shadow-sm shadow-sky-500/10'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* $1k - $150k Slider */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 mb-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label htmlFor="whatif-slider" className="text-xs font-medium text-slate-400">
                  Move Amount ({activeMoveMeta.shortLabel})
                </label>
                <span className="font-mono text-lg font-bold text-slate-100">
                  {formatCurrency(moveAmount)}
                </span>
              </div>
              <input
                id="whatif-slider"
                type="range"
                min={1000}
                max={150000}
                step={1000}
                value={moveAmount}
                onChange={(e) => setMoveAmount(Number(e.target.value))}
                className="tax-slider w-full"
              />
              <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-500">
                <span>$1k</span>
                <span>$50k</span>
                <span>$100k</span>
                <span>$150k</span>
              </div>
              {scenario.isK401 && moveAmount > scenario.k401Remaining && (
                <p className="mt-2 text-[11px] text-amber-300">
                  2027 401(k) cap is $25,500 — applying{' '}
                  <span className="font-mono font-semibold">
                    {formatCurrency(scenario.appliedAmount)}
                  </span>{' '}
                  remaining room.
                </p>
              )}
            </div>

            {/* Hero True Marginal Rate / Tax Saved Card */}
            <div
              className={`rounded-xl border p-4 mb-4 ${
                scenario.isK401
                  ? 'border-violet-500/30 bg-violet-500/10'
                  : 'border-sky-500/30 bg-sky-500/10'
              }`}
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                {scenario.isK401
                  ? 'Tax Saved on This Move'
                  : 'True Marginal Tax Rate on This Move'}
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span
                  className={`font-mono text-3xl sm:text-4xl font-bold ${
                    scenario.isK401 ? 'text-violet-300' : 'text-sky-300'
                  }`}
                >
                  {scenario.isK401
                    ? formatCurrency(scenario.taxSaved)
                    : formatPercent(scenario.trueMarginalRate)}
                </span>
                <span className="font-mono text-xs text-slate-300">
                  {scenario.isK401
                    ? `(${formatPercent(scenario.trueMarginalRate)} combined rate)`
                    : `${formatCurrency(scenario.totalTaxDelta)} total tax`}
                </span>
              </div>
            </div>

            {/* 4-Cell Exact Delta Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-[11px] text-slate-400">Fed Δ</div>
                <div className="mt-1 font-mono text-sm font-bold text-sky-300">
                  {formatCurrency(scenario.fedDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-[11px] text-slate-400">CA Δ</div>
                <div className="mt-1 font-mono text-sm font-bold text-amber-300">
                  {formatCurrency(scenario.caDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-[11px] text-slate-400">Payroll Δ</div>
                <div className="mt-1 font-mono text-sm font-bold text-rose-300">
                  {formatCurrency(scenario.payrollDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="text-[11px] text-emerald-300">Net Take-Home Δ</div>
                <div className="mt-1 font-mono text-sm font-bold text-emerald-300">
                  {formatCurrency(scenario.netDelta, { signed: true })}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-slate-800 text-xs text-slate-400 leading-relaxed">
            {moveInsight}
          </p>
        </section>
      </div>

      {/* Section 3: Optional Power-User Shorthand Command Bar */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-slate-400" />
            <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Quick Command Bar <span className="font-normal text-slate-500 normal-case">(optional keyboard shorthand)</span>
            </h3>
            <span className="hidden sm:inline-flex items-center rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              Press /
            </span>
          </div>
          {feedback && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                feedback.ok
                  ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                  : 'bg-rose-500/10 text-rose-300 border border-rose-500/25'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sky-400 text-sm">
              &gt;
            </span>
            <input
              ref={inputRef}
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder='Type shorthand: "w2 240k", "ltcg 50k", "1099 20k", "401k 25500", "hsa 4500", "mfj", "reset"...'
              aria-label="Tax command bar"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2.5 pl-8 pr-4 font-mono text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 transition-all"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-sky-500 hover:text-slate-950 hover:border-sky-500 transition-all shrink-0"
          >
            Run
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 mr-1">Shortcuts:</span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => executeCommand(cmd)}
              className="rounded-md border border-slate-800 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] text-slate-400 hover:border-sky-500/50 hover:text-sky-300 transition-colors"
            >
              {cmd}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default memo(CommandDeltaView);
