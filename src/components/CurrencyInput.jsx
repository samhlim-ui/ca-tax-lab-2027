import React, { useState, memo } from 'react';

/**
 * Clean, immediately intuitive dollar input with comma formatting at rest
 * and lag-free live updates on every keystroke.
 */
function CurrencyInput({
  id,
  label,
  hint,
  value,
  onChange,
  max,
  maxLabel,
  accentClass = 'focus:border-sky-400 focus:ring-sky-500/25',
  className = '',
}) {
  const [draft, setDraft] = useState(null);

  const formattedAtRest = Number.isFinite(Number(value))
    ? Math.round(Number(value)).toLocaleString('en-US')
    : '0';

  const handleFocus = (e) => {
    setDraft(String(Math.round(Number(value) || 0)));
    // Select all so user can immediately type a new number without backspacing
    window.requestAnimationFrame(() => e.target.select());
  };

  const handleChange = (e) => {
    const raw = e.target.value;
    setDraft(raw);
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (cleaned === '') {
      onChange(0);
      return;
    }
    let parsed = Math.max(0, Math.round(Number(cleaned) || 0));
    if (typeof max === 'number') {
      parsed = Math.min(parsed, max);
    }
    onChange(parsed);
  };

  const handleBlur = () => {
    setDraft(null);
  };

  return (
    <div className={className}>
      {(label || maxLabel) && (
        <div className="flex items-center justify-between gap-1.5 mb-1.5">
          {label && (
            <label htmlFor={id} className="text-xs font-semibold text-slate-200">
              {label}
            </label>
          )}
          {typeof max === 'number' && maxLabel && (
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                onChange(max);
              }}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-300 hover:border-sky-500/50 hover:bg-sky-500/15 transition-colors"
              title={`Set to 2027 max (${max.toLocaleString('en-US')})`}
            >
              {maxLabel}
            </button>
          )}
        </div>
      )}

      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-400">
          $
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={draft !== null ? draft : formattedAtRest}
          onFocus={handleFocus}
          onChange={handleChange}
          onBlur={handleBlur}
          className={`w-full rounded-xl border border-slate-600/90 bg-slate-950 py-2.5 pl-7 pr-3 font-mono text-sm font-semibold text-slate-50 shadow-inner placeholder-slate-500 hover:border-slate-500 focus:outline-none focus:ring-2 transition-all ${accentClass}`}
        />
      </div>

      {hint && <p className="mt-1 text-[11px] text-slate-400 leading-tight">{hint}</p>}
    </div>
  );
}

export default memo(CurrencyInput);
