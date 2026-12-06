'use client';

import { SelectField } from '@/components/ui/select-field';
import { CURRENCY_OPTIONS, formatMoney } from '@/lib/format';

interface WorkspaceTabProps {
  canManageOrg: boolean;
  name: string;
  setName: (v: string) => void;
  currency: string;
  setCurrency: (v: string) => void;
  orgBaseCurrency: string;
  timezone: string;
  setTimezone: (v: string) => void;
  browserTz: string;
  tzOptions: { value: string; label: string }[];
  safetyBuffer: string;
  setSafetyBuffer: (v: string) => void;
  suggestedBuffer: number | null;
  maxApr: string;
  setMaxApr: (v: string) => void;
  isZeroDecCurrency: boolean;
}

export function WorkspaceTab({
  canManageOrg,
  name,
  setName,
  currency,
  setCurrency,
  orgBaseCurrency,
  timezone,
  setTimezone,
  browserTz,
  tzOptions,
  safetyBuffer,
  setSafetyBuffer,
  suggestedBuffer,
  maxApr,
  setMaxApr,
  isZeroDecCurrency,
}: WorkspaceTabProps) {
  return (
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
          autoCapitalize="words"
          enterKeyHint="done"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink disabled:opacity-60"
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
          {currency !== orgBaseCurrency && (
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
              className="text-[11px] text-accent hover:underline text-left leading-snug pt-0.5 py-2 sm:py-1 min-h-[40px] sm:min-h-0 inline-flex items-center"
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
            enterKeyHint="next"
            disabled={!canManageOrg}
            min={0}
            step={isZeroDecCurrency ? '1' : '0.01'}
            value={safetyBuffer}
            onChange={(e) => setSafetyBuffer(e.target.value)}
            className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink disabled:opacity-60"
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
                className="text-[11px] text-accent hover:underline text-left leading-snug py-2 sm:py-1 min-h-[40px] sm:min-h-0 inline-flex items-center"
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
            enterKeyHint="done"
            disabled={!canManageOrg}
            min={1}
            max={500}
            step="0.01"
            value={maxApr}
            onChange={(e) => setMaxApr(e.target.value)}
            className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas tabular text-ink disabled:opacity-60"
          />
        </label>
      </div>
    </section>
  );
}
