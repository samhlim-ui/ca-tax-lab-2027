# AGENTS.md — 2027 California + Federal Tax Estimator UX Lab

This file documents the architecture, tax rules, and build/deploy conventions for future Antigravity sessions.

## Architecture Overview

- **Tax Year Lock:** Strictly locked to **Tax Year 2027** (no multi-year selector).
- **Single Source of Truth (`src/data/taxConfig2027.js`):**
  - Holds all 2027 Federal (IRS Rev. Proc. 2026-35), Payroll (SSA `$192,300` SS cap + CA EDD `1.4%` uncapped SDI), and California Form 540 (2026 official FTB baseline; 2027 indexing releases Oct 2027) constants, limits, and schedules.
  - When California FTB publishes indexed 2027 brackets in October 2027, **only `src/data/taxConfig2027.js` needs to be edited**.
- **Pure Calculation Engine (`src/engine/taxEngine.js`):**
  - Pure JavaScript with **zero React imports**.
  - Exports `calculateTaxes(profile)`, `generateSweepData(profile, maxIncome = 500000, step = 10000)`, `calculatePaystub(profile)`, and formatting helpers.
  - Enforces California non-conformity rules:
    1. Long-Term Capital Gains are taxed as ordinary income in California (no preferential rate).
    2. California does not conform to federal HSA deductions (HSA contributions are added back into CA AGI).
  - Computes Next-$1,000 Combined Marginal Rate via finite difference (`+$1,000` W-2 delta).
- **Global Shell & State (`src/App.jsx`):**
  - Persists user profile (`filingStatus`, `w2`, `income1099`, `ltcg`, `k401`, `hsa`, `payFrequency`, `ssCapReached`) to `localStorage` (`ca_tax_lab_2027_profile_v1`).
  - Sticky header with 2027 Tax Year badge, Filing Status segmented toggle (`Single` / `MFJ` / `HoH`), live Net Take-Home summary, and 4-tab switcher.
- **Modular UX Views (`src/components/`):**
  - `CommandDeltaView.jsx` (default tab): Keyboard-first shorthand command bar (`w2 240k`, `ltcg 50k`, `1099 20k`, `401k 25500`, `hsa 4500`, `mfj`, `single`, `hoh`, `reset`) + Locked 2027 Baseline vs. Isolated What-If Move delta calculator.
  - `SankeyView.jsx`: Compact 5-field inline bar, custom SVG bezier Sankey flow across 5 color-coded buckets with hover isolation, and side-by-side Federal & CA bracket progress-bar cards.
  - `CurvesView.jsx`: `$0–$500k` W-2 sweep slider, custom SVG marginal vs. effective rate curve with `$192.3k` SS cap (`-6.2%`) and Additional Medicare (`+0.9%`) annotations, live white marker, and 3 diagnostic cards.
  - `PaystubView.jsx`: Bi-directionally synced Annual W-2 / Gross Per Check controls, `$` vs `%` 401(k) toggle with `$25,500` progress bar, YTD SS cap checkbox, and monospace California Earnings Statement.

## Build & Deployment Rules

- **Local Development:** `npm install` then `npm run dev`
- **Production Build:** `npm run build` (outputs to `./dist`)
- **Relative Asset Base:** `vite.config.js` must keep `base: './'` so assets resolve properly under any GitHub Pages repository path (`https://<username>.github.io/<repo>/`).
- **Automated Deployment:** `.github/workflows/deploy.yml` builds on every push to `main` (and `workflow_dispatch`) using Node 20 and deploys `./dist` via GitHub Actions Pages (`actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`).
- **Keep `package-lock.json` committed:** The workflow uses `npm ci` with npm caching, so ensure `package-lock.json` stays up to date whenever dependencies change.
