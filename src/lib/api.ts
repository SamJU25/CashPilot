export interface Org {
  id: string;
  name: string;
  base_currency: string;
  timezone: string;
  safety_buffer: string;
  max_apr: string;
  plan_tier?: 'free' | 'pro' | string;
  subscription_status?: string;
  billing_provider?: string;
  current_period_end?: string | null;
  monthly_token_limit?: number;
  topup_token_balance?: number;
  tokens_used_period?: number;
  daily_request_limit?: number;
  byok_provider?: string | null;
  byok_model?: string | null;
  byok_key_last4?: string | null;
  has_byok_key?: boolean;
  is_suspended?: boolean;
}

export interface User {
  id: string;
  org_id: string;
  email: string;
  full_name: string;
  role: string;
  auth_provider?: 'password' | 'google' | string;
  has_password?: boolean;
  email_verified?: boolean;
  is_superadmin?: boolean;
  is_active?: boolean;
}

export interface AuthSession {
  user: User;
  org: Org;
  csrf_token?: string | null;
}

export interface BankAccount {
  id: string;
  org_id: string;
  name: string;
  institution: string | null;
  account_mask: string | null;
  current_balance: string;
  last_transaction_date: string | null;
  created_at: string;
}

export interface ImportPreviewRow {
  posted_on: string;
  counterparty: string;
  description: string;
  amount: string;
  running_balance: string | null;
  category: string;
  is_duplicate: boolean;
}

export interface ImportPreview {
  filename: string;
  source_type: 'csv' | 'pdf';
  total_rows: number;
  new_rows: number;
  duplicate_rows: number;
  is_reverse_chronological: boolean;
  detected_columns: Record<string, string | null>;
  gap_delta: string | null;
  gap_count: number;
  warnings: string[];
  sample_rows: ImportPreviewRow[];
}

export interface ImportBatch {
  id: string;
  bank_account_id: string;
  filename: string;
  source_type: string;
  status: string;
  row_count: number;
  gap_delta: string | null;
  created_at: string;
}

export interface ImportCommitResult {
  batch: ImportBatch;
  inserted_rows: number;
  duplicate_rows: number;
  paired_transfers: number;
  suggested_bills: number;
  warnings: string[];
}

export interface TransactionItem {
  id: string;
  bank_account_id: string;
  import_batch_id: string | null;
  posted_on: string;
  amount: string;
  running_balance: string | null;
  has_explicit_balance: boolean;
  counterparty: string;
  description: string;
  category: string;
  is_contra_transfer: boolean;
  contra_pair_id: string | null;
}

export interface TransactionList {
  items: TransactionItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface ScheduledBill {
  id: string;
  direction: 'inflow' | 'outflow';
  label: string;
  category: string;
  amount: string;
  frequency: 'one_off' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual';
  day_of_month: number | null;
  next_due_date: string;
  status: 'suggested' | 'active' | 'paused' | 'paid';
  last_matched_tx_id: string | null;
}

export interface CustomerInvoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  amount: string;
  issued_on: string;
  due_on: string;
  expected_payment_date: string | null;
  paid_amount: string;
  status: 'open' | 'partial' | 'paid';
}

export interface ForecastWeek {
  week_number: number;
  start_date: string;
  end_date: string;
  opening: string;
  inflows: string;
  outflows: string;
  closing: string;
  events: string[];
}

export interface ForecastCurve {
  weeks: ForecastWeek[];
  lowest_balance: string;
  lowest_date: string;
  lowest_note: string;
}

export interface ForecastResponse {
  anchor_date: string;
  currency: string;
  cash_today: string;
  safety_buffer: string;
  baseline_daily_variable_outflow: string;
  status_tone: 'good' | 'warning' | 'critical';
  daily_brief: string;
  baseline: ForecastCurve;
  scenario: ForecastCurve | null;
  open_invoices: {
    id: string;
    invoice_number: string;
    customer_name: string;
    remaining_amount: string;
    due_on: string;
    is_overdue: boolean;
  }[];
  data_quality_warnings: {
    stale_accounts: { id: string; name: string; last_transaction_date: string }[];
    open_review_batches: number;
    as_of_date: string;
  };
}

