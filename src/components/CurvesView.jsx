import React, { useMemo, useState, useCallback, memo } from 'react';
import {
  generateSweepData,
  formatCurrency,
  formatPercent,
} from '../engine/taxEngine.js';
import { TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import CurrencyInput from './CurrencyInput.jsx';

const MAX_SWEEP = 500000;

function findNextBracketHeadroom(taxableIncome, brackets) {
  for (const b of brackets) {
    if (taxableIncome <= b.max) {
      if (b.max === Infinity) return { nextRate: null, room: Infinity };
      const idx = brackets.indexOf(b);
      const next = brackets[idx + 1];
      return {
        nextRate: next ? next.rate : null,
        room: Math.max(0, b.max - taxableIncome),
      };
    }
  }
  return { nextRate: null, room: Infinity };
}

function findNearestSweepPoint(sweepData, targetIncome) {
  let lo = 0;
  let hi = sweepData.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sweepData[mid].income < targetIncome) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  if (lo > 0) {
    const prevDiff = Math.abs(sweepData[lo - 1].income - targetIncome);
    const currDiff = Math.abs(sweepData[lo].income - targetIncome);
    if (prevDiff <= currDiff) return sweepData[lo - 1];
  }
  return sweepData[lo];
}

function CurvesView({ profile, updateProfile, taxResult }) {
  const [hoverPoint, setHoverPoint] = useState(null);

  const sweepData = useMemo(
    () => generateSweepData(profile, MAX_SWEEP, 5000),
    [profile.filingStatus, profile.income1099, profile.ltcg, profile.k401, profile.hsa]
  );

  const ssCap = TAX_CONFIG_2027.payroll.socialSecurity.wageBaseCap;
  const addlMedThreshold = taxResult.limits.addlMedicareThreshold;

  // Chart geometry
  const svgW = 860;
  const svgH = 360;
  const padL = 56;
  const padR = 26;
  const padT = 34;
  const padB = 44;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxY = 0.6;

  const xScale = (inc) => padL + (Math.min(Math.max(inc, 0), MAX_SWEEP) / MAX_SWEEP) * plotW;
  const yScale = (rate) => padT + plotH - (Math.min(Math.max(rate, 0), maxY) / maxY) * plotH;

  const marginalPath = useMemo(
    () =>
      sweepData
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xScale(pt.income).toFixed(1)} ${yScale(pt.marginalRate).toFixed(1)}`
        )
        .join(' '),
    [sweepData]
  );

  const effectivePath = useMemo(
    () =>
      sweepData
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${xScale(pt.income).toFixed(1)} ${yScale(pt.effectiveRate).toFixed(1)}`
        )
        .join(' '),
    [sweepData]
  );

  const effectiveAreaPath = useMemo(() => {
    if (sweepData.length === 0) return '';
    const baselineY = yScale(0).toFixed(1);
    const firstX = xScale(sweepData[0].income).toFixed(1);
    const lastX = xScale(sweepData[sweepData.length - 1].income).toFixed(1);
    return `${effectivePath} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`;
  }, [effectivePath, sweepData]);

  const clampedW2 = Math.min(taxResult.inputs.w2, MAX_SWEEP);
  const markerX = xScale(clampedW2);
  const markerMarginalY = yScale(taxResult.next1kMarginalRate);
  const markerEffectiveY = yScale(taxResult.effectiveTotalRate);

  const fedHeadroom = useMemo(
    () =>
      findNextBracketHeadroom(
        taxResult.fedOrdinaryTaxable,
        TAX_CONFIG_2027.federal.ordinaryBrackets[taxResult.filingStatus]
      ),
    [taxResult.fedOrdinaryTaxable, taxResult.filingStatus]
  );

  const caHeadroom = useMemo(
    () =>
      findNextBracketHeadroom(
        taxResult.caTaxableIncome,
        TAX_CONFIG_2027.california.brackets[taxResult.filingStatus]
      ),
    [taxResult.caTaxableIncome, taxResult.filingStatus]
  );

  const handleSvgMouseMove = useCallback(
    (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * svgW;
      if (relX < padL || relX > svgW - padR) {
        setHoverPoint((prev) => (prev === null ? prev : null));
        return;
      }
      const targetIncome = ((relX - padL) / plotW) * MAX_SWEEP;
      const nearest = findNearestSweepPoint(sweepData, targetIncome);
      setHoverPoint((prev) => (prev?.income === nearest.income ? prev : nearest));
    },
    [sweepData, plotW]
  );

  const handleSvgClick = useCallback(() => {
    if (hoverPoint) {
      updateProfile({ w2: Math.round(hoverPoint.income / 1000) * 1000 });
    }
  }, [hoverPoint, updateProfile]);

  return (
    <div className="space-y-6">
      {/* Interactive $0-$500k W-2 Sweep Bar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div className="flex flex-wrap items-end gap-3">
            <CurrencyInput
              id="curves-w2-input"
              label="W-2 Salary (Type or Drag Slider)"
              value={profile.w2}
              onChange={(val) => updateProfile({ w2: val })}
              className="w-56"
            />
            {taxResult.inputs.w2 > MAX_SWEEP && (
              <span className="mb-2 rounded bg-amber-50 border border-amber-200 px-2 py-1 font-mono text-[11px] text-amber-800">
                Above $500k chart ceiling
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-2">
              <div className="text-[11px] font-medium text-neutral-500">
                Next-$1k Marginal Rate
              </div>
              <div className="font-mono text-xl font-bold text-blue-800 tabular-nums">
                {formatPercent(taxResult.next1kMarginalRate)}
              </div>
              <div className="font-mono text-[10px] text-neutral-500 tabular-nums">
                Fed {formatPercent(taxResult.next1kBreakdown.fed)} · CA{' '}
                {formatPercent(taxResult.next1kBreakdown.ca)} · FICA/SDI{' '}
                {formatPercent(taxResult.next1kBreakdown.payroll)}
              </div>
            </div>

            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-2">
              <div className="text-[11px] font-medium text-neutral-500">
                Effective Total Rate
              </div>
              <div className="font-mono text-xl font-bold text-emerald-800 tabular-nums">
                {formatPercent(taxResult.effectiveTotalRate)}
              </div>
              <div className="font-mono text-[10px] text-neutral-500 tabular-nums">
                Total Tax {formatCurrency(taxResult.totalTax)}
              </div>
            </div>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={MAX_SWEEP}
          step={1000}
          value={clampedW2}
          aria-label="W-2 income sweep slider"
          onChange={(e) => updateProfile({ w2: Number(e.target.value) })}
          className="tax-slider w-full"
        />
        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-neutral-400">
          <span>$0</span>
          <span>$100k</span>
          <span className="text-amber-700 font-medium">$192.3k SS Cap</span>
          <span>$300k</span>
          <span>$400k</span>
          <span>$500k</span>
        </div>
      </section>

      {/* Light-Mode SVG Rate Curves Chart */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">
              Combined Marginal Rate vs. Effective Total Rate (2027)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Hover to inspect any income level, or click the chart to set your W-2 salary
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-blue-800 font-medium">
              <span className="h-0.5 w-4 bg-blue-700 inline-block" />
              Combined Marginal (Next $1k)
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
              <span className="h-0.5 w-4 bg-emerald-700 inline-block" />
              Effective Total Rate
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[640px] h-auto select-none cursor-crosshair"
            role="img"
            aria-label="2027 Combined Marginal and Effective Tax Rate Curves"
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={() => setHoverPoint(null)}
            onClick={handleSvgClick}
          >
            <defs>
              <linearGradient id="eff-area-grad-light" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#047857" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#047857" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y Labels (0% - 60%) */}
            {[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((rate) => {
              const y = yScale(rate);
              return (
                <g key={`y-${rate}`}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke="#e5e7eb"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-neutral-500 text-[11px] font-mono"
                  >
                    {(rate * 100).toFixed(0)}%
                  </text>
                </g>
              );
            })}

            {/* Vertical X-axis Gridlines & Labels ($0 - $500k) */}
            {[0, 100000, 200000, 300000, 400000, 500000].map((inc) => {
              const x = xScale(inc);
              return (
                <g key={`x-${inc}`}>
                  <line
                    x1={x}
                    x2={x}
                    y1={padT}
                    y2={svgH - padB}
                    stroke="#f3f4f6"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={svgH - padB + 20}
                    textAnchor="middle"
                    className="fill-neutral-500 text-[11px] font-mono"
                  >
                    {inc === 0 ? '$0' : `$${inc / 1000}k`}
                  </text>
                </g>
              );
            })}

            {/* Annotation 1: 2027 Social Security Cap ($192.3k, -6.2% drop) */}
            <g>
              <line
                x1={xScale(ssCap)}
                x2={xScale(ssCap)}
                y1={padT}
                y2={svgH - padB}
                stroke="#b45309"
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
              <rect
                x={xScale(ssCap) - 154}
                y={padT + 6}
                width={148}
                height={22}
                rx={4}
                fill="#fffbeb"
                stroke="#fcd34d"
              />
              <text
                x={xScale(ssCap) - 80}
                y={padT + 20.5}
                textAnchor="middle"
                className="fill-amber-900 text-[10px] font-mono font-semibold"
              >
                SS Cap $192.3k (-6.2%)
              </text>
            </g>

            {/* Annotation 2: Additional Medicare (+0.9%) */}
            <g>
              <line
                x1={xScale(addlMedThreshold)}
                x2={xScale(addlMedThreshold)}
                y1={padT}
                y2={svgH - padB}
                stroke="#be123c"
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
              <rect
                x={xScale(addlMedThreshold) + 6}
                y={padT + 34}
                width={152}
                height={22}
                rx={4}
                fill="#fff1f2"
                stroke="#fda4af"
              />
              <text
                x={xScale(addlMedThreshold) + 82}
                y={padT + 48.5}
                textAnchor="middle"
                className="fill-rose-900 text-[10px] font-mono font-semibold"
              >
                Addl Med ${addlMedThreshold / 1000}k (+0.9%)
              </text>
            </g>

            {/* Effective Rate Area & Curve */}
            <path d={effectiveAreaPath} fill="url(#eff-area-grad-light)" />
            <path
              d={effectivePath}
              fill="none"
              stroke="#047857"
              strokeWidth={2.25}
              strokeLinejoin="round"
            />

            {/* Combined Marginal Rate Curve */}
            <path
              d={marginalPath}
              fill="none"
              stroke="#1d4ed8"
              strokeWidth={2.25}
              strokeLinejoin="round"
            />

            {/* Hover Scrubbing Crosshair */}
            {hoverPoint && (
              <g>
                <line
                  x1={xScale(hoverPoint.income)}
                  x2={xScale(hoverPoint.income)}
                  y1={padT}
                  y2={svgH - padB}
                  stroke="#9ca3af"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <circle
                  cx={xScale(hoverPoint.income)}
                  cy={yScale(hoverPoint.marginalRate)}
                  r={4}
                  fill="#1d4ed8"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <circle
                  cx={xScale(hoverPoint.income)}
                  cy={yScale(hoverPoint.effectiveRate)}
                  r={4}
                  fill="#047857"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Current User W-2 Vertical Ink Marker + Live Dots */}
            <g>
              <line
                x1={markerX}
                x2={markerX}
                y1={padT}
                y2={svgH - padB}
                stroke="#171717"
                strokeWidth={1.5}
              />
              <circle
                cx={markerX}
                cy={markerMarginalY}
                r={5.5}
                fill="#1d4ed8"
                stroke="#ffffff"
                strokeWidth={2}
              />
              <circle
                cx={markerX}
                cy={markerEffectiveY}
                r={5.5}
                fill="#047857"
                stroke="#ffffff"
                strokeWidth={2}
              />
              <rect
                x={Math.min(Math.max(markerX - 38, padL), svgW - padR - 76)}
                y={6}
                width={76}
                height={20}
                rx={4}
                fill="#171717"
              />
              <text
                x={Math.min(Math.max(markerX, padL + 38), svgW - padR - 38)}
                y={19.5}
                textAnchor="middle"
                className="fill-white text-[10.5px] font-mono font-bold"
              >
                {formatCurrency(clampedW2)}
              </text>
            </g>
          </svg>
        </div>

        {/* Hover Readout Strip */}
        <div className="mt-2 min-h-[24px] flex items-center justify-between text-xs text-neutral-500">
          {hoverPoint ? (
            <span className="font-mono text-neutral-800">
              W-2 {formatCurrency(hoverPoint.income)}: Marginal{' '}
              <strong className="text-blue-800">{formatPercent(hoverPoint.marginalRate)}</strong> ·
              Effective{' '}
              <strong className="text-emerald-800">
                {formatPercent(hoverPoint.effectiveRate)}
              </strong>{' '}
              <span className="text-neutral-500">(click to set W-2)</span>
            </span>
          ) : (
            <span>
              The -6.2% marginal drop occurs at the $192,300 Social Security cap while CA SDI
              remains 1.4% uncapped.
            </span>
          )}
        </div>
      </section>

      {/* 3 Diagnostic Cards Below Chart */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            Federal Marginal Bracket
          </div>
          <div className="font-mono text-3xl font-bold text-blue-800 tabular-nums">
            {formatPercent(taxResult.marginalFedOrdinaryRate, 0)}
          </div>
          <p className="mt-2 text-xs text-neutral-600 leading-relaxed">
            Ordinary taxable income:{' '}
            <span className="font-mono font-medium text-neutral-900">
              {formatCurrency(taxResult.fedOrdinaryTaxable)}
            </span>
            .{' '}
            {fedHeadroom.nextRate !== null ? (
              <>
                <span className="font-mono font-medium text-neutral-900">
                  {formatCurrency(fedHeadroom.room)}
                </span>{' '}
                before entering the {formatPercent(fedHeadroom.nextRate, 0)} bracket.
              </>
            ) : (
              'In the top 37% 2027 Federal ordinary bracket.'
            )}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            California Marginal Bracket
          </div>
          <div className="font-mono text-3xl font-bold text-amber-800 tabular-nums">
            {formatPercent(taxResult.marginalCaRate, 1)}
          </div>
          <p className="mt-2 text-xs text-neutral-600 leading-relaxed">
            CA taxable income:{' '}
            <span className="font-mono font-medium text-neutral-900">
              {formatCurrency(taxResult.caTaxableIncome)}
            </span>
            .{' '}
            {caHeadroom.nextRate !== null ? (
              <>
                <span className="font-mono font-medium text-neutral-900">
                  {formatCurrency(caHeadroom.room)}
                </span>{' '}
                before the {formatPercent(caHeadroom.nextRate, 1)} tier.
              </>
            ) : (
              'In the top Form 540 tier (+1% BHST applies over $1M).'
            )}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            2027 Payroll Cliff Status
          </div>
          {taxResult.ssCapReachedByW2 ? (
            <>
              <div className="font-mono text-2xl font-bold text-emerald-800">SS Cap Reached</div>
              <p className="mt-2 text-xs text-neutral-600 leading-relaxed">
                W-2 exceeds the <span className="font-mono text-neutral-900">$192,300</span> 2027
                Social Security cap (-6.2% saved on incremental W-2).{' '}
                <strong className="text-neutral-900">CA SDI stays uncapped at 1.4%</strong>.
              </p>
            </>
          ) : (
            <>
              <div className="font-mono text-2xl font-bold text-neutral-900 tabular-nums">
                {formatCurrency(taxResult.ssCapRemaining)}{' '}
                <span className="text-sm font-normal text-neutral-500">to cap</span>
              </div>
              <p className="mt-2 text-xs text-neutral-600 leading-relaxed">
                Remaining until the <span className="font-mono text-neutral-900">$192,300</span>{' '}
                Social Security cap (-6.2% cliff). Note:{' '}
                <strong className="text-neutral-900">CA SDI stays uncapped at 1.4%</strong> for
                2027.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(CurvesView);
