import React, { useState, useMemo, memo } from 'react';
import { formatCurrency, formatPercent } from '../engine/taxEngine.js';
import { TAX_CONFIG_2027 } from '../data/taxConfig2027.js';
import CurrencyInput from './CurrencyInput.jsx';

function formatBracketRange(min, max) {
  const fmt = (n) =>
    n >= 1000000
      ? `$${(n / 1000000).toFixed(2)}M`
      : n >= 1000
        ? `$${Math.round(n).toLocaleString('en-US')}`
        : `$${n}`;
  if (max === Infinity) return `Over ${fmt(min)}`;
  return `${fmt(min)} – ${fmt(max)}`;
}

function SankeyView({ profile, updateProfile, taxResult }) {
  const [hoveredId, setHoveredId] = useState(null);

  const hsaMax = taxResult.limits.hsa;
  const k401Max = TAX_CONFIG_2027.limits.k401;

  // SVG Sankey layout coordinates
  const svgW = 860;
  const svgH = 380;
  const leftX = 148;
  const nodeW = 16;
  const rightX = 576;
  const topPad = 24;
  const bottomPad = 24;
  const usableH = svgH - topPad - bottomPad;
  const gross = taxResult.grossIncome;

  // Memoize bucket definitions and bezier ribbon geometry so hover state never recalculates SVG paths
  const normalizedFlows = useMemo(() => {
    const buckets = [
      {
        id: 'net',
        label: 'Net Take-Home',
        value: taxResult.netTakeHome,
        color: '#047857',
        textClass: 'text-emerald-800',
        badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        detail: `${formatCurrency(taxResult.netTakeHome / 12)}/mo spendable cash after taxes & pre-tax deferrals`,
      },
      {
        id: 'fed',
        label: 'Federal Income Tax',
        value: taxResult.fedTotalIncomeTax,
        color: '#1d4ed8',
        textClass: 'text-blue-800',
        badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
        detail: `Ordinary ${formatCurrency(taxResult.fedOrdinaryTax)} · LTCG ${formatCurrency(taxResult.fedLtcgTax)} · NIIT ${formatCurrency(taxResult.niitTax)}`,
      },
      {
        id: 'ca',
        label: 'California Tax',
        value: taxResult.caTotalIncomeTax,
        color: '#b45309',
        textClass: 'text-amber-800',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
        detail: `Form 540 after ${formatCurrency(taxResult.caExemptionCredit)} credit${taxResult.effectiveHsa > 0 ? ` · +${formatCurrency(taxResult.effectiveHsa)} HSA add-back` : ''}`,
      },
      {
        id: 'payroll',
        label: 'FICA + CA SDI (1.4%)',
        value: taxResult.totalPayrollTax,
        color: '#be123c',
        textClass: 'text-rose-800',
        badgeClass: 'bg-rose-50 text-rose-900 border-rose-200',
        detail: `SS ${formatCurrency(taxResult.ssTaxW2)} · Med ${formatCurrency(taxResult.medicareTaxW2 + taxResult.addlMedicareTax)} · SE ${formatCurrency(taxResult.seTax)} · CA SDI ${formatCurrency(taxResult.caSdiTax)}`,
      },
      {
        id: 'pretax',
        label: 'Pre-Tax (401k + HSA)',
        value: taxResult.preTaxTotal,
        color: '#4f46e5',
        textClass: 'text-indigo-800',
        badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
        detail: `401(k) ${formatCurrency(taxResult.effectiveK401)} · HSA ${formatCurrency(taxResult.effectiveHsa)} (Federal pre-tax only)`,
      },
    ];

    const rightGap = 18;
    const totalRightGaps = rightGap * (buckets.length - 1);
    const availRightH = usableH - totalRightGaps;

    let leftCursor = topPad;
    let rightCursor = topPad;

    const flows = buckets.map((b) => {
      const share = gross > 0 ? b.value / gross : 0;
      const leftH = share * usableH;
      const rawRightH = share * availRightH;
      const rightH = b.value > 0 ? Math.max(30, rawRightH) : 22;

      const item = {
        ...b,
        share,
        leftY0: leftCursor,
        leftY1: leftCursor + leftH,
        rightY0: rightCursor,
        rightY1: rightCursor + rightH,
      };
      leftCursor += leftH;
      rightCursor += rightH + rightGap;
      return item;
    });

    const maxRightY = flows.length > 0 ? flows[flows.length - 1].rightY1 : topPad;
    const rightScale =
      maxRightY > svgH - bottomPad ? (svgH - bottomPad - topPad) / (maxRightY - topPad) : 1;

    return flows.map((f) => {
      const r0 = topPad + (f.rightY0 - topPad) * rightScale;
      const r1 = topPad + (f.rightY1 - topPad) * rightScale;
      const x0 = leftX + nodeW;
      const x1 = rightX;
      const c1x = x0 + (x1 - x0) * 0.45;
      const c2x = x0 + (x1 - x0) * 0.55;

      const path = `M ${x0} ${f.leftY0} C ${c1x} ${f.leftY0}, ${c2x} ${r0}, ${x1} ${r0} L ${x1} ${r1} C ${c2x} ${r1}, ${c1x} ${f.leftY1}, ${x0} ${f.leftY1} Z`;
      return { ...f, rightY0: r0, rightY1: r1, path };
    });
  }, [taxResult, gross, usableH]);

  const activeBucket = normalizedFlows.find((f) => f.id === hoveredId) || null;

  return (
    <div className="space-y-6">
      {/* Compact 5-Field Inline Input Bar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <CurrencyInput
            id="sankey-w2"
            label="W-2 Wages"
            value={profile.w2}
            onChange={(val) => updateProfile({ w2: val })}
          />
          <CurrencyInput
            id="sankey-1099"
            label="1099 / SE Income"
            value={profile.income1099}
            onChange={(val) => updateProfile({ income1099: val })}
          />
          <CurrencyInput
            id="sankey-ltcg"
            label="Long-Term Cap Gains"
            value={profile.ltcg}
            onChange={(val) => updateProfile({ ltcg: val })}
          />
          <CurrencyInput
            id="sankey-401k"
            label="401(k) Pre-Tax"
            value={profile.k401}
            max={k401Max}
            maxLabel="Max $25.5k"
            onChange={(val) => updateProfile({ k401: val })}
          />
          <CurrencyInput
            id="sankey-hsa"
            label="HSA (CA Adds Back)"
            value={profile.hsa}
            max={hsaMax}
            maxLabel={`Max $${hsaMax / 1000}k`}
            onChange={(val) => updateProfile({ hsa: val })}
          />
        </div>
      </section>

      {/* Interactive Custom SVG Sankey Diagram */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">2027 Gross Income Flow</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Hover any ribbon or category below to inspect exact amounts and percentages
            </p>
          </div>
          {activeBucket ? (
            <div
              className={`inline-flex flex-wrap items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${activeBucket.badgeClass}`}
            >
              <span className="font-semibold">{activeBucket.label}:</span>
              <span className="font-mono font-bold tabular-nums">
                {formatCurrency(activeBucket.value)} ({formatPercent(activeBucket.share)})
              </span>
              <span className="hidden md:inline opacity-80">· {activeBucket.detail}</span>
            </div>
          ) : (
            <div className="text-xs font-mono text-neutral-600 tabular-nums">
              Gross:{' '}
              <span className="text-neutral-900 font-semibold">{formatCurrency(gross)}</span> ·
              Effective Tax:{' '}
              <span className="text-neutral-900 font-semibold">
                {formatPercent(taxResult.effectiveTotalRate)}
              </span>
            </div>
          )}
        </div>

        {gross <= 0 ? (
          <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 text-sm text-neutral-500">
            Enter W-2, 1099, or LTCG income above to view your 2027 tax flow.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full min-w-[640px] h-auto select-none"
              role="img"
              aria-label="2027 Tax Flow Sankey Diagram"
              onMouseLeave={() => setHoveredId(null)}
            >
              <defs>
                {normalizedFlows.map((f) => (
                  <linearGradient
                    key={f.id}
                    id={`grad-${f.id}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor="#64748b" stopOpacity="0.24" />
                    <stop offset="35%" stopColor={f.color} stopOpacity="0.34" />
                    <stop offset="100%" stopColor={f.color} stopOpacity="0.58" />
                  </linearGradient>
                ))}
              </defs>

              {/* Left Gross Income Bar */}
              <rect
                x={leftX}
                y={topPad}
                width={nodeW}
                height={usableH}
                rx={4}
                fill="#171717"
              />
              <text
                x={leftX - 12}
                y={topPad + usableH / 2 - 10}
                textAnchor="end"
                className="fill-neutral-500 text-[12px] font-medium"
              >
                Gross Income
              </text>
              <text
                x={leftX - 12}
                y={topPad + usableH / 2 + 12}
                textAnchor="end"
                className="fill-neutral-900 text-[18px] font-bold font-mono"
              >
                {formatCurrency(gross)}
              </text>

              {/* Bezier Ribbons */}
              {normalizedFlows.map((f) => {
                const isDimmed = hoveredId !== null && hoveredId !== f.id;
                const isHighlighted = hoveredId === f.id;
                if (f.value <= 0) return null;
                return (
                  <path
                    key={`ribbon-${f.id}`}
                    d={f.path}
                    fill={`url(#grad-${f.id})`}
                    stroke={isHighlighted ? f.color : 'transparent'}
                    strokeWidth={isHighlighted ? 1.5 : 0}
                    opacity={isDimmed ? 0.14 : isHighlighted ? 0.95 : 0.78}
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredId(f.id)}
                    onClick={() => setHoveredId((prev) => (prev === f.id ? null : f.id))}
                  />
                );
              })}

              {/* Right Bucket Nodes & Labels */}
              {normalizedFlows.map((f) => {
                const isDimmed = hoveredId !== null && hoveredId !== f.id;
                const midY = (f.rightY0 + f.rightY1) / 2;
                const h = Math.max(4, f.rightY1 - f.rightY0);
                return (
                  <g
                    key={`node-${f.id}`}
                    opacity={isDimmed ? 0.3 : 1}
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredId(f.id)}
                    onClick={() => setHoveredId((prev) => (prev === f.id ? null : f.id))}
                  >
                    <rect
                      x={rightX}
                      y={f.rightY0}
                      width={nodeW}
                      height={h}
                      rx={3}
                      fill={f.color}
                    />
                    <text
                      x={rightX + nodeW + 12}
                      y={midY - 3}
                      className="fill-neutral-900 text-[12.5px] font-semibold"
                    >
                      {f.label}
                    </text>
                    <text
                      x={rightX + nodeW + 12}
                      y={midY + 13}
                      className="fill-neutral-500 text-[11.5px] font-mono"
                    >
                      {formatCurrency(f.value)} · {formatPercent(f.share)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Bucket Summary Strip */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {normalizedFlows.map((f) => {
            const active = hoveredId === f.id;
            return (
              <button
                key={`pill-${f.id}`}
                type="button"
                onMouseEnter={() => setHoveredId(f.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setHoveredId((prev) => (prev === f.id ? null : f.id))}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-neutral-400 bg-neutral-100'
                    : 'border-neutral-200 bg-neutral-50/70 hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] leading-snug text-neutral-600">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <span>{f.label}</span>
                </div>
                <div className={`mt-1 font-mono text-sm font-bold tabular-nums ${f.textClass}`}>
                  {formatCurrency(f.value)}
                </div>
                <div className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {formatPercent(f.share)}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Side-by-Side Bracket Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Federal Ordinary Brackets (2027) */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-neutral-100 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">
                Federal Ordinary Brackets (2027)
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Std Ded {formatCurrency(taxResult.fedStdDeduction)} · Ordinary Taxable{' '}
                {formatCurrency(taxResult.fedOrdinaryTaxable)}
              </p>
            </div>
            <span className="rounded bg-blue-50 border border-blue-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-800">
              {formatPercent(taxResult.marginalFedOrdinaryRate, 0)} top
            </span>
          </div>

          <div className="space-y-3">
            {taxResult.fedOrdinarySlices.map((s) => (
              <div key={`fed-${s.rate}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-10 rounded px-1.5 py-0.5 text-center font-mono font-semibold ${
                        s.taxableInBracket > 0
                          ? 'bg-blue-50 text-blue-800 border border-blue-200/80'
                          : 'bg-neutral-100 text-neutral-400'
                      }`}
                    >
                      {(s.rate * 100).toFixed(0)}%
                    </span>
                    <span className="font-mono text-neutral-600">
                      {formatBracketRange(s.min, s.max)}
                    </span>
                  </div>
                  <div className="font-mono text-right tabular-nums">
                    <span
                      className={
                        s.taxableInBracket > 0
                          ? 'text-neutral-900 font-semibold'
                          : 'text-neutral-400'
                      }
                    >
                      {formatCurrency(s.taxableInBracket)}
                    </span>
                    <span className="text-neutral-500 ml-2">
                      ({formatCurrency(s.taxInBracket)})
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      s.isActive ? 'bg-blue-700' : 'bg-blue-500/80'
                    }`}
                    style={{ width: `${s.fillPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3.5 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
            <span>
              Stacked LTCG Tax:{' '}
              <strong className="font-mono text-neutral-900">
                {formatCurrency(taxResult.fedLtcgTax)}
              </strong>{' '}
              · NIIT (3.8%):{' '}
              <strong className="font-mono text-neutral-900">
                {formatCurrency(taxResult.niitTax)}
              </strong>
            </span>
            <span className="font-mono font-semibold text-blue-800">
              Total Fed: {formatCurrency(taxResult.fedTotalIncomeTax)}
            </span>
          </div>
        </section>

        {/* California Form 540 Brackets */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-neutral-100 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">
                California Form 540 Brackets
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Std Ded {formatCurrency(taxResult.caStdDeduction)} · CA Taxable{' '}
                {formatCurrency(taxResult.caTaxableIncome)} (LTCG taxed as ordinary)
              </p>
            </div>
            <span className="rounded bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-800">
              {formatPercent(taxResult.marginalCaRate, 1)} top
            </span>
          </div>

          <div className="space-y-2.5">
            {taxResult.caSlices.map((s) => (
              <div key={`ca-${s.rate}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-11 rounded px-1.5 py-0.5 text-center font-mono font-semibold ${
                        s.taxableInBracket > 0
                          ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                          : 'bg-neutral-100 text-neutral-400'
                      }`}
                    >
                      {(s.rate * 100).toFixed(s.rate >= 0.09 ? 1 : 0)}%
                    </span>
                    <span className="font-mono text-neutral-600">
                      {formatBracketRange(s.min, s.max)}
                    </span>
                  </div>
                  <div className="font-mono text-right tabular-nums">
                    <span
                      className={
                        s.taxableInBracket > 0
                          ? 'text-neutral-900 font-semibold'
                          : 'text-neutral-400'
                      }
                    >
                      {formatCurrency(s.taxableInBracket)}
                    </span>
                    <span className="text-neutral-500 ml-2">
                      ({formatCurrency(s.taxInBracket)})
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      s.isActive ? 'bg-amber-600' : 'bg-amber-500/80'
                    }`}
                    style={{ width: `${s.fillPct}%` }}
                  />
                </div>
              </div>
            ))}

            {/* 1% Behavioral Health Services Tax over $1M */}
            <div className="pt-1 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block w-11 rounded px-1.5 py-0.5 text-center font-mono font-semibold ${
                    taxResult.caBhstTax > 0
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : 'bg-neutral-100 text-neutral-400'
                  }`}
                >
                  +1%
                </span>
                <span className="font-mono text-neutral-600">
                  Behavioral Health Surcharge (&gt;$1.00M)
                </span>
              </div>
              <div className="font-mono text-right tabular-nums">
                <span
                  className={
                    taxResult.caBhstTax > 0 ? 'text-rose-800 font-semibold' : 'text-neutral-400'
                  }
                >
                  {formatCurrency(Math.max(0, taxResult.caTaxableIncome - 1000000))}
                </span>
                <span className="text-neutral-500 ml-2">
                  ({formatCurrency(taxResult.caBhstTax)})
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
            <span>
              Exemption Credit:{' '}
              <strong className="font-mono text-emerald-700">
                -{formatCurrency(taxResult.caExemptionCredit)}
              </strong>
              {taxResult.effectiveHsa > 0 && (
                <>
                  {' '}
                  · HSA Add-Back:{' '}
                  <strong className="font-mono text-amber-800">
                    +{formatCurrency(taxResult.effectiveHsa)}
                  </strong>
                </>
              )}
            </span>
            <span className="font-mono font-semibold text-amber-800">
              Total CA: {formatCurrency(taxResult.caTotalIncomeTax)}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

export default memo(SankeyView);