export type ProposedAction =
  | {
      type: 'create_bill';
      summary: string;
      payload: {
        direction: 'inflow' | 'outflow';
        label: string;
        category: string;
        amount: string;
        frequency: ScheduledBill['frequency'];
        next_due_date: string;
      };
    }
  | {
      type: 'recategorize_vendor';
      summary: string;
      payload: {
        transaction_id: string;
        vendor: string;
        new_category: string;
        match_count: number;
      };
    }
  | {
      type: 'mark_invoice_paid';
      summary: string;
      payload: {
        invoice_id: string;
        invoice_number: string;
        customer_name: string;
        amount: string;
      };
    }
  | {
      type: 'create_invoice';
      summary: string;
      payload: {
        invoice_number: string;
        customer_name: string;
        amount: string;
        issued_on: string;
        due_on: string;
      };
    }
  | {
      type: 'update_bill_status';
      summary: string;
      payload: {
        bill_id: string;
        label: string;
        amount: string;
        frequency: ScheduledBill['frequency'];
        next_due_date: string;
        status: 'active' | 'paid' | 'paused';
      };
    }
  | {
      type: 'update_bill';
      summary: string;
      payload: {
        bill_id: string;
        label: string;
        amount?: string;
        next_due_date?: string;
        frequency?: ScheduledBill['frequency'];
        category?: string;
        status?: 'active' | 'paid' | 'paused';
      };
    }
  | {
      type: 'delete_bill';
      summary: string;
      payload: {
        bill_id: string;
        label: string;
        amount: string;
      };
    }
  | {
      type: 'update_invoice';
      summary: string;
      payload: {
        invoice_id: string;
        invoice_number: string;
        customer_name: string;
        paid_amount?: string;
        expected_payment_date?: string;
        due_on?: string;
      };
    }
  | {
      type: 'toggle_transfer';
      summary: string;
      payload: {
        transaction_id: string;
        counterparty: string;
        amount: string;
        posted_on: string;
        is_contra_transfer: boolean;
      };
    };

export type ByokProvider =
  | 'openrouter'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'deepseek'
  | 'zai'
  | 'groq';

export interface ByokModelOption {
  id: string;
  label: string;
}

export interface BillingStatusResponse {
  plan_tier: string;
  subscription_status: string;
  billing_provider: string;
  current_period_end: string | null;
  monthly_token_limit: number;
  topup_token_balance: number;
  tokens_used_period: number;
  tokens_remaining_period?: number;
  daily_request_limit: number;
  daily_requests_used?: number;
  daily_requests_remaining?: number;
  requests_per_minute_limit?: number;
  monthly_reset_at?: string | null;
  daily_reset_at?: string | null;
  pro_price_usd: number;
  pro_default_token_limit: number;
  topup_pack_tokens: number;
  topup_pack_price_usd: number;
  stripe_configured: boolean;
  topup_configured: boolean;
}

export interface AdminOverview {
  total_orgs: number;
  total_users: number;
  pro_orgs: number;
  byok_orgs: number;
  suspended_orgs: number;
  requests_30d: number;
  managed_requests_30d: number;
  byok_requests_30d: number;
  deterministic_requests_30d: number;
  tokens_30d: number;
}

export interface AdminOrgSummary {
  id: string;
  name: string;
  base_currency: string;
  owner_email: string;
  owner_name: string;
  email_verified: boolean;
  plan_tier: string;
  subscription_status: string;
  billing_provider: string;
  monthly_token_limit: number;
  topup_token_balance?: number;
  tokens_used_period: number;
  daily_request_limit: number;
  has_byok_key: boolean;
  byok_provider: string | null;
  is_suspended: boolean;
  created_at: string;
}

