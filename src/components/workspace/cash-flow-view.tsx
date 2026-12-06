'use client';

import * as Popover from '@radix-ui/react-popover';
import { Download } from 'lucide-react';
import { type MutableRefObject, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { api, type BankAccount, type ForecastResponse, type Org } from '@/lib/api';
import { formatDateRange, formatMoney, formatShortDate, pluralize } from '@/lib/format';
import { useTabIndicator } from '@/lib/use-tab-indicator';
import { cn } from '@/lib/utils';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Money } from '@/components/ui/money';

interface HorizonCacheState {
  key: string;
  map: Partial<Record<28 | 91 | 182, ForecastResponse>>;
}

interface CashFlowViewProps {
  orgId: string;
  currency: string;
  accounts: BankAccount[];
  refreshKey: number;
  canManageOrg?: boolean;
  sharedBaselineCacheRef?: MutableRefObject<HorizonCacheState>;
  onOrgUpdated?: (org: Org) => void;
  onNavigateTab: (tab: 'cash' | 'transactions' | 'bills' | 'accounts') => void;
  onNavigateBills?: (sub: 'ap' | 'ar') => void;
}

const HORIZON_OPTIONS = [
  { days: 28 as const, label: '4W' },
  { days: 91 as const, label: '13W' },
  { days: 182 as const, label: '26W' },
];

function computeNiceScale(minRaw: number, maxRaw: number): { domainMin: number; domainMax: number; ticks: number[] } {
  const minVal = Math.min(0, minRaw);
  const maxVal = Math.max(100, maxRaw);
  const span = Math.max(100, maxVal - minVal);
  const rawStep = span / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;

  const domainMin = minVal < 0 ? Math.floor((minVal * 1.04) / step) * step : 0;
  const domainMax = Math.ceil((maxVal * 1.04) / step) * step;
  const ticks: number[] = [];
  for (let v = domainMin; v <= domainMax + step * 0.001 && ticks.length < 8; v += step) {
    ticks.push(Math.round(v));
  }
  return { domainMin, domainMax, ticks };
}

function getClosingTone(closingNum: number, safetyBuffer: number): string {
  if (closingNum < 0) return 'text-critical';
  if (closingNum < safetyBuffer) return 'text-warning';
  return 'text-ink';
}

