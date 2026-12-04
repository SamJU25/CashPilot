'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type BankAccount, type TransactionItem, type TransactionList } from '@/lib/api';
import { Money } from '@/components/ui/money';
import { SelectField } from '@/components/ui/select-field';
import { formatShortDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  'Sales',
  'Payroll',
  'Rent',
  'Tax',
  'Software',
  'Supplies',
  'Utilities',
  'Marketing',
  'Travel',
  'General',
  'Transfer',
  'Uncategorized',
];
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: c }));

interface TransactionsViewProps {
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  refreshKey?: number;
}

export function TransactionsView({ orgId, currency, accounts, refreshKey = 0 }: TransactionsViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [accountId, setAccountId] = useState('all');
  const [category, setCategory] = useState('all');
  const [hideTransfers, setHideTransfers] = useState(true);
  const [applyToVendor, setApplyToVendor] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TransactionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const loadSeqRef = useRef(0);

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await api.listTransactions(orgId, {
        account_id: accountId,
        category,
        q: debouncedQuery,
        hide_transfers: hideTransfers,
        page,
        page_size: 50,
      });
      if (seq === loadSeqRef.current) {
        setData(res);
        setLoadError(null);
      }
    } catch (err) {
      if (seq === loadSeqRef.current) {
        const msg = err instanceof Error ? err.message : 'Could not load transactions';
        setLoadError(msg);
        toast.error(msg);
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [orgId, accountId, category, debouncedQuery, hideTransfers, page]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function handleRecategorize(tx: TransactionItem, newCat: string) {
    const prevCat = tx.category;
    setData((curr) =>
      curr
        ? {
            ...curr,
            items: curr.items.map((item) =>
              item.id === tx.id || (applyToVendor && item.counterparty === tx.counterparty)
                ? { ...item, category: newCat }
                : item,
            ),
          }
        : curr,
    );
    setSelectedTx((curr) =>
      curr && (curr.id === tx.id || (applyToVendor && curr.counterparty === tx.counterparty))
        ? { ...curr, category: newCat }
        : curr,
    );
    try {
      await api.patchTransaction(orgId, tx.id, {
        category: newCat,
        apply_to_vendor: applyToVendor,
      });
      toast.success(`Updated to ${newCat}`, {
        action: {
          label: 'Undo',
          onClick: () => {
            void (async () => {
              try {
                await api.patchTransaction(orgId, tx.id, { category: prevCat, apply_to_vendor: applyToVendor });
                setSelectedTx((curr) =>
                  curr && (curr.id === tx.id || (applyToVendor && curr.counterparty === tx.counterparty))
                    ? { ...curr, category: prevCat }
                    : curr,
                );
                await load();
              } catch (undoErr) {
                toast.error(undoErr instanceof Error ? undoErr.message : 'Could not undo change');
              }
            })();
          },
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
      setSelectedTx((curr) =>
        curr && (curr.id === tx.id || (applyToVendor && curr.counterparty === tx.counterparty))
          ? { ...curr, category: prevCat }
          : curr,
      );
      void load();
    }
  }

  const exportUrl = (() => {
    const sp = new URLSearchParams();
    if (accountId !== 'all') sp.set('account_id', accountId);
    if (category !== 'all') sp.set('category', category);
    if (debouncedQuery.trim()) sp.set('q', debouncedQuery.trim());
    if (hideTransfers) sp.set('hide_transfers', 'true');
    const qs = sp.toString();
    return `/api/v1/orgs/${orgId}/transactions/export.csv${qs ? `?${qs}` : ''}`;
  })();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-4">
      {/* Compact Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:w-60">
            <Search
              className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or note"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-line bg-surface text-ink"
            />
          </div>

          <SelectField
            value={accountId}
            onChange={(v) => {
              setAccountId(v);
              setPage(1);
            }}
            ariaLabel="Filter by account"
            className="py-1.5 bg-surface"
            options={[
              { value: 'all', label: 'All accounts' },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />

          <button
            type="button"
            onClick={() => {
              setCategory((c) => (c === 'Uncategorized' ? 'all' : 'Uncategorized'));
              setPage(1);
            }}
            className={cn(
              'pressable px-2.5 py-1.5 rounded-lg border border-line',
              category === 'Uncategorized'
                ? 'bg-ink text-canvas font-medium'
                : 'bg-surface text-muted hover:text-ink',
            )}
          >
            Uncategorized
          </button>

          <label className="inline-flex items-center gap-1.5 text-muted px-1 cursor-pointer">
            <input
              type="checkbox"
              checked={hideTransfers}
              onChange={(e) => {
                setHideTransfers(e.target.checked);
                setPage(1);
              }}
              className="accent-accent"
            />
            Hide transfers
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={applyToVendor}
              onChange={(e) => setApplyToVendor(e.target.checked)}
              className="accent-accent"
            />
            Apply category to vendor
          </label>
          <button
            type="button"
            disabled={total === 0 || exporting}
            onClick={async () => {
              if (total === 0 || exporting) return;
              setExporting(true);
              try {
                await api.downloadAuthenticatedCsv(exportUrl, 'cashpilot-transactions.csv');
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Export failed');
              } finally {
                setExporting(false);
              }
            }}
            className={cn(
              'pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface font-medium text-ink',
              (total === 0 || exporting) && 'opacity-40 pointer-events-none',
            )}
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      {loading && !data ? (
        <div className="rounded-xl bg-surface border border-line divide-y divide-line">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-[52px] px-5 flex items-center justify-between">
              <div className="cp-skeleton h-3 w-48 rounded bg-subtle" />
              <div className="cp-skeleton h-3 w-20 rounded bg-subtle" />
            </div>
          ))}
        </div>
      ) : loadError && !data ? (
        <div className="p-10 rounded-xl bg-surface border border-line text-center space-y-3 text-xs">
          <div className="text-sm font-medium text-ink">Could not load transactions</div>
          <p className="text-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="pressable px-3.5 py-1.5 rounded-lg bg-ink text-canvas font-medium"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 rounded-xl bg-surface border border-line text-center space-y-2 text-xs">
          <div className="text-sm font-medium text-ink">
            {query || accountId !== 'all' || category !== 'all'
              ? 'No matching transactions'
              : hideTransfers
                ? 'No operating transactions yet'
                : 'No transactions imported yet'}
          </div>
          {(query || accountId !== 'all' || category !== 'all' || hideTransfers) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                setAccountId('all');
                setCategory('all');
                setHideTransfers(false);
                setPage(1);
              }}
              className="text-accent hover:underline font-medium"
            >
              {query || accountId !== 'all' || category !== 'all' ? 'Reset filters' : 'Show transfers'}
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-surface border border-line overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-line text-xs text-muted">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {items.map((r) => {
                const isPos = Number(r.amount) > 0;
                const rowCatOptions = CATEGORIES.includes(r.category)
                  ? CATEGORY_OPTIONS
                  : [...CATEGORY_OPTIONS, { value: r.category, label: r.category }];
                return (
                  <tr key={r.id} className="hover:bg-canvas">
                    <td className="py-3 px-4 text-xs tabular whitespace-nowrap text-muted">
                      {formatShortDate(r.posted_on, true)}
                    </td>
                    <td className="py-3 px-4 max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => setSelectedTx(r)}
                        className="text-left w-full truncate font-medium text-ink hover:underline block"
                      >
                        {r.counterparty}
                      </button>
                      {r.is_contra_transfer && (
                        <span className="text-xs text-muted">Transfer between your accounts</span>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 text-xs text-muted whitespace-nowrap max-w-[160px] truncate"
                      title={accountMap.get(r.bank_account_id) ?? 'Account'}
                    >
                      {accountMap.get(r.bank_account_id) ?? 'Account'}
                    </td>
                    <td className="py-3 px-4">
                      <SelectField
                        value={r.category}
                        onChange={(v) => void handleRecategorize(r, v)}
                        options={rowCatOptions}
                        ariaLabel={`Category for ${r.counterparty}`}
                        className="py-1 px-2.5"
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Money
                        amount={r.amount}
                        currency={currency}
                        signed
                        className={cn('font-medium', isPos && 'text-good')}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-side Pagination */}
      {total > 50 && (
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            Showing {(page - 1) * 50 + 1}–{Math.min(page * 50, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="pressable px-3 py-1.5 rounded-lg border border-line bg-surface text-ink disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="pressable px-3 py-1.5 rounded-lg border border-line bg-surface text-ink disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Row Detail Modal for Full Raw Bank Memo */}
      <Dialog.Root open={!!selectedTx} onOpenChange={(o) => !o && setSelectedTx(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="cp-overlay fixed inset-0 bg-black/30 z-50" />
          <Dialog.Content className="cp-drawer-right fixed right-0 top-0 bottom-0 z-50 w-full max-w-sm bg-surface border-l border-line p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] flex flex-col justify-between shadow-xl">
            {selectedTx && (
              <div className="space-y-5 overflow-y-auto scroll-contain">
                <div className="flex items-center justify-between">
                  <Dialog.Title className="text-sm font-semibold text-ink">
                    Transaction details
                  </Dialog.Title>
                  <Dialog.Close aria-label="Close" className="pressable p-2 -mr-1 rounded-md text-muted hover:text-ink">
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </Dialog.Close>
                </div>

                <div className="text-2xl font-medium">
                  <Money amount={selectedTx.amount} currency={currency} signed />
                </div>

                <div className="space-y-3 text-xs pt-3 border-t border-line">
                  <div>
                    <div className="text-muted">Name</div>
                    <div className="font-medium text-ink mt-0.5">{selectedTx.counterparty}</div>
                  </div>
                  <div>
                    <div className="text-muted">Bank description</div>
                    <div className="mt-1 p-3 rounded-lg bg-canvas border border-line break-words text-ink">
                      {selectedTx.description || selectedTx.counterparty}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">Category</span>
                    <SelectField
                      value={selectedTx.category}
                      onChange={(v) => void handleRecategorize(selectedTx, v)}
                      options={
                        CATEGORIES.includes(selectedTx.category)
                          ? CATEGORY_OPTIONS
                          : [{ value: selectedTx.category, label: selectedTx.category }, ...CATEGORY_OPTIONS]
                      }
                      ariaLabel={`Category for ${selectedTx.counterparty}`}
                      className="py-1 px-2.5"
                    />
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted shrink-0">Account</span>
                    <span className="text-ink truncate" title={accountMap.get(selectedTx.bank_account_id) ?? 'Account'}>
                      {accountMap.get(selectedTx.bank_account_id) ?? 'Account'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Date</span>
                    <span className="tabular text-ink">{formatShortDate(selectedTx.posted_on, true)}</span>
                  </div>
                  {selectedTx.running_balance !== null && (
                    <div className="flex justify-between">
                      <span className="text-muted">Balance after</span>
                      <Money amount={selectedTx.running_balance} currency={currency} />
                    </div>
                  )}
                </div>
              </div>
            )}
            <Dialog.Close className="pressable mt-4 w-full py-2 rounded-lg border border-line text-xs font-medium text-ink">
              Close
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
