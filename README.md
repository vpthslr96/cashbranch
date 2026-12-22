# CashBranch

**100% local-first, multi-currency personal cash-flow simulator and "What-If" scenario branching PWA.**

> Все данные хранятся исключительно в вашем браузере (`IndexedDB`). Никаких облаков, банковских логинов и подписок.

## Features / Возможности
- **Git-branches for your money:** Clone your baseline financial plan into unlimited "What-If" branches, override flow amounts in-branch, and compare trajectories side by side.
- **Day-by-day Cash-Flow & Long-Term Projection:** `3m / 1y / 2y / 5y / 10y` horizons with **Safe-to-Spend**, **Lowest Point / Cash Gap**, **Runway**, and **Financial Goals**.
- **Loan / Mortgage / Installment Constructor:** Annuity & differentiated schedules, down payment, and early repayment savings calculator.
- **Multi-Currency + FX Impact:** Native `BYN / USD / EUR / RUB / USDT` (+ custom currencies), live rate refresh via `open.er-api.com`, and ±10% FX sensitivity analysis.
- **100% Local Bank Statement Parser (CSV / TSV / PDF):** Auto-detects `UTF-8` / `Windows-1251`, extracts recurring payments, estimates everyday living buffer, and calibrates account balances in memory.
- **Plan vs Actual Snapshots:** Capture balance snapshots over time and compare actual progress against your baseline trajectory.
- **Offline PWA + AES-256-GCM Encrypted Backups:** Installable on desktop/mobile (`vite-plugin-pwa`), supports `RU / EN` UI, and exports password-encrypted `.cbenc.json` backups via Web Crypto API (`PBKDF2-SHA256` + `AES-GCM`).

## Local Development

```bash
npm install
npm run dev      # Start dev server on http://localhost:5173
npm test         # Run Vitest unit tests
npm run build    # Type-check & build offline PWA into dist/
```

## Deploying to GitHub Pages

1. Push this directory to a GitHub repository with a `main` branch.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included [deploy.yml](.github/workflows/deploy.yml) workflow automatically runs `npm test`, `npm run build`, and deploys `./dist` to GitHub Pages on every push to `main`.
