import React, { useState, useMemo, memo } from 'react';
import { Receipt, CheckCircle2, Info } from 'lucide-react';
import { PAY_FREQUENCIES, TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import { calculatePaystub, formatCurrency, formatPercent } from '../engine/taxEngine.js';

function PaystubView({ profile, updateProfile }) {
  const [k401Mode, setK401Mode] = useState('$'); // '$' or '%'
  const [grossDraft, setGrossDraft] = useState(null);
  const [k401PctDraft, setK401PctDraft] = useState(null);

  const stub = useMemo(() => calculatePaystub(profile), [profile]);
  const periods = stub.periods;
  const k401Limit = TAX_CONFIG_2027.limits.k401;
  const hsaLimit =
    TAX_CONFIG_2027.limits.hsa[profile.filingStatus] ?? TAX_CONFIG_2027.limits.hsa.single;

  const k401PercentOfW2 =
    stub.annualW2 > 0 ? Number(((profile.k401 / stub.annualW2) * 100).toFixed(1)) : 0;

  const handleAnnualW2Change = (raw) => {
    setGrossDraft(null);
    const val = Math.max(0, Math.round(Number(raw) || 0));
    updateProfile({ w2: val });
  };

  const handleGrossPerCheckChange = (raw) => {
    setGrossDraft(raw);
    const perCheck = Math.max(0, Number(raw) || 0);
    updateProfile({ w2: Math.round(perCheck * periods) });
  };

  const handleK401Change = (raw) => {
    if (k401Mode === '$') {
      const num = Math.max(0, Number(raw) || 0);
      updateProfile({ k401: Math.min(Math.round(num), k401Limit) });
    } else {
      setK401PctDraft(raw);
      const pct = Math.min(100, Math.max(0, Number(raw) || 0));
      const computed = Math.round((stub.annualW2 * pct) / 100);
      updateProfile({ k401: Math.min(computed, k401Limit) });
    }
  };

  const handleHsaChange = (raw) => {
    const val = Math.min(Math.max(0, Math.round(Number(raw) || 0)), hsaLimit);
    updateProfile({ hsa: val });
  };

  const netPctOfGross = stub.grossPerCheck > 0 ? stub.netPerCheck / stub.grossPerCheck : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Panel: Paycheck Controls */}
      <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-sky-400">
            Paycheck Configuration
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Bi-directionally synced with your 2027 W-2 baseline
          </p>
        </div>

        {/* Pay Frequency Dropdown */}
        <div>
          <label
            htmlFor="pay-frequency"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Pay Frequency
          </label>
          <select
            id="pay-frequency"
            value={profile.payFrequency}
            onChange={(e) => {
              setGrossDraft(null);
              updateProfile({ payFrequency: e.target.value });
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
          >
            {PAY_FREQUENCIES.map((freq) => (
              <option key={freq.id} value={freq.id}>
                {freq.label}
              </option>
            ))}
          </select>
        </div>

        {/* Bi-directionally synced Annual W-2 & Gross Per Check */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="paystub-annual-w2"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Annual W-2 Salary
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="paystub-annual-w2"
                type="number"
                min={0}
                step={1000}
                value={profile.w2}
                onChange={(e) => handleAnnualW2Change(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="paystub-gross-check"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Gross Per Check
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="paystub-gross-check"
                type="number"
                min={0}
                step={100}
                value={grossDraft !== null ? grossDraft : Number(stub.grossPerCheck.toFixed(2))}
                onChange={(e) => handleGrossPerCheckChange(e.target.value)}
                onBlur={() => setGrossDraft(null)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
              />
            </div>
          </div>
        </div>

        {/* $ vs % 401(k) Contribution Toggle + Cap Progress Bar */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="paystub-k401" className="text-xs font-medium text-slate-300">
              401(k) Contribution
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setK401PctDraft(null);
                  updateProfile({ k401: k401Limit });
                }}
                className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300 hover:bg-violet-500/20 transition-colors"
              >
                Max $25.5k
              </button>
              <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => {
                    setK401PctDraft(null);
                    setK401Mode('$');
                  }}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    k401Mode === '$'
                      ? 'bg-sky-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  $
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setK401PctDraft(null);
                    setK401Mode('%');
                  }}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    k401Mode === '%'
                      ? 'bg-sky-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  %
                </button>
              </div>
            </div>
          </div>

          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
              {k401Mode === '$' ? '$' : '%'}
            </span>
            <input
              id="paystub-k401"
              type="number"
              min={0}
              max={k401Mode === '$' ? k401Limit : 100}
              step={k401Mode === '$' ? 500 : 0.5}
              value={
                k401Mode === '$'
                  ? profile.k401
                  : k401PctDraft !== null
                    ? k401PctDraft
                    : k401PercentOfW2
              }
              onChange={(e) => handleK401Change(e.target.value)}
              onBlur={() => setK401PctDraft(null)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-7 pr-16 font-mono text-sm text-slate-100 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-500">
              {k401Mode === '$' ? '/ year' : 'of W-2'}
            </span>
          </div>

          {/* Progress Bar toward $25,500 2027 Cap */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono mb-1">
              <span className="text-slate-400">
                {formatCurrency(stub.annualK401)} / {formatCurrency(k401Limit)} (2027 cap)
              </span>
              <span className="text-violet-300 font-semibold">
                {stub.k401CapPct.toFixed(0)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
                style={{ width: `${stub.k401CapPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* HSA Contribution */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="paystub-hsa" className="text-xs font-medium text-slate-300">
              Annual HSA (Federal Pre-Tax Only)
            </label>
            <span className="font-mono text-[11px] text-amber-400">
              Max {formatCurrency(hsaLimit)}
            </span>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
              $
            </span>
            <input
              id="paystub-hsa"
              type="number"
              min={0}
              max={hsaLimit}
              step={250}
              value={profile.hsa}
              onChange={(e) => handleHsaChange(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
            />
          </div>
        </div>

        {/* YTD Social Security Cap Checkbox */}
        <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 cursor-pointer hover:border-slate-700 transition-colors">
          <input
            type="checkbox"
            checked={Boolean(profile.ssCapReached)}
            onChange={(e) => updateProfile({ ssCapReached: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500/30"
          />
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-slate-200">
              YTD Social Security Cap ($192,300) already reached?
            </div>
            <div className="text-slate-400 mt-0.5">
              Drops 6.2% Social Security to $0.00 on this stub. CA SDI (1.4%) remains uncapped.
              {stub.paychecksToSsCap && stub.paychecksToSsCap <= periods && (
                <span className="block text-sky-400/90 mt-1 font-mono">
                  Est. reached around paycheck #{stub.paychecksToSsCap} of {periods}.
                </span>
              )}
            </div>
          </div>
        </label>
      </section>

      {/* Right Panel: Monospace California Earnings Statement */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 sm:p-6 font-mono text-sm shadow-inner">
          {/* Stub Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-dashed border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-100 tracking-tight">
                  CALIFORNIA EARNINGS STATEMENT
                </h3>
                <p className="text-[11px] text-slate-400">
                  2027 Estimated Paystub · {stub.frequency.label} · Status:{' '}
                  {profile.filingStatus.toUpperCase()}
                </p>
              </div>
            </div>
            <span className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300">
              TAX YEAR 2027
            </span>
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-12 gap-2 py-2.5 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-800">
            <div className="col-span-6">Earnings / Deductions</div>
            <div className="col-span-3 text-right">Per Check</div>
            <div className="col-span-3 text-right">Annualized</div>
          </div>

          {/* Gross Pay */}
          <div className="grid grid-cols-12 gap-2 py-3 border-b border-slate-800/80 text-slate-100 font-bold">
            <div className="col-span-6">Gross Pay (W-2)</div>
            <div className="col-span-3 text-right">
              {formatCurrency(stub.grossPerCheck, { decimals: 2 })}
            </div>
            <div className="col-span-3 text-right text-slate-400 font-normal">
              {formatCurrency(stub.annualW2)}
            </div>
          </div>

          {/* Pre-Tax Deductions */}
          <div className="py-2 border-b border-slate-800/80 space-y-2 text-xs sm:text-sm">
            <div className="text-[10px] uppercase tracking-wider text-violet-400 pt-1">
              Pre-Tax Deductions
            </div>
            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6">Pre-Tax 401(k)</div>
              <div className="col-span-3 text-right text-violet-300">
                -{formatCurrency(stub.k401PerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.annualK401)}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>Pre-Tax HSA</span>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                  Fed Only
                </span>
              </div>
              <div className="col-span-3 text-right text-violet-300">
                -{formatCurrency(stub.hsaPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.hsaPerCheck * periods)}
              </div>
            </div>
          </div>

          {/* Taxes Withheld */}
          <div className="py-2 border-b border-dashed border-slate-700 space-y-2 text-xs sm:text-sm">
            <div className="text-[10px] uppercase tracking-wider text-sky-400 pt-1">
              Taxes Withheld
            </div>
            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6">Federal Withholding</div>
              <div className="col-span-3 text-right text-sky-300">
                -{formatCurrency(stub.fedWithholdingPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.fedWithholdingPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6">CA State Tax (Form 540)</div>
              <div className="col-span-3 text-right text-amber-300">
                -{formatCurrency(stub.caTaxPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.caTaxPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>Social Security (6.2%)</span>
                {stub.ssCapReached && (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    CAP REACHED
                  </span>
                )}
              </div>
              <div
                className={`col-span-3 text-right ${
                  stub.ssCapReached ? 'text-emerald-400 font-bold' : 'text-rose-300'
                }`}
              >
                {stub.ssCapReached
                  ? '$0.00'
                  : `-${formatCurrency(stub.ssPerCheck, { decimals: 2 })}`}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                {stub.ssCapReached
                  ? '$0'
                  : `-${formatCurrency(Math.min(stub.annualW2, 192300) * 0.062)}`}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6">
                Medicare (1.45%)
                {stub.addlMedicarePerCheck > 0 && (
                  <span className="text-[10px] text-rose-300 block">
                    +0.9% Addl Medicare included
                  </span>
                )}
              </div>
              <div className="col-span-3 text-right text-rose-300">
                -{formatCurrency(stub.medicareTotalPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.medicareTotalPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-slate-300">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>CA SDI (1.4%)</span>
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-300">
                  Uncapped
                </span>
              </div>
              <div className="col-span-3 text-right text-rose-300">
                -{formatCurrency(stub.caSdiPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-slate-500">
                -{formatCurrency(stub.caSdiPerCheck * periods)}
              </div>
            </div>
          </div>

          {/* Highlighted Net Take-Home Banner */}
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-emerald-300">
                  Net Take-Home Pay (Per Check)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatPercent(netPctOfGross)} of gross paycheck deposited
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-bold text-emerald-400">
                  {formatCurrency(stub.netPerCheck, { decimals: 2 })}
                </div>
                <div className="text-xs text-slate-400">
                  {formatCurrency(stub.netPerCheck * periods)}/yr at this stub rate
                </div>
              </div>
            </div>
          </div>

          {(profile.income1099 > 0 || profile.ltcg > 0) && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 font-sans text-[11px] text-slate-400">
              <Info className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span>
                Paystub reflects W-2 payroll withholding only. Your non-W-2 income (1099/LTCG) is
                tracked in Command + Delta, Sankey Flow, and Rate Curves.
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default memo(PaystubView);
