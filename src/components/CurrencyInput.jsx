import React, { useState, memo } from 'react';

/**
 * Clean light-mode dollar input with comma formatting at rest
 * and instant updates on every keystroke.
 */
function CurrencyInput({
  id,
  label,
  hint,
  value,
  onChange,
  max,
  maxLabel,
  className = '',
}) {
  const [draft, setDraft] = useState(null);

  const formattedAtRest = Number.isFinite(Number(value))
    ? Math.round(Number(value)).toLocaleString('en-US')
    : '0';

  const handleFocus = (e) => {
    setDraft(String(Math.round(Number(value) || 0)));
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
            <label htmlFor={id} className="text-xs font-medium text-neutral-700">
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
              className="text-[11px] font-medium text-blue-700 hover:text-blue-900 hover:underline transition-colors"
              title={`Set to 2027 max ($${max.toLocaleString('en-US')})`}
            >
              {maxLabel}
            </button>
          )}
        </div>
      )}

      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400 select-none">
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
          className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-medium text-neutral-900 tabular-nums shadow-sm hover:border-neutral-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 transition-colors"
        />
      </div>

      {hint && <p className="mt-1 text-[11px] text-neutral-500 leading-snug">{hint}</p>}
    </div>
  );
}

export default memo(CurrencyInput);
