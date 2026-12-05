<div align="center">
  <img src="docs/logo.svg" alt="CashPilot logo" width="64" height="64" />
  <h1>CashPilot</h1>
  <p>Cash flow planning for small businesses — upload bank statements without sharing bank passwords, catch cash dips weeks early, and track bills and invoices in one place.</p>
  <p>
    <a href="https://cashpilot.dpdns.org"><strong>cashpilot.dpdns.org</strong></a>
    &nbsp;·&nbsp;
    <a href="https://cashpilot.dpdns.org/apr-checker">Loan APR Checker</a>
    &nbsp;·&nbsp;
    <a href="https://cashpilot.dpdns.org/signup">Create Workspace</a>
  </p>
</div>

---

## What it does

| Area | How it helps |
| --- | --- |
| **CSV & PDF Statement Import** | Checks running balances against opening/closing totals, skips duplicates, and pairs internal transfers between your own accounts before saving. |
| **4 to 26-Week Cash Forecast** | Computes weekly cash curves on the server using ledger balances, scheduled bills, and open invoices. Toggle pending items in one click to test scenarios. |
| **Bills & Overdue Invoices** | Spots recurring charges from past statements, tracks upcoming due dates, and monitors unpaid customer receivables. |
| **Loan & MCA APR Checker** | Standalone calculator at `/apr-checker` that converts lump-sum payback offers or factor rates into a true annual percentage rate. |
| **Assistant & Bring Your Own Key** | Free plan includes quick built-in answers (no AI charge). Pro (`$9/mo`) adds the full AI assistant (`3M` monthly tokens) plus optional `$3` non-expiring `+2M` packs, or connect your own OpenAI, OpenRouter, Gemini, DeepSeek, Z.ai, or Groq key. |

---

## Architecture

This repository holds the public **Next.js 15** frontend. The FastAPI backend, statement parsers, forecast math, auth, and billing live in `CashPilot-api`.

All browser requests go same-origin to `/api/*` (`next.config.mjs` rewrites to `BACKEND_URL`), keeping `HttpOnly` cookies and CSRF tokens strictly same-origin. Charts and forecast figures render directly from server responses, and chat-proposed bills, invoices, or category changes wait for confirmation before saving.

```text
Next.js 15 UI  ──▶  /api/* rewrite (next.config.mjs)  ──▶  CashPilot API (FastAPI)
```

<details>
<summary><strong>Pages &amp; Tech Stack</strong></summary>

### Key Routes (`src/app`)
- `/` — Landing page (signed out) or main workspace: `Cash Flow`, `Transactions`, `Bills`, `Accounts`, Settings, and Assistant (signed in)
- `/apr-checker` — Public loan & factor-rate APR calculator
- `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` — Auth & Google OAuth
- `/admin` — Internal admin metrics and plan controls

### Stack
- Next.js 15 (App Router) · React 19 · TypeScript
- Tailwind CSS · Radix UI (`dialog`, `popover`)
- Recharts · Lucide React · Sonner

</details>

---

## Run Locally

Needs **Node.js 20+** and a running `CashPilot-api` server (defaults to `http://127.0.0.1:8000`).

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start local dev server on port `3000` |
| `npm run type-check` | Run TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint checks |
| `npm run build` | Build production bundle |
