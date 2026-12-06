'use client';

import { useState } from 'react';
import { ChevronDown, CreditCard, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  type BillingStatusResponse,
  type ByokModelOption,
  type ByokProvider,
  type Org,
} from '@/lib/api';
import { PasswordInput } from '@/components/ui/password-input';
import { SelectField } from '@/components/ui/select-field';

function isSafeStripeRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'stripe.com' || parsed.hostname.endsWith('.stripe.com'))
    );
  } catch {
    return false;
  }
}

const BYOK_PROVIDER_OPTIONS: { value: ByokProvider; label: string }[] = [
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic (Claude)' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'zai', label: 'Z.ai (GLM)' },
  { value: 'groq', label: 'Groq' },
];

const BYOK_PROVIDER_LABELS: Record<string, string> = Object.fromEntries(
  BYOK_PROVIDER_OPTIONS.map((p) => [p.value, p.label]),
);

function QuotaBar({
  label,
  valueLabel,
  pct,
}: {
  label: string;
  valueLabel: string;
  pct: number;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const barTone =
    clamped >= 100 ? 'bg-critical' : clamped >= 80 ? 'bg-warning' : 'bg-accent';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
        <span>{label}</span>
        <span className="font-medium text-ink tabular-nums">{valueLabel}</span>
      </div>
      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
        <div
          className={`h-full w-full origin-left ${barTone} transition-transform duration-[250ms] [transition-timing-function:var(--ease-out)]`}
          style={{ transform: `scaleX(${clamped / 100})` }}
        />
      </div>
    </div>
  );
}

