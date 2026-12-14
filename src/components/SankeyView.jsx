import React, { useState, useMemo, memo } from 'react';
import { formatCurrency, formatPercent } from '../engine/taxEngine.js';
import { TAX_CONFIG_2027 } from '../data/taxConfig2027.js';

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

  const handleFieldChange = (field, raw) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parsed = cleaned === '' ? 0 : Math.max(0, Math.round(Number(cleaned) || 0));
    updateProfile({ [field]: parsed });
  };

  // SVG Sankey layout coordinates
  const svgW = 860;
  const svgH = 380;
  const leftX = 148;
  const nodeW = 18;
  const rightX = 580;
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
        color: '#10b981',
        textClass: 'text-emerald-400',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        detail: `${formatCurrency(taxResult.netTakeHome / 12)}/mo spendable cash after all taxes & pre-tax deferrals`,
      },
      {
        id: 'fed',
        label: 'Federal Income Tax',
        value: taxResult.fedTotalIncomeTax,
        color: '#38bdf8',
        textClass: 'text-sky-400',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        detail: `Ordinary ${formatCurrency(taxResult.fedOrdinaryTax)} · LTCG ${formatCurrency(taxResult.fedLtcgTax)} · NIIT ${formatCurrency(taxResult.niitTax)}`,
      },
      {
        id: 'ca',
        label: 'California Tax',
        value: taxResult.caTotalIncomeTax,
        color: '#f59e0b',
        textClass: 'text-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        detail: `Form 540 after ${formatCurrency(taxResult.caExemptionCredit)} credit${taxResult.effectiveHsa > 0 ? ` · +${formatCurrency(taxResult.effectiveHsa)} HSA add-back` : ''}`,
      },
      {
        id: 'payroll',
        label: 'FICA + CA SDI (1.4%)',
        value: taxResult.totalPayrollTax,
        color: '#f43f5e',
        textClass: 'text-rose-400',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        detail: `SS ${formatCurrency(taxResult.ssTaxW2)} · Med ${formatCurrency(taxResult.medicareTaxW2 + taxResult.addlMedicareTax)} · SE ${formatCurrency(taxResult.seTax)} · CA SDI ${formatCurrency(taxResult.caSdiTax)}`,
      },
      {
        id: 'pretax',
        label: 'Pre-Tax (401k + HSA)',
        value: taxResult.preTaxTotal,
        color: '#a78bfa',
        textClass: 'text-violet-400',
        badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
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
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="sankey-w2" className="block text-[11px] font-medium text-slate-400 mb-1">
              W-2 Wages
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="sankey-w2"
                type="number"
                min={0}
                step={1000}
                value={profile.w2}
                onChange={(e) => handleFieldChange('w2', e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sankey-1099" className="block text-[11px] font-medium text-slate-400 mb-1">
              1099 / SE Income
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="sankey-1099"
                type="number"
                min={0}
                step={1000}
                value={profile.income1099}
                onChange={(e) => handleFieldChange('income1099', e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sankey-ltcg" className="block text-[11px] font-medium text-slate-400 mb-1">
              Long-Term Cap Gains
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="sankey-ltcg"
                type="number"
                min={0}
                step={1000}
                value={profile.ltcg}
                onChange={(e) => handleFieldChange('ltcg', e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sankey-401k" className="block text-[11px] font-medium text-slate-400 mb-1">
              401(k) <span className="text-slate-500">(Max $25.5k)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="sankey-401k"
                type="number"
                min={0}
                max={k401Max}
                step={500}
                value={profile.k401}
                onChange={(e) => handleFieldChange('k401', e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="sankey-hsa" className="block text-[11px] font-medium text-slate-400 mb-1">
              HSA <span className="text-amber-400/90">(CA Adds Back · Max ${hsaMax / 1000}k)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                $
              </span>
              <input
                id="sankey-hsa"
                type="number"
                min={0}
                max={hsaMax}
                step={250}
                value={profile.hsa}
                onChange={(e) => handleFieldChange('hsa', e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pl-7 pr-3 font-mono text-sm text-slate-100 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Custom SVG Sankey Diagram */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              2027 Gross Income Tax Flow
            </h2>
            <p className="text-xs text-slate-400">
              Hover any ribbon or bucket to isolate exact dollar flows and percentages
            </p>
          </div>
          {activeBucket ? (
            <div
              className={`inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${activeBucket.badgeClass}`}
            >
              <span className="font-semibold">{activeBucket.label}:</span>
              <span className="font-mono font-bold">
                {formatCurrency(activeBucket.value)} ({formatPercent(activeBucket.share)})
              </span>
              <span className="hidden md:inline text-slate-300/80">· {activeBucket.detail}</span>
            </div>
          ) : (
            <div className="text-xs font-mono text-slate-400">
              Total Gross:{' '}
              <span className="text-slate-100 font-semibold">{formatCurrency(gross)}</span> ·
              Effective Tax:{' '}
              <span className="text-sky-300 font-semibold">
                {formatPercent(taxResult.effectiveTotalRate)}
              </span>
            </div>
          )}
        </div>

        {gross <= 0 ? (
          <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 text-sm text-slate-500">
            Enter W-2, 1099, or LTCG income above to visualize your 2027 tax flow.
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
                    <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.45" />
                    <stop offset="35%" stopColor={f.color} stopOpacity="0.55" />
                    <stop offset="100%" stopColor={f.color} stopOpacity="0.82" />
                  </linearGradient>
                ))}
              </defs>

              {/* Left Gross Income Node */}
              <rect
                x={leftX}
                y={topPad}
                width={nodeW}
                height={usableH}
                rx={6}
                fill="#cbd5e1"
              />
              <text
                x={leftX - 12}
                y={topPad + usableH / 2 - 10}
                textAnchor="end"
                className="fill-slate-400 text-[12px] font-medium"
              >
                Gross Income
              </text>
              <text
                x={leftX - 12}
                y={topPad + usableH / 2 + 12}
                textAnchor="end"
                className="fill-slate-100 text-[18px] font-bold font-mono"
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
                    opacity={isDimmed ? 0.16 : isHighlighted ? 0.98 : 0.78}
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
                    opacity={isDimmed ? 0.35 : 1}
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredId(f.id)}
                    onClick={() => setHoveredId((prev) => (prev === f.id ? null : f.id))}
                  >
                    <rect
                      x={rightX}
                      y={f.rightY0}
                      width={nodeW}
                      height={h}
                      rx={4}
                      fill={f.color}
                    />
                    <text
                      x={rightX + nodeW + 12}
                      y={midY - 3}
                      className="fill-slate-200 text-[12.5px] font-semibold"
                    >
                      {f.label}
                    </text>
                    <text
                      x={rightX + nodeW + 12}
                      y={midY + 13}
                      className="fill-slate-400 text-[11.5px] font-mono"
                    >
                      {formatCurrency(f.value)} · {formatPercent(f.share)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Quick Bucket Legend Strip (useful on mobile & click-select) */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {normalizedFlows.map((f) => {
            const active = hoveredId === f.id;
            return (
              <button
                key={`pill-${f.id}`}
                type="button"
                onMouseEnter={() => setHoveredId(f.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setHoveredId((prev) => (prev === f.id ? null : f.id))}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? 'border-slate-500 bg-slate-800/90'
                    : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] leading-snug text-slate-300">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <span>{f.label}</span>
                </div>
                <div className={`mt-1 font-mono text-sm font-bold ${f.textClass}`}>
                  {formatCurrency(f.value)}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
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
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-sky-300 uppercase tracking-wider">
                Federal Ordinary Brackets (2027)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                IRS Rev. Proc. 2026-35 · Std Ded {formatCurrency(taxResult.fedStdDeduction)} ·
                Ordinary Taxable {formatCurrency(taxResult.fedOrdinaryTaxable)}
              </p>
            </div>
            <span className="rounded-lg bg-sky-500/15 border border-sky-500/30 px-2.5 py-1 font-mono text-xs font-bold text-sky-300">
              {formatPercent(taxResult.marginalFedOrdinaryRate, 0)} top
            </span>
          </div>

          <div className="space-y-3">
            {taxResult.fedOrdinarySlices.map((s) => (
              <div key={`fed-${s.rate}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-11 rounded px-1.5 py-0.5 text-center font-mono font-bold ${
                        s.taxableInBracket > 0
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {(s.rate * 100).toFixed(0)}%
                    </span>
                    <span className="font-mono text-slate-400">
                      {formatBracketRange(s.min, s.max)}
                    </span>
                  </div>
                  <div className="font-mono text-right">
                    <span
                      className={
                        s.taxableInBracket > 0 ? 'text-slate-200 font-semibold' : 'text-slate-600'
                      }
                    >
                      {formatCurrency(s.taxableInBracket)}
                    </span>
                    <span className="text-slate-500 ml-2">
                      ({formatCurrency(s.taxInBracket)})
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      s.isActive ? 'bg-sky-400' : 'bg-sky-500/70'
                    }`}
                    style={{ width: `${s.fillPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Stacked LTCG Tax:{' '}
              <strong className="font-mono text-slate-200">
                {formatCurrency(taxResult.fedLtcgTax)}
              </strong>{' '}
              · NIIT (3.8%):{' '}
              <strong className="font-mono text-slate-200">
                {formatCurrency(taxResult.niitTax)}
              </strong>
            </span>
            <span className="font-mono font-semibold text-sky-300">
              Total Fed: {formatCurrency(taxResult.fedTotalIncomeTax)}
            </span>
          </div>
        </section>

        {/* California Form 540 Brackets */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                California Form 540 Brackets
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Std Ded {formatCurrency(taxResult.caStdDeduction)} · CA Taxable{' '}
                {formatCurrency(taxResult.caTaxableIncome)} (LTCG taxed as ordinary)
              </p>
            </div>
            <span className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
              {formatPercent(taxResult.marginalCaRate, 1)} top
            </span>
          </div>

          <div className="space-y-2.5">
            {taxResult.caSlices.map((s) => (
              <div key={`ca-${s.rate}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-12 rounded px-1.5 py-0.5 text-center font-mono font-bold ${
                        s.taxableInBracket > 0
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {(s.rate * 100).toFixed(s.rate >= 0.09 ? 1 : 0)}%
                    </span>
                    <span className="font-mono text-slate-400">
                      {formatBracketRange(s.min, s.max)}
                    </span>
                  </div>
                  <div className="font-mono text-right">
                    <span
                      className={
                        s.taxableInBracket > 0 ? 'text-slate-200 font-semibold' : 'text-slate-600'
                      }
                    >
                      {formatCurrency(s.taxableInBracket)}
                    </span>
                    <span className="text-slate-500 ml-2">
                      ({formatCurrency(s.taxInBracket)})
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      s.isActive ? 'bg-amber-400' : 'bg-amber-500/70'
                    }`}
                    style={{ width: `${s.fillPct}%` }}
                  />
                </div>
              </div>
            ))}

            {/* 1% Behavioral Health Services Tax over $1M */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block w-12 rounded px-1.5 py-0.5 text-center font-mono font-bold ${
                      taxResult.caBhstTax > 0
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    +1%
                  </span>
                  <span className="font-mono text-slate-400">
                    Behavioral Health Surcharge (&gt;$1.00M)
                  </span>
                </div>
                <div className="font-mono text-right">
                  <span
                    className={
                      taxResult.caBhstTax > 0 ? 'text-rose-300 font-semibold' : 'text-slate-600'
                    }
                  >
                    {formatCurrency(Math.max(0, taxResult.caTaxableIncome - 1000000))}
                  </span>
                  <span className="text-slate-500 ml-2">
                    ({formatCurrency(taxResult.caBhstTax)})
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Exemption Credit:{' '}
              <strong className="font-mono text-emerald-300">
                -{formatCurrency(taxResult.caExemptionCredit)}
              </strong>
              {taxResult.effectiveHsa > 0 && (
                <>
                  {' '}
                  · HSA Add-Back:{' '}
                  <strong className="font-mono text-amber-300">
                    +{formatCurrency(taxResult.effectiveHsa)}
                  </strong>
                </>
              )}
            </span>
            <span className="font-mono font-semibold text-amber-300">
              Total CA: {formatCurrency(taxResult.caTotalIncomeTax)}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

export default memo(SankeyView);
