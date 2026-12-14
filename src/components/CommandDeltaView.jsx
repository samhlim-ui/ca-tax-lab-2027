import React, { useState, useMemo, useRef, useEffect, memo } from 'react';
import { DEFAULT_PROFILE, FILING_STATUSES, TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import { calculateTaxes, formatCurrency, formatPercent } from '../engine/taxEngine.js';
import CurrencyInput from './CurrencyInput.jsx';

const MOVE_OPTIONS = [
  { id: 'bonus', label: '+ Cash Bonus', shortLabel: 'W-2 Bonus' },
  { id: 'ltcg', label: '+ LTCG Sale', shortLabel: 'Long-Term Cap Gain' },
  { id: 'side1099', label: '+ 1099 Side', shortLabel: '1099 / SE Income' },
  { id: 'k401', label: '+ 401(k) Save', shortLabel: 'Pre-Tax 401(k)' },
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
  const statusObj =
    FILING_STATUSES.find((s) => s.id === taxResult.filingStatus) || FILING_STATUSES[0];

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
        messages.push('Reset to 2027 defaults');
        continue;
      }
      if (tok === 'single' || tok === 's') {
        changes.filingStatus = 'single';
        messages.push('Filing Status -> Single');
        continue;
      }
      if (tok === 'mfj' || tok === 'married') {
        changes.filingStatus = 'mfj';
        messages.push('Filing Status -> Married Filing Jointly');
        continue;
      }
      if (tok === 'hoh' || tok === 'head') {
        changes.filingStatus = 'hoh';
        messages.push('Filing Status -> Head of Household');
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
            ? `HSA -> ${formatCurrency(capped)} (2027 cap)`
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

  // Compute What-If Scenario Delta (preview only — does not mutate baseline profile)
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
        return `You are already at the $25,500 2027 401(k) cap. Lower your 401(k) input above to preview additional contributions.`;
      }
      return `Putting ${formatCurrency(scenario.appliedAmount)} more into your 401(k) saves ${formatCurrency(scenario.taxSaved)} in Fed + CA tax—reducing spendable cash by only ${formatCurrency(Math.abs(scenario.netDelta))}.`;
    }
    if (selectedMove === 'ltcg') {
      const niitDelta = scenario.after.niitTax - taxResult.niitTax;
      return niitDelta > 1
        ? `Includes ${formatCurrency(niitDelta)} in 3.8% Federal NIIT. California taxes the full ${formatCurrency(moveAmount)} gain as ordinary income (${formatPercent(scenario.caDelta / moveAmount)} CA impact).`
        : `California has no preferential LTCG rate—this sale is taxed at ${formatPercent(scenario.caDelta / moveAmount)} by CA while Federal uses stacked 0%/15%/20% tiers.`;
    }
    if (selectedMove === 'bonus') {
      const crossedSs = !taxResult.ssCapReachedByW2 && scenario.after.ssCapReachedByW2;
      if (crossedSs) {
        return `This bonus crosses the $192,300 2027 Social Security cap (saving 6.2% above the cap), while CA SDI continues at 1.4% uncapped.`;
      }
      if (taxResult.ssCapReachedByW2) {
        return `Your W-2 is already above the $192,300 SS cap, so Social Security adds $0—only Medicare (+Addl Medicare) and uncapped 1.4% CA SDI apply.`;
      }
      return `Includes Federal & CA marginal income taxes plus 6.2% SS, 1.45% Medicare, and 1.4% uncapped CA SDI.`;
    }
    return `1099 income triggers Self-Employment tax on 92.35% of net profit (capped for SS after W-2 wages) with 50% of SE tax deducted above the line.`;
  }, [scenario, selectedMove, moveAmount, taxResult]);

  return (
    <div className="space-y-6">
      {/* Inputs Card */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">
              Your 2027 Income &amp; Pre-Tax Deductions
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              These inputs drive your entire tax estimate across all tabs and save automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={resetProfile}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:underline transition-colors"
          >
            Reset to defaults
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <CurrencyInput
            id="base-w2"
            label="W-2 Salary / Wages"
            hint="Salary, bonus, RSU wages"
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
          />
          <CurrencyInput
            id="base-401k"
            label="401(k) Contribution"
            hint="Pre-tax Fed & CA"
            value={profile.k401}
            max={k401Max}
            maxLabel="Max $25.5k"
            onChange={(val) => updateProfile({ k401: val })}
          />
          <CurrencyInput
            id="base-hsa"
            label="HSA Contribution"
            hint="Fed pre-tax (CA adds back)"
            value={profile.hsa}
            max={hsaMax}
            maxLabel={`Max $${hsaMax / 1000}k`}
            onChange={(val) => updateProfile({ hsa: val })}
          />
        </div>
      </section>

      {/* Results (Left) + Preview-Only What-If Simulator (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Read-Only Tax Breakdown Output */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-neutral-100">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-neutral-900">
                    Estimated 2027 Tax Breakdown
                  </h2>
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral-600">
                    Results
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Calculated directly from your inputs above ({statusObj.label} · Fed Std Ded{' '}
                  {formatCurrency(taxResult.fedStdDeduction)} · CA Std Ded{' '}
                  {formatCurrency(taxResult.caStdDeduction)})
                </p>
              </div>
            </div>

            {/* Net Take-Home Highlight */}
            <div className="my-5 flex items-baseline justify-between gap-4 rounded-lg bg-emerald-50/70 border border-emerald-200/80 px-4 py-3.5">
              <div>
                <div className="text-xs font-medium text-emerald-900">Annual Net Take-Home</div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  {formatPercent(taxResult.keepRate)} of gross income kept
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl sm:text-3xl font-bold text-emerald-800 tabular-nums">
                  {formatCurrency(taxResult.netTakeHome)}
                </div>
                <div className="font-mono text-xs text-emerald-700 tabular-nums">
                  {formatCurrency(taxResult.netTakeHome / 12)} / month
                </div>
              </div>
            </div>

            {/* Clean Accounting Table Rows */}
            <div className="divide-y divide-neutral-100 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-neutral-600">Gross Income</span>
                <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                  {formatCurrency(taxResult.grossIncome)}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="text-neutral-600">Pre-Tax Contributions (401k + HSA)</span>
                <span className="font-mono text-neutral-700 tabular-nums">
                  {formatCurrency(taxResult.preTaxTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-2 text-neutral-700">
                  <span className="h-2 w-2 rounded-full bg-blue-700" />
                  Federal Income Tax
                  {taxResult.niitTax > 0 && (
                    <span className="text-[11px] text-neutral-500">(incl. 3.8% NIIT)</span>
                  )}
                </span>
                <span className="font-mono font-medium text-neutral-900 tabular-nums">
                  {formatCurrency(taxResult.fedTotalIncomeTax)}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-2 text-neutral-700">
                  <span className="h-2 w-2 rounded-full bg-amber-600" />
                  California Tax (Form 540)
                  {taxResult.effectiveHsa > 0 && (
                    <span className="text-[11px] text-neutral-500">(+HSA add-back)</span>
                  )}
                </span>
                <span className="font-mono font-medium text-neutral-900 tabular-nums">
                  {formatCurrency(taxResult.caTotalIncomeTax)}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-2 text-neutral-700">
                  <span className="h-2 w-2 rounded-full bg-rose-700" />
                  FICA + CA SDI (1.4%)
                </span>
                <span className="font-mono font-medium text-neutral-900 tabular-nums">
                  {formatCurrency(taxResult.totalPayrollTax)}
                </span>
              </div>

              <div className="flex items-center justify-between py-3 font-semibold text-neutral-900">
                <span>Total Estimated Tax</span>
                <div className="font-mono tabular-nums">
                  <span>{formatCurrency(taxResult.totalTax)}</span>
                  <span className="ml-2 text-xs font-normal text-neutral-500">
                    ({formatPercent(taxResult.effectiveTotalRate)} effective)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
            <span>Next-$1,000 Combined Marginal Rate</span>
            <span className="font-mono font-semibold text-neutral-900 tabular-nums">
              {formatPercent(taxResult.next1kMarginalRate)}
            </span>
          </div>
        </section>

        {/* Right: Preview-Only What-If Simulator */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-neutral-100 mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-neutral-900">What-If Simulator</h2>
                <span className="rounded bg-blue-50 border border-blue-200/80 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-blue-800">
                  Preview Only
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">
                Tests an extra hypothetical move on top of your inputs without changing your
                baseline above.
              </p>
            </div>

            {/* 4 Move Selector Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
              {MOVE_OPTIONS.map((opt) => {
                const active = selectedMove === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedMove(opt.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold text-center transition-all ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-neutral-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* $1k - $150k Slider */}
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 mb-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label htmlFor="whatif-slider" className="text-xs font-medium text-neutral-600">
                  Hypothetical {activeMoveMeta.shortLabel}
                </label>
                <span className="font-mono text-base font-bold text-neutral-900 tabular-nums">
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
              <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-neutral-400">
                <span>$1k</span>
                <span>$50k</span>
                <span>$100k</span>
                <span>$150k</span>
              </div>
              {scenario.isK401 && moveAmount > scenario.k401Remaining && (
                <p className="mt-2 text-[11px] text-amber-800">
                  2027 401(k) cap is $25,500 — applying{' '}
                  <span className="font-mono font-semibold">
                    {formatCurrency(scenario.appliedAmount)}
                  </span>{' '}
                  remaining room.
                </p>
              )}
            </div>

            {/* Hero Marginal Rate / Tax Saved */}
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3.5 mb-4">
              <div className="text-xs font-medium text-neutral-600">
                {scenario.isK401
                  ? 'Estimated Tax Saved on This Contribution'
                  : 'True Marginal Tax Rate on This Move'}
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-2xl sm:text-3xl font-bold text-neutral-900 tabular-nums">
                  {scenario.isK401
                    ? formatCurrency(scenario.taxSaved)
                    : formatPercent(scenario.trueMarginalRate)}
                </span>
                <span className="font-mono text-xs text-neutral-600 tabular-nums">
                  {scenario.isK401
                    ? `(${formatPercent(scenario.trueMarginalRate)} combined rate)`
                    : `${formatCurrency(scenario.totalTaxDelta)} additional tax`}
                </span>
              </div>
            </div>

            {/* 4-Column Exact Delta Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg border border-neutral-200 bg-white p-2.5">
                <div className="text-[11px] text-neutral-500">Fed Δ</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-blue-800 tabular-nums">
                  {formatCurrency(scenario.fedDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-white p-2.5">
                <div className="text-[11px] text-neutral-500">CA Δ</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-amber-800 tabular-nums">
                  {formatCurrency(scenario.caDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-white p-2.5">
                <div className="text-[11px] text-neutral-500">Payroll Δ</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-rose-800 tabular-nums">
                  {formatCurrency(scenario.payrollDelta, { signed: true })}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                <div className="text-[11px] text-emerald-800">Net Take-Home Δ</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-emerald-800 tabular-nums">
                  {formatCurrency(scenario.netDelta, { signed: true })}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 pt-3.5 border-t border-neutral-100 text-xs text-neutral-500 leading-relaxed">
            {moveInsight}
          </p>
        </section>
      </div>

      {/* Optional Keyboard Command Bar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-neutral-700">Quick Command Bar</span>
            <span className="text-xs text-neutral-400">
              Optional keyboard shorthand (press <kbd className="font-mono text-neutral-600">/</kbd>{' '}
              to focus)
            </span>
          </div>
          {feedback && (
            <span
              className={`text-xs font-medium ${
                feedback.ok ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {feedback.text}
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder='e.g. "w2 240k", "ltcg 50k", "1099 20k", "401k 25500", "hsa 4500", "mfj", "reset"'
            aria-label="Tax command bar"
            className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-xs sm:text-sm text-neutral-900 placeholder-neutral-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
          <button
            type="submit"
            className="rounded-lg bg-neutral-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-neutral-800 transition-colors shrink-0"
          >
            Apply
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => executeCommand(cmd)}
              className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[11px] text-neutral-600 hover:border-neutral-400 hover:text-neutral-900 transition-colors"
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
