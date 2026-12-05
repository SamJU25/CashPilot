'use client';

import { useState } from 'react';
import { AlertTriangle, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api, type BankAccount, type ImportBatch } from '@/lib/api';
import { Money } from '@/components/ui/money';
import { formatShortDate, pluralize, toLocalIsoDate } from '@/lib/format';

interface AccountsViewProps {
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  imports: ImportBatch[];
  onOpenImport: (accountId?: string) => void;
  onRefresh: () => Promise<void> | void;
}

export function AccountsView({
  orgId,
  currency,
  accounts,
  imports,
  onOpenImport,
  onRefresh,
}: AccountsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteBatchKey, setConfirmDeleteBatchKey] = useState<string | null>(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const reviewBatches = imports.filter((b) => b.status === 'needs_review' || b.gap_delta !== null);
  const todayMs = new Date(`${toLocalIsoDate()}T00:00:00`).getTime();
  const isAccountStale = (d: string | null) => {
    if (!d) return false;
    const ms = new Date(`${d.slice(0, 10)}T00:00:00`).getTime();
    return Number.isFinite(ms) && (todayMs - ms) / 86_400_000 > 14;
  };

  async function handleResolveBatch(batch: ImportBatch) {
    await withLock(`resolve:${batch.id}`, async () => {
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
    if (busyIds.has(id)) return;
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      await fn();
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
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
          <p className="text-xs text-muted mt-0.5">{pluralize(accounts.length, 'account')}</p>
        </div>
        <button
          type="button"
          onClick={() => onOpenImport()}
          className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
          Import statement
        </button>
      </div>

      {/* Empty state when 0 accounts exist, compact list when > 4, calm grid when <= 4 */}
      {accounts.length === 0 ? (
        <div className="p-8 rounded-xl bg-surface border border-line text-center space-y-3 text-xs">
          <div className="text-sm font-medium text-ink">No bank accounts yet</div>
          <p className="text-muted max-w-sm mx-auto leading-relaxed">
            Import a read-only CSV or PDF bank statement to add your first account and start tracking balances.
          </p>
          <button
            type="button"
            onClick={() => onOpenImport()}
            className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
            Import statement
          </button>
        </div>
      ) : accounts.length <= 4 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {accounts.map((a) => (
            <div key={a.id} className="p-5 rounded-xl bg-surface border border-line space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-medium text-ink truncate" title={a.name}>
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
                    : 'No statements yet'}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2 pt-1">
                <div className="kpi-num">
                  <Money amount={a.current_balance} currency={currency} decimals={false} />
                </div>
                {confirmDeleteId === a.id ? (
                  <div className="inline-flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      disabled={busyIds.has(a.id)}
                      onClick={() => void handleDeleteAccount(a)}
                      className="pressable px-2.5 py-1.5 rounded-md bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                    >
                      {busyIds.has(a.id) ? 'Removing…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={busyIds.has(a.id)}
                      onClick={() => setConfirmDeleteId(null)}
                      className="pressable px-2.5 py-2 rounded-md border border-line text-muted hover:text-ink disabled:opacity-40"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyIds.has(a.id)}
                    onClick={() => setConfirmDeleteId(a.id)}
                    aria-label={`Remove ${a.name}`}
                    className="pressable p-2 rounded text-muted hover:text-critical disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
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
                  <span className="font-medium truncate">{a.name}</span>
                  {a.account_mask && (
                    <span className="text-xs text-muted shrink-0 tabular">· ••{a.account_mask}</span>
                  )}
                </div>
                <div className="text-xs text-muted">
                  {a.last_transaction_date
                    ? `${isAccountStale(a.last_transaction_date) ? 'Stale · ' : 'Last activity '}${formatShortDate(a.last_transaction_date, true)}`
                    : 'No statements yet'}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Money amount={a.current_balance} currency={currency} decimals={false} className="font-medium" />
                {confirmDeleteId === a.id ? (
                  <div className="inline-flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      disabled={busyIds.has(a.id)}
                      onClick={() => void handleDeleteAccount(a)}
                      className="pressable px-2.5 py-2 rounded-md bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                    >
                      {busyIds.has(a.id) ? 'Removing…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={busyIds.has(a.id)}
                      onClick={() => setConfirmDeleteId(null)}
                      className="pressable px-2.5 py-2 rounded-md border border-line text-muted hover:text-ink disabled:opacity-40"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyIds.has(a.id)}
                    onClick={() => setConfirmDeleteId(a.id)}
                    aria-label={`Remove ${a.name}`}
                    className="pressable p-2 rounded text-muted hover:text-critical disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reconciliation / Tie-out Warnings */}
      {reviewBatches.length > 0 && (
        <div className="rounded-xl bg-surface border border-line divide-y divide-line">
          <div className="px-5 py-3.5 flex items-center justify-between gap-2 text-sm font-medium text-ink">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning" strokeWidth={1.5} />
              Needs review ({reviewBatches.length})
            </span>
            {reviewBatches.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllReviews((v) => !v)}
                className="pressable px-2.5 py-1.5 text-xs text-muted hover:text-ink font-normal"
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
                  {accountMap.get(b.bank_account_id)?.name ?? 'Account'} · Difference{' '}
                  <Money amount={b.gap_delta} currency={currency} signed />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenImport(b.bank_account_id)}
                  className="pressable px-3 py-2 rounded-lg bg-ink text-canvas font-medium"
                >
                  Import missing dates
                </button>
                <button
                  type="button"
                  disabled={busyIds.has(`resolve:${b.id}`)}
                  onClick={() => void handleResolveBatch(b)}
                  className="pressable px-3 py-2 rounded-lg border border-line text-ink hover:bg-subtle disabled:opacity-40"
                >
                  {busyIds.has(`resolve:${b.id}`) ? 'Saving…' : 'Mark resolved'}
                </button>
                {confirmDeleteBatchKey === `review:${b.id}` ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyIds.has(b.id)}
                      onClick={() => void handleUndoBatch(b)}
                      className="pressable px-2.5 py-2 rounded-lg bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                    >
                      {busyIds.has(b.id) ? 'Removing…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={busyIds.has(b.id)}
                      onClick={() => setConfirmDeleteBatchKey(null)}
                      className="pressable px-2.5 py-2 rounded-lg border border-line text-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyIds.has(b.id)}
                    onClick={() => setConfirmDeleteBatchKey(`review:${b.id}`)}
                    className="pressable px-3 py-2 rounded-lg border border-line text-ink hover:bg-subtle disabled:opacity-40"
                  >
                    Remove import
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent Imports with 1-Click Undo */}
      <div className="rounded-xl bg-surface border border-line divide-y divide-line">
        <div className="px-5 py-3.5 text-sm font-medium text-ink">Recent imports</div>
        {imports.length === 0 ? (
          <div className="px-5 py-6 text-xs text-muted">No statements imported yet.</div>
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
                  {b.status === 'needs_review' ? ' · Needs review' : ''}
                </div>
              </div>
              {confirmDeleteBatchKey === `recent:${b.id}` ? (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyIds.has(b.id)}
                    onClick={() => void handleUndoBatch(b)}
                    className="pressable px-2.5 py-2 rounded-md bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                  >
                    {busyIds.has(b.id) ? 'Removing…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={busyIds.has(b.id)}
                    onClick={() => setConfirmDeleteBatchKey(null)}
                    className="pressable px-2.5 py-2 rounded-md border border-line text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyIds.has(b.id)}
                  onClick={() => setConfirmDeleteBatchKey(`recent:${b.id}`)}
                  className="pressable inline-flex items-center gap-1 px-2.5 py-2 text-muted hover:text-critical shrink-0 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Remove
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