export interface AdminUsageItem {
  id: string;
  org_id: string;
  org_name: string;
  mode: string;
  model: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  tools_used: string;
  status: string;
  created_at: string;
}

export interface AssistantResponse {
  reply: string;
  tools_used: string[];
  action_chip?: { label: string; tab?: 'cash' | 'transactions' | 'bills' | 'accounts'; modal?: 'apr' } | null;
  proposed_action?: ProposedAction | null;
  proposed_actions?: ProposedAction[];
  mode: 'llm' | 'deterministic';
  notice_code?: 'quota_monthly' | 'quota_daily' | 'byok_decrypt_error' | 'byok_http_error' | null;
  thread_id?: string | null;
  user_message_id?: string | null;
  assistant_message_id?: string | null;
}

export interface ChatThreadSummary {
  id: string;
  title: string;
  message_count: number;
  updated_at: string;
}

export interface ChatMessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools_used: string[];
  mode?: 'llm' | 'deterministic' | null;
  notice_code?: AssistantResponse['notice_code'];
  action_chip?: AssistantResponse['action_chip'];
  proposed_actions: ProposedAction[];
  action_statuses: ('idle' | 'saved' | 'dismissed')[];
  created_at: string;
}

export interface ChatThreadDetail {
  id: string;
  title: string;
  updated_at: string;
  messages: ChatMessageDto[];
}

export interface ByokTestResponse {
  ok: boolean;
  provider: ByokProvider;
  model: string;
  detail: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

let cachedAuthProviders: { value: { email_password: boolean; google: boolean }; expiresAt: number } | null = null;
let inflightAuthProviders: Promise<{ email_password: boolean; google: boolean }> | null = null;

let inflightRefresh: Promise<boolean> | null = null;
let authExpiredHandler: (() => void) | null = null;

export function setAuthExpiredHandler(handler: (() => void) | null) {
  authExpiredHandler = handler;
}

async function refreshSession(): Promise<boolean> {
  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const csrf = getCookie('cp_csrf');
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        });
        if ((res.status === 401 || res.status === 403) && authExpiredHandler) {
          authExpiredHandler();
        }
        return res.ok;
      } catch {
        return false;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
}

const SKIP_REFRESH_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/signup',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
];

async function fetchWithAuth(path: string, init: RequestInit = {}, retryOn401 = true): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const csrf = isMutating ? getCookie('cp_csrf') : null;
  if (csrf) {
    headers.set('X-CSRF-Token', csrf);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.');
  }

  const skipRefresh = SKIP_REFRESH_PATHS.some((p) => path.startsWith(p));
  const shouldRefresh =
    retryOn401 &&
    !skipRefresh &&
    !init.signal?.aborted &&
    res.status === 401;

  if (shouldRefresh && (await refreshSession())) {
    if (init.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    return fetchWithAuth(path, init, false);
  }

  if (res.status === 403 && isMutating && !csrf && !skipRefresh && authExpiredHandler) {
    authExpiredHandler();
  }

  return res;
}

function extractErrorDetail(data: unknown, fallback: string): string {
  if (typeof data !== 'object' || data === null) return fallback;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail
      .map((item) => {
        if (typeof item === 'object' && item !== null && 'msg' in item && typeof (item as { msg?: unknown }).msg === 'string') {
          return (item as { msg: string }).msg;
        }
        return null;
      })
      .filter((m): m is string => Boolean(m));
    if (msgs.length > 0) return msgs.join('; ');
  }
  return fallback;
}

function statusFallbackMessage(status: number, fallback: string): string {
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status === 502 || status === 503 || status === 504) {
    return 'Server is waking up or temporarily unavailable. Please try again in a few seconds.';
  }
  if (status >= 500) return 'Server error. Please try again.';
  return fallback;
}

