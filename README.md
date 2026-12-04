# CashPilot Web

Open-frontend web application for **CashPilot** — deterministic 13-week cash flow planning, transaction triage, payables & receivables tracking, loan APR evaluation, and an AI financial assistant for small businesses.

## Why Open Frontend?

Financial software earns trust when users and engineers can inspect how data enters, renders, and stays protected:

- **Same-Origin Auth Boundary:** All API calls route through `/api/*` via Next.js rewrites (`BACKEND_URL`), keeping `HttpOnly` auth cookies and CSRF tokens strictly same-origin without exposing third-party credentials in the browser.
- **No Unchecked Client-Side Math:** Charts, weekly cash curves, and proposal cards render numbers computed server-side from verified ledger entries.
- **Human-in-the-Loop AI Actions:** Draft bills, invoices, and vendor recategorizations proposed in chat require explicit confirmation before anything is written.
- **Transparent BYOK Support:** Organizations can connect their own OpenRouter, OpenAI, Google Gemini, DeepSeek, Z.ai, or Groq key from Workspace Settings.

> **Repository scope:** This repository contains the public Next.js frontend UI. The CashPilot backend API, deterministic forecasting engine, document parser, and billing webhooks live in a private repository (`CashPilot-api`).

## Stack

- **Framework:** Next.js 15 (App Router) · React 19 · TypeScript
- **Styling & UI:** Tailwind CSS · Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-popover`) · Lucide Icons · Sonner
- **Visualization:** Recharts (4 to 26-week interactive cash curves and what-if overlays)

## Architecture Overview

```text
Browser (Next.js 15 UI)
   │
   ▼  Same-origin /api/v1/* (next.config.mjs rewrite · 120s proxyTimeout)
CashPilot Backend API (Private)
   ├─ Auth (Email/Password, Google OAuth PKCE, HttpOnly JWT + CSRF)
   ├─ Deterministic 13-Week Forecast & CSV/PDF Ingestion (Neon Postgres)
   ├─ Tool-Grounded AI CFO Agent (OpenRouter multi-model fallback + BYOK)
   └─ Billing (Stripe Pro Subscription + Non-Expiring PAYG Token Packs)
```

## Local Development

### Prerequisites

- Node.js 20+
- A running CashPilot backend instance (default `http://127.0.0.1:8000`)

### Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — Start local development server on port `3000`
- `npm run type-check` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run Next.js ESLint checks
- `npm run build` — Create production Next.js build
