'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { api, type BankAccount, type ForecastResponse } from '@/lib/api';
import { formatDateRange, formatMoney, formatShortDate, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Money } from '@/components/ui/money';

interface CashFlowViewProps {
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  refreshKey: number;
  onNavigateTab: (tab: 'cash' | 'transactions' | 'bills' | 'accounts') => void;
  onNavigateBills?: (sub: 'ap' | 'ar') => void;
}

const HORIZON_OPTIONS = [
  { days: 28 as const, label: '4W' },
  { days: 91 as const, label: '13W' },
  { days: 182 as const, label: '26W' },
];

export function CashFlowView({
  orgId,
  currency,
  accounts,
  refreshKey,
  onNavigateTab,
  onNavigateBills,
}: CashFlowViewProps) {
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [horizonDays, setHorizonDays] = useState<28 | 91 | 182>(91);
  const [showScenario, setShowScenario] = useState(false);
  const [showWeeklyTable, setShowWeeklyTable] = useState(true);

  // Scenario controls
  const [collectIds, setCollectIds] = useState<string[]>([]);
  const [addMonthly, setAddMonthly] = useState('');
  const [spendCutPct, setSpendCutPct] = useState(0);
  const forecastSeqRef = useRef(0);

  const safeMonthly = Math.max(0, Number(addMonthly) || 0);
  const hasScenario = collectIds.length > 0 || safeMonthly > 0 || spendCutPct > 0;

  const loadForecast = useCallback(async () => {
    const seq = ++forecastSeqRef.current;
    setLoading(true);
    try {
      const res = hasScenario
        ? await api.simulateScenario(orgId, {
            horizon_days: horizonDays,
            collect_invoice_ids: collectIds,
            add_monthly_outflow: String(safeMonthly),
            spend_cut_pct: String(spendCutPct),
          })
        : await api.getForecast(orgId, horizonDays);
      if (seq === forecastSeqRef.current) {
        setForecast(res);
        setLoadError(null);
      }
    } catch (err) {
      if (seq === forecastSeqRef.current) {
        const msg = err instanceof Error ? err.message : 'Could not load forecast';
        setLoadError(msg);
        toast.error(msg);
      }
    } finally {
      if (seq === forecastSeqRef.current) {
        setLoading(false);
      }
    }
  }, [orgId, horizonDays, hasScenario, collectIds, safeMonthly, spendCutPct]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadForecast();
    }, hasScenario ? 140 : 0);
    return () => clearTimeout(t);
  }, [loadForecast, refreshKey, hasScenario]);

  if (loading && !forecast) {
    return (
      <div className="space-y-6">
        <div className="cp-skeleton h-12 rounded-xl bg-surface border border-line" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
        <div className="cp-skeleton h-[280px] rounded-xl bg-surface border border-line" />
      </div>
    );
  }

  if (!forecast) {
    return (
      <div className="p-6 rounded-xl bg-surface border border-line flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="text-sm font-medium text-ink">Could not load cash flow forecast</div>
          <p className="text-muted">{loadError || 'Please try again in a moment.'}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadForecast();
          }}
          className="pressable px-4 py-2 rounded-lg bg-ink text-canvas font-medium shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }

  const activeCurve = forecast.scenario ?? forecast.baseline;
  const safetyBuffer = Number(forecast.safety_buffer) || 0;
  const openArTotal = forecast.open_invoices.reduce(
    (sum, inv) => sum + (Number(inv.remaining_amount) || 0),
    0,
  );
  const overdueInvoices = forecast.open_invoices.filter((i) => i.is_overdue);
  const warningCount =
    forecast.data_quality_warnings.open_review_batches +
    forecast.data_quality_warnings.stale_accounts.length;

  const chartData = forecast.baseline.weeks.map((bw, idx) => {
    const sw = forecast.scenario?.weeks[idx];
    return {
      label: `Wk ${bw.week_number}`,
      date: bw.end_date,
      baseline: Number(bw.closing),
      active: sw ? Number(sw.closing) : Number(bw.closing),
      inflows: sw ? sw.inflows : bw.inflows,
      outflows: sw ? sw.outflows : bw.outflows,
      events: (sw ? sw.events : bw.events).join(', '),
    };
  });

  const maxAbsChart = Math.max(
    safetyBuffer,
    ...chartData.flatMap((d) => [Math.abs(d.baseline), Math.abs(d.active)]),
  );
  const minChartVal = Math.min(0, ...chartData.flatMap((d) => [d.baseline, d.active]));
  const maxTickChars = Math.max(
    formatMoney(maxAbsChart, currency, { compact: true }).length,
    formatMoney(minChartVal, currency, { compact: true }).length,
  );
  const yAxisWidth = Math.min(76, Math.max(38, Math.round(maxTickChars * 7.5) + 10));

  function toggleInvoice(id: string) {
    setCollectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-6">
      {/* 1-Line Deterministic Daily Brief */}
      <div className="px-4 sm:px-5 py-3.5 rounded-xl bg-surface border border-line flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="leading-snug text-ink">{forecast.daily_brief}</p>
        {forecast.status_tone !== 'good' && overdueInvoices.length > 0 && (
          <button
            type="button"
            onClick={() => (onNavigateBills ? onNavigateBills('ar') : onNavigateTab('bills'))}
            className="pressable shrink-0 py-1.5 -my-1 text-xs font-medium text-accent hover:underline"
          >
            Chase overdue invoices
          </button>
        )}
      </div>

      {/* 3 Fluid KPI Cards (compact 1+2 layout on mobile so chart stays visible above fold) */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard
          label="Cash today"
          amount={forecast.cash_today}
          currency={currency}
          sublabel={`Across ${pluralize(accounts.length, 'account')}`}
          trustNote={warningCount > 0 ? `${pluralize(warningCount, 'item')} to review` : undefined}
          onClick={() => onNavigateTab('accounts')}
          className="col-span-2 md:col-span-1"
        />
        <KpiCard
          label={`Lowest over ${Math.round(horizonDays / 7)} weeks`}
          amount={activeCurve.lowest_balance}
          currency={currency}
          tone={forecast.status_tone}
          sublabel={
            forecast.status_tone === 'good'
              ? 'Above safety buffer'
              : `Projected ${formatShortDate(activeCurve.lowest_date)}`
          }
          onClick={() => setShowScenario(true)}
        />
        <KpiCard
          label="Unpaid invoices"
          amount={openArTotal}
          currency={currency}
          sublabel={
            overdueInvoices.length > 0
              ? `${pluralize(overdueInvoices.length, 'invoice')} past due`
              : pluralize(forecast.open_invoices.length, 'unpaid invoice')
          }
          onClick={() => (onNavigateBills ? onNavigateBills('ar') : onNavigateTab('bills'))}
        />
      </div>

      {/* Hero 13-Week Cash Chart */}
      <div className="p-5 sm:p-6 rounded-xl bg-surface border border-line space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-ink">
              Next {Math.round(horizonDays / 7)} weeks
            </h2>
            <p className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span>{pluralize(accounts.length, 'account')}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1.5">
                {safetyBuffer > 0 && (
                  <svg width="14" height="2" viewBox="0 0 14 2" aria-hidden="true" className="shrink-0">
                    <line
                      x1="0"
                      y1="1"
                      x2="14"
                      y2="1"
                      stroke="var(--warning)"
                      strokeWidth="2"
                      strokeDasharray="2 3"
                      strokeOpacity="0.85"
                    />
                  </svg>
                )}
                <span>
                  Safety buffer{' '}
                  <Money amount={forecast.safety_buffer} currency={currency} decimals={false} />
                </span>
              </span>
              {hasScenario && (
                <span className="inline-flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-ink">
                    <span className="w-3 h-0.5 bg-accent inline-block" aria-hidden />
                    Scenario
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 border-t border-dashed border-muted inline-block" aria-hidden />
                    Baseline
                  </span>
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {hasScenario && (
              <button
                type="button"
                onClick={() => {
                  setCollectIds([]);
                  setAddMonthly('');
                  setSpendCutPct(0);
                }}
                className="pressable px-2 py-2 text-muted hover:text-ink"
              >
                Reset
              </button>
            )}
            <div
              role="group"
              aria-label="Forecast horizon"
              className="inline-flex items-center rounded-lg border border-line bg-canvas p-0.5"
            >
              {HORIZON_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  aria-pressed={horizonDays === opt.days}
                  onClick={() => setHorizonDays(opt.days)}
                  className={cn(
                    'pressable px-3 py-1.5 rounded-md text-xs font-medium',
                    horizonDays === opt.days
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowScenario((v) => !v)}
              className="pressable px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium"
            >
              {showScenario ? 'Hide scenario' : 'Test a scenario'}
            </button>
          </div>
        </div>

        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
              <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                minTickGap={16}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={yAxisWidth}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatMoney(v, currency, { compact: true })}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as (typeof chartData)[number];
                  return (
                    <div className="rounded-xl bg-surface border border-line px-3.5 py-2.5 shadow-md text-xs space-y-1">
                      <div className="font-medium text-ink">
                        {pt.label} · {formatShortDate(pt.date, true)}
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted">Ending balance</span>
                        <Money amount={pt.active} currency={currency} className="font-medium" />
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted">Money in</span>
                        <Money amount={pt.inflows} currency={currency} signed className="text-good" />
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted">Money out</span>
                        <Money amount={-Math.abs(Number(pt.outflows) || 0)} currency={currency} />
                      </div>
                      {pt.events && (
                        <div className="text-muted pt-1 border-t border-line max-w-[200px] sm:max-w-[240px] break-words">
                          {pt.events}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
              {safetyBuffer > 0 && (
                <ReferenceLine
                  y={safetyBuffer}
                  stroke="var(--warning)"
                  strokeDasharray="2 4"
                  strokeOpacity={0.75}
                />
              )}
              {hasScenario && (
                <Line
                  type="monotone"
                  dataKey="baseline"
                  stroke="var(--text-muted)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <Line
                type="monotone"
                dataKey="active"
                stroke="var(--accent)"
                strokeWidth={2.25}
                dot={{ r: 3, fill: 'var(--accent)' }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Progressive Disclosure Scenario Controls */}
        <div className="cp-collapse" data-open={showScenario ? 'true' : 'false'}>
          <div className="cp-collapse-inner">
            <div className="pt-4 border-t border-line grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="block p-3 rounded-lg border border-line bg-canvas space-y-1.5">
              <span className="text-muted">Add monthly cost or hire ({currency})</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                placeholder="e.g. 4000"
                value={addMonthly}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '' || Number(v) >= 0) setAddMonthly(v);
                }}
                className="w-full px-2.5 py-1.5 rounded-md border border-line bg-surface tabular text-ink"
              />
            </label>

            <label className="block p-3 rounded-lg border border-line bg-canvas space-y-2">
              <div className="flex justify-between">
                <span className="text-muted">Cut everyday spending</span>
                <span className="tabular font-medium text-ink">{spendCutPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={5}
                value={spendCutPct}
                onChange={(e) => setSpendCutPct(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>

            <div className="p-3 rounded-lg border border-line bg-canvas space-y-1.5">
              <div className="text-muted">Collect open invoice in 7 days</div>
              {forecast.open_invoices.length === 0 ? (
                <div className="text-muted">No open invoices to simulate</div>
              ) : (
                <div className="space-y-0.5 max-h-36 overflow-y-auto scroll-contain">
                  {forecast.open_invoices.map((inv) => (
                    <label key={inv.id} className="flex items-center justify-between gap-2 py-1.5 cursor-pointer select-none">
                      <span className="truncate flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={collectIds.includes(inv.id)}
                          onChange={() => toggleInvoice(inv.id)}
                          className="accent-accent w-4 h-4 shrink-0"
                        />
                        <span className="truncate">{inv.customer_name}</span>
                      </span>
                      <Money amount={inv.remaining_amount} currency={currency} decimals={false} />
                    </label>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible 13-Week Breakdown (Mobile stacked cards + Desktop 5-col table) */}
      <div className="rounded-xl bg-surface border border-line overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-line flex items-center justify-between">
          <h3 className="text-sm font-medium text-ink">Weekly breakdown</h3>
          <button
            type="button"
            onClick={() => setShowWeeklyTable((v) => !v)}
            className="pressable px-2.5 py-2 -mr-2 text-xs text-muted hover:text-ink"
          >
            {showWeeklyTable ? 'Collapse' : 'Expand'}
          </button>
        </div>
        <div className="cp-collapse" data-open={showWeeklyTable ? 'true' : 'false'}>
          <div className="cp-collapse-inner">
            <div className="sm:hidden divide-y divide-line text-xs">
              {activeCurve.weeks.map((wk) => {
                const closingNum = Number(wk.closing);
                const closingTone =
                  closingNum < 0
                    ? 'text-critical'
                    : closingNum < safetyBuffer
                      ? 'text-warning'
                      : 'text-ink';
                return (
                  <div key={wk.week_number} className="px-4 py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-ink">Wk {wk.week_number}</span>{' '}
                        <span className="text-muted">· {formatDateRange(wk.start_date, wk.end_date)}</span>
                      </div>
                      <div className={cn('font-medium tabular', closingTone)}>
                        End: <Money amount={wk.closing} currency={currency} decimals={false} />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] text-muted tabular">
                      <div>
                        Start <Money amount={wk.opening} currency={currency} decimals={false} />
                      </div>
                      <div className="text-good text-center">
                        In <Money amount={wk.inflows} currency={currency} signed decimals={false} />
                      </div>
                      <div className="text-right">
                        Out <Money amount={-Math.abs(Number(wk.outflows) || 0)} currency={currency} decimals={false} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px] text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2.5 px-5 font-medium">Week</th>
                  <th className="py-2.5 px-4 font-medium text-right">Start</th>
                  <th className="py-2.5 px-4 font-medium text-right">Money in</th>
                  <th className="py-2.5 px-4 font-medium text-right">Money out</th>
                  <th className="py-2.5 px-5 font-medium text-right">End</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {activeCurve.weeks.map((wk) => {
                  const closingNum = Number(wk.closing);
                  const closingTone =
                    closingNum < 0
                      ? 'text-critical'
                      : closingNum < safetyBuffer
                        ? 'text-warning'
                        : 'text-ink';
                  return (
                    <tr key={wk.week_number} className="hover:bg-canvas">
                      <td className="py-3 px-5 whitespace-nowrap">
                        <span className="font-medium text-ink">Wk {wk.week_number}</span>{' '}
                        <span className="text-muted">· {formatDateRange(wk.start_date, wk.end_date)}</span>
                      </td>
                      <td className="py-3 px-4 text-right text-muted">
                        <Money amount={wk.opening} currency={currency} decimals={false} />
                      </td>
                      <td className="py-3 px-4 text-right text-good">
                        <Money amount={wk.inflows} currency={currency} signed decimals={false} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Money amount={-Math.abs(Number(wk.outflows) || 0)} currency={currency} decimals={false} />
                      </td>
                      <td className={cn('py-3 px-5 text-right font-medium', closingTone)}>
                        <Money amount={wk.closing} currency={currency} decimals={false} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
