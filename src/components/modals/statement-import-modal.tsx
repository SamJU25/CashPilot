'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type BankAccount, type ImportPreview } from '@/lib/api';
import { Money } from '@/components/ui/money';
import { SelectField } from '@/components/ui/select-field';
import { formatMoney, formatShortDate, pluralize } from '@/lib/format';

interface StatementImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  defaultAccountId?: string;
  onImported: () => void;
}

export function StatementImportModal({
  open,
  onOpenChange,
  orgId,
  currency,
  accounts,
  defaultAccountId,
  onImported,
}: StatementImportModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccMask, setNewAccMask] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [ephemeralAccountId, setEphemeralAccountId] = useState<string | null>(null);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setFile(null);
    setPreview(null);
    setBusy(false);
    setDragging(false);
    setEphemeralAccountId(null);
    setNewAccName('');
    setNewAccMask('');
    if (accounts.length > 0) {
      const preferred =
        defaultAccountId && accounts.some((a) => a.id === defaultAccountId)
          ? defaultAccountId
          : accounts[0].id;
      setSelectedAccountId(preferred);
      setCreatingAccount(false);
    } else {
      setSelectedAccountId('');
      setCreatingAccount(true);
    }
  }, [open, accounts, defaultAccountId]);

  async function cleanupEphemeralAccount(accId: string | null) {
    if (!accId) return;
    setEphemeralAccountId(null);
    if (accounts.length === 0) {
      setSelectedAccountId('');
      setCreatingAccount(true);
    } else {
      setSelectedAccountId((prev) =>
        prev && prev !== accId && accounts.some((a) => a.id === prev) ? prev : accounts[0].id,
      );
      setCreatingAccount(false);
    }
    try {
      await api.deleteAccount(orgId, accId);
    } catch {
      // Ignore cleanup errors
    }
  }

  function handleDialogChange(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    if (!nextOpen && ephemeralAccountId) {
      void cleanupEphemeralAccount(ephemeralAccountId);
    }
    onOpenChange(nextOpen);
  }

  async function ensureAccountId(): Promise<{ accId: string; createdNow: boolean }> {
    if (!creatingAccount && selectedAccountId) {
      return { accId: selectedAccountId, createdNow: false };
    }
    if (!newAccName.trim()) {
      throw new Error('Enter a bank account name first');
    }
    const acc = await api.createAccount(orgId, {
      name: newAccName.trim(),
      account_mask: newAccMask.trim() || undefined,
    });
    setSelectedAccountId(acc.id);
    setCreatingAccount(false);
    setEphemeralAccountId(acc.id);
    return { accId: acc.id, createdNow: true };
  }

  async function handleFileSelect(picked: File | null) {
    if (!picked) return;
    const lowerName = picked.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.txt') && !lowerName.endsWith('.pdf')) {
      toast.error('Please upload a CSV, TXT, or PDF statement');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setBusy(true);
    let createdAccId: string | null = null;
    try {
      const { accId, createdNow } = await ensureAccountId();
      if (createdNow) createdAccId = accId;
      const prev = await api.previewImport(orgId, accId, picked);
      setFile(picked);
      setPreview(prev);
    } catch (err) {
      if (createdAccId) {
        await cleanupEphemeralAccount(createdAccId);
      }
      toast.error(err instanceof Error ? err.message : 'Could not parse statement');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
      setBusy(false);
    }
  }

  async function handleCommit() {
    if (!file || !selectedAccountId) return;
    setBusy(true);
    try {
      const res = await api.commitImport(orgId, selectedAccountId, file);
      setEphemeralAccountId(null);
      const notes: string[] = [`Imported ${pluralize(res.inserted_rows, 'new row')}`];
      if (res.duplicate_rows > 0) notes.push(`${pluralize(res.duplicate_rows, 'duplicate')} skipped`);
      if (res.paired_transfers > 0) notes.push(`${pluralize(res.paired_transfers, 'internal transfer')} paired`);
      if (res.suggested_bills > 0) notes.push(`${pluralize(res.suggested_bills, 'recurring bill')} suggested`);
      toast.success(notes.join(' · '));
      if (res.warnings.length > 0) {
        toast.warning(res.warnings[0]);
      }
      onImported();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleDialogChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/35 z-50" />
        <Dialog.Content className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-32px)] max-w-lg rounded-xl bg-surface border border-line p-6 shadow-lg space-y-5 max-h-[90dvh] overflow-y-auto scroll-contain">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-ink">
                Import bank statement
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted mt-0.5">
                {preview
                  ? 'Step 2 of 2: Check rows and balances before saving'
                  : 'Step 1 of 2: Choose a bank account and CSV or PDF file'}
              </Dialog.Description>
            </div>
            <Dialog.Close
              disabled={busy}
              className="pressable p-2 -mr-1 rounded-md text-muted hover:text-ink disabled:opacity-40"
              aria-label="Close"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </Dialog.Close>
          </div>

          {!preview ? (
            <div key="step-1" className="cp-step-in space-y-4 text-xs">
              {accounts.length > 0 && !creatingAccount ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Bank account</span>
                    <button
                      type="button"
                      onClick={() => setCreatingAccount(true)}
                      className="pressable px-2 py-1 -my-1 text-accent hover:underline font-medium"
                    >
                      + New account
                    </button>
                  </div>
                  <SelectField
                    value={selectedAccountId}
                    onChange={setSelectedAccountId}
                    ariaLabel="Bank account"
                    className="w-full"
                    options={accounts.map((a) => ({
                      value: a.id,
                      label: `${a.name}${a.account_mask ? ` (••${a.account_mask})` : ''}`,
                    }))}
                  />
                </div>
              ) : (
                <div className="space-y-3 p-3.5 rounded-lg bg-canvas border border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink">New bank account</span>
                    {accounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCreatingAccount(false)}
                        className="pressable px-2 py-1 -my-1 text-muted hover:text-ink"
                      >
                        Use existing
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="col-span-2 space-y-1">
                      <span className="text-muted">Account name</span>
                      <input
                        type="text"
                        maxLength={100}
                        placeholder="e.g. Chase Operating"
                        value={newAccName}
                        onChange={(e) => setNewAccName(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-line bg-surface text-ink"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-muted">Last 4</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="4821"
                        value={newAccMask}
                        onChange={(e) => setNewAccMask(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full px-2.5 py-2 rounded-lg border border-line bg-surface text-ink tabular"
                      />
                    </label>
                  </div>
                </div>
              )}

              <input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,.pdf"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!busy) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (busy) return;
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  if (dropped) void handleFileSelect(dropped);
                }}
                className={`pressable w-full py-8 px-4 rounded-lg border border-dashed text-center space-y-1.5 disabled:opacity-50 transition-colors ${
                  dragging
                    ? 'border-ink bg-subtle/60'
                    : 'border-line bg-canvas hover:border-ink/35'
                }`}
              >
                <Upload className="w-4 h-4 mx-auto text-muted" strokeWidth={1.5} />
                <div className="text-sm font-medium text-ink">
                  {busy
                    ? 'Reading statement…'
                    : dragging
                      ? 'Drop statement to preview'
                      : 'Drop a CSV or PDF here, or browse'}
                </div>
                <div className="text-xs text-muted">
                  Checks for duplicates and balance mismatches automatically
                </div>
              </button>
            </div>
          ) : (
            <div key="step-2" className="cp-step-in space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-canvas border border-line flex items-start gap-2.5">
                {preview.gap_count === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-good shrink-0 mt-0.5" strokeWidth={1.75} />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" strokeWidth={1.75} />
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="font-medium text-ink truncate" title={preview.filename}>
                    {preview.filename}
                  </div>
                  <div className="text-muted">
                    {pluralize(preview.new_rows, 'new row')} · {pluralize(preview.duplicate_rows, 'duplicate')} skipped
                  </div>
                  <div className="text-muted">
                    {preview.gap_count === 0
                      ? 'All balances match'
                      : `${pluralize(preview.gap_count, 'balance mismatch', 'balance mismatches')} found (${formatMoney(preview.gap_delta, currency, { signed: true })})`}
                  </div>
                </div>
              </div>

              {preview.warnings.length > 0 && (
                <div className="p-3 rounded-lg bg-warning/10 border border-warning/25 text-ink space-y-1">
                  {preview.warnings.slice(0, 3).map((w, idx) => (
                    <div key={idx}>{w}</div>
                  ))}
                  {preview.warnings.length > 3 && (
                    <div className="text-muted">+{preview.warnings.length - 3} more warnings</div>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-line overflow-x-auto">
                <div className="px-3 py-1.5 bg-canvas border-b border-line text-[11px] text-muted">
                  Showing first {preview.sample_rows.length} of {pluralize(preview.total_rows, 'row')}
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Name</th>
                      <th className="py-2 px-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {preview.sample_rows.map((r, i) => (
                      <tr key={i} className={r.is_duplicate ? 'opacity-50' : ''}>
                        <td className="py-2 px-3 tabular whitespace-nowrap text-muted">
                          {formatShortDate(r.posted_on, true)}
                        </td>
                        <td className="py-2 px-3 max-w-[200px] truncate text-ink">
                          {r.counterparty}
                          {r.is_duplicate && (
                            <span className="ml-1.5 text-[11px] text-muted">
                              (Duplicate)
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <Money amount={r.amount} currency={currency} signed />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {preview.new_rows === 0 && (
                <p className="text-muted text-center">
                  All rows in this file are already imported in your workspace.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (busy) return;
                    if (ephemeralAccountId) {
                      void cleanupEphemeralAccount(ephemeralAccountId);
                    }
                    setPreview(null);
                    setFile(null);
                  }}
                  className="pressable px-3.5 py-2 rounded-lg border border-line text-ink disabled:opacity-40"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy || preview.new_rows === 0}
                  onClick={() => void handleCommit()}
                  className="pressable px-4 py-2 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
                >
                  {busy ? 'Importing…' : `Import ${pluralize(preview.new_rows, 'row')}`}
                </button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