async function rawFetch<T>(path: string, init: RequestInit = {}, retryOn401 = true): Promise<T> {
  const res = await fetchWithAuth(path, init, retryOn401);

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, extractErrorDetail(data, statusFallbackMessage(res.status, 'Request failed')));
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(res.status, 'Server returned an invalid response. Please try again.');
  }
}

async function downloadAuthenticatedFile(path: string, fallbackFilename: string): Promise<void> {
  const res = await fetchWithAuth(path, { method: 'GET' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, extractErrorDetail(data, 'Download failed'));
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i);
  let filename = fallbackFilename;
  if (match?.[1]) {
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      filename = match[1];
    }
  }
  filename = filename.split(/[/\\]/).pop()?.trim() || fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export const api = {
  authProviders: () => {
    const now = Date.now();
    if (cachedAuthProviders && cachedAuthProviders.expiresAt > now) {
      return Promise.resolve(cachedAuthProviders.value);
    }
    if (!inflightAuthProviders) {
      inflightAuthProviders = rawFetch<{ email_password: boolean; google: boolean }>(
        '/api/v1/auth/providers',
        {},
        false,
      )
        .then((val) => {
          cachedAuthProviders = { value: val, expiresAt: Date.now() + 60_000 };
          return val;
        })
        .finally(() => {
          inflightAuthProviders = null;
        });
    }
    return inflightAuthProviders;
  },
  me: () => rawFetch<AuthSession>('/api/v1/auth/me'),
  updateProfile: (body: { full_name: string }) =>
    rawFetch<User>('/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  changePassword: (body: { current_password?: string; new_password: string }) =>
    rawFetch<void>('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  signup: (body: {
    email: string;
    password: string;
    full_name: string;
    org_name: string;
    base_currency: string;
    timezone?: string;
  }) =>
    rawFetch<AuthSession>(
      '/api/v1/auth/signup',
      { method: 'POST', body: JSON.stringify(body) },
      false,
    ),
  login: (body: { email: string; password: string }) =>
    rawFetch<AuthSession>(
      '/api/v1/auth/login',
      { method: 'POST', body: JSON.stringify(body) },
      false,
    ),
  verifyEmail: (token: string) =>
    rawFetch<{ verified: boolean }>(
      '/api/v1/auth/verify-email',
      { method: 'POST', body: JSON.stringify({ token }) },
      false,
    ),
  resendVerification: () =>
    rawFetch<{ sent: boolean; already_verified: boolean }>('/api/v1/auth/resend-verification', {
      method: 'POST',
    }),
  forgotPassword: (email: string) =>
    rawFetch<{ message: string }>(
      '/api/v1/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
      false,
    ),
  resetPassword: (body: { token: string; new_password: string }) =>
    rawFetch<{ reset: boolean }>(
      '/api/v1/auth/reset-password',
      { method: 'POST', body: JSON.stringify(body) },
      false,
    ),
  logout: () => rawFetch<void>('/api/v1/auth/logout', { method: 'POST' }, false),
  updateOrg: (
    orgId: string,
    body: Partial<{
      name: string;
      base_currency: string;
      timezone: string;
      safety_buffer: string;
      max_apr: string;
    }>,
  ) =>
    rawFetch<Org>(`/api/v1/orgs/${orgId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  loadSampleData: (orgId: string) =>
    rawFetch<{ seeded: boolean; message?: string }>(`/api/v1/orgs/${orgId}/sample-data`, {
      method: 'POST',
    }),
  clearSampleData: (orgId: string) =>
    rawFetch<{ cleared: boolean }>(`/api/v1/orgs/${orgId}/sample-data`, {
      method: 'DELETE',
    }),

  // Accounts & Imports
  listAccounts: (orgId: string) => rawFetch<BankAccount[]>(`/api/v1/orgs/${orgId}/accounts`),
  createAccount: (
    orgId: string,
    body: { name: string; institution?: string; account_mask?: string; current_balance?: string },
  ) =>
    rawFetch<BankAccount>(`/api/v1/orgs/${orgId}/accounts`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateAccount: (
    orgId: string,
    accountId: string,
    body: Partial<{
      name: string;
      institution: string | null;
      account_mask: string | null;
      current_balance: string;
    }>,
  ) =>
    rawFetch<BankAccount>(`/api/v1/orgs/${orgId}/accounts/${accountId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteAccount: (orgId: string, accountId: string) =>
    rawFetch<void>(`/api/v1/orgs/${orgId}/accounts/${accountId}`, { method: 'DELETE' }),
  previewImport: (orgId: string, accountId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return rawFetch<ImportPreview>(`/api/v1/orgs/${orgId}/accounts/${accountId}/import/preview`, {
      method: 'POST',
      body: fd,
    });
  },
  commitImport: (orgId: string, accountId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return rawFetch<ImportCommitResult>(
      `/api/v1/orgs/${orgId}/accounts/${accountId}/import/commit`,
      { method: 'POST', body: fd },
    );
  },
  listImports: (orgId: string) => rawFetch<ImportBatch[]>(`/api/v1/orgs/${orgId}/imports`),
  resolveImport: (orgId: string, batchId: string) =>
    rawFetch<ImportBatch>(`/api/v1/orgs/${orgId}/imports/${batchId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'committed' }),
    }),
  undoImport: (orgId: string, batchId: string) =>
    rawFetch<void>(`/api/v1/orgs/${orgId}/imports/${batchId}`, { method: 'DELETE' }),

  // Transactions
  listTransactions: (
    orgId: string,
    params: {
      account_id?: string;
      category?: string;
      q?: string;
      hide_transfers?: boolean;
      page?: number;
      page_size?: number;
    } = {},
  ) => {
    const sp = new URLSearchParams();
    if (params.account_id && params.account_id !== 'all') sp.set('account_id', params.account_id);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.q && params.q.trim()) sp.set('q', params.q.trim());
    if (params.hide_transfers) sp.set('hide_transfers', 'true');
    if (params.page) sp.set('page', String(params.page));
    if (params.page_size) sp.set('page_size', String(params.page_size));
    const qs = sp.toString();
    return rawFetch<TransactionList>(`/api/v1/orgs/${orgId}/transactions${qs ? `?${qs}` : ''}`);
  },
  downloadAuthenticatedCsv: (path: string, fallbackFilename = 'cashpilot-transactions.csv') =>
    downloadAuthenticatedFile(path, fallbackFilename),
  patchTransaction: (
    orgId: string,
    txId: string,
    body: { category?: string; apply_to_vendor?: boolean; is_contra_transfer?: boolean },
  ) =>
    rawFetch<TransactionItem>(`/api/v1/orgs/${orgId}/transactions/${txId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Bills & Invoices
  listBills: (orgId: string) => rawFetch<ScheduledBill[]>(`/api/v1/orgs/${orgId}/bills`),
  createBill: (
    orgId: string,
    body: {
      direction?: 'inflow' | 'outflow';
      label: string;
      category: string;
      amount: string;
      frequency: ScheduledBill['frequency'];
      next_due_date: string;
    },
  ) =>
    rawFetch<ScheduledBill>(`/api/v1/orgs/${orgId}/bills`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateBill: (
    orgId: string,
    billId: string,
    body: Partial<{
      direction: 'inflow' | 'outflow';
      label: string;
      category: string;
      amount: string;
      frequency: ScheduledBill['frequency'];
      next_due_date: string;
      status: ScheduledBill['status'];
    }>,
  ) =>
    rawFetch<ScheduledBill>(`/api/v1/orgs/${orgId}/bills/${billId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteBill: (orgId: string, billId: string) =>
    rawFetch<void>(`/api/v1/orgs/${orgId}/bills/${billId}`, { method: 'DELETE' }),

  listInvoices: (orgId: string) => rawFetch<CustomerInvoice[]>(`/api/v1/orgs/${orgId}/invoices`),
  createInvoice: (
    orgId: string,
    body: {
      invoice_number: string;
      customer_name: string;
      amount: string;
      issued_on: string;
      due_on: string;
      expected_payment_date?: string | null;
    },
  ) =>
    rawFetch<CustomerInvoice>(`/api/v1/orgs/${orgId}/invoices`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateInvoice: (
    orgId: string,
    invoiceId: string,
    body: {
      invoice_number?: string;
      customer_name?: string;
      amount?: string;
      issued_on?: string;
      due_on?: string;
      expected_payment_date?: string | null;
      paid_amount?: string;
      status?: 'open' | 'partial' | 'paid';
    },
  ) =>
    rawFetch<CustomerInvoice>(`/api/v1/orgs/${orgId}/invoices/${invoiceId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteInvoice: (orgId: string, invoiceId: string) =>
    rawFetch<void>(`/api/v1/orgs/${orgId}/invoices/${invoiceId}`, { method: 'DELETE' }),

  // Forecast & AI Assistant
  getForecast: (orgId: string, horizonDays = 91, signal?: AbortSignal) =>
    rawFetch<ForecastResponse>(
      `/api/v1/orgs/${encodeURIComponent(orgId)}/forecast?horizon_days=${horizonDays}`,
      { signal },
    ),
  simulateScenario: (
    orgId: string,
    body: {
      horizon_days?: number;
      collect_invoice_ids?: string[];
      add_monthly_outflow?: string;
      spend_cut_pct?: string;
      delay_bill_id?: string | null;
      delay_days?: number;
    },
    signal?: AbortSignal,
  ) =>
    rawFetch<ForecastResponse>(`/api/v1/orgs/${encodeURIComponent(orgId)}/forecast/scenario`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),
  askAssistant: (
    orgId: string,
    question: string,
    history: { role: 'user' | 'assistant'; content: string }[] = [],
    signal?: AbortSignal,
    threadId?: string | null,
  ) =>
    rawFetch<AssistantResponse>(`/api/v1/orgs/${orgId}/assistant/ask`, {
      method: 'POST',
      body: JSON.stringify({ question, history: history.slice(-8), ...(threadId ? { thread_id: threadId } : {}) }),
      signal,
    }),
  listAssistantThreads: (orgId: string) =>
    rawFetch<ChatThreadSummary[]>(`/api/v1/orgs/${orgId}/assistant/threads`),
  getAssistantThread: (orgId: string, threadId: string) =>
    rawFetch<ChatThreadDetail>(`/api/v1/orgs/${orgId}/assistant/threads/${threadId}`),
  deleteAssistantThread: (orgId: string, threadId: string) =>
    rawFetch<void>(`/api/v1/orgs/${orgId}/assistant/threads/${threadId}`, { method: 'DELETE' }),
  patchAssistantMessageAction: (
    orgId: string,
    messageId: string,
    actionIndex: number,
    status: 'idle' | 'saved' | 'dismissed',
  ) =>
    rawFetch<ChatMessageDto>(`/api/v1/orgs/${orgId}/assistant/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action_index: actionIndex, status }),
    }),
  askAssistantStream: async (
    orgId: string,
    question: string,
    history: { role: 'user' | 'assistant'; content: string }[] = [],
    threadId: string | null | undefined,
    handlers: {
      onStatus?: (stage: string, tool?: string) => void;
      onDelta?: (text: string) => void;
      onDone?: (res: AssistantResponse) => void;
    },
    signal?: AbortSignal,
  ): Promise<AssistantResponse> => {
    const res = await fetchWithAuth(`/api/v1/orgs/${orgId}/assistant/ask/stream`, {
      method: 'POST',
      body: JSON.stringify({ question, history: history.slice(-8), ...(threadId ? { thread_id: threadId } : {}) }),
      signal,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const fallback = statusFallbackMessage(res.status, `Request failed (${res.status})`);
      throw new ApiError(res.status, extractErrorDetail(errData, fallback));
    }
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('text/event-stream') || !res.body) {
      let data: AssistantResponse;
      try {
        data = (await res.json()) as AssistantResponse;
      } catch {
        throw new ApiError(res.status, 'Server returned an invalid assistant response.');
      }
      handlers.onDone?.(data);
      return data;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResponse: AssistantResponse | null = null;
    let streamError: string | null = null;

    function processBlock(block: string) {
      const lines = block.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) return;
      try {
        const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        if (eventName === 'status') {
          handlers.onStatus?.(
            typeof parsed.stage === 'string' ? parsed.stage : 'thinking',
            typeof parsed.tool === 'string' ? parsed.tool : undefined,
          );
        } else if (eventName === 'delta' && typeof parsed.text === 'string') {
          handlers.onDelta?.(parsed.text);
        } else if (eventName === 'done') {
          finalResponse = parsed as unknown as AssistantResponse;
          handlers.onDone?.(finalResponse);
        } else if (eventName === 'error') {
          streamError = typeof parsed.detail === 'string' ? parsed.detail : 'Assistant request failed';
        }
      } catch {
        // Ignore malformed SSE frame
      }
    }

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          processBlock(buffer.slice(0, sepIdx));
          buffer = buffer.slice(sepIdx + 2);
          sepIdx = buffer.indexOf('\n\n');
        }
        if (streamError) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
      if (!streamError && buffer.trim()) processBlock(buffer);
    } finally {
      reader.releaseLock();
    }
    if (streamError) throw new ApiError(500, streamError);
    if (!finalResponse) throw new ApiError(500, 'Assistant stream ended unexpectedly');
    return finalResponse;
  },

  // Billing & BYOK
  updateByok: (
    orgId: string,
    body: {
      provider?: ByokProvider;
      api_key?: string;
      model?: string;
      clear_key?: boolean;
    },
  ) =>
    rawFetch<Org>(`/api/v1/orgs/${orgId}/byok`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  testByok: (
    orgId: string,
    body: { provider: ByokProvider; api_key?: string; model?: string },
  ) =>
    rawFetch<ByokTestResponse>(`/api/v1/orgs/${orgId}/byok/test`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listByokModels: (
    orgId: string,
    body: { provider: ByokProvider; api_key?: string },
  ) =>
    rawFetch<{ models: ByokModelOption[] }>(`/api/v1/orgs/${orgId}/byok/models`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getBillingStatus: (orgId: string) =>
    rawFetch<BillingStatusResponse>(`/api/v1/orgs/${orgId}/billing/status`),
  createCheckout: (orgId: string) =>
    rawFetch<{ url: string }>(`/api/v1/orgs/${orgId}/billing/checkout`, { method: 'POST' }),
  createTopupCheckout: (orgId: string) =>
    rawFetch<{ url: string }>(`/api/v1/orgs/${orgId}/billing/topup`, { method: 'POST' }),
  createBillingPortal: (orgId: string) =>
    rawFetch<{ url: string }>(`/api/v1/orgs/${orgId}/billing/portal`, { method: 'POST' }),

  // Super-Admin
  adminOverview: () => rawFetch<AdminOverview>('/api/v1/admin/overview'),
  adminListOrgs: (q = '') =>
    rawFetch<AdminOrgSummary[]>(
      `/api/v1/admin/orgs${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`,
    ),
  adminUpdateOrg: (
    orgId: string,
    body: Partial<{
      plan_tier: 'free' | 'pro';
      subscription_status: 'active' | 'trialing' | 'past_due' | 'canceled';
      monthly_token_limit: number;
      topup_token_balance: number;
      daily_request_limit: number;
      reset_tokens: boolean;
      is_suspended: boolean;
    }>,
  ) =>
    rawFetch<AdminOrgSummary>(`/api/v1/admin/orgs/${orgId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  adminListUsage: (limit = 50) =>
    rawFetch<AdminUsageItem[]>(`/api/v1/admin/usage?limit=${limit}`),
};
