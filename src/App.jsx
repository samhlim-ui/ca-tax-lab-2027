import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  DEFAULT_PROFILE,
  FILING_STATUSES,
  TAX_CONFIG_2027,
  TAX_YEAR,
} from './data/taxConfig2027.js';
import { calculateTaxes, formatCurrency, formatPercent } from './engine/taxEngine.js';
import CommandDeltaView from './components/CommandDeltaView.jsx';
import SankeyView from './components/SankeyView.jsx';
import CurvesView from './components/CurvesView.jsx';
import PaystubView from './components/PaystubView.jsx';

const STORAGE_KEY = 'ca_tax_lab_2027_profile_v1';

const TABS = [
  { id: 'command', label: 'Estimator & What-If' },
  { id: 'sankey', label: 'Tax Flow' },
  { id: 'curves', label: 'Rate Curves' },
  { id: 'paystub', label: 'Paycheck Stub' },
];

function loadSavedProfile() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      w2: Number.isFinite(Number(parsed.w2)) ? Math.max(0, Number(parsed.w2)) : DEFAULT_PROFILE.w2,
      income1099: Number.isFinite(Number(parsed.income1099))
        ? Math.max(0, Number(parsed.income1099))
        : DEFAULT_PROFILE.income1099,
      ltcg: Number.isFinite(Number(parsed.ltcg))
        ? Math.max(0, Number(parsed.ltcg))
        : DEFAULT_PROFILE.ltcg,
      k401: Number.isFinite(Number(parsed.k401))
        ? Math.max(0, Number(parsed.k401))
        : DEFAULT_PROFILE.k401,
      hsa: Number.isFinite(Number(parsed.hsa))
        ? Math.max(0, Number(parsed.hsa))
        : DEFAULT_PROFILE.hsa,
      ssCapReached: Boolean(parsed.ssCapReached),
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export default function App() {
  const [profile, setProfile] = useState(loadSavedProfile);
  const [activeTab, setActiveTab] = useState('command');
  const latestProfileRef = useRef(profile);
  latestProfileRef.current = profile;

  // Debounced auto-save to localStorage (avoids sync I/O jank during 60fps slider drags)
  useEffect(() => {
    const persist = () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(latestProfileRef.current));
      } catch {
        // Ignore storage quota or private browsing errors
      }
    };

    const timerId = window.setTimeout(persist, 150);
    window.addEventListener('beforeunload', persist);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('beforeunload', persist);
    };
  }, [profile]);

  const updateProfile = useCallback((patch) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetProfile = useCallback(() => {
    setProfile(DEFAULT_PROFILE);
  }, []);

  const taxResult = useMemo(() => calculateTaxes(profile), [profile]);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-neutral-900 flex flex-col">
      {/* Clean White Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-3.5">
          {/* Top Row: Title + Prominent Filing Status + Net Take-Home */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5">
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-neutral-900">
                California + Federal Tax Estimator
              </h1>
              <span className="rounded bg-neutral-100 border border-neutral-200 px-2 py-0.5 font-mono text-xs font-medium text-neutral-700">
                {TAX_YEAR} Tax Year
              </span>
            </div>

            {/* Live Net Take-Home Summary */}
            <div className="flex items-baseline gap-2.5 self-start md:self-auto">
              <span className="text-xs font-medium text-neutral-500">Est. Net Take-Home</span>
              <span className="font-mono text-base sm:text-lg font-bold text-emerald-700 tabular-nums">
                {formatCurrency(taxResult.netTakeHome)}
              </span>
              <span className="font-mono text-xs text-neutral-500 tabular-nums">
                ({formatPercent(taxResult.keepRate)} kept)
              </span>
            </div>
          </div>

          {/* Second Row: Prominent Filing Status Bar + Underline Navigation */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-t border-neutral-100 pt-2.5">
            {/* High-Contrast Filing Status Selector */}
            <div className="flex items-center gap-2.5 pb-1 lg:pb-2 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 shrink-0">
                Filing Status
              </span>
              <div
                className="inline-flex rounded-lg border border-neutral-300 bg-neutral-100 p-0.5"
                role="group"
                aria-label="Filing status"
              >
                {FILING_STATUSES.map((fs) => {
                  const active = profile.filingStatus === fs.id;
                  return (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => updateProfile({ filingStatus: fs.id })}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-neutral-900 text-white shadow-sm'
                          : 'text-neutral-700 hover:text-neutral-950 hover:bg-neutral-200/70'
                      }`}
                    >
                      <span className="hidden md:inline">{fs.label}</span>
                      <span className="md:hidden">{fs.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean Underline Tab Switcher */}
            <nav
              className="flex items-center gap-5 overflow-x-auto -mb-px"
              aria-label="Calculator views"
            >
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-neutral-900 text-neutral-900'
                        : 'border-transparent text-neutral-500 hover:text-neutral-800 hover:border-neutral-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Active View */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6">
        {activeTab === 'command' && (
          <CommandDeltaView
            profile={profile}
            updateProfile={updateProfile}
            resetProfile={resetProfile}
            taxResult={taxResult}
          />
        )}
        {activeTab === 'sankey' && (
          <SankeyView
            profile={profile}
            updateProfile={updateProfile}
            taxResult={taxResult}
          />
        )}
        {activeTab === 'curves' && (
          <CurvesView
            profile={profile}
            updateProfile={updateProfile}
            taxResult={taxResult}
          />
        )}
        {activeTab === 'paystub' && (
          <PaystubView profile={profile} updateProfile={updateProfile} />
        )}
      </main>

      {/* Subtle Footer with Official Baseline Notes */}
      <footer className="border-t border-neutral-200 bg-white py-4 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span>
            Federal: {TAX_CONFIG_2027.sources.federal} · Payroll: SSA $192,300 SS Cap &amp; CA EDD
            1.4% Uncapped SDI
          </span>
          <span>{TAX_CONFIG_2027.sources.california}</span>
        </div>
      </footer>
    </div>
  );
}
