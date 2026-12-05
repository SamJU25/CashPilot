'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CreditCard, KeyRound, Lock, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type BillingStatusResponse, type ByokModelOption, type ByokProvider, type Org, type User } from '@/lib/api';
import { PasswordInput } from '@/components/ui/password-input';
import { SelectField } from '@/components/ui/select-field';
import { CURRENCY_OPTIONS, detectBrowserTimezone, formatMoney, getInitials, SUPPORTED_TIMEZONES } from '@/lib/format';
import { useTabIndicator } from '@/lib/use-tab-indicator';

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

const SETTINGS_TABS = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'account', label: 'Account & Security' },
  { id: 'plan', label: 'Plan & AI' },
] as const;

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

interface OrgSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusSection?: 'general' | 'plan';
  user: User;
  org: Org;
  cachedMonthlyOutflow?: number | null;
  onUserUpdated: (user: User) => void;
  onUpdated: (org: Org) => void;
}

export function OrgSettingsModal({
  open,
  onOpenChange,
  focusSection = 'general',
  user,
  org,
  cachedMonthlyOutflow = null,
  onUserUpdated,
  onUpdated,
}: OrgSettingsModalProps) {
  const wasOpenRef = useRef(false);
  const modelsReqSeqRef = useRef(0);
  const [settingsTab, setSettingsTab] = useState<'workspace' | 'account' | 'plan'>('workspace');
  const [resendingVerify, setResendingVerify] = useState(false);
  const [fullName, setFullName] = useState(user.full_name);
  const [name, setName] = useState(org.name);
  const [currency, setCurrency] = useState(org.base_currency);
  const [timezone, setTimezone] = useState(org.timezone || 'UTC');
  const [safetyBuffer, setSafetyBuffer] = useState(org.safety_buffer);
  const [suggestedBuffer, setSuggestedBuffer] = useState<number | null>(null);
  const [maxApr, setMaxApr] = useState(org.max_apr);
  const [saving, setSaving] = useState(false);

  // Collapsible Change Password state
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Billing & Optional BYOK state
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [topupBusy, setTopupBusy] = useState(false);
  const [showByok, setShowByok] = useState(false);
  const [byokProvider, setByokProvider] = useState<ByokProvider | ''>('');
  const [byokModel, setByokModel] = useState('');
  const [byokKeyInput, setByokKeyInput] = useState('');
  const [byokSaving, setByokSaving] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<ByokModelOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const canManageOrg = user.role === 'owner' || user.role === 'admin';
  const fetchedTabsRef = useRef<{ orgId: string; plan: boolean; workspace: boolean }>({
    orgId: '',
    plan: false,
    workspace: false,
  });
  const tabIndicator = useTabIndicator<HTMLDivElement>({
    activeKey: settingsTab,
    enabled: open,
  });

  // Reset form fields and accordions only when opening (not when org updates via BYOK save)
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) {
      modelsReqSeqRef.current += 1;
      setLoadingModels(false);
      return;
    }
    if (!justOpened) return;

    setFullName(user.full_name);
    setName(org.name);
    setCurrency(org.base_currency);
    setTimezone(org.timezone || 'UTC');
    setSafetyBuffer(org.safety_buffer);
    setMaxApr(org.max_apr);
    setShowPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSuggestedBuffer(null);
    setShowByok(false);
    setByokProvider((org.byok_provider as ByokProvider) || '');
    setByokModel(org.byok_model || '');
    setByokKeyInput('');
    setFetchedModels([]);
    setLoadingModels(false);
    setBillingError(false);
    fetchedTabsRef.current = { orgId: org.id, plan: false, workspace: false };
    setSettingsTab(focusSection === 'plan' ? 'plan' : 'workspace');
    setShowByok(focusSection === 'plan');
  }, [open, user, org, focusSection]);

  useEffect(() => {
    if (!open || settingsTab !== 'plan') return;
    if (fetchedTabsRef.current.orgId === org.id && fetchedTabsRef.current.plan) return;
    let cancelled = false;
    setBillingLoading(true);
    setBillingError(false);

    void api
      .getBillingStatus(org.id)
      .then((b) => {
        if (!cancelled) {
          fetchedTabsRef.current.orgId = org.id;
          fetchedTabsRef.current.plan = true;
          setBilling(b);
          setBillingError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBillingError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setBillingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, org.id, settingsTab]);

  useEffect(() => {
    if (!open || settingsTab !== 'workspace' || !canManageOrg) return;
    if (fetchedTabsRef.current.orgId === org.id && fetchedTabsRef.current.workspace) return;
    if (cachedMonthlyOutflow !== null && Number.isFinite(cachedMonthlyOutflow)) {
      fetchedTabsRef.current.orgId = org.id;
      fetchedTabsRef.current.workspace = true;
      if (cachedMonthlyOutflow <= 0) {
        setSuggestedBuffer(0);
      } else {
        setSuggestedBuffer(
          cachedMonthlyOutflow >= 1000
            ? Math.round(cachedMonthlyOutflow / 100) * 100
            : Math.round(cachedMonthlyOutflow),
        );
      }
      return;
    }
    let cancelled = false;

    void api
      .getForecast(org.id, 30)
      .then((fc) => {
        if (cancelled) return;
        fetchedTabsRef.current.orgId = org.id;
        fetchedTabsRef.current.workspace = true;
        const monthlyOut = fc.baseline.weeks.reduce(
          (sum, w) => sum + (Number(w.outflows) || 0),
          0,
        );
        if (monthlyOut <= 0) {
          setSuggestedBuffer(0);
          return;
        }
        const rounded =
          monthlyOut >= 1000 ? Math.round(monthlyOut / 100) * 100 : Math.round(monthlyOut);
        setSuggestedBuffer(rounded);
      })
      .catch(() => {
        if (!cancelled) setSuggestedBuffer(0);
      });

    return () => {
      cancelled = true;
    };
  }, [open, org.id, settingsTab, canManageOrg, cachedMonthlyOutflow]);

  async function refreshBillingStatus(): Promise<BillingStatusResponse | null> {
    setBillingLoading(true);
    setBillingError(false);
    try {
      const b = await api.getBillingStatus(org.id);
      setBilling(b);
      return b;
    } catch {
      setBillingError(true);
      toast.error('Could not load billing status. Try again.');
      return null;
    } finally {
      setBillingLoading(false);
    }
  }

  async function saveByokConfig(showSuccessToast = true): Promise<boolean> {
    if (!canManageOrg) {
      toast.error('Only workspace owners or admins can update AI key settings');
      return false;
    }
    if (!byokProvider) {
      toast.error('Select a provider first');
      return false;
    }
    const trimmedKey = byokKeyInput.trim();
    const changingProvider = Boolean(
      org.has_byok_key && org.byok_provider && byokProvider !== org.byok_provider,
    );
    if ((!org.has_byok_key || changingProvider) && !trimmedKey) {
      toast.error(
        changingProvider
          ? 'Enter a new API key for this provider'
          : 'Enter an API key first',
      );
      return false;
    }
    if (trimmedKey) {
      if (/[\s\u0000-\u001f\u007f]/.test(trimmedKey)) {
        toast.error('API key must not contain spaces or line breaks');
        return false;
      }
      if (trimmedKey.length < 12) {
        toast.error('API key looks too short');
        return false;
      }
    }

    setByokSaving(true);
    try {
      const updated = await api.updateByok(org.id, {
        provider: byokProvider,
        model: byokModel.trim(),
        ...(trimmedKey ? { api_key: trimmedKey } : {}),
      });
      onUpdated(updated);
      setByokKeyInput('');
      if (showSuccessToast) {
        toast.success('Custom AI key saved');
      }
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save key');
      return false;
    } finally {
      setByokSaving(false);
    }
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    const cleanFullName = fullName.trim();
    const cleanOrgName = name.trim();
    if (!cleanFullName) {
      toast.error('Full name is required');
      return;
    }
    if (canManageOrg && !cleanOrgName) {
      toast.error('Company name is required');
      return;
    }

    const hasLocalPassword = user.has_password !== false;
    const wantsPasswordChange =
      showPassword && Boolean(currentPassword || newPassword || confirmPassword);
    if (wantsPasswordChange) {
      if (hasLocalPassword && !currentPassword) {
        toast.error('Enter your current password');
        return;
      }
      if (newPassword.length < 8) {
        toast.error('New password must be at least 8 characters');
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error('New passwords do not match');
        return;
      }
    }

    const trimmedByokKey = byokKeyInput.trim();
    const trimmedByokModel = byokModel.trim();
    const byokModelUpdated = Boolean(
      org.has_byok_key &&
        byokProvider &&
        byokProvider === org.byok_provider &&
        trimmedByokModel !== (org.byok_model || ''),
    );
    const byokProviderChanged = Boolean(
      org.has_byok_key && byokProvider && byokProvider !== (org.byok_provider || ''),
    );
    const wantsByokSave =
      canManageOrg && (Boolean(trimmedByokKey) || byokModelUpdated || byokProviderChanged);
    if (trimmedByokKey && !byokProvider) {
      toast.error('Select a provider for your AI key');
      return;
    }

    setSaving(true);
    try {
      // Validate password change first so an incorrect password never leaves half-saved org settings
      if (wantsPasswordChange) {
        await api.changePassword({
          ...(hasLocalPassword ? { current_password: currentPassword } : {}),
          new_password: newPassword,
        });
        if (!hasLocalPassword) {
          onUserUpdated({ ...user, has_password: true });
        }
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
      if (wantsByokSave) {
        const okByok = await saveByokConfig(false);
        if (!okByok) return;
      }
      const tasks: Promise<unknown>[] = [];
      if (cleanFullName !== user.full_name) {
        tasks.push(
          api.updateProfile({ full_name: cleanFullName }).then((u) => {
            onUserUpdated(u);
          }),
        );
      }
      if (canManageOrg) {
        tasks.push(
          api
            .updateOrg(org.id, {
              name: cleanOrgName,
              base_currency: currency,
              timezone,
              safety_buffer: safetyBuffer || '0',
              max_apr: maxApr || '36',
            })
            .then((updated) => {
              onUpdated(updated);
            }),
        );
      }
      await Promise.all(tasks);
      toast.success(
        wantsPasswordChange
          ? 'Settings and password updated'
          : wantsByokSave
            ? 'Settings and AI key saved'
            : 'Settings saved',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  const browserTz = detectBrowserTimezone();
  const tzOptions = [
    ...SUPPORTED_TIMEZONES,
    ...(timezone && !SUPPORTED_TIMEZONES.some((t) => t.value === timezone)
      ? [{ value: timezone, label: timezone }]
      : []),
  ];

  const isZeroDecCurrency = currency === 'JPY';
  const hasPasswordInputs = Boolean(
    showPassword && (currentPassword || newPassword || confirmPassword),
  );
  const hasByokChanges = Boolean(
    canManageOrg &&
      (byokKeyInput.trim() ||
        (org.has_byok_key && byokProvider && byokProvider !== (org.byok_provider || '')) ||
        (org.has_byok_key &&
          byokProvider === org.byok_provider &&
          byokModel.trim() !== (org.byok_model || ''))),
  );
  const hasUnsavedChanges =
    fullName.trim() !== user.full_name ||
    hasPasswordInputs ||
    hasByokChanges ||
    (canManageOrg &&
      (name.trim() !== org.name ||
        currency !== org.base_currency ||
        timezone !== (org.timezone || 'UTC') ||
        safetyBuffer !== org.safety_buffer ||
        maxApr !== org.max_apr));

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/40 z-50" />
        <Dialog.Content
          className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-24px)] sm:w-[calc(100vw-32px)] max-w-lg rounded-xl bg-surface border border-line shadow-lg overflow-hidden h-[min(540px,88dvh)] flex flex-col"
        >
          {/* Header + Clean Settings Navigation Tabs */}
          <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-0 border-b border-line shrink-0 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  Settings
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  Workspace defaults, account security, and AI billing
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="pressable p-2 -mr-1 -mt-1 rounded-lg text-muted hover:text-ink hover:bg-subtle/60"
                aria-label="Close"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </Dialog.Close>
            </div>
            <div
              ref={tabIndicator.containerRef}
              role="tablist"
              aria-label="Settings sections"
              className="relative flex items-center gap-4 text-xs -mb-px"
            >
              {SETTINGS_TABS.map((t) => {
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={tabIndicator.registerTab(t.id)}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSettingsTab(t.id)}
                    className={`py-2.5 font-medium transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? !tabIndicator.underlineClipPath
                          ? 'text-ink shadow-[inset_0_-2px_0_0_var(--text-primary)]'
                          : 'text-ink'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                data-ready={tabIndicator.ready ? 'true' : 'false'}
                className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] bg-ink cp-tab-indicator"
                style={{
                  clipPath: tabIndicator.underlineClipPath ?? 'inset(0px 100% 0px 0px)',
                }}
              />
            </div>
          </div>

          {/* Tabbed Body */}
          <div className="p-4 sm:p-6 overflow-y-auto [scrollbar-gutter:stable] scroll-contain flex-1 text-xs">
            <form id="settings-form" onSubmit={handleSaveAll} className="space-y-5">
              {settingsTab === 'workspace' && (
                <section key="workspace" className="space-y-4 cp-tab-panel">
                  {!canManageOrg && (
                    <div className="p-3 rounded-lg bg-canvas border border-line text-[11px] text-muted">
                      Read-only — contact a workspace owner or admin to edit workspace settings.
                    </div>
                  )}

                  <label className="block space-y-1.5">
                    <span className="text-muted">Company name</span>
                    <input
                      type="text"
                      required
                      disabled={!canManageOrg}
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="cp-input w-full px-3 py-2 rounded-lg bg-canvas text-ink disabled:opacity-60"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <span className="text-muted block">Base currency</span>
                      <SelectField
                        value={currency}
                        onChange={setCurrency}
                        options={CURRENCY_OPTIONS}
                        ariaLabel="Base currency"
                        disabled={!canManageOrg}
                        className="w-full"
                      />
                      {currency !== org.base_currency && (
                        <p className="text-[11px] text-warning leading-snug pt-0.5">
                          Updates display symbols only — check your safety buffer
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-muted block">Timezone</span>
                      <SelectField
                        value={timezone}
                        onChange={setTimezone}
                        options={tzOptions}
                        ariaLabel="Timezone"
                        disabled={!canManageOrg}
                        className="w-full"
                      />
                      {timezone === 'UTC' && browserTz && browserTz !== 'UTC' && canManageOrg && (
                        <button
                          type="button"
                          onClick={() => setTimezone(browserTz)}
                          className="text-[11px] text-accent hover:underline text-left leading-snug pt-0.5 py-1"
                        >
                          Use browser timezone ({browserTz})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="org-safety-buffer" className="block text-muted">
                        Safety buffer ({currency})
                      </label>
                      <input
                        id="org-safety-buffer"
                        type="number"
                        inputMode="decimal"
                        disabled={!canManageOrg}
                        min={0}
                        step={isZeroDecCurrency ? '1' : '0.01'}
                        value={safetyBuffer}
                        onChange={(e) => setSafetyBuffer(e.target.value)}
                        className="cp-input w-full px-3 py-2 rounded-lg bg-canvas tabular text-ink disabled:opacity-60"
                      />
                      {suggestedBuffer !== null && suggestedBuffer > 0 ? (
                        Math.abs((Number(safetyBuffer) || 0) - suggestedBuffer) < 1 ? (
                          <p className="text-[11px] text-muted leading-snug">
                            Matches ~1 month of expenses
                          </p>
                        ) : canManageOrg ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSafetyBuffer(
                                isZeroDecCurrency
                                  ? String(Math.round(suggestedBuffer))
                                  : String(suggestedBuffer),
                              )
                            }
                            className="text-[11px] text-accent hover:underline text-left leading-snug py-1"
                          >
                            Use 1-mo expenses (~
                            {formatMoney(suggestedBuffer, currency, { decimals: false })})
                          </button>
                        ) : null
                      ) : (
                        <p className="text-[11px] text-muted leading-snug">
                          {suggestedBuffer === 0
                            ? 'Import a CSV or add bills to estimate 1-mo expenses'
                            : 'Suggested: ~1 month of expenses'}
                        </p>
                      )}
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-muted">Max fair APR (%)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        disabled={!canManageOrg}
                        min={1}
                        max={500}
                        step="0.01"
                        value={maxApr}
                        onChange={(e) => setMaxApr(e.target.value)}
                        className="cp-input w-full px-3 py-2 rounded-lg bg-canvas tabular text-ink disabled:opacity-60"
                      />
                    </label>
                  </div>
                </section>
              )}

              {settingsTab === 'account' && (
                <div key="account" className="space-y-6 cp-tab-panel">
                  <section className="space-y-4">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-canvas border border-line">
                      <div className="w-9 h-9 rounded-full bg-ink text-canvas flex items-center justify-center text-xs font-semibold shrink-0">
                        {getInitials(fullName || user.full_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink truncate" title={fullName || user.full_name}>
                          {fullName || user.full_name}
                        </div>
                        <div className="text-muted truncate" title={user.email}>
                          {user.email}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-subtle text-ink-2 capitalize text-[11px] font-medium shrink-0">
                        {user.role}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-canvas border border-line text-[11px]">
                      <div className="text-muted">
                        Email status:{' '}
                        <span className={user.email_verified ? 'text-good font-medium' : 'text-warning font-medium'}>
                          {user.email_verified ? 'Verified' : 'Unverified'}
                        </span>
                      </div>
                      {user.email_verified === false && (
                        <button
                          type="button"
                          disabled={resendingVerify}
                          onClick={async () => {
                            setResendingVerify(true);
                            try {
                              const r = await api.resendVerification();
                              if (r.already_verified) {
                                onUserUpdated({ ...user, email_verified: true });
                                toast.success('Email is already verified');
                              } else {
                                toast.success('Verification link sent to your email');
                              }
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Could not resend link');
                            } finally {
                              setResendingVerify(false);
                            }
                          }}
                          className="pressable px-2.5 py-1 rounded-md border border-line bg-surface text-ink font-medium hover:border-ink/30 disabled:opacity-40"
                        >
                          {resendingVerify ? 'Sending…' : 'Resend link'}
                        </button>
                      )}
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-muted">Full name</span>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="cp-input w-full px-3 py-2 rounded-lg bg-canvas text-ink"
                      />
                    </label>
                  </section>

                  <section className="pt-5 border-t border-line space-y-3">
                    <button
                      type="button"
                      aria-expanded={showPassword}
                      onClick={() => {
                        setShowPassword((v) => {
                          if (v) {
                            setCurrentPassword('');
                            setNewPassword('');
                            setConfirmPassword('');
                          }
                          return !v;
                        });
                      }}
                      className="w-full flex items-center justify-between text-left py-2 text-ink hover:opacity-80 transition-opacity duration-150"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
                        <Lock className="w-4 h-4 text-muted" strokeWidth={1.6} />
                        {user.has_password === false ? 'Set password' : 'Change password'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted transition-transform duration-150 [transition-timing-function:var(--ease-out)] ${showPassword ? 'rotate-0' : '-rotate-90'}`}
                        strokeWidth={1.6}
                      />
                    </button>

                    <div className="cp-collapse" data-open={showPassword ? 'true' : 'false'}>
                      <div className="cp-collapse-inner">
                        <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
                          {user.has_password !== false && (
                            <div className="space-y-1.5">
                              <label htmlFor="settings-current-password" className="block text-muted">
                                Current password
                              </label>
                              <PasswordInput
                                id="settings-current-password"
                                autoComplete="current-password"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                className="bg-surface"
                              />
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                              <label htmlFor="settings-new-password" className="block text-muted">
                                New password
                              </label>
                              <PasswordInput
                                id="settings-new-password"
                                minLength={8}
                                autoComplete="new-password"
                                placeholder="Min 8 characters"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="bg-surface"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label htmlFor="settings-confirm-password" className="block text-muted">
                                Confirm new password
                              </label>
                              <PasswordInput
                                id="settings-confirm-password"
                                minLength={8}
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="bg-surface"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </form>

            {settingsTab === 'plan' && (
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
                    {org.has_byok_key
                      ? `${billing?.plan_tier ?? org.plan_tier ?? 'free'} · Own key`
                      : (billing?.plan_tier ?? org.plan_tier ?? 'free')}
                  </span>
                </div>

              <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
                {(() => {
                  const tier = billing?.plan_tier ?? org.plan_tier ?? 'free';
                  const used = billing?.tokens_used_period ?? org.tokens_used_period ?? 0;
                  const limit = billing?.monthly_token_limit ?? org.monthly_token_limit ?? 0;
                  const remaining =
                    billing?.tokens_remaining_period ?? Math.max(0, limit - used);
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
                    packTokens % 1_000_000 === 0
                      ? `${packTokens / 1_000_000}M`
                      : packTokens.toLocaleString();
                  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                  const dailyPct =
                    dailyLimit > 0 ? Math.min(100, Math.round((dailyUsed / dailyLimit) * 100)) : 0;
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
                    <>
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
                                    window.location.href = res.url;
                                  }
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : 'Billing action failed');
                                } finally {
                                  setBillingBusy(false);
                                }
                              }}
                              className="pressable px-3 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40 shrink-0"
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
                                    window.location.href = res.url;
                                  }
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : 'Top-up checkout failed');
                                } finally {
                                  setTopupBusy(false);
                                }
                              }}
                              className="pressable px-3 py-2 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30 disabled:opacity-40"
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
                            <QuotaBar
                              label={`Daily safety limit${dailyResetLabel ? ` · resets ${dailyResetLabel}` : ''}`}
                              valueLabel={`${dailyUsed} / ${dailyLimit} today`}
                              pct={dailyPct}
                            />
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
                            <QuotaBar
                              label={`Daily safety limit${dailyResetLabel ? ` · resets ${dailyResetLabel}` : ''}`}
                              valueLabel={`${dailyUsed} / ${dailyLimit} today`}
                              pct={dailyPct}
                            />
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
                    </>
                  );
                })()}
              </div>

              <button
                type="button"
                aria-expanded={showByok}
                onClick={() => setShowByok((v) => !v)}
                className="w-full flex items-center justify-between text-left py-2 text-ink hover:opacity-80 transition-opacity duration-150"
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
                            className="text-[11px] font-medium text-accent hover:underline disabled:opacity-40"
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
                        className="cp-input w-full px-3 py-2 rounded-lg bg-surface text-ink disabled:opacity-60"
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
                      disabled={byokSaving || !canManageOrg}
                      onClick={() => void saveByokConfig(true)}
                      className="pressable px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
                    >
                      {byokSaving ? 'Saving…' : 'Save key'}
                    </button>
                    {org.has_byok_key && (
                      <button
                        type="button"
                        disabled={byokSaving || !canManageOrg}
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
                            setFetchedModels([]);
                            toast.success('Custom AI key removed');
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Could not remove key');
                          } finally {
                            setByokSaving(false);
                          }
                        }}
                        className="pressable px-3.5 py-2 rounded-lg border border-line text-critical hover:bg-critical/10 disabled:opacity-40"
                      >
                        Remove key
                      </button>
                    )}
                  </div>
                  </div>
                </div>
              </div>
            </section>
            )}
          </div>

          {/* Clean Footer (only shown for tabs or edits with pending changes) */}
          {(settingsTab !== 'plan' || hasUnsavedChanges) && (
            <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-surface flex items-center justify-end gap-2 text-xs shrink-0">
              <Dialog.Close className="pressable px-3.5 py-2 rounded-lg border border-line text-ink">
                Cancel
              </Dialog.Close>
              <button
                type="submit"
                form="settings-form"
                disabled={saving || !hasUnsavedChanges}
                className="pressable px-4 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