export function CashFlowView({
  orgId,
  currency,
  accounts,
  refreshKey,
  canManageOrg = true,
  sharedBaselineCacheRef,
  onOrgUpdated,
  onNavigateTab,
  onNavigateBills,
}: CashFlowViewProps) {
  const localBaselineCacheRef = useRef<HorizonCacheState>({ key: '', map: {} });
  const baselineCacheRef = sharedBaselineCacheRef ?? localBaselineCacheRef;
  const cacheKey = `${orgId}:${refreshKey}`;
  const [horizonDays, setHorizonDays] = useState<28 | 91 | 182>(91);
  const [forecast, setForecast] = useState<ForecastResponse | null>(() => {
    const cache = baselineCacheRef.current;
    return cache.key === cacheKey ? (cache.map[91] ?? null) : null;
  });
  const [loading, setLoading] = useState(() => {
    const cache = baselineCacheRef.current;
    return !(cache.key === cacheKey && cache.map[91]);
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showScenario, setShowScenario] = useState(false);
  const [showWeeklyTable, setShowWeeklyTable] = useState(true);
  const [bufferOpen, setBufferOpen] = useState(false);
  const [bufferInput, setBufferInput] = useState('');
  const [savingBuffer, setSavingBuffer] = useState(false);

  // Scenario controls
  const [collectIds, setCollectIds] = useState<string[]>([]);
  const [addMonthly, setAddMonthly] = useState('');
  const [spendCutPct, setSpendCutPct] = useState(0);
  const forecastSeqRef = useRef(0);
  const scenarioAbortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<{
    key: string;
    map: Partial<Record<28 | 91 | 182, Promise<ForecastResponse>>>;
  }>({ key: '', map: {} });
  const scenarioRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const horizonIndicator = useTabIndicator<HTMLDivElement>({
    activeKey: String(horizonDays),
    radius: 6,
  });

  const parsedMonthly = Number(addMonthly);
  const safeMonthly = Number.isFinite(parsedMonthly) && parsedMonthly > 0 ? parsedMonthly : 0;
  const hasScenario = collectIds.length > 0 || safeMonthly > 0 || spendCutPct > 0;

  const getOrStartBaseline = useCallback(
    (days: 28 | 91 | 182, keyAtStart: string): Promise<ForecastResponse> => {
      if (inFlightRef.current.key !== keyAtStart) {
        inFlightRef.current = { key: keyAtStart, map: {} };
      }
      const existing = inFlightRef.current.map[days];
      if (existing) return existing;

      const req = api
        .getForecast(orgId, days)
        .then((res) => {
          if (baselineCacheRef.current.key === keyAtStart) {
            baselineCacheRef.current.map[days] = res;
          }
          return res;
        })
        .finally(() => {
          if (inFlightRef.current.key === keyAtStart) {
            delete inFlightRef.current.map[days];
          }
        });
      inFlightRef.current.map[days] = req;
      return req;
    },
    [orgId, baselineCacheRef],
  );

  const prefetchOtherHorizons = useCallback(
    (loadedHorizon: 28 | 91 | 182, keyAtStart: string) => {
      const others = ([28, 91, 182] as const).filter(
        (d) => d !== loadedHorizon && !baselineCacheRef.current.map[d],
      );
      for (const d of others) {
        void getOrStartBaseline(d, keyAtStart).catch(() => {
          // Silent best-effort prefetch
        });
      }
    },
    [baselineCacheRef, getOrStartBaseline],
  );

  const loadForecast = useCallback(async () => {
    if (baselineCacheRef.current.key !== cacheKey) {
      baselineCacheRef.current = { key: cacheKey, map: {} };
    }

    if (!hasScenario && baselineCacheRef.current.map[horizonDays]) {
      const cached = baselineCacheRef.current.map[horizonDays]!;
      scenarioAbortRef.current?.abort();
      scenarioAbortRef.current = null;
      forecastSeqRef.current += 1;
      setForecast(cached);
      setLoadError(null);
      setLoading(false);
      prefetchOtherHorizons(horizonDays, cacheKey);
      return;
    }

    const seq = ++forecastSeqRef.current;
    scenarioAbortRef.current?.abort();
    const controller = hasScenario ? new AbortController() : null;
    scenarioAbortRef.current = controller;
    setLoading(true);
    try {
      const res = hasScenario
        ? await api.simulateScenario(
            orgId,
            {
              horizon_days: horizonDays,
              collect_invoice_ids: collectIds,
              add_monthly_outflow: String(safeMonthly),
              spend_cut_pct: String(spendCutPct),
            },
            controller?.signal,
          )
        : await getOrStartBaseline(horizonDays, cacheKey);
      if (seq === forecastSeqRef.current) {
        if (!hasScenario && baselineCacheRef.current.key === cacheKey) {
          baselineCacheRef.current.map[horizonDays] = res;
          prefetchOtherHorizons(horizonDays, cacheKey);
        }
        setForecast(res);
        setLoadError(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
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
  }, [
    orgId,
    cacheKey,
    horizonDays,
    hasScenario,
    collectIds,
    safeMonthly,
    spendCutPct,
    baselineCacheRef,
    getOrStartBaseline,
    prefetchOtherHorizons,
  ]);

  useEffect(() => {
    if (!hasScenario && baselineCacheRef.current.key === cacheKey && baselineCacheRef.current.map[horizonDays]) {
      scenarioAbortRef.current?.abort();
      scenarioAbortRef.current = null;
      forecastSeqRef.current += 1;
      setForecast(baselineCacheRef.current.map[horizonDays]!);
      setLoadError(null);
      setLoading(false);
      prefetchOtherHorizons(horizonDays, cacheKey);
      return;
    }
    if (!hasScenario) {
      void loadForecast();
      return () => {
        scenarioAbortRef.current?.abort();
      };
    }
    const t = setTimeout(() => {
      void loadForecast();
    }, 120);
    return () => {
      clearTimeout(t);
      scenarioAbortRef.current?.abort();
    };
  }, [loadForecast, cacheKey, horizonDays, hasScenario, baselineCacheRef, prefetchOtherHorizons]);

  useEffect(() => {
    if (!forecast) return;
    const validIds = new Set(forecast.open_invoices.map((i) => i.id));
    setCollectIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [forecast]);

  function handleSelectHorizon(nextHorizon: 28 | 91 | 182) {
    if (nextHorizon === horizonDays) return;
    if (!hasScenario && baselineCacheRef.current.key === cacheKey) {
      const cached = baselineCacheRef.current.map[nextHorizon];
      if (cached) {
        forecastSeqRef.current += 1;
        setForecast(cached);
        setLoadError(null);
        setLoading(false);
      }
    }
    setHorizonDays(nextHorizon);
  }

  const safetyBuffer = Number(forecast?.safety_buffer ?? 0) || 0;
  const chartData = useMemo(
    () =>
      forecast
        ? forecast.baseline.weeks.map((bw, idx) => {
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
          })
        : [],
    [forecast],
  );

  const { domainMin, domainMax, ticks: yTicks, yAxisWidth } = useMemo(() => {
    const allChartVals = chartData.flatMap((d) => [d.baseline, d.active]);
    const maxChartVal = Math.max(0, safetyBuffer, ...allChartVals);
    const minChartVal = Math.min(0, ...allChartVals);
    const scale = computeNiceScale(minChartVal, maxChartVal);
    const maxTickChars = Math.max(
      ...scale.ticks.map((t) => formatMoney(t, currency, { compact: true }).length),
    );
    return {
      ...scale,
      yAxisWidth: Math.min(72, Math.max(40, Math.round(maxTickChars * 6.8) + 8)),
    };
  }, [chartData, safetyBuffer, currency]);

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
  const openArTotal = forecast.open_invoices.reduce(
    (sum, inv) => sum + (Number(inv.remaining_amount) || 0),
    0,
  );
  const overdueInvoices = forecast.open_invoices.filter((i) => i.is_overdue);
  const warningCount =
    forecast.data_quality_warnings.open_review_batches +
    forecast.data_quality_warnings.stale_accounts.length;
  const endingBalance = activeCurve.weeks[activeCurve.weeks.length - 1]?.closing;
  const lowestBalanceNum = Number(activeCurve.lowest_balance);
  const minWeeklyEnd = chartData.length > 0 ? Math.min(...chartData.map((d) => d.active)) : lowestBalanceNum;
  const isMidWeekDip = Number.isFinite(lowestBalanceNum) && lowestBalanceNum < minWeeklyEnd;

  function toggleInvoice(id: string) {
    setCollectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-6">
      {/* Alert Banner (only shown when cash dips below safety buffer or goes negative) */}
      {forecast.status_tone !== 'good' && (
        <div
          className={cn(
            'px-4 sm:px-5 py-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-sm',
            forecast.status_tone === 'critical'
              ? 'bg-critical/[0.04] border-critical/25'
              : 'bg-warning/[0.05] border-warning/30',
          )}
        >
          <p className="leading-snug text-ink flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                forecast.status_tone === 'critical' ? 'bg-critical' : 'bg-warning',
              )}
            />
            <span>{forecast.daily_brief}</span>
          </p>
          {overdueInvoices.length > 0 && (
            <button
              type="button"
              onClick={() => (onNavigateBills ? onNavigateBills('ar') : onNavigateTab('bills'))}
              className="pressable shrink-0 min-h-[40px] sm:min-h-0 py-2 -my-1 inline-flex items-center text-xs font-medium text-accent hover:underline"
            >
              Chase overdue invoices
            </button>
          )}
        </div>
      )}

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
          label={`${Math.round(horizonDays / 7)}-week low`}
          amount={activeCurve.lowest_balance}
          currency={currency}
          tone={forecast.status_tone}
          sublabel={
            forecast.status_tone === 'good'
              ? safetyBuffer > 0
                ? 'Above safety buffer'
                : 'Positive through horizon'
              : `${isMidWeekDip ? 'Daily mid-week low' : 'Daily low'} · ${formatShortDate(activeCurve.lowest_date)}`
          }
          onClick={() => {
            setShowScenario(true);
            window.requestAnimationFrame(() => {
              scenarioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
          }}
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

      {/* Hero Cash Flow Chart */}
      <div className="p-4 sm:p-6 rounded-xl bg-surface border border-line space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <h2 className="text-sm font-medium text-ink">
              Next {Math.round(horizonDays / 7)} weeks
            </h2>
            <div className="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {endingBalance !== undefined && (
                <span className="tabular">
                  Ending{' '}
                  <Money amount={endingBalance} currency={currency} decimals={false} className="text-ink font-medium" />
                </span>
              )}
              {canManageOrg && onOrgUpdated ? (
                <Popover.Root
                  open={bufferOpen}
                  onOpenChange={(nextOpen) => {
                    if (nextOpen) setBufferInput(String(safetyBuffer));
                    setBufferOpen(nextOpen);
                  }}
                >
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      title="Edit safety buffer"
                      className="pressable inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-0.5 rounded-md border border-line bg-canvas text-ink-2 hover:text-ink hover:border-ink/25"
                    >
                      {safetyBuffer > 0 && (
                        <span className="w-3.5 border-t-[1.5px] border-dashed border-warning shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        Safety buffer{' '}
                        <Money amount={forecast.safety_buffer} currency={currency} decimals={false} className="text-ink font-medium" />
                      </span>
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      align="start"
                      sideOffset={6}
                      collisionPadding={12}
                      className="cp-popover z-50 w-64 max-w-[calc(100vw-24px)] rounded-xl bg-surface border border-line p-3.5 shadow-lg text-xs space-y-2.5"
                    >
                      <div className="font-medium text-ink">Safety buffer ({currency})</div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (savingBuffer) return;
                          const val = Number(bufferInput || '0');
                          if (!Number.isFinite(val) || val < 0) {
                            toast.error('Enter 0 or a positive buffer amount');
                            return;
                          }
                          setSavingBuffer(true);
                          try {
                            const updated = await api.updateOrg(orgId, { safety_buffer: String(val) });
                            onOrgUpdated(updated);
                            setBufferOpen(false);
                            toast.success('Safety buffer updated');
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Could not update buffer');
                          } finally {
                            setSavingBuffer(false);
                          }
                        }}
                        className="space-y-2"
                      >
                        <input
                          type="number"
                          inputMode="decimal"
                          enterKeyHint="done"
                          min={0}
                          step={currency === 'JPY' ? '1' : '0.01'}
                          value={bufferInput}
                          onChange={(e) => setBufferInput(e.target.value)}
                          className="cp-input w-full min-h-[40px] sm:min-h-0 px-2.5 py-1.5 rounded-lg bg-canvas tabular text-ink"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={savingBuffer || safetyBuffer === 0}
                            onClick={async () => {
                              setSavingBuffer(true);
                              try {
                                const updated = await api.updateOrg(orgId, { safety_buffer: '0' });
                                onOrgUpdated(updated);
                                setBufferOpen(false);
                                toast.success('Safety buffer cleared');
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Could not clear buffer');
                              } finally {
                                setSavingBuffer(false);
                              }
                            }}
                            className="pressable min-h-[40px] sm:min-h-0 px-2 py-1.5 rounded-md text-muted hover:text-ink disabled:opacity-40"
                          >
                            Clear ({formatMoney(0, currency, { decimals: false })})
                          </button>
                          <button
                            type="submit"
                            disabled={savingBuffer}
                            className="pressable min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-ink text-canvas font-medium disabled:opacity-40"
                          >
                            {savingBuffer ? 'Saving…' : 'Apply'}
                          </button>
                        </div>
                      </form>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  {safetyBuffer > 0 && (
                    <span className="w-3.5 border-t-[1.5px] border-dashed border-warning shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    Safety buffer{' '}
                    <Money amount={forecast.safety_buffer} currency={currency} decimals={false} />
                  </span>
                </span>
              )}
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
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 text-xs shrink-0">
            <div
              ref={horizonIndicator.containerRef}
              role="group"
              aria-label="Forecast horizon"
              className="relative inline-flex items-center h-10 sm:h-8 rounded-lg border border-line bg-canvas p-0.5"
            >
              {horizonIndicator.clipPath && (
                <div
                  aria-hidden="true"
                  data-ready={horizonIndicator.ready ? 'true' : 'false'}
                  className="pointer-events-none absolute inset-0 bg-surface shadow-sm cp-tab-indicator"
                  style={{ clipPath: horizonIndicator.clipPath }}
                />
              )}
              {HORIZON_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  ref={horizonIndicator.registerTab(String(opt.days))}
                  type="button"
                  aria-pressed={horizonDays === opt.days}
                  onClick={() => handleSelectHorizon(opt.days)}
                  className={cn(
                    'pressable relative z-10 h-full px-3.5 sm:px-3 rounded-md text-xs font-medium inline-flex items-center transition-colors duration-150',
                    horizonDays === opt.days
                      ? horizonIndicator.clipPath
                        ? 'text-ink'
                        : 'bg-surface text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {hasScenario && (
                <button
                  type="button"
                  onClick={() => {
                    setCollectIds([]);
                    setAddMonthly('');
                    setSpendCutPct(0);
                  }}
                  className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg text-muted hover:text-ink hover:bg-subtle"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowScenario((v) => !v)}
                className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3.5 sm:px-3 rounded-lg border border-line bg-canvas text-ink font-medium hover:bg-subtle hover:border-ink/25"
              >
                {showScenario ? 'Hide scenario' : 'Test a scenario'}
              </button>
            </div>
          </div>
        </div>

        <div className={cn('h-[210px] sm:h-[260px] w-full touch-pan-y transition-opacity duration-150', loading && 'opacity-65')}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                padding={{ left: 10, right: 10 }}
                interval="preserveStartEnd"
                minTickGap={34}
                tickMargin={6}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={yAxisWidth}
                domain={[domainMin, domainMax]}
                ticks={yTicks}
                tickMargin={4}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatMoney(v, currency, { compact: true })}
              />
              <Tooltip
                cursor={{ stroke: 'var(--text-muted)', strokeOpacity: 0.35, strokeWidth: 1, strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as (typeof chartData)[number];
                  const delta = pt.active - pt.baseline;
                  return (
                    <div className="rounded-xl bg-surface border border-line px-3.5 py-2.5 shadow-md text-xs space-y-1">
                      <div className="font-medium text-ink">
                        {pt.label} · {formatShortDate(pt.date, true)}
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted">{hasScenario ? 'Scenario balance' : 'Ending balance'}</span>
                        <Money amount={pt.active} currency={currency} className="font-medium" />
                      </div>
                      {hasScenario && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-muted">Baseline ({delta >= 0 ? 'better' : 'lower'})</span>
                          <span className="inline-flex items-center gap-1.5 tabular">
                            <Money amount={pt.baseline} currency={currency} className="text-muted" />
                            <Money
                              amount={delta}
                              currency={currency}
                              signed
                              className={delta >= 0 ? 'text-good' : 'text-critical'}
                            />
                          </span>
                        </div>
                      )}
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
              <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.45} />
              {safetyBuffer > 0 && (
                <ReferenceLine
                  y={safetyBuffer}
                  stroke="var(--warning)"
                  strokeDasharray="5 4"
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
              <Area
                type="monotone"
                dataKey="active"
                fill={`url(#${gradientId})`}
                stroke="var(--accent)"
                strokeWidth={2}
                dot={{ r: 2.25, fill: 'var(--bg-surface)', stroke: 'var(--accent)', strokeWidth: 1.6 }}
                activeDot={{ r: 5, fill: 'var(--accent)', stroke: 'var(--bg-surface)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Progressive Disclosure Scenario Controls */}
        <div ref={scenarioRef} className="cp-collapse" data-open={showScenario ? 'true' : 'false'}>
          <div className="cp-collapse-inner">
            <div className="pt-4 border-t border-line grid grid-cols-1 md:grid-cols-3 items-start gap-3 text-xs">
            <label className="block p-3 rounded-lg border border-line bg-canvas space-y-1.5">
              <span className="text-muted">Add monthly cost or hire ({currency})</span>
              <input
                type="number"
                inputMode="decimal"
                enterKeyHint="done"
                min={0}
                placeholder="e.g. 4000"
                value={addMonthly}
                onChange={(e) => {
                  const v = e.target.value;
                  const parsed = Number(v);
                  if (v === '' || (Number.isFinite(parsed) && parsed >= 0)) setAddMonthly(v);
                }}
                className="cp-input w-full min-h-[44px] sm:min-h-0 px-2.5 py-1.5 rounded-lg bg-surface tabular text-ink"
              />
            </label>

            <label className="block p-3 rounded-lg border border-line bg-canvas space-y-2">
              <div className="flex justify-between">
                <span className="text-muted">Cut variable daily spend</span>
                <span className="tabular font-medium text-ink">{spendCutPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={5}
                value={spendCutPct}
                onChange={(e) => setSpendCutPct(Number(e.target.value))}
                className="w-full h-7 touch-pan-y cursor-pointer accent-accent"
              />
              <div className="text-[11px] text-muted">Excludes fixed scheduled bills</div>
            </label>

            <div className="p-3 rounded-lg border border-line bg-canvas space-y-1.5">
              <div className="text-muted">Collect open invoice in 7 days</div>
              {forecast.open_invoices.length === 0 ? (
                <div className="text-muted">No open invoices to simulate</div>
              ) : (
                <div className="space-y-0.5 max-h-36 overflow-y-auto scroll-contain">
                  {forecast.open_invoices.map((inv) => (
                    <label key={inv.id} className="flex items-center justify-between gap-2 min-h-[44px] sm:min-h-0 py-2 sm:py-1.5 cursor-pointer select-none">
                      <span className="min-w-0 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={collectIds.includes(inv.id)}
                          onChange={() => toggleInvoice(inv.id)}
                          className="accent-accent w-4 h-4 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-ink">{inv.customer_name}</span>
                          <span className="block text-[10px] text-muted truncate tabular">
                            {inv.invoice_number} · Due {formatShortDate(inv.due_on, true)}
                            {inv.is_overdue ? ' · Overdue' : ''}
                          </span>
                        </span>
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
        <div className="px-4 sm:px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-ink">Weekly breakdown</h3>
            <p className="text-[11px] text-muted">
              Week-ending balances · mid-week daily dips appear on the card above
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const header = 'Week,Start,End,Opening,Inflows,Outflows,Closing,Events';
                const csvCell = (raw: string) =>
                  `"${raw.replace(/^([\s]*[=+\-@]|[\t\r\n])/, "'$1").replace(/"/g, '""')}"`;
                const rows = activeCurve.weeks.map((wk) =>
                  [
                    `Wk ${wk.week_number}`,
                    wk.start_date,
                    wk.end_date,
                    wk.opening,
                    wk.inflows,
                    wk.outflows,
                    wk.closing,
                    csvCell(wk.events.join('; ')),
                  ].join(','),
                );
                const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `cashpilot-forecast-${Math.round(horizonDays / 7)}w.csv`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="pressable inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-line bg-canvas text-xs text-ink font-medium hover:bg-subtle hover:border-ink/30"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setShowWeeklyTable((v) => !v)}
              className="pressable min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 rounded-lg text-xs text-muted hover:text-ink hover:bg-subtle"
            >
              {showWeeklyTable ? 'Collapse' : 'Expand'}
            </button>
          </div>
        </div>
        <div className="cp-collapse" data-open={showWeeklyTable ? 'true' : 'false'}>
          <div className="cp-collapse-inner">
            <div className="sm:hidden divide-y divide-line text-xs">
              {activeCurve.weeks.map((wk) => {
                const closingTone = getClosingTone(Number(wk.closing), safetyBuffer);
                return (
                  <div key={wk.week_number} className="px-4 py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium text-ink">Wk {wk.week_number}</span>{' '}
                        <span className="text-muted">· {formatDateRange(wk.start_date, wk.end_date)}</span>
                      </div>
                      <div className={cn('font-medium tabular shrink-0', closingTone)}>
                        End: <Money amount={wk.closing} currency={currency} decimals={false} />
                      </div>
                    </div>
                    {wk.events.length > 0 && (
                      <div className="text-[11px] text-muted truncate">
                        {wk.events.slice(0, 2).join(', ')}
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-1.5 text-[10.5px] sm:text-[11px] text-muted tabular">
                      <div className="min-w-0 truncate">
                        Start <Money amount={wk.opening} currency={currency} decimals={false} />
                      </div>
                      <div className="min-w-0 truncate text-good text-center">
                        In <Money amount={wk.inflows} currency={currency} signed decimals={false} />
                      </div>
                      <div className="min-w-0 truncate text-right">
                        Out <Money amount={-Math.abs(Number(wk.outflows) || 0)} currency={currency} decimals={false} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="hidden sm:block overflow-x-auto overscroll-x-contain">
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
                  const closingTone = getClosingTone(Number(wk.closing), safetyBuffer);
                  return (
                    <tr key={wk.week_number} className="hover:bg-canvas">
                      <td className="py-3 px-5">
                        <div className="whitespace-nowrap">
                          <span className="font-medium text-ink">Wk {wk.week_number}</span>{' '}
                          <span className="text-muted">· {formatDateRange(wk.start_date, wk.end_date)}</span>
                        </div>
                        {wk.events.length > 0 && (
                          <div className="text-[11px] text-muted truncate max-w-[260px]" title={wk.events.join(', ')}>
                            {wk.events.slice(0, 2).join(', ')}
                          </div>
                        )}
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
