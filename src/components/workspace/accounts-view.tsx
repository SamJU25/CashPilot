'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type BankAccount, type ImportBatch } from '@/lib/api';
import { Money } from '@/components/ui/money';
import { formatMoney, formatShortDate, pluralize, toLocalIsoDate } from '@/lib/format';

interface AccountsViewProps {
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  imports: ImportBatch[];
  canManageOrg?: boolean;
  hasSampleBanner?: boolean;
  onOpenImport: (accountId?: string) => void;
  onRefresh: () => Promise<void> | void;
}

function ConfirmRemoveButtons({
  busy,
  onConfirm,
  onCancel,
  confirmLabel = 'Confirm',
}: {
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
}) {
  return (
    <div className="inline-flex items-center gap-2 sm:gap-1.5 text-xs shrink-0">
      <button
        type="button"
        disabled={busy}
        onClick={onCancel}
        className="pressable min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 rounded-md border border-line text-muted hover:text-ink disabled:opacity-40"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className="pressable min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 rounded-md bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
      >
        {busy ? 'Removing…' : confirmLabel}
      </button>
    </div>
  );
}

export function AccountsView({
  orgId,
  currency,
  accounts,
  imports,
  canManageOrg = true,
  hasSampleBanner = false,
  onOpenImport,
  onRefresh,
}: AccountsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteBatchKey, setConfirmDeleteBatchKey] = useState<string | null>(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [accName, setAccName] = useState('');
  const [accInstitution, setAccInstitution] = useState('');
  const [accMask, setAccMask] = useState('');
  const [accBalance, setAccBalance] = useState('0');
  const [savingAcc, setSavingAcc] = useState(false);
  const busyIdsRef = useRef<Set<string>>(new Set());
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const totalBalance = useMemo(
    () => accounts.reduce((sum, a) => sum + Number(a.current_balance || 0), 0),
    [accounts],
  );
  const reviewBatches = useMemo(
    () => imports.filter((b) => b.status === 'needs_review' || b.gap_delta !== null),
    [imports],
  );
  const anchorMs = useMemo(
    () =>
      accounts.reduce((max, a) => {
        if (!a.last_transaction_date) return max;
        const ms = new Date(`${a.last_transaction_date.slice(0, 10)}T00:00:00`).getTime();
        return Number.isFinite(ms) && ms > max ? ms : max;
      }, 0),
    [accounts],
  );
  const fallbackTodayMs = new Date(`${toLocalIsoDate()}T00:00:00`).getTime();
  const isAccountStale = (d: string | null) => {
    if (!d) return false;
    const ms = new Date(`${d.slice(0, 10)}T00:00:00`).getTime();
    if (!Number.isFinite(ms)) return false;
    // Match backend forecast stale rule (>7d behind freshest account), or >14d if single account
    return anchorMs > 0 ? (anchorMs - ms) / 86_400_000 > 7 : (fallbackTodayMs - ms) / 86_400_000 > 14;
  };

  async function handleResolveBatch(batch: ImportBatch) {
    await withLock(batch.id, async () => {
      try {
        await api.resolveImport(orgId, batch.id);
        toast.success(`Marked ${batch.filename} resolved`);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to update batch');
      }
    });
  }

  async function withLock(id: string, fn: () => Promise<void>) {
    if (busyIdsRef.current.has(id)) return;
    busyIdsRef.current.add(id);
    setBusyIds(new Set(busyIdsRef.current));
    try {
      await fn();
    } finally {
      busyIdsRef.current.delete(id);
      setBusyIds(new Set(busyIdsRef.current));
    }
  }

  function openCreateAccountModal() {
    setEditingAccount(null);
    setAccName('');
    setAccInstitution('');
    setAccMask('');
    setAccBalance('0');
    setAccountModalOpen(true);
  }

  function openEditAccountModal(acc: BankAccount) {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccInstitution(acc.institution || '');
    setAccMask(acc.account_mask || '');
    setAccBalance(acc.current_balance);
    setAccountModalOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (savingAcc) return;
    const cleanName = accName.trim();
    const balNum = Number(accBalance || '0');
    if (!cleanName) {
      toast.error('Enter an account name');
      return;
    }
    if (!Number.isFinite(balNum)) {
      toast.error('Enter a valid balance');
      return;
    }
    setSavingAcc(true);
    try {
      if (editingAccount) {
        const balanceChanged = Math.abs(Number(editingAccount.current_balance) - balNum) > 0.0001;
        await api.updateAccount(orgId, editingAccount.id, {
          name: cleanName,
          institution: accInstitution.trim() || null,
          account_mask: accMask.trim() || null,
          ...(balanceChanged ? { current_balance: String(balNum) } : {}),
        });
        toast.success(`Updated ${cleanName}`);
      } else {
        await api.createAccount(orgId, {
          name: cleanName,
          institution: accInstitution.trim() || undefined,
          account_mask: accMask.trim() || undefined,
          current_balance: String(balNum),
        });
        toast.success(`Added ${cleanName}`);
      }
      setAccountModalOpen(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save account');
    } finally {
      setSavingAcc(false);
    }
  }

  async function handleDeleteAccount(acc: BankAccount) {
    await withLock(acc.id, async () => {
      try {
        await api.deleteAccount(orgId, acc.id);
        toast.success(`Removed ${acc.name}`);
        setConfirmDeleteId(null);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to remove account');
      }
    });
  }

  async function handleUndoBatch(batch: ImportBatch) {
    await withLock(batch.id, async () => {
      try {
        await api.undoImport(orgId, batch.id);
        toast.success(`Removed import ${batch.filename}`);
        setConfirmDeleteBatchKey(null);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to remove import');
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-ink">Bank accounts</h2>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {pluralize(accounts.length, 'account')}
            {accounts.length > 0 ? ` · ${formatMoney(totalBalance, currency)} total cash` : ''}
          </p>
        </div>
        {canManageOrg && (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={openCreateAccountModal}
              className="pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-surface text-ink text-xs font-medium hover:bg-subtle whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
              Add account
            </button>
            <button
              type="button"
              onClick={() => onOpenImport()}
              className={
                hasSampleBanner
                  ? 'pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line bg-surface text-ink text-xs font-medium hover:bg-subtle whitespace-nowrap'
                  : 'pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-transparent bg-ink text-canvas text-xs font-medium hover:bg-ink/90 whitespace-nowrap'
              }
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
              Import statement
            </button>
          </div>
        )}
      </div>

      {/* Empty state when 0 accounts exist, compact list when > 4, calm grid when <= 4 */}
      {accounts.length === 0 ? (
        <div className="p-8 rounded-xl bg-surface border border-line text-center space-y-3 text-xs">
          <div className="text-sm font-medium text-ink">No bank accounts yet</div>
          <p className="text-muted max-w-sm mx-auto leading-relaxed">
            Import a read-only CSV or PDF bank statement, or add a manual cash account to start tracking balances.
          </p>
          {canManageOrg && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={openCreateAccountModal}
                className="pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:bg-subtle"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
                Add account
              </button>
              <button
                type="button"
                onClick={() => onOpenImport()}
                className="pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90"
              >
                <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                Import statement
              </button>
            </div>
          )}
        </div>
      ) : accounts.length <= 4 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {accounts.map((a) => (
            <div key={a.id} className="p-5 rounded-xl bg-surface border border-line space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-medium text-ink sm:truncate" title={a.name}>
                    {a.name}
                  </span>
                  {a.account_mask && (
                    <span className="text-xs text-muted shrink-0 tabular">
                      · ••{a.account_mask}
                    </span>
                  )}
                </div>
                <span className="text-muted shrink-0">
                  {a.last_transaction_date
                    ? `${isAccountStale(a.last_transaction_date) ? 'Stale · ' : 'Last activity '}${formatShortDate(a.last_transaction_date, true)}`
                    : a.institution || 'Manual balance'}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2 pt-1">
                <div className="kpi-num min-w-0 flex-1 truncate">
                  <Money amount={a.current_balance} currency={currency} decimals={false} />
                </div>
                {canManageOrg && (
                  confirmDeleteId === a.id ? (
                    <ConfirmRemoveButtons
                      busy={busyIds.has(a.id)}
                      onConfirm={() => void handleDeleteAccount(a)}
                      onCancel={() => setConfirmDeleteId(null)}
                    />
                  ) : (
                    <div className="inline-flex items-center gap-2 sm:gap-1">
                      <button
                        type="button"
                        disabled={busyIds.has(a.id)}
                        onClick={() => openEditAccountModal(a)}
                        aria-label={`Edit ${a.name}`}
                        className="pressable h-11 w-11 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-subtle disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        disabled={busyIds.has(a.id)}
                        onClick={() => setConfirmDeleteId(a.id)}
                        aria-label={`Remove ${a.name}`}
                        className="pressable h-11 w-11 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-critical hover:bg-subtle disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-surface border border-line divide-y divide-line text-sm">
          {accounts.map((a) => (
            <div key={a.id} className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-medium sm:truncate">{a.name}</span>
                  {a.account_mask && (
                    <span className="text-xs text-muted shrink-0 tabular">· ••{a.account_mask}</span>
                  )}
                </div>
                <div className="text-xs text-muted">
                  {a.last_transaction_date
                    ? `${isAccountStale(a.last_transaction_date) ? 'Stale · ' : 'Last activity '}${formatShortDate(a.last_transaction_date, true)}`
                    : a.institution || 'Manual balance'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Money amount={a.current_balance} currency={currency} decimals={false} className="font-medium mr-1" />
                {canManageOrg && (
                  confirmDeleteId === a.id ? (
                    <ConfirmRemoveButtons
                      busy={busyIds.has(a.id)}
                      onConfirm={() => void handleDeleteAccount(a)}
                      onCancel={() => setConfirmDeleteId(null)}
                    />
                  ) : (
                    <div className="inline-flex items-center gap-2 sm:gap-1">
                      <button
                        type="button"
                        disabled={busyIds.has(a.id)}
                        onClick={() => openEditAccountModal(a)}
                        aria-label={`Edit ${a.name}`}
                        className="pressable h-11 w-11 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-subtle disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        disabled={busyIds.has(a.id)}
                        onClick={() => setConfirmDeleteId(a.id)}
                        aria-label={`Remove ${a.name}`}
                        className="pressable h-11 w-11 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-critical hover:bg-subtle disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reconciliation / Tie-out Warnings */}
      {reviewBatches.length > 0 && (
        <div className="rounded-xl bg-surface border border-line divide-y divide-line">
          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 text-sm font-medium text-ink">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning" strokeWidth={1.5} />
              Needs review ({reviewBatches.length})
            </span>
            {reviewBatches.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllReviews((v) => !v)}
                className="pressable min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 text-xs text-muted hover:text-ink font-normal rounded-lg"
              >
                {showAllReviews ? 'Show fewer' : `Show all ${reviewBatches.length}`}
              </button>
            )}
          </div>
          {(showAllReviews ? reviewBatches : reviewBatches.slice(0, 3)).map((b) => (
            <div key={b.id} className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink truncate" title={b.filename}>
                  Balance mismatch in {b.filename}
                </div>
                <div className="text-muted mt-0.5">
                  {accountMap.get(b.bank_account_id)?.name ?? 'Account'}
                  {b.gap_delta !== null ? (
                    <>
                      {' · Difference '}
                      <Money amount={b.gap_delta} currency={currency} signed />
                    </>
                  ) : null}
                </div>
              </div>
              {canManageOrg && (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => onOpenImport(b.bank_account_id)}
                    className="pressable min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90"
                  >
                    Import missing dates
                  </button>
                  <button
                    type="button"
                    disabled={busyIds.has(b.id)}
                    onClick={() => void handleResolveBatch(b)}
                    className="pressable min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line text-ink hover:bg-subtle disabled:opacity-40"
                  >
                    {busyIds.has(b.id) ? 'Saving…' : 'Mark resolved'}
                  </button>
                  {confirmDeleteBatchKey === `review:${b.id}` ? (
                    <ConfirmRemoveButtons
                      busy={busyIds.has(b.id)}
                      confirmLabel={`Delete ${pluralize(b.row_count, 'row')}`}
                      onConfirm={() => void handleUndoBatch(b)}
                      onCancel={() => setConfirmDeleteBatchKey(null)}
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={busyIds.has(b.id)}
                      onClick={() => setConfirmDeleteBatchKey(`review:${b.id}`)}
                      className="pressable min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line text-ink hover:bg-subtle disabled:opacity-40"
                    >
                      Remove import
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Recent Imports with 1-Click Undo */}
      {(accounts.length > 0 || imports.length > 0) && (
        <div className="rounded-xl bg-surface border border-line divide-y divide-line">
          <div className="px-4 sm:px-5 py-3.5 text-sm font-medium text-ink">Recent imports</div>
          {imports.length === 0 ? (
            <div className="px-4 sm:px-5 py-6 text-xs text-muted">No statements imported yet.</div>
          ) : (
            imports.map((b) => (
              <div key={b.id} className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-ink truncate" title={b.filename}>
                    {b.filename}
                  </div>
                  <div className="text-muted mt-0.5">
                    {pluralize(b.row_count, 'row')} ·{' '}
                    {accountMap.get(b.bank_account_id)?.name ?? 'Account'} ·{' '}
                    {formatShortDate(b.created_at, true)}
                    {b.status === 'needs_review' || b.gap_delta !== null ? ' · Needs review' : ''}
                  </div>
                </div>
                {canManageOrg && (
                  confirmDeleteBatchKey === `recent:${b.id}` ? (
                    <ConfirmRemoveButtons
                      busy={busyIds.has(b.id)}
                      confirmLabel={`Delete ${pluralize(b.row_count, 'row')}`}
                      onConfirm={() => void handleUndoBatch(b)}
                      onCancel={() => setConfirmDeleteBatchKey(null)}
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={busyIds.has(b.id)}
                      onClick={() => setConfirmDeleteBatchKey(`recent:${b.id}`)}
                      className="pressable inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-2 rounded-lg text-muted hover:text-critical hover:bg-subtle shrink-0 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Remove
                    </button>
                  )
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Add / Edit Bank Account Modal */}
      <Dialog.Root open={accountModalOpen} onOpenChange={setAccountModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/35 z-50" />
          <Dialog.Content className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-32px)] max-w-md rounded-xl bg-surface border border-line p-5 sm:p-6 shadow-lg space-y-5 max-h-[90dvh] overflow-y-auto scroll-contain">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  {editingAccount ? 'Edit bank account' : 'Add bank account'}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  {editingAccount
                    ? 'Update account label or adjust starting/current balance'
                    : 'Track a manual cash balance before importing statements'}
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 -mr-2 -mt-1 inline-flex items-center justify-center rounded-md text-muted hover:text-ink"
                aria-label="Close"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </Dialog.Close>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-4 text-xs">
              <label className="block space-y-1.5">
                <span className="text-muted">Account name</span>
                <input
                  type="text"
                  required
                  enterKeyHint="next"
                  maxLength={100}
                  placeholder="e.g. Chase Operating"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-muted">Institution (optional)</span>
                  <input
                    type="text"
                    enterKeyHint="next"
                    maxLength={100}
                    placeholder="e.g. JPMorgan Chase"
                    value={accInstitution}
                    onChange={(e) => setAccInstitution(e.target.value)}
                    className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-muted">Last 4</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    enterKeyHint="next"
                    maxLength={4}
                    placeholder="4821"
                    value={accMask}
                    onChange={(e) => setAccMask(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink"
                  />
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-muted">
                  {editingAccount ? `Current balance (${currency})` : `Starting balance (${currency})`}
                </span>
                <input
                  type="number"
                  step={currency === 'JPY' ? '1' : '0.01'}
                  inputMode="decimal"
                  enterKeyHint="done"
                  value={accBalance}
                  onChange={(e) => setAccBalance(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink"
                />
              </label>
              <div className="flex sm:justify-end gap-2 pt-2">
                <Dialog.Close className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line text-ink">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={savingAcc}
                  className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
                >
                  {savingAcc ? 'Saving…' : editingAccount ? 'Save changes' : 'Add account'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
