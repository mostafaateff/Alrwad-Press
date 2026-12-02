# Alrowad Press — Management System (Frontend)

Accounting + job-tracking system for Alrowad Press (offset, banner, photocopy).

## Stack
React 19 · TypeScript · Vite · MUI (RTL) · MUI X DataGrid · Redux Toolkit / RTK Query · React Router · React Hook Form · Zod · Day.js · i18next

## Run
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
```

## Structure
```
src/
  app/          store (Redux + RTK Query), router
  theme/        brand tokens (from logo), MUI theme, RTL emotion cache
  i18n/         Arabic strings
  types/        domain types = API contract with the Laravel backend
  services/     api.ts (RTK Query) + mock/db.ts (temporary in-memory data)
  layouts/      AppLayout, Sidebar, nav config
  components/   shared UI (StatCard, chips, BalanceText, states)
  features/     one folder per screen (dashboard, customers, ...)
```

## Mock data → real API
All data flows through `src/services/api.ts`. Each endpoint currently uses `queryFn` against
`mock/db.ts`. When the Laravel API is ready, swap `fakeBaseQuery()` for an Axios base query and
replace each `queryFn` with `query`. Components keep using the same hooks.

Money is always `number` in EGP (backend: `DECIMAL(12,2)`). Customer `balance` is computed by the
backend from the ledger: positive = customer owes us, negative = credit.
