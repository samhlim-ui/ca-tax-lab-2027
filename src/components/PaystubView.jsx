import React, { useState, useMemo, memo } from 'react';
import { PAY_FREQUENCIES, TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import { calculatePaystub, formatCurrency, formatPercent } from '../engine/taxEngine.js';

function PaystubView({ profile, updateProfile }) {
  const [k401Mode, setK401Mode] = useState('$');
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
      <section className="lg:col-span-5 rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Paycheck Settings</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Synced bi-directionally with your 2027 W-2 salary
          </p>
        </div>

        {/* Pay Frequency Dropdown */}
        <div>
          <label
            htmlFor="pay-frequency"
            className="block text-xs font-medium text-neutral-700 mb-1.5"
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
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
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
              className="block text-xs font-medium text-neutral-700 mb-1.5"
            >
              Annual W-2 Salary
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400">
                $
              </span>
              <input
                id="paystub-annual-w2"
                type="number"
                min={0}
                step={1000}
                value={profile.w2}
                onChange={(e) => handleAnnualW2Change(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-medium text-neutral-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="paystub-gross-check"
              className="block text-xs font-medium text-neutral-700 mb-1.5"
            >
              Gross Per Check
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400">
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
                className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-medium text-neutral-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>
        </div>

        {/* $ vs % 401(k) Contribution Toggle + Cap Progress Bar */}
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="paystub-k401" className="text-xs font-medium text-neutral-700">
              401(k) Contribution
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setK401PctDraft(null);
                  updateProfile({ k401: k401Limit });
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline"
              >
                Max $25.5k
              </button>
              <div className="inline-flex rounded-md border border-neutral-300 bg-white p-0.5 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => {
                    setK401PctDraft(null);
                    setK401Mode('$');
                  }}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    k401Mode === '$'
                      ? 'bg-neutral-900 text-white font-semibold'
                      : 'text-neutral-600 hover:text-neutral-900'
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
                  className={`rounded px-2 py-0.5 transition-colors ${
                    k401Mode === '%'
                      ? 'bg-neutral-900 text-white font-semibold'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  %
                </button>
              </div>
            </div>
          </div>

          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400">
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
              className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-7 pr-16 font-mono text-sm font-medium text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-neutral-400">
              {k401Mode === '$' ? '/ year' : 'of W-2'}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-mono mb-1">
              <span className="text-neutral-600">
                {formatCurrency(stub.annualK401)} / {formatCurrency(k401Limit)} (2027 cap)
              </span>
              <span className="text-neutral-900 font-semibold">{stub.k401CapPct.toFixed(0)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${stub.k401CapPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* HSA Contribution */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="paystub-hsa" className="text-xs font-medium text-neutral-700">
              Annual HSA (Federal Pre-Tax Only)
            </label>
            <span className="font-mono text-[11px] text-neutral-500">
              Max {formatCurrency(hsaLimit)}
            </span>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400">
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
              className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-medium text-neutral-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        {/* YTD Social Security Cap Checkbox */}
        <label className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 cursor-pointer hover:border-neutral-300 transition-colors">
          <input
            type="checkbox"
            checked={Boolean(profile.ssCapReached)}
            onChange={(e) => updateProfile({ ssCapReached: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-neutral-400 text-neutral-900 focus:ring-neutral-900"
          />
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-neutral-900">
              YTD Social Security Cap ($192,300) already reached?
            </div>
            <div className="text-neutral-600 mt-0.5">
              Drops 6.2% Social Security to $0.00 on this paycheck. CA SDI (1.4%) remains uncapped.
              {stub.paychecksToSsCap && stub.paychecksToSsCap <= periods && (
                <span className="block text-blue-700 mt-1 font-mono">
                  Est. reached around paycheck #{stub.paychecksToSsCap} of {periods}.
                </span>
              )}
            </div>
          </div>
        </label>
      </section>

      {/* Right Panel: Crisp Paper-Style Monospace California Earnings Statement */}
      <section className="lg:col-span-7 rounded-xl border border-neutral-300 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-neutral-200 bg-neutral-100/80 px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-mono">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight">
              CALIFORNIA EARNINGS STATEMENT
            </h3>
            <p className="text-[11px] text-neutral-600">
              2027 Estimated Paystub · {stub.frequency.label} · Status:{' '}
              {profile.filingStatus.toUpperCase()}
            </p>
          </div>
          <span className="rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
            TAX YEAR 2027
          </span>
        </div>

        <div className="p-5 sm:p-6 font-mono text-sm">
          {/* Column Headers */}
          <div className="grid grid-cols-12 gap-2 pb-2 text-[11px] uppercase tracking-wider text-neutral-500 border-b border-neutral-300">
            <div className="col-span-6">Earnings / Deductions</div>
            <div className="col-span-3 text-right">Per Check</div>
            <div className="col-span-3 text-right">Annualized</div>
          </div>

          {/* Gross Pay */}
          <div className="grid grid-cols-12 gap-2 py-3 border-b border-neutral-200 text-neutral-900 font-bold tabular-nums">
            <div className="col-span-6">Gross Pay (W-2)</div>
            <div className="col-span-3 text-right">
              {formatCurrency(stub.grossPerCheck, { decimals: 2 })}
            </div>
            <div className="col-span-3 text-right text-neutral-500 font-normal">
              {formatCurrency(stub.annualW2)}
            </div>
          </div>

          {/* Pre-Tax Deductions */}
          <div className="py-2.5 border-b border-neutral-200 space-y-2 text-xs sm:text-sm tabular-nums">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500">
              Pre-Tax Deductions
            </div>
            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6">Pre-Tax 401(k)</div>
              <div className="col-span-3 text-right text-indigo-800">
                -{formatCurrency(stub.k401PerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.annualK401)}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>Pre-Tax HSA</span>
                <span className="rounded bg-amber-50 border border-amber-200 px-1 py-0.5 text-[10px] text-amber-800">
                  Fed Only
                </span>
              </div>
              <div className="col-span-3 text-right text-indigo-800">
                -{formatCurrency(stub.hsaPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.hsaPerCheck * periods)}
              </div>
            </div>
          </div>

          {/* Taxes Withheld */}
          <div className="py-2.5 border-b border-dashed border-neutral-300 space-y-2 text-xs sm:text-sm tabular-nums">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500">
              Taxes Withheld
            </div>
            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6">Federal Withholding</div>
              <div className="col-span-3 text-right text-neutral-900">
                -{formatCurrency(stub.fedWithholdingPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.fedWithholdingPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6">CA State Tax (Form 540)</div>
              <div className="col-span-3 text-right text-neutral-900">
                -{formatCurrency(stub.caTaxPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.caTaxPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>Social Security (6.2%)</span>
                {stub.ssCapReached && (
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    CAP REACHED
                  </span>
                )}
              </div>
              <div
                className={`col-span-3 text-right ${
                  stub.ssCapReached ? 'text-emerald-700 font-bold' : 'text-neutral-900'
                }`}
              >
                {stub.ssCapReached
                  ? '$0.00'
                  : `-${formatCurrency(stub.ssPerCheck, { decimals: 2 })}`}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                {stub.ssCapReached
                  ? '$0'
                  : `-${formatCurrency(Math.min(stub.annualW2, 192300) * 0.062)}`}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6">
                Medicare (1.45%)
                {stub.addlMedicarePerCheck > 0 && (
                  <span className="text-[10px] text-rose-700 block">
                    +0.9% Addl Medicare included
                  </span>
                )}
              </div>
              <div className="col-span-3 text-right text-neutral-900">
                -{formatCurrency(stub.medicareTotalPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.medicareTotalPerCheck * periods)}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 text-neutral-800">
              <div className="col-span-6 flex flex-wrap items-center gap-1.5">
                <span>CA SDI (1.4%)</span>
                <span className="rounded bg-rose-50 border border-rose-200 px-1 py-0.5 text-[10px] text-rose-800">
                  Uncapped
                </span>
              </div>
              <div className="col-span-3 text-right text-neutral-900">
                -{formatCurrency(stub.caSdiPerCheck, { decimals: 2 })}
              </div>
              <div className="col-span-3 text-right text-neutral-500">
                -{formatCurrency(stub.caSdiPerCheck * periods)}
              </div>
            </div>
          </div>

          {/* Net Take-Home Banner */}
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-emerald-900">
                  Net Take-Home Pay (Per Check)
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  {formatPercent(netPctOfGross)} of gross paycheck deposited
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-2xl sm:text-3xl font-bold text-emerald-800">
                  {formatCurrency(stub.netPerCheck, { decimals: 2 })}
                </div>
                <div className="text-xs text-emerald-700">
                  {formatCurrency(stub.netPerCheck * periods)}/yr at this stub rate
                </div>
              </div>
            </div>
          </div>

          {(profile.income1099 > 0 || profile.ltcg > 0) && (
            <p className="mt-3 font-sans text-[11px] text-neutral-500">
              Note: Paystub reflects W-2 payroll withholding only. Your non-W-2 income (1099/LTCG)
              is included in Estimator &amp; What-If, Tax Flow, and Rate Curves.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export default memo(PaystubView);