function formatResetTimestamp(
  iso: string | null | undefined,
  tz: string,
  mode: 'date' | 'time',
): string | null {
  if (!iso) return null;
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return null;
    if (mode === 'time') {
      const localTime = new Intl.DateTimeFormat(undefined, {
        timeZone: tz || 'UTC',
        hour: 'numeric',
        minute: '2-digit',
      }).format(dt);
      const isUtcTz = (tz || 'UTC').toUpperCase() === 'UTC';
      return isUtcTz ? `${localTime} UTC` : `${localTime} (00:00 UTC)`;
    }
    return new Intl.DateTimeFormat(undefined, {
      timeZone: tz || 'UTC',
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return null;
  }
}

interface PlanTabProps {
  org: Org;
  canManageOrg: boolean;
  timezone: string;
  billing: BillingStatusResponse | null;
  billingLoading: boolean;
  billingError: boolean;
  billingBusy: boolean;
  setBillingBusy: (v: boolean) => void;
  topupBusy: boolean;
  setTopupBusy: (v: boolean) => void;
  refreshBillingStatus: () => Promise<BillingStatusResponse | null>;
  showByok: boolean;
  setShowByok: React.Dispatch<React.SetStateAction<boolean>>;
  byokProvider: ByokProvider | '';
  setByokProvider: (v: ByokProvider | '') => void;
  byokModel: string;
  setByokModel: (v: string) => void;
  byokKeyInput: string;
  setByokKeyInput: (v: string) => void;
  byokSaving: boolean;
  setByokSaving: (v: boolean) => void;
  byokTesting: boolean;
  byokTestResult: { ok: boolean; detail: string } | null;
  setByokTestResult: (v: { ok: boolean; detail: string } | null) => void;
  fetchedModels: ByokModelOption[];
  setFetchedModels: (v: ByokModelOption[]) => void;
  loadingModels: boolean;
  setLoadingModels: (v: boolean) => void;
  modelsReqSeqRef: React.MutableRefObject<number>;
  saveByokConfig: (showSuccessToast: boolean) => Promise<boolean>;
  testByokConnection: () => Promise<void>;
  onUpdated: (org: Org) => void;
}

export function PlanTab({
  org,
  canManageOrg,
  timezone,
  billing,
  billingLoading,
  billingError,
  billingBusy,
  setBillingBusy,
  topupBusy,
  setTopupBusy,
  refreshBillingStatus,
  showByok,
  setShowByok,
  byokProvider,
  setByokProvider,
  byokModel,
  setByokModel,
  byokKeyInput,
  setByokKeyInput,
  byokSaving,
  setByokSaving,
  byokTesting,
  byokTestResult,
  setByokTestResult,
  fetchedModels,
  setFetchedModels,
  loadingModels,
  setLoadingModels,
  modelsReqSeqRef,
  saveByokConfig,
  testByokConnection,
  onUpdated,
}: PlanTabProps) {
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false);
  const tier = billing?.plan_tier ?? org.plan_tier ?? 'free';
  const used = billing?.tokens_used_period ?? org.tokens_used_period ?? 0;
  const limit = billing?.monthly_token_limit ?? org.monthly_token_limit ?? 0;
  const remaining = billing?.tokens_remaining_period ?? Math.max(0, limit - used);
  const topupBal = billing?.topup_token_balance ?? org.topup_token_balance ?? 0;
  const proPrice = billing?.pro_price_usd ?? 9;
  const proDefaultLimit = billing?.pro_default_token_limit ?? 3_000_000;
  const proMillions =
    proDefaultLimit % 1_000_000 === 0
      ? `${proDefaultLimit / 1_000_000}M`
      : proDefaultLimit.toLocaleString();
  const dailyLimit = billing?.daily_request_limit ?? org.daily_request_limit ?? 200;
  const dailyUsed = billing?.daily_requests_used ?? 0;
  const activeTz = timezone || org.timezone || 'UTC';
  const dailyResetLabel = formatResetTimestamp(billing?.daily_reset_at, activeTz, 'time');
  const monthlyResetLabel = formatResetTimestamp(billing?.monthly_reset_at, activeTz, 'date');
  const packTokens = billing?.topup_pack_tokens ?? 2_000_000;
  const packPrice = billing?.topup_pack_price_usd ?? 3;
  const packMillions =
    packTokens % 1_000_000 === 0 ? `${packTokens / 1_000_000}M` : packTokens.toLocaleString();
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const dailyPct = dailyLimit > 0 ? Math.min(100, Math.round((dailyUsed / dailyLimit) * 100)) : 0;
  const monthlyExhausted = tier === 'pro' && limit > 0 && used >= limit;
  const showTopupButton = !org.has_byok_key && canManageOrg && monthlyExhausted;
  const subStatus = billing?.subscription_status ?? org.subscription_status;
  const hasBillingWarning =
    tier === 'pro' && Boolean(subStatus) && !['active', 'trialing'].includes(subStatus!);
  const providerLabel =
    (org.byok_provider && BYOK_PROVIDER_LABELS[org.byok_provider]) ||
    org.byok_provider ||
    'custom';

  return (
    <section key="plan" className="space-y-4 outline-none cp-tab-panel">
      {!canManageOrg && (
        <div className="p-3 rounded-lg bg-canvas border border-line text-[11px] text-muted">
          Read-only — only workspace owners or admins can change plans or custom AI keys.
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-[13px] font-semibold text-ink">
          <CreditCard className="w-4 h-4 text-muted" strokeWidth={1.6} />
          Plan &amp; Billing
        </h3>
        <span className="px-2 py-0.5 rounded-md bg-subtle text-[11px] font-medium text-ink-2 capitalize">
          {org.has_byok_key ? `${tier} · Own key` : tier}
        </span>
      </div>

      <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 font-medium text-ink">
              <span>{tier === 'pro' ? `Pro plan ($${proPrice}/mo)` : 'Free plan ($0/mo)'}</span>
              {hasBillingWarning && (
                <span className="px-1.5 py-0.5 rounded bg-critical/10 text-critical text-[10px] font-medium uppercase">
                  {subStatus?.replace(/_/g, ' ')}
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted leading-snug">
              {org.has_byok_key
                ? `Using your ${providerLabel} key (••••${org.byok_key_last4 ?? '****'})`
                : tier === 'pro'
                  ? hasBillingWarning
                    ? 'Subscription payment issue — update billing to restore managed AI'
                    : monthlyExhausted
                      ? topupBal > 0
                        ? `Monthly limit reached — using ${topupBal.toLocaleString()} extra tokens`
                        : `Monthly limit reached — add a $${packPrice} (+${packMillions}) pack`
                      : `${remaining.toLocaleString()} tokens left this month`
                  : topupBal > 0
                    ? `${topupBal.toLocaleString()} top-up tokens left`
                    : 'Forecasts, bills & basic Q&A'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tier === 'pro' && billing && !billingError && billing.billing_provider !== 'stripe' ? (
              <span className="px-2.5 py-1.5 rounded-lg bg-subtle text-ink font-medium">
                Pro active
              </span>
            ) : (
              <button
                type="button"
                disabled={!canManageOrg || billingLoading || billingBusy || topupBusy}
                onClick={async () => {
                  let statusObj = billing;
                  if (!statusObj || billingError) {
                    statusObj = await refreshBillingStatus();
                    if (!statusObj) return;
                  }
                  if (!statusObj.stripe_configured) {
                    setShowByok(true);
                    toast.info(
                      'Online checkout is not enabled yet — add your own AI key below',
                    );
                    return;
                  }
                  setBillingBusy(true);
                  try {
                    const res =
                      tier === 'pro' && statusObj.billing_provider === 'stripe'
                        ? await api.createBillingPortal(org.id)
                        : await api.createCheckout(org.id);
                    if (res.url) {
                      if (!isSafeStripeRedirectUrl(res.url)) {
                        throw new Error('Unexpected checkout redirect URL');
                      }
                      try {
                        sessionStorage.setItem('cp_pre_topup_bal', String(topupBal));
                      } catch {
                        // Ignore storage errors
                      }
                      window.location.href = res.url;
                    }
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Billing action failed');
                  } finally {
                    setBillingBusy(false);
                  }
                }}
                className="pressable min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40 shrink-0"
              >
                {billingLoading
                  ? 'Loading…'
                  : billingBusy
                    ? 'Opening…'
                    : billingError && !billing
                      ? 'Retry billing'
                      : tier === 'pro'
                        ? 'Manage billing'
                        : `Upgrade ($${proPrice}/mo)`}
              </button>
            )}
            {showTopupButton && (
              <button
                type="button"
                disabled={!canManageOrg || billingLoading || topupBusy || billingBusy}
                onClick={async () => {
                  let statusObj = billing;
                  if (!statusObj || billingError) {
                    statusObj = await refreshBillingStatus();
                    if (!statusObj) return;
                  }
                  if (!statusObj.topup_configured) {
                    setShowByok(true);
                    toast.info(
                      'Top-up checkout is not enabled yet — add your own AI key below',
                    );
                    return;
                  }
                  setTopupBusy(true);
                  try {
                    const res = await api.createTopupCheckout(org.id);
                    if (res.url) {
                      if (!isSafeStripeRedirectUrl(res.url)) {
                        throw new Error('Unexpected checkout redirect URL');
                      }
                      try {
                        sessionStorage.setItem('cp_pre_topup_bal', String(topupBal));
                      } catch {
                        // Ignore storage errors
                      }
                      window.location.href = res.url;
                    }
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Top-up checkout failed');
                  } finally {
                    setTopupBusy(false);
                  }
                }}
                className="pressable min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30 disabled:opacity-40"
              >
                {topupBusy ? 'Opening…' : `+${packMillions} tokens ($${packPrice})`}
              </button>
            )}
          </div>
        </div>
        <div className="pt-3 border-t border-line/70 space-y-2.5 text-[11px]">
          {org.has_byok_key ? (
            <div className="flex items-center justify-between gap-2 text-muted">
              <span>Monthly limit</span>
              <span className="font-medium text-ink">Unlimited (your API key)</span>
            </div>
          ) : tier === 'pro' ? (
            <>
              <QuotaBar
                label={`Monthly tokens${limit > 0 ? ` (~${Math.max(1, Math.round((limit / 3_000_000) * 550))} questions)` : ''}${monthlyResetLabel ? ` · resets ${monthlyResetLabel}` : ''}`}
                valueLabel={`${used.toLocaleString()} / ${limit.toLocaleString()} (${pct}%)`}
                pct={pct}
              />
              {dailyLimit > 0 && (
                <QuotaBar
                  label={`Daily safety limit${dailyResetLabel ? ` · resets ${dailyResetLabel}` : ''}`}
                  valueLabel={`${dailyUsed} / ${dailyLimit} today`}
                  pct={dailyPct}
                />
              )}
              {topupBal > 0 && (
                <div className="flex items-center justify-between gap-2 text-muted pt-0.5">
                  <span>Top-up balance</span>
                  <span className="font-medium text-ink tabular-nums">
                    {topupBal.toLocaleString()} left · no expiry
                  </span>
                </div>
              )}
            </>
          ) : topupBal > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2 text-muted">
                <span>Top-up balance</span>
                <span className="font-medium text-ink tabular-nums">
                  {topupBal.toLocaleString()} left · no expiry
                </span>
              </div>
              {dailyLimit > 0 && (
                <QuotaBar
                  label={`Daily safety limit${dailyResetLabel ? ` · resets ${dailyResetLabel}` : ''}`}
                  valueLabel={`${dailyUsed} / ${dailyLimit} today`}
                  pct={dailyPct}
                />
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 text-muted">
              <span>Full AI assistant</span>
              <span className="font-medium text-ink">
                Pro (~{Math.max(1, Math.round((proDefaultLimit / 3_000_000) * 550))} questions/mo · {proMillions} tokens) or your own key
              </span>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-expanded={showByok}
        onClick={() => setShowByok((v) => !v)}
        className="w-full min-h-[44px] flex items-center justify-between text-left py-2 text-ink hover:opacity-80 transition-opacity duration-150"
      >
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
          <KeyRound className="w-4 h-4 text-muted" strokeWidth={1.6} />
          Use your own AI key
        </span>
        <ChevronDown
          className={`w-4 h-4 text-muted transition-transform duration-150 [transition-timing-function:var(--ease-out)] ${showByok ? 'rotate-0' : '-rotate-90'}`}
          strokeWidth={1.6}
        />
      </button>

      <div className="cp-collapse" data-open={showByok ? 'true' : 'false'}>
        <div className="cp-collapse-inner">
          <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
            <p className="text-[11px] text-muted leading-snug">
              Stored encrypted. Uses your provider account instead of CashPilot&apos;s monthly token limit.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-muted block">Provider</span>
                <SelectField
                  value={byokProvider}
                  onChange={(v) => {
                    modelsReqSeqRef.current += 1;
                    setLoadingModels(false);
                    setByokProvider(v as ByokProvider);
                    setFetchedModels([]);
                    setByokModel(v === org.byok_provider ? (org.byok_model || '') : '');
                  }}
                  options={BYOK_PROVIDER_OPTIONS}
                  placeholder="Select provider"
                  ariaLabel="AI provider"
                  disabled={!canManageOrg}
                  className="w-full bg-surface"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="settings-byok-model" className="text-muted">
                    Model
                  </label>
                  {byokProvider &&
                    (byokKeyInput.trim() || (org.has_byok_key && org.byok_provider === byokProvider)) && (
                      <button
                        type="button"
                        disabled={loadingModels || !canManageOrg}
                        onClick={async () => {
                          if (!byokProvider) return;
                          const reqId = ++modelsReqSeqRef.current;
                          setLoadingModels(true);
                          try {
                            const res = await api.listByokModels(org.id, {
                              provider: byokProvider,
                              ...(byokKeyInput.trim() ? { api_key: byokKeyInput.trim() } : {}),
                            });
                            if (reqId !== modelsReqSeqRef.current) return;
                            setFetchedModels(res.models);
                            if (res.models.length === 0) {
                              toast.info('No models returned — enter a model ID manually');
                            } else {
                              toast.success(`Loaded ${res.models.length} models`);
                            }
                          } catch (err) {
                            if (reqId !== modelsReqSeqRef.current) return;
                            toast.error(err instanceof Error ? err.message : 'Could not fetch models');
                          } finally {
                            if (reqId === modelsReqSeqRef.current) {
                              setLoadingModels(false);
                            }
                          }
                        }}
                        className="inline-flex items-center min-h-[40px] sm:min-h-0 px-2 py-1.5 -my-1.5 text-[11px] font-medium text-accent hover:underline disabled:opacity-40"
                      >
                        {loadingModels ? 'Loading…' : 'Load models'}
                      </button>
                    )}
                </div>
                {fetchedModels.length > 0 && (
                  <SelectField
                    value={
                      fetchedModels.some((m) => m.id === byokModel)
                        ? byokModel
                        : '__custom__'
                    }
                    onChange={(v) => setByokModel(v === '__custom__' ? '' : v)}
                    options={[
                      {
                        value: '__custom__',
                        label:
                          byokModel && !fetchedModels.some((m) => m.id === byokModel)
                            ? `Custom: ${byokModel}`
                            : 'Use provider default',
                      },
                      ...fetchedModels.map((m) => ({
                        value: m.id,
                        label: m.label === m.id ? m.id : `${m.label} (${m.id})`,
                        shortLabel: m.id,
                      })),
                    ]}
                    ariaLabel="Fetched provider model"
                    disabled={!canManageOrg}
                    className="w-full bg-surface"
                  />
                )}
                <input
                  id="settings-byok-model"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  disabled={!canManageOrg}
                  value={byokModel}
                  onChange={(e) => setByokModel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void saveByokConfig(true);
                    }
                  }}
                  placeholder="Provider default"
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-surface text-ink disabled:opacity-60"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-byok-key" className="text-muted">
                  API key
                </label>
                {org.has_byok_key && (
                  <span className="text-[11px] text-muted tabular-nums">
                    Saved ••••{org.byok_key_last4}
                  </span>
                )}
              </div>
              <PasswordInput
                id="settings-byok-key"
                disabled={!canManageOrg}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                value={byokKeyInput}
                onChange={(e) => setByokKeyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void saveByokConfig(true);
                  }
                }}
                placeholder={
                  org.has_byok_key && byokProvider === org.byok_provider
                    ? 'Enter new key to replace'
                    : 'Paste API key'
                }
                className="bg-surface"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={byokSaving || byokTesting || !canManageOrg}
                onClick={() => {
                  setConfirmRemoveKey(false);
                  void saveByokConfig(true);
                }}
                className="pressable min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
              >
                {byokSaving ? 'Saving…' : 'Save key'}
              </button>
              <button
                type="button"
                disabled={byokSaving || byokTesting || !canManageOrg || !byokProvider}
                onClick={() => {
                  setConfirmRemoveKey(false);
                  void testByokConnection();
                }}
                className="pressable min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40"
              >
                {byokTesting ? 'Testing…' : 'Test key'}
              </button>
              {org.has_byok_key && (
                confirmRemoveKey ? (
                  <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                    <button
                      type="button"
                      disabled={byokSaving}
                      onClick={() => setConfirmRemoveKey(false)}
                      className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-surface text-ink font-medium disabled:opacity-40"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={byokSaving || byokTesting || !canManageOrg}
                      onClick={async () => {
                        setByokSaving(true);
                        modelsReqSeqRef.current += 1;
                        setLoadingModels(false);
                        try {
                          const updated = await api.updateByok(org.id, { clear_key: true });
                          onUpdated(updated);
                          setByokProvider('');
                          setByokModel('');
                          setByokKeyInput('');
                          setByokTestResult(null);
                          setFetchedModels([]);
                          setConfirmRemoveKey(false);
                          toast.success('Custom AI key removed');
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Could not remove key');
                        } finally {
                          setByokSaving(false);
                        }
                      }}
                      className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-critical text-white font-medium disabled:opacity-40"
                    >
                      {byokSaving ? 'Removing…' : 'Confirm remove'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={byokSaving || byokTesting || !canManageOrg}
                    onClick={() => setConfirmRemoveKey(true)}
                    className="pressable sm:ml-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line text-critical hover:bg-critical/10 disabled:opacity-40"
                  >
                    Remove key
                  </button>
                )
              )}
            </div>
            {byokTestResult && (
              <div
                className={`text-[11px] leading-snug ${byokTestResult.ok ? 'text-good' : 'text-critical'}`}
              >
                {byokTestResult.detail}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
