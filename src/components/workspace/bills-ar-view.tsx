'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type CustomerInvoice, type ScheduledBill } from '@/lib/api';
import { DateField } from '@/components/ui/date-field';
import { Money } from '@/components/ui/money';
import { SelectField } from '@/components/ui/select-field';
import { BILL_CATEGORIES, formatMoney, formatShortDate, getOrgTodayIso } from '@/lib/format';
import { useTabIndicator } from '@/lib/use-tab-indicator';
import { cn } from '@/lib/utils';

const FREQ_OPTIONS = [
  { value: 'one_off', label: 'One-time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'annual', label: 'Yearly' },
];

const FREQ_LABEL: Record<string, string> = Object.fromEntries(
  FREQ_OPTIONS.map((o) => [o.value, o.label]),
);

const BILL_CAT_OPTIONS = [...BILL_CATEGORIES, 'Uncategorized'].map((c) => ({
  value: c,
  label: c,
}));

function shiftIsoDays(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

interface BillsArViewProps {
  orgId: string;
  currency: string;
  timezone?: string;
  bills: ScheduledBill[];
  invoices: CustomerInvoice[];
  initialSub?: 'ap' | 'ar';
  canManageOrg?: boolean;
  onSubChange?: (sub: 'ap' | 'ar') => void;
  onRefresh: () => Promise<void> | void;
}

export function BillsArView({
  orgId,
  currency,
  timezone,
  bills,
  invoices,
  initialSub = 'ap',
  canManageOrg = true,
  onSubChange,
  onRefresh,
}: BillsArViewProps) {
  const [sub, setSub] = useState<'ap' | 'ar'>(initialSub);
  const [billDrawerOpen, setBillDrawerOpen] = useState(false);
  const [invDrawerOpen, setInvDrawerOpen] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [savingInv, setSavingInv] = useState(false);
  const [confirmDismissId, setConfirmDismissId] = useState<string | null>(null);
  const [confirmDeleteBillId, setConfirmDeleteBillId] = useState<string | null>(null);
  const [confirmDeleteInvId, setConfirmDeleteInvId] = useState<string | null>(null);
  const [partialPayInvId, setPartialPayInvId] = useState<string | null>(null);
  const [partialPayAmount, setPartialPayAmount] = useState('');
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const busyIdsRef = useRef<Set<string>>(new Set());
  const subIndicator = useTabIndicator<HTMLDivElement>({
    activeKey: sub,
    radius: 6,
    layoutKey: `${bills.length}:${invoices.length}`,
  });

  function switchSub(next: 'ap' | 'ar') {
    setSub(next);
    onSubChange?.(next);
  }

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  async function withRowLock(id: string, fn: () => Promise<void>) {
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

  // Add / Edit Bill Form State
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [bDirection, setBDirection] = useState<'outflow' | 'inflow'>('outflow');
  const [bLabel, setBLabel] = useState('');
  const [bAmount, setBAmount] = useState('');
  const [bCategory, setBCategory] = useState('Payroll');
  const [bFreq, setBFreq] = useState<ScheduledBill['frequency']>('monthly');
  const [bDate, setBDate] = useState(() => shiftIsoDays(getOrgTodayIso(timezone), 7));

  // Add / Edit Invoice Form State
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [iNum, setINum] = useState('');
  const [iCust, setICust] = useState('');
  const [iAmt, setIAmt] = useState('');
  const [iIssued, setIIssued] = useState(() => getOrgTodayIso(timezone));
  const [iDue, setIDue] = useState(() => shiftIsoDays(getOrgTodayIso(timezone), 30));
  const [iExpected, setIExpected] = useState('');

  const todayIso = getOrgTodayIso(timezone);
  const suggested = useMemo(() => bills.filter((b) => b.status === 'suggested'), [bills]);
  const activeBills = useMemo(() => bills.filter((b) => b.status !== 'suggested'), [bills]);
  const openInvoicesCount = useMemo(
    () => invoices.filter((i) => i.status !== 'paid').length,
    [invoices],
  );
  const overdueInvoicesCount = useMemo(
    () => invoices.filter((i) => i.status !== 'paid' && i.due_on < todayIso).length,
    [invoices, todayIso],
  );
  const sortedInvoices = useMemo(
    () =>
      [...invoices].sort((a, b) => {
        const aPaid = a.status === 'paid' ? 1 : 0;
        const bPaid = b.status === 'paid' ? 1 : 0;
        if (aPaid !== bPaid) return aPaid - bPaid;
        return aPaid ? b.due_on.localeCompare(a.due_on) : a.due_on.localeCompare(b.due_on);
      }),
    [invoices],
  );

  function openNewBillModal() {
    setEditingBillId(null);
    setBDirection('outflow');
    setBLabel('');
    setBAmount('');
    setBCategory('Payroll');
    setBFreq('monthly');
    setBDate(shiftIsoDays(getOrgTodayIso(timezone), 7));
    setBillDrawerOpen(true);
  }

  function openEditBillModal(b: ScheduledBill) {
    setEditingBillId(b.id);
    setBDirection(b.direction === 'inflow' ? 'inflow' : 'outflow');
    setBLabel(b.label);
    setBAmount(b.amount);
    setBCategory(b.category);
    setBFreq(b.frequency);
    setBDate(b.next_due_date);
    setBillDrawerOpen(true);
  }

  async function handleSaveBill(e: React.FormEvent) {
    e.preventDefault();
    if (savingBill) return;
    const cleanLabel = bLabel.trim();
    const amtNum = Number(bAmount);
    if (!cleanLabel) {
      toast.error('Enter a bill label');
      return;
    }
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      toast.error('Enter a valid amount greater than 0');
      return;
    }
    setSavingBill(true);
    try {
      if (editingBillId) {
        await api.updateBill(orgId, editingBillId, {
          direction: bDirection,
          label: cleanLabel,
          category: bCategory,
          amount: bAmount,
          frequency: bFreq,
          next_due_date: bDate,
        });
        toast.success(`Updated ${cleanLabel}`);
      } else {
        await api.createBill(orgId, {
          direction: bDirection,
          label: cleanLabel,
          category: bCategory,
          amount: bAmount,
          frequency: bFreq,
          next_due_date: bDate,
        });
        toast.success(`Scheduled ${cleanLabel}`);
      }
      setEditingBillId(null);
      setBLabel('');
      setBAmount('');
      setBillDrawerOpen(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save bill');
    } finally {
      setSavingBill(false);
    }
  }

  async function handleConfirmSuggested(b: ScheduledBill) {
    await withRowLock(b.id, async () => {
      try {
        await api.updateBill(orgId, b.id, { status: 'active' });
        toast.success(`Added ${b.label} to forecast`);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not update bill');
      }
    });
  }

  async function handleSetBillStatus(b: ScheduledBill, nextStatus: 'active' | 'paused' | 'paid') {
    await withRowLock(b.id, async () => {
      try {
        await api.updateBill(orgId, b.id, { status: nextStatus });
        toast.success(
          nextStatus === 'paused'
            ? `Paused ${b.label}`
            : nextStatus === 'paid'
              ? `Marked ${b.label} paid`
              : `Resumed ${b.label}`,
        );
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not update bill');
      }
    });
  }

  function openNewInvoiceModal() {
    const todayIso = getOrgTodayIso(timezone);
    setEditingInvId(null);
    setINum('');
    setICust('');
    setIAmt('');
    setIIssued(todayIso);
    setIDue(shiftIsoDays(todayIso, 30));
    setIExpected('');
    setInvDrawerOpen(true);
  }

  function openEditInvoiceModal(inv: CustomerInvoice) {
    setEditingInvId(inv.id);
    setINum(inv.invoice_number);
    setICust(inv.customer_name);
    setIAmt(inv.amount);
    setIIssued(inv.issued_on);
    setIDue(inv.due_on);
    setIExpected(inv.expected_payment_date ?? '');
    setInvDrawerOpen(true);
  }

  async function handleDeleteBill(b: ScheduledBill) {
    await withRowLock(b.id, async () => {
      try {
        await api.deleteBill(orgId, b.id);
        toast.success(`Removed ${b.label}`);
        setConfirmDeleteBillId(null);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not remove bill');
      }
    });
  }

  async function handleAddInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (savingInv) return;
    const cleanNum = iNum.trim();
    const cleanCust = iCust.trim();
    const amtNum = Number(iAmt);
    if (!cleanNum) {
      toast.error('Enter an invoice number');
      return;
    }
    if (!cleanCust) {
      toast.error('Enter a customer name');
      return;
    }
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      toast.error('Enter a valid amount greater than 0');
      return;
    }
    if (iDue && iIssued && iDue < iIssued) {
      toast.error('Due date cannot be before issued date');
      return;
    }
    if (iExpected && iIssued && iExpected < iIssued) {
      toast.error('Expected payment date cannot be before issued date');
      return;
    }
    setSavingInv(true);
    try {
      if (editingInvId) {
        await api.updateInvoice(orgId, editingInvId, {
          invoice_number: cleanNum,
          customer_name: cleanCust,
          amount: iAmt,
          issued_on: iIssued,
          due_on: iDue,
          expected_payment_date: iExpected || null,
        });
        toast.success(`Updated invoice ${cleanNum}`);
      } else {
        await api.createInvoice(orgId, {
          invoice_number: cleanNum,
          customer_name: cleanCust,
          amount: iAmt,
          issued_on: iIssued,
          due_on: iDue,
          ...(iExpected ? { expected_payment_date: iExpected } : {}),
        });
        toast.success(`Added invoice ${cleanNum}`);
      }
      setEditingInvId(null);
      setINum('');
      setICust('');
      setIAmt('');
      setIExpected('');
      setInvDrawerOpen(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save invoice');
    } finally {
      setSavingInv(false);
    }
  }

  async function handleSetExpectedDate(inv: CustomerInvoice, val: string) {
    await withRowLock(inv.id, async () => {
      try {
        await api.updateInvoice(orgId, inv.id, { expected_payment_date: val || null });
        toast.success(val ? `Updated expected date for ${inv.customer_name}` : 'Cleared expected date');
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not update invoice');
      }
    });
  }

  async function handleRecordPayment(inv: CustomerInvoice) {
    const payNum = Number(partialPayAmount);
    const totalAmt = Number(inv.amount) || 0;
    const prevPaid = Number(inv.paid_amount) || 0;
    const remaining = Math.max(0, totalAmt - prevPaid);
    if (!Number.isFinite(payNum) || payNum <= 0) {
      toast.error('Enter a payment amount greater than 0');
      return;
    }
    if (payNum > remaining + 0.005) {
      toast.error(`Payment exceeds remaining balance (${formatMoney(remaining, currency)})`);
      return;
    }
    const nextPaid = Math.min(totalAmt, Math.round((prevPaid + payNum) * 100) / 100);
    const prevStatus = inv.status;
    const prevPaidAmount = inv.paid_amount;
    await withRowLock(inv.id, async () => {
      try {
        await api.updateInvoice(orgId, inv.id, { paid_amount: nextPaid.toFixed(2) });
        setPartialPayInvId(null);
        setPartialPayAmount('');
        await onRefresh();
        toast.success(
          nextPaid >= totalAmt
            ? `Marked ${inv.invoice_number} paid`
            : `Recorded ${formatMoney(payNum, currency)} payment on ${inv.invoice_number}`,
          {
            action: {
              label: 'Undo',
              onClick: () => {
                void withRowLock(inv.id, async () => {
                  try {
                    await api.updateInvoice(orgId, inv.id, {
                      status: prevStatus,
                      paid_amount: prevPaidAmount,
                    });
                    await onRefresh();
                  } catch (undoErr) {
                    toast.error(undoErr instanceof Error ? undoErr.message : 'Could not undo payment');
                  }
                });
              },
            },
          },
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not record payment');
      }
    });
  }

  async function handleMarkPaid(inv: CustomerInvoice) {
    const prevStatus = inv.status;
    const prevPaidAmount = inv.paid_amount;
    await withRowLock(inv.id, async () => {
      try {
        await api.updateInvoice(orgId, inv.id, { status: 'paid' });
        await onRefresh();
        toast.success(`Marked ${inv.invoice_number} paid`, {
          action: {
            label: 'Undo',
            onClick: () => {
              void withRowLock(inv.id, async () => {
                try {
                  await api.updateInvoice(orgId, inv.id, {
                    status: prevStatus,
                    paid_amount: prevPaidAmount,
                  });
                  await onRefresh();
                } catch (undoErr) {
                  toast.error(undoErr instanceof Error ? undoErr.message : 'Could not undo payment');
                }
              });
            },
          },
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not mark paid');
      }
    });
  }

  async function handleCopyReminder(inv: CustomerInvoice) {
    const remainingAmt = Math.max(0, (Number(inv.amount) || 0) - (Number(inv.paid_amount) || 0));
    const displayAmt = inv.status === 'partial' ? String(remainingAmt) : inv.amount;
    const note = `Hi ${inv.customer_name}, checking in on invoice ${inv.invoice_number} (${formatMoney(displayAmt, currency)}, due ${formatShortDate(inv.due_on, true)}). Could you share an expected payment date? Thank you.`;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(note);
      toast.success(`Copied reminder for ${inv.customer_name}`);
    } catch {
      toast.error('Could not copy reminder to clipboard');
    }
  }

  async function handleDeleteInvoice(inv: CustomerInvoice) {
    await withRowLock(inv.id, async () => {
      try {
        await api.deleteInvoice(orgId, inv.id);
        toast.success(`Removed invoice ${inv.invoice_number}`);
        setConfirmDeleteInvId(null);
        await onRefresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not remove invoice');
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          ref={subIndicator.containerRef}
          role="tablist"
          aria-label="Bills and invoices"
          className="relative inline-flex max-w-full overflow-x-auto no-scrollbar rounded-lg border border-line bg-surface p-0.5 text-xs"
        >
          {subIndicator.clipPath && (
            <div
              aria-hidden="true"
              data-ready={subIndicator.ready ? 'true' : 'false'}
              className="pointer-events-none absolute inset-0 bg-subtle cp-tab-indicator"
              style={{ clipPath: subIndicator.clipPath }}
            />
          )}
          <button
            ref={subIndicator.registerTab('ap')}
            type="button"
            role="tab"
            aria-selected={sub === 'ap'}
            onClick={() => switchSub('ap')}
            className={cn(
              'pressable relative z-10 transition-colors duration-150 min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-md font-medium whitespace-nowrap',
              sub === 'ap'
                ? subIndicator.clipPath
                  ? 'text-ink'
                  : 'bg-subtle text-ink'
                : 'text-muted hover:text-ink',
            )}
          >
            <span className="sm:hidden">Bills ({activeBills.length})</span>
            <span className="hidden sm:inline">Upcoming bills ({activeBills.length})</span>
          </button>
          <button
            ref={subIndicator.registerTab('ar')}
            type="button"
            role="tab"
            aria-selected={sub === 'ar'}
            onClick={() => switchSub('ar')}
            className={cn(
              'pressable relative z-10 transition-colors duration-150 min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-md font-medium whitespace-nowrap',
              sub === 'ar'
                ? subIndicator.clipPath
                  ? 'text-ink'
                  : 'bg-subtle text-ink'
                : 'text-muted hover:text-ink',
            )}
          >
            <span className="sm:hidden">
              Invoices ({openInvoicesCount}
              {overdueInvoicesCount > 0 ? ` · ${overdueInvoicesCount} overdue` : ''})
            </span>
            <span className="hidden sm:inline">
              Customer invoices ({openInvoicesCount} open
              {overdueInvoicesCount > 0 ? ` · ${overdueInvoicesCount} overdue` : ''})
            </span>
          </button>
        </div>

        {canManageOrg && (
          <button
            type="button"
            onClick={() => (sub === 'ap' ? openNewBillModal() : openNewInvoiceModal())}
            className="pressable w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            {sub === 'ap' ? 'Add bill' : 'Add invoice'}
          </button>
        )}
      </div>

      {sub === 'ap' ? (
        <div key="ap" className="space-y-4 cp-tab-panel">
          {suggested.length > 0 && (
            <div className="rounded-xl bg-surface border border-line divide-y divide-line text-xs">
              <div className="px-4 sm:px-5 py-3 font-medium text-ink">
                Recurring payments detected from your statements
              </div>
              {suggested.map((s) => (
                <div key={s.id} className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0 flex-1 break-words">
                    <div className="font-medium text-ink">{s.label}</div>
                    <div className="text-muted mt-0.5">
                      <Money amount={s.amount} currency={currency} /> · {FREQ_LABEL[s.frequency] ?? s.frequency} · Next{' '}
                      {formatShortDate(s.next_due_date, true)} · {s.category}
                    </div>
                  </div>
                  {canManageOrg && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyIds.has(s.id)}
                        onClick={() => void handleConfirmSuggested(s)}
                        className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90 disabled:opacity-40"
                      >
                        {busyIds.has(s.id) ? 'Adding…' : 'Add to forecast'}
                      </button>
                      {confirmDismissId === s.id ? (
                        <div className="inline-flex items-center gap-2 sm:gap-1.5">
                          <button
                            type="button"
                            disabled={busyIds.has(s.id)}
                            onClick={() => setConfirmDismissId(null)}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-line text-muted hover:text-ink hover:bg-subtle"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(s.id)}
                            onClick={() => {
                              setConfirmDismissId(null);
                              void handleDeleteBill(s);
                            }}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-transparent bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyIds.has(s.id)}
                          onClick={() => setConfirmDismissId(s.id)}
                          className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg border border-line text-muted hover:text-ink hover:bg-subtle disabled:opacity-40"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-surface border border-line divide-y divide-line">
            <div className="px-4 sm:px-5 py-3.5 text-sm font-medium text-ink">Scheduled bills</div>
            {activeBills.length === 0 ? (
              <div className="px-4 sm:px-5 py-8 text-center text-xs text-muted">
                No scheduled bills yet. Add upcoming payroll, rent, or tax to project your cash flow.
              </div>
            ) : (
              activeBills.map((b) => (
                <div key={b.id} className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-medium text-ink sm:truncate">{b.label}</span>
                      {(b.status === 'paused' || b.status === 'paid') && (
                        <span className="px-1.5 py-0.5 rounded bg-subtle text-[11px] text-muted font-medium capitalize shrink-0">
                          {b.status}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted mt-0.5">
                      Next due {formatShortDate(b.next_due_date, true)} · {FREQ_LABEL[b.frequency] ?? b.frequency} · {b.category}
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <Money
                      amount={b.direction === 'inflow' ? b.amount : `-${b.amount}`}
                      currency={currency}
                      signed={b.direction === 'inflow'}
                      className={cn('font-medium mr-1', b.direction === 'inflow' && 'text-good', (b.status === 'paused' || b.status === 'paid') && 'text-muted')}
                    />
                    {canManageOrg && (
                      confirmDeleteBillId === b.id ? (
                        <div className="inline-flex items-center gap-2 sm:gap-1.5 text-xs">
                          <button
                            type="button"
                            disabled={busyIds.has(b.id)}
                            onClick={() => setConfirmDeleteBillId(null)}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-line text-muted hover:text-ink hover:bg-subtle"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(b.id)}
                            onClick={() => void handleDeleteBill(b)}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-transparent bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                          >
                            {busyIds.has(b.id) ? 'Removing…' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 sm:gap-1">
                          <button
                            type="button"
                            disabled={busyIds.has(b.id)}
                            onClick={() =>
                              void handleSetBillStatus(b, b.status === 'active' ? 'paused' : 'active')
                            }
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-line text-xs text-muted hover:text-ink hover:bg-subtle disabled:opacity-40"
                          >
                            {b.status === 'active' ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBillModal(b)}
                            aria-label={`Edit ${b.label}`}
                            className="pressable h-10 w-10 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-subtle"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(b.id)}
                            onClick={() => setConfirmDeleteBillId(b.id)}
                            aria-label={`Delete ${b.label}`}
                            className="pressable h-10 w-10 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-critical hover:bg-subtle disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div key="ar" className="rounded-xl bg-surface border border-line divide-y divide-line cp-tab-panel">
          <div className="px-4 sm:px-5 py-3.5 text-sm font-medium text-ink">Customer invoices</div>
          {invoices.length === 0 ? (
            <div className="px-4 sm:px-5 py-8 text-center text-xs text-muted">
              No customer invoices yet. Add one to include expected payments in your forecast.
            </div>
          ) : (
            sortedInvoices.map((inv) => {
              const isPaid = inv.status === 'paid';
              const isOverdue = !isPaid && inv.due_on < todayIso;
              const remainingAmt = Math.max(0, Number(inv.amount) - Number(inv.paid_amount));
              const displayAmt = inv.status === 'partial' ? String(remainingAmt) : inv.amount;
              return (
                <div key={inv.id} className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-medium text-ink sm:truncate" title={`${inv.customer_name} · ${inv.invoice_number}`}>
                        {inv.customer_name}
                      </span>
                      <span className="text-xs text-muted shrink-0 tabular">
                        {inv.invoice_number}
                      </span>
                      {isOverdue && (
                        <span className="px-1.5 py-0.5 rounded bg-critical/10 text-critical text-[11px] font-medium shrink-0">
                          Past due
                        </span>
                      )}
                    </div>
                    <div className={cn('text-xs mt-0.5', isPaid ? 'text-good' : isOverdue ? 'text-critical' : 'text-muted')}>
                      {isPaid
                        ? 'Paid'
                        : inv.status === 'partial'
                          ? `Remaining · Due ${formatShortDate(inv.due_on, true)}`
                          : `Due ${formatShortDate(inv.due_on, true)}`}{' '}
                      · <Money amount={displayAmt} currency={currency} />
                      {inv.status === 'partial' && (
                        <span className="text-muted">
                          {' '}
                          (<Money amount={inv.paid_amount} currency={currency} /> paid)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:justify-end text-xs">
                    {!isPaid && (
                      <>
                        {canManageOrg && (
                          <>
                            <div className="inline-flex items-center gap-1.5 text-muted">
                              <span>Expected</span>
                              <DateField
                                value={inv.expected_payment_date ?? ''}
                                onChange={(val) => void handleSetExpectedDate(inv, val)}
                                placeholder="Set date"
                                allowClear
                                align="end"
                                ariaLabel={`Expected payment date for ${inv.customer_name}`}
                                className="min-h-[40px] sm:min-h-[32px] sm:h-8 py-1 px-2.5"
                              />
                            </div>
                            {partialPayInvId === inv.id ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void handleRecordPayment(inv);
                                }}
                                className="inline-flex items-center gap-1.5"
                              >
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  enterKeyHint="done"
                                  min={currency === 'JPY' ? '1' : '0.01'}
                                  step={currency === 'JPY' ? '1' : '0.01'}
                                  max={remainingAmt.toFixed(2)}
                                  value={partialPayAmount}
                                  onChange={(e) => setPartialPayAmount(e.target.value)}
                                  aria-label={`Payment received for ${inv.invoice_number}`}
                                  className="cp-input min-h-[40px] sm:min-h-0 sm:h-8 w-24 px-2 py-1 rounded-lg bg-canvas tabular text-ink"
                                />
                                <button
                                  type="submit"
                                  disabled={busyIds.has(inv.id)}
                                  className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90 disabled:opacity-40"
                                >
                                  {busyIds.has(inv.id) ? 'Saving…' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPartialPayInvId(null);
                                    setPartialPayAmount('');
                                  }}
                                  className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-2.5 sm:px-2 rounded-lg border border-line text-muted hover:text-ink hover:bg-subtle"
                                >
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busyIds.has(inv.id)}
                                  onClick={() => {
                                    setPartialPayInvId(inv.id);
                                    setPartialPayAmount(
                                      currency === 'JPY'
                                        ? String(Math.round(remainingAmt))
                                        : remainingAmt.toFixed(2),
                                    );
                                  }}
                                  className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg border border-line text-ink hover:bg-subtle disabled:opacity-40"
                                >
                                  Record payment
                                </button>
                                <button
                                  type="button"
                                  disabled={busyIds.has(inv.id)}
                                  onClick={() => void handleMarkPaid(inv)}
                                  className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90 disabled:opacity-40"
                                >
                                  {busyIds.has(inv.id) ? 'Saving…' : 'Mark paid'}
                                </button>
                              </>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyReminder(inv)}
                          className="pressable inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg border border-line text-ink hover:bg-subtle"
                        >
                          <Copy className="w-3 h-3" strokeWidth={1.75} />
                          Copy reminder
                        </button>
                      </>
                    )}
                    {canManageOrg && (
                      confirmDeleteInvId === inv.id ? (
                        <div className="inline-flex items-center gap-2 sm:gap-1.5 ml-auto sm:ml-0">
                          <button
                            type="button"
                            disabled={busyIds.has(inv.id)}
                            onClick={() => setConfirmDeleteInvId(null)}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-line text-muted hover:text-ink hover:bg-subtle"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(inv.id)}
                            onClick={() => void handleDeleteInvoice(inv)}
                            className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-transparent bg-critical hover:bg-critical/90 text-white font-medium disabled:opacity-40"
                          >
                            {busyIds.has(inv.id) ? 'Removing…' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 sm:gap-1 ml-auto sm:ml-0">
                          <button
                            type="button"
                            onClick={() => openEditInvoiceModal(inv)}
                            aria-label={`Edit invoice ${inv.invoice_number}`}
                            className="pressable h-10 w-10 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-subtle"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(inv.id)}
                            onClick={() => setConfirmDeleteInvId(inv.id)}
                            aria-label={`Delete invoice ${inv.invoice_number}`}
                            className="pressable h-10 w-10 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg text-muted hover:text-critical hover:bg-subtle disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add / Edit Bill Centered Modal */}
      <Dialog.Root open={billDrawerOpen} onOpenChange={setBillDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/35 z-50" />
          <Dialog.Content className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-32px)] max-w-md rounded-xl bg-surface border border-line p-6 shadow-lg space-y-5 max-h-[90dvh] overflow-y-auto scroll-contain">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  {editingBillId ? 'Edit scheduled bill' : 'Schedule upcoming bill'}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  Include upcoming recurring or one-off payments in your forecast
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 -mr-2 -mt-1 inline-flex items-center justify-center rounded-md text-muted hover:text-ink"
                aria-label="Close"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </Dialog.Close>
            </div>
            <form id="bill-form" onSubmit={handleSaveBill} className="space-y-4 text-xs">
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBDirection('outflow')}
                  className={cn(
                    'pressable min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-md font-medium',
                    bDirection === 'outflow' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  Expense (Outflow)
                </button>
                <button
                  type="button"
                  onClick={() => setBDirection('inflow')}
                  className={cn(
                    'pressable min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-md font-medium',
                    bDirection === 'inflow' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  Income (Inflow)
                </button>
              </div>
              <label className="block space-y-1.5">
                <span className="text-muted">Label</span>
                <input
                  type="text"
                  required
                  enterKeyHint="next"
                  maxLength={120}
                  placeholder="e.g. Monthly payroll"
                  value={bLabel}
                  onChange={(e) => setBLabel(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-muted">Amount ({currency})</span>
                <input
                  type="number"
                  required
                  min={currency === 'JPY' ? '1' : '0.01'}
                  step={currency === 'JPY' ? '1' : '0.01'}
                  inputMode="decimal"
                  enterKeyHint="done"
                  value={bAmount}
                  onChange={(e) => setBAmount(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink"
                />
              </label>
              <div className="space-y-1.5">
                <span className="text-muted block">Next due date</span>
                <DateField
                  value={bDate}
                  onChange={setBDate}
                  ariaLabel="Next due date"
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-muted block">Repeats</span>
                  <SelectField
                    value={bFreq}
                    onChange={(v) => setBFreq(v as ScheduledBill['frequency'])}
                    options={FREQ_OPTIONS}
                    ariaLabel="Frequency"
                    className="w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-muted block">Category</span>
                  <SelectField
                    value={bCategory}
                    onChange={setBCategory}
                    options={
                      BILL_CAT_OPTIONS.some((o) => o.value === bCategory)
                        ? BILL_CAT_OPTIONS
                        : [...BILL_CAT_OPTIONS, { value: bCategory, label: bCategory }]
                    }
                    ariaLabel="Category"
                    className="w-full"
                  />
                </div>
              </div>
              <div className="flex sm:justify-end gap-2 pt-2">
                <Dialog.Close className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line text-ink hover:bg-subtle">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={savingBill}
                  className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90 disabled:opacity-40"
                >
                  {savingBill ? 'Saving…' : 'Save bill'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Add Invoice Centered Modal */}
      <Dialog.Root open={invDrawerOpen} onOpenChange={setInvDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/35 z-50" />
          <Dialog.Content className="cp-dialog fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100vw-32px)] max-w-md rounded-xl bg-surface border border-line p-6 shadow-lg space-y-5 max-h-[90dvh] overflow-y-auto scroll-contain">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  {editingInvId ? 'Edit customer invoice' : 'Add customer invoice'}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  Track unpaid receivables and expected payment dates
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 -mr-2 -mt-1 inline-flex items-center justify-center rounded-md text-muted hover:text-ink"
                aria-label="Close"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </Dialog.Close>
            </div>
            <form id="inv-form" onSubmit={handleAddInvoice} className="space-y-4 text-xs">
              <label className="block space-y-1.5">
                <span className="text-muted">Invoice number</span>
                <input
                  type="text"
                  required
                  enterKeyHint="next"
                  maxLength={64}
                  placeholder="INV-1042"
                  value={iNum}
                  onChange={(e) => setINum(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-muted">Customer name</span>
                <input
                  type="text"
                  required
                  enterKeyHint="next"
                  maxLength={120}
                  placeholder="Northstar Retail"
                  value={iCust}
                  onChange={(e) => setICust(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-muted">Amount ({currency})</span>
                <input
                  type="number"
                  required
                  min={currency === 'JPY' ? '1' : '0.01'}
                  step={currency === 'JPY' ? '1' : '0.01'}
                  inputMode="decimal"
                  enterKeyHint="done"
                  value={iAmt}
                  onChange={(e) => setIAmt(e.target.value)}
                  className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-muted block">Issued on</span>
                  <DateField
                    value={iIssued}
                    onChange={setIIssued}
                    ariaLabel="Issued on"
                    className="w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-muted block">Due on</span>
                  <DateField
                    value={iDue}
                    onChange={setIDue}
                    align="end"
                    ariaLabel="Due on"
                    className="w-full"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-muted block">Expected payment date (optional)</span>
                <DateField
                  value={iExpected}
                  onChange={setIExpected}
                  placeholder="Optional"
                  allowClear
                  ariaLabel="Expected payment date"
                  className="w-full"
                />
              </div>
              <div className="flex sm:justify-end gap-2 pt-2">
                <Dialog.Close className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-line text-ink hover:bg-subtle">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={savingInv}
                  className="pressable flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-transparent bg-ink text-canvas font-medium hover:bg-ink/90 disabled:opacity-40"
                >
                  {savingInv ? 'Saving…' : 'Save invoice'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
