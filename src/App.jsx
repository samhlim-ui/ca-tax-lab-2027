import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Terminal,
  GitBranch,
  LineChart,
  Receipt,
  Scale,
} from 'lucide-react';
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
  { id: 'command', label: 'Estimator & What-If', icon: Terminal },
  { id: 'sankey', label: 'Tax Flow (Sankey)', icon: GitBranch },
  { id: 'curves', label: 'Rate Curves & Cliffs', icon: LineChart },
  { id: 'paystub', label: 'Paycheck Stub', icon: Receipt },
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3">
          {/* Top Row: Brand + 2027 Badge + Filing Status Toggle + Live Net Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-100">
                    CA + Federal Tax UX Lab
                  </h1>
                  <span className="inline-flex items-center rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300">
                    {TAX_YEAR} Tax Year
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-400">
                  {TAX_CONFIG_2027.sources.california}
                </p>
              </div>
            </div>

            {/* Filing Status Segmented Toggle */}
            <div
              className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1"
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
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-sky-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {fs.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Live Net Take-Home Summary */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-1.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Net Take-Home
                </div>
                <div className="font-mono text-sm sm:text-base font-bold text-emerald-400">
                  {formatCurrency(taxResult.netTakeHome)}
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                {formatPercent(taxResult.keepRate)} kept
              </span>
            </div>
          </div>

          {/* 4-Tab Switcher */}
          <nav
            className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5"
            aria-label="UX Paradigm Switcher"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border ${
                    active
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                      : 'border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Active UX View */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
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
      <footer className="border-t border-slate-900 bg-slate-950 py-4 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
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
