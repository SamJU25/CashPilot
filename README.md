# CashPilot

CashPilot is a cash flow planning app for small businesses, live at [cashpilot.dpdns.org](https://cashpilot.dpdns.org).

Instead of connecting a live bank login, you upload CSV or digital PDF bank statements. CashPilot checks running balances, skips duplicate imports, pairs transfers between your own accounts, and builds a 4 to 26-week forecast alongside your upcoming bills and unpaid invoices.

This repository contains the Next.js web application. The FastAPI backend, database models, statement parsers, forecast engine, and billing live in the companion `CashPilot-api` repository.

## What CashPilot does

### Statement import and ledger review
You can upload CSV or text-based PDF bank statements, preview parsed rows against the opening and closing balances, and confirm before writing anything to the ledger. Transfers between two connected accounts in the same workspace are paired and excluded from revenue and spending totals. Filtered transactions can be exported to CSV.

### 4 to 26-week cash flow forecast
Every balance point and dip warning is calculated on the server from your ledger, scheduled bills, and open invoices. You can set a safety buffer, adjust the forecast window, and toggle pending items on and off to see how collecting a late invoice or delaying an expense changes your lowest cash balance.

### Bills, invoices, and loan APR check
CashPilot tracks recurring payables (including patterns spotted in past transactions) and overdue customer receivables. A public loan rate calculator at `/apr-checker` converts lump-sum repayments or factor rates into a real annualized percentage rate without requiring an account.

### Assistant and plans
The Free tier covers statement imports, forecasting, bills and invoices, `/apr-checker`, and quick built-in answers. Pro (`$9/mo`) adds the full AI assistant (`3M` tokens per month), with optional `$3` packs for `2M` extra tokens that do not expire. Teams on Free can also connect their own OpenRouter, OpenAI, Google Gemini, DeepSeek, Z.ai, or Groq key in Workspace Settings.

When the assistant drafts a new bill, invoice, or category update, it renders a confirmation card and waits for a click before changing workspace data.

## How the frontend connects to the backend

All requests from the browser go to `/api/*` on the same origin. `next.config.mjs` rewrites `/api/:path*` to `BACKEND_URL` (with `proxyTimeout: 120000`), so `HttpOnly` session cookies and CSRF protection stay same-origin without exposing API credentials to client-side JavaScript.

Main routes in `src/app`:
- `/` renders the public landing page when signed out and the main workspace (`Cash Flow`, `Transactions`, `Bills`, `Accounts`, Settings, and Assistant) when signed in.
- `/apr-checker` provides the standalone loan and factor-rate APR calculator.
- `/login`, `/signup`, `/forgot-password`, `/reset-password`, and `/verify-email` handle email/password and optional Google OAuth flows.
- `/admin` handles internal admin usage and account management.

## Stack

- Next.js 15 (App Router) and React 19
- TypeScript
- Tailwind CSS
- Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-popover`)
- Recharts, Lucide React, and Sonner

## Running locally

### Prerequisites
- Node.js 20 or newer
- A running CashPilot backend instance (defaults to `http://127.0.0.1:8000`)

### Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. Adjust `BACKEND_URL` and `NEXT_PUBLIC_APP_URL` in `.env.local` if your API runs elsewhere.

### Scripts

- `npm run dev` starts the development server on port `3000`.
- `npm run type-check` runs `tsc --noEmit`.
- `npm run lint` runs Next.js ESLint checks.
- `npm run build` builds the production bundle.
