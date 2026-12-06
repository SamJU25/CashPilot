'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, History, MessageSquare, RotateCcw, SquarePen, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type AssistantResponse, type ChatMessageDto, type ProposedAction } from '@/lib/api';
import { BrandMark } from '@/components/ui/brand-mark';
import { formatMoney, formatShortDate, pluralize } from '@/lib/format';

type ActionStatus = 'idle' | 'saving' | 'saved' | 'dismissed';

interface Message {
  id: string;
  serverId?: string;
  role: 'user' | 'assistant';
  text: string;
  toolsUsed?: string[];
  mode?: 'llm' | 'deterministic';
  noticeCode?: AssistantResponse['notice_code'];
  chip?: AssistantResponse['action_chip'];
  proposedActions?: ProposedAction[];
  actionStatuses?: ActionStatus[];
  isStreaming?: boolean;
  isError?: boolean;
  retryPrompt?: string;
}

function cleanAssistantReply(raw: string): string {
  return raw
    .replace(/<\/?untrusted_ledger_data>/gi, '')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

const TOOL_LABELS: Record<string, string> = {
  get_cash_forecast: 'cash forecast',
  get_accounts: 'bank accounts',
  get_bills_and_ar: 'bills & invoices',
  query_transactions: 'transactions',
  get_spending_breakdown: 'spending breakdown',
  compare_periods: 'period comparison',
  get_burn_and_runway: 'burn & runway',
  simulate_what_if: 'what-if simulator',
  check_loan_apr: 'APR calculator',
  propose_scheduled_bill: 'bill draft',
  propose_update_bill: 'bill update draft',
  propose_update_bill_status: 'bill status draft',
  propose_delete_bill: 'bill removal draft',
  propose_recategorize_vendor: 'vendor recategorize draft',
  propose_mark_invoice_paid: 'invoice payment draft',
  propose_update_invoice: 'invoice update draft',
  propose_create_invoice: 'invoice draft',
  propose_toggle_transfer: 'transfer toggle draft',
};

function formatToolsUsed(tools?: string[]): string {
  if (!tools || tools.length === 0) return '';
  const labels: string[] = [];
  for (const t of tools) {
    const label = TOOL_LABELS[t] ?? t.replace(/_/g, ' ');
    if (!labels.includes(label)) labels.push(label);
  }
  return `Checked ${labels.join(' · ')}`;
}

function formatStatusLabel(stage: string, tool?: string): string {
  if (stage === 'tool_start' && tool) {
    return `Checking ${TOOL_LABELS[tool] ?? tool.replace(/_/g, ' ')}…`;
  }
  if (stage === 'synthesizing') return 'Drafting reply…';
  return 'Thinking…';
}

interface ChatSession {
  id: string;
  serverId?: string;
  title: string;
  updatedAt: string;
  messageCount?: number;
  loaded?: boolean;
  messages: Message[];
}

interface AssistantPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  orgId: string;
  orgName: string;
  planLabel?: string;
  currency: string;
  canManageOrg?: boolean;
  starterPrompts?: string[];
  onNavigateTab: (tab: 'cash' | 'transactions' | 'bills' | 'accounts') => void;
  onOpenApr: () => void;
  onOpenPlan?: () => void;
  onDataMutated: () => void;
}

const DEFAULT_STARTER_PROMPTS = [
  'How does my cash flow look?',
  'What bills and invoices are due?',
  'How much did I spend this month?',
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function sanitizeProposedAction(raw: unknown): ProposedAction | null {
  if (!isRecord(raw) || typeof raw.type !== 'string' || !isRecord(raw.payload)) return null;
  const p = raw.payload;
  if (
    raw.type === 'create_bill' &&
    typeof p.label === 'string' &&
    typeof p.category === 'string' &&
    typeof p.amount === 'string' &&
    typeof p.frequency === 'string' &&
    typeof p.next_due_date === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'recategorize_vendor' &&
    typeof p.transaction_id === 'string' &&
    typeof p.vendor === 'string' &&
    typeof p.new_category === 'string' &&
    typeof p.match_count === 'number'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'mark_invoice_paid' &&
    typeof p.invoice_id === 'string' &&
    typeof p.invoice_number === 'string' &&
    typeof p.customer_name === 'string' &&
    typeof p.amount === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'create_invoice' &&
    typeof p.invoice_number === 'string' &&
    typeof p.customer_name === 'string' &&
    typeof p.amount === 'string' &&
    typeof p.issued_on === 'string' &&
    typeof p.due_on === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'update_bill_status' &&
    typeof p.bill_id === 'string' &&
    typeof p.label === 'string' &&
    typeof p.amount === 'string' &&
    typeof p.status === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'update_bill' &&
    typeof p.bill_id === 'string' &&
    typeof p.label === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'delete_bill' &&
    typeof p.bill_id === 'string' &&
    typeof p.label === 'string' &&
    typeof p.amount === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'update_invoice' &&
    typeof p.invoice_id === 'string' &&
    typeof p.invoice_number === 'string' &&
    typeof p.customer_name === 'string'
  ) {
    return raw as unknown as ProposedAction;
  }
  if (
    raw.type === 'toggle_transfer' &&
    typeof p.transaction_id === 'string' &&
    typeof p.counterparty === 'string' &&
    typeof p.amount === 'string' &&
    typeof p.is_contra_transfer === 'boolean'
  ) {
    return raw as unknown as ProposedAction;
  }
  return null;
}

function dtoToMessage(m: ChatMessageDto): Message {
  const actions = (m.proposed_actions || [])
    .map(sanitizeProposedAction)
    .filter((a): a is ProposedAction => a !== null);
  const statuses: ActionStatus[] = actions.map((_, idx) => {
    const st = m.action_statuses?.[idx];
    return st === 'saved' || st === 'dismissed' ? st : 'idle';
  });
  return {
    id: m.id,
    serverId: m.id,
    role: m.role,
    text: m.content,
    toolsUsed: m.tools_used,
    mode: m.mode === 'llm' || m.mode === 'deterministic' ? m.mode : undefined,
    noticeCode: m.notice_code ?? null,
    chip: m.action_chip ?? undefined,
    proposedActions: actions,
    actionStatuses: statuses,
  };
}

function formatThreadTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function sanitizeSessions(raw: unknown): ChatSession[] {
  if (!Array.isArray(raw)) return [];
  const valid: ChatSession[] = [];
  for (const s of raw.slice(0, 15)) {
    if (!isRecord(s) || typeof s.id !== 'string' || typeof s.title !== 'string' || !Array.isArray(s.messages)) {
      continue;
    }
    const msgs: Message[] = [];
    for (const m of s.messages.slice(-40)) {
      if (!isRecord(m) || typeof m.id !== 'string' || typeof m.text !== 'string') continue;
      if (m.role !== 'user' && m.role !== 'assistant') continue;
      const chip =
        isRecord(m.chip) && typeof m.chip.label === 'string'
          ? (m.chip as AssistantResponse['action_chip'])
          : undefined;
      const toolsUsed = Array.isArray(m.toolsUsed)
        ? m.toolsUsed.filter((t): t is string => typeof t === 'string')
        : undefined;
      const legacyAction = sanitizeProposedAction(m.proposedAction);
      const rawActions = Array.isArray(m.proposedActions)
        ? m.proposedActions.map(sanitizeProposedAction).filter((a): a is ProposedAction => a !== null)
        : legacyAction
          ? [legacyAction]
          : [];
      const legacyStatus: ActionStatus =
        m.actionStatus === 'saving'
          ? 'idle'
          : m.actionStatus === 'idle' || m.actionStatus === 'saved' || m.actionStatus === 'dismissed'
            ? m.actionStatus
            : 'idle';
      const actionStatuses: ActionStatus[] = rawActions.map((_, idx) => {
        const rawSt = Array.isArray(m.actionStatuses) ? m.actionStatuses[idx] : undefined;
        if (rawSt === 'saved' || rawSt === 'dismissed') return rawSt;
        if (rawSt === 'saving') return 'idle';
        return idx === 0 && !Array.isArray(m.actionStatuses) ? legacyStatus : 'idle';
      });
      const mode = m.mode === 'llm' || m.mode === 'deterministic' ? m.mode : undefined;
      const noticeCode =
        m.noticeCode === 'quota_monthly' ||
        m.noticeCode === 'quota_daily' ||
        m.noticeCode === 'byok_decrypt_error' ||
        m.noticeCode === 'byok_http_error'
          ? m.noticeCode
          : undefined;
      msgs.push({
        id: m.id,
        serverId: typeof m.serverId === 'string' ? m.serverId : undefined,
        role: m.role,
        text: m.text,
        toolsUsed,
        mode,
        noticeCode,
        chip,
        proposedActions: rawActions,
        actionStatuses,
        isError: typeof m.isError === 'boolean' ? m.isError : undefined,
        retryPrompt: typeof m.retryPrompt === 'string' ? m.retryPrompt : undefined,
      });
    }
    valid.push({
      id: s.id,
      serverId: typeof s.serverId === 'string' ? s.serverId : undefined,
      title: s.title,
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : '',
      messageCount: typeof s.messageCount === 'number' ? s.messageCount : msgs.length,
      loaded: typeof s.loaded === 'boolean' ? s.loaded : true,
      messages: msgs,
    });
  }
  return valid;
}

function formatProposedSummary(action: ProposedAction, currency: string): string {
  if ('summary' in action && typeof action.summary === 'string' && action.summary.trim()) {
    return action.summary.trim();
  }
  if (action.type === 'create_bill') {
    const freqLabel = action.payload.frequency.replace('_', '-');
    return `Schedule ${action.payload.label} (${formatMoney(action.payload.amount, currency)}, ${freqLabel})`;
  }
  if (action.type === 'update_bill_status') {
    const verb =
      action.payload.status === 'active'
        ? 'Activate'
        : action.payload.status === 'paid'
          ? 'Mark paid'
          : 'Pause';
    return `${verb} ${action.payload.label} (${formatMoney(action.payload.amount, currency)})`;
  }
  if (action.type === 'update_bill') {
    return `Update ${action.payload.label}`;
  }
  if (action.type === 'delete_bill') {
    return `Remove scheduled bill '${action.payload.label}' (${formatMoney(action.payload.amount, currency)})`;
  }
  if (action.type === 'recategorize_vendor') {
    const n = action.payload.match_count;
    return `Categorize ${n} transaction${n === 1 ? '' : 's'} from '${action.payload.vendor}' as ${action.payload.new_category}`;
  }
  if (action.type === 'mark_invoice_paid') {
    return `Mark ${action.payload.invoice_number} (${action.payload.customer_name}, ${formatMoney(action.payload.amount, currency)}) paid`;
  }
  if (action.type === 'update_invoice') {
    return `Update invoice ${action.payload.invoice_number} (${action.payload.customer_name})`;
  }
  if (action.type === 'toggle_transfer') {
    return `${action.payload.is_contra_transfer ? 'Mark as internal transfer' : 'Include in cash flow'}: ${action.payload.counterparty}`;
  }
  return `Add invoice ${action.payload.invoice_number} for ${action.payload.customer_name} (${formatMoney(action.payload.amount, currency)})`;
}

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AssistantPanel({
  open,
  onOpenChange,
  userId,
  orgId,
  orgName,
  planLabel = 'Free',
  currency,
  canManageOrg = true,
  starterPrompts,
  onNavigateTab,
  onOpenApr,
  onOpenPlan,
  onDataMutated,
}: AssistantPanelProps) {
  const effectivePrompts = starterPrompts && starterPrompts.length > 0 ? starterPrompts : DEFAULT_STARTER_PROMPTS;
  const sessionsKey = `cashpilot.chat.sessions.${userId}.${orgId}`;
  const activeKey = `cashpilot.chat.active.${userId}.${orgId}`;

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [committedKey, setCommittedKey] = useState<string>('');
  const [showHistory, setShowHistory] = useState(false);
  const [confirmDeleteChatId, setConfirmDeleteChatId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('Thinking…');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const silentAbortRef = useRef(false);
  const requestSeqRef = useRef(0);
  const inFlightSessionIdRef = useRef<string | null>(null);
  const savingIdsRef = useRef<Set<string>>(new Set());
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const [vvLayout, setVvLayout] = useState<{ height: number; bottomOffset: number } | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setVvLayout(null);
      return;
    }
    const mobileQuery = window.matchMedia('(max-width: 639px)');
    const prevOverflow = document.body.style.overflow;
    function syncBodyLock() {
      document.body.style.overflow = mobileQuery.matches ? 'hidden' : prevOverflow;
    }
    syncBodyLock();
    mobileQuery.addEventListener('change', syncBodyLock);

    const vv = window.visualViewport;
    function syncViewport() {
      if (!vv) {
        setVvLayout(null);
        return;
      }
      const bottomOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setVvLayout({ height: Math.round(vv.height), bottomOffset });
    }
    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    return () => {
      document.body.style.overflow = prevOverflow;
      mobileQuery.removeEventListener('change', syncBodyLock);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
    };
  }, [open]);

  // Hydrate saved sessions scoped by userId+orgId & clear any stale 'saving' deadlock
  useEffect(() => {
    if (abortRef.current) {
      silentAbortRef.current = true;
      abortRef.current.abort();
      abortRef.current = null;
    }
    inFlightSessionIdRef.current = null;
    requestSeqRef.current += 1;
    setBusy(false);

    const rawSaved = loadJson<unknown>(sessionsKey, []);
    const saved = sanitizeSessions(rawSaved);
    const savedActive = loadJson<string | null>(activeKey, null);
    setCommittedKey(sessionsKey);
    setSessions(saved);
    if (savedActive && saved.some((s) => s.id === savedActive)) {
      setActiveId(savedActive);
    } else if (saved.length > 0) {
      setActiveId(saved[0].id);
    } else {
      setActiveId(null);
    }
    setShowHistory(false);
  }, [sessionsKey, activeKey]);

  useEffect(() => {
    if (committedKey !== sessionsKey) return;
    saveJson(sessionsKey, sessions.slice(0, 15));
  }, [sessions, sessionsKey, committedKey]);

  useEffect(() => {
    if (committedKey !== sessionsKey) return;
    saveJson(activeKey, activeId);
  }, [activeId, activeKey, sessionsKey, committedKey]);

  useEffect(() => {
    return () => {
      silentAbortRef.current = true;
      abortRef.current?.abort();
    };
  }, []);

  // Sync DB threads for user+org when panel opens or workspace changes
  useEffect(() => {
    if (!open || !orgId) return;
    let cancelled = false;
    (async () => {
      try {
        const summaries = await api.listAssistantThreads(orgId);
        if (cancelled) return;
        const currentActiveId = activeIdRef.current;
        const prevActiveSession = sessionsRef.current.find((s) => s.id === currentActiveId);
        const resolvedFromPrev =
          prevActiveSession?.serverId && summaries.some((t) => t.id === prevActiveSession.serverId)
            ? prevActiveSession.serverId
            : null;
        setSessions((prev) => {
          const prevMap = new Map(prev.map((s) => [s.serverId || s.id, s]));
          const serverSessions: ChatSession[] = summaries.map((t) => {
            const existing = prevMap.get(t.id);
            const sameCount = existing && existing.loaded && (existing.messages.length >= t.message_count);
            return {
              id: t.id,
              serverId: t.id,
              title: t.title,
              updatedAt: formatThreadTime(t.updated_at),
              messageCount: t.message_count,
              loaded: Boolean(sameCount),
              messages: existing?.messages ?? [],
            };
          });
          const localOnly = prev.filter((s) => !s.serverId && s.messages.length > 0);
          return [...localOnly, ...serverSessions].slice(0, 20);
        });
        setActiveId((prevActive) => {
          if (resolvedFromPrev) return resolvedFromPrev;
          if (prevActive) return prevActive;
          return summaries[0]?.id ?? null;
        });
      } catch {
        // Keep sessionStorage cache if backend thread list is unreachable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, orgId]);

  const activeSession = sessions.find((s) => s.id === activeId) ?? null;
  const messages = activeSession?.messages ?? [];

  // Lazy-load thread messages from DB when selecting an unloaded persisted thread
  useEffect(() => {
    if (!open || !activeSession || !activeSession.serverId || activeSession.loaded) return;
    let cancelled = false;
    const sid = activeSession.serverId;
    (async () => {
      try {
        const detail = await api.getAssistantThread(orgId, sid);
        if (cancelled) return;
        const loadedMsgs = detail.messages.map(dtoToMessage);
        setSessions((prev) =>
          prev.map((s) =>
            (s.serverId === sid || s.id === sid)
              ? {
                  ...s,
                  title: detail.title,
                  updatedAt: formatThreadTime(detail.updated_at),
                  messageCount: loadedMsgs.length,
                  loaded: true,
                  messages: loadedMsgs,
                }
              : s,
          ),
        );
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Could not load conversation history');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, orgId, activeSession]);

  function abortInFlight(silent = true) {
    if (abortRef.current) {
      silentAbortRef.current = silent;
      abortRef.current.abort();
      abortRef.current = null;
    }
    inFlightSessionIdRef.current = null;
    requestSeqRef.current += 1;
    if (silent) {
      setBusy(false);
    }
  }

  const [instantOpen, setInstantOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setInstantOpen(!open);
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open && !e.defaultPrevented) {
        const hasOpenOverlay = Boolean(
          document.querySelector(
            '[role="dialog"]:not([data-assistant-dialog="true"]), [role="alertdialog"], [data-radix-popper-content-wrapper]',
          ),
        );
        if (!hasOpenOverlay) {
          setInstantOpen(false);
          onOpenChange(false);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (
      open &&
      !showHistory &&
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, showHistory]);

  useEffect(() => {
    if (!open || !showHistory) {
      setConfirmDeleteChatId(null);
    }
  }, [open, showHistory]);

  const lastMessageTextLen = messages[messages.length - 1]?.text.length ?? 0;

  useEffect(() => {
    if (!open || showHistory) return;
    requestAnimationFrame(() => {
      if (logRef.current) {
        logRef.current.scrollTop = logRef.current.scrollHeight;
      }
    });
  }, [open, messages.length, lastMessageTextLen, busy, statusLabel, showHistory]);

  async function submitQuestion(q: string) {
    const clean = q.trim();
    if (!clean || busy) return;
    setInput('');
    setShowHistory(false);

    const reqSeq = ++requestSeqRef.current;
    const userMsg: Message = { id: genId('u'), role: 'user', text: clean };
    const nowIso = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    const currentSession = activeId ? sessions.find((s) => s.id === activeId) : undefined;
    const isExisting = Boolean(currentSession);
    const targetId = isExisting && currentSession ? currentSession.id : genId('chat');
    const serverThreadId = currentSession?.serverId ?? null;
    const streamMsgId = genId('a');
    inFlightSessionIdRef.current = targetId;

    const priorHistory = (isExisting ? messages : [])
      .filter((m) => !m.isError && !m.isStreaming && m.text.trim())
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.text.slice(0, 800),
      }));

    setSessions((prev) => {
      const hasTarget = prev.some((s) => s.id === targetId);
      const next = hasTarget
        ? prev.map((s) =>
            s.id === targetId
              ? { ...s, updatedAt: nowIso, loaded: true, messages: [...s.messages, userMsg].slice(-40) }
              : s,
          )
        : [
            {
              id: targetId,
              title: clean.slice(0, 48),
              updatedAt: nowIso,
              loaded: true,
              messages: [userMsg],
            },
            ...prev,
          ];
      return next.slice(0, 20);
    });
    setActiveId(targetId);
    setStatusLabel('Thinking…');
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    function upsertStreamDelta(chunk: string) {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== targetId) return s;
          const idx = s.messages.findIndex((m) => m.id === streamMsgId);
          if (idx === -1) {
            return {
              ...s,
              messages: [
                ...s.messages,
                { id: streamMsgId, role: 'assistant', text: chunk, isStreaming: true },
              ],
            };
          }
          const copy = [...s.messages];
          copy[idx] = { ...copy[idx], text: copy[idx].text + chunk };
          return { ...s, messages: copy };
        }),
      );
    }

    function finalizeMessage(msg: Message, resolvedThreadId?: string | null) {
      setSessions((prev) => {
        if (!prev.some((s) => s.id === targetId)) return prev;
        return prev
          .map((s) => {
            if (s.id !== targetId) return s;
            const filtered = s.messages.filter((m) => m.id !== streamMsgId);
            const nextMsgs = [...filtered, msg].slice(-40);
            return {
              ...s,
              serverId: resolvedThreadId || s.serverId,
              updatedAt: nowIso,
              messageCount: nextMsgs.length,
              loaded: true,
              messages: nextMsgs,
            };
          })
          .slice(0, 20);
      });
    }

    try {
      const res = await api.askAssistantStream(
        orgId,
        clean,
        priorHistory,
        serverThreadId,
        {
          onStatus: (stage, tool) => {
            if (reqSeq !== requestSeqRef.current) return;
            setStatusLabel(formatStatusLabel(stage, tool));
          },
          onDelta: (chunk) => {
            if (reqSeq !== requestSeqRef.current) return;
            upsertStreamDelta(chunk);
          },
        },
        controller.signal,
      );
      if (reqSeq !== requestSeqRef.current) return;
      const actions =
        res.proposed_actions && res.proposed_actions.length > 0
          ? res.proposed_actions
          : res.proposed_action
            ? [res.proposed_action]
            : [];
      finalizeMessage(
        {
          id: res.assistant_message_id || streamMsgId,
          serverId: res.assistant_message_id ?? undefined,
          role: 'assistant',
          text: res.reply,
          toolsUsed: res.tools_used,
          mode: res.mode,
          noticeCode: res.notice_code ?? null,
          chip: res.action_chip,
          proposedActions: actions,
          actionStatuses: actions.map(() => 'idle'),
        },
        res.thread_id,
      );
    } catch (err) {
      if (reqSeq !== requestSeqRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!silentAbortRef.current) {
          finalizeMessage({
            id: genId('c'),
            role: 'assistant',
            text: 'Stopped.',
            isError: true,
            retryPrompt: clean,
          });
        }
      } else {
        finalizeMessage({
          id: genId('e'),
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Could not reach assistant. Try again.',
          isError: true,
          retryPrompt: clean,
        });
      }
    } finally {
      if (reqSeq === requestSeqRef.current) {
        silentAbortRef.current = false;
        abortRef.current = null;
        inFlightSessionIdRef.current = null;
        setBusy(false);
      }
    }
  }

  function handleStop() {
    silentAbortRef.current = false;
    abortRef.current?.abort();
  }

  function handleClose() {
    setInstantOpen(false);
    setConfirmDeleteChatId(null);
    onOpenChange(false);
  }

  function startNewChat() {
    abortInFlight(true);
    setConfirmDeleteChatId(null);
    setShowHistory(false);
    setActiveId(null);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function deleteSession(id: string) {
    if (inFlightSessionIdRef.current === id) {
      abortInFlight(true);
    }
    const target = sessions.find((s) => s.id === id);
    const serverTid = target?.serverId;
    const remaining = sessions.filter((s) => s.id !== id);
    const nextActive = activeId === id ? (remaining[0]?.id ?? null) : activeId;
    setConfirmDeleteChatId(null);
    setSessions(remaining);
    setActiveId(nextActive);
    if (serverTid) {
      void api.deleteAssistantThread(orgId, serverTid).catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Could not delete chat on server');
      });
    }
  }

  function handleChip(chip: NonNullable<AssistantResponse['action_chip']>) {
    if (chip.modal === 'apr') onOpenApr();
    else if (chip.tab) onNavigateTab(chip.tab);
  }

  function updateMessageActionStatus(
    sessionId: string | null,
    msgId: string,
    actionIndex: number,
    status: ActionStatus,
    persistServer = false,
    serverMsgId?: string,
  ) {
    if (!sessionId) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              messages: s.messages.map((m) => {
                if (m.id !== msgId) return m;
                const actions = m.proposedActions || [];
                const nextStatuses: ActionStatus[] = actions.map((_, idx) =>
                  idx === actionIndex ? status : m.actionStatuses?.[idx] ?? 'idle',
                );
                return { ...m, actionStatuses: nextStatuses };
              }),
            }
          : s,
      ),
    );
    if (persistServer && serverMsgId && (status === 'saved' || status === 'dismissed' || status === 'idle')) {
      void api.patchAssistantMessageAction(orgId, serverMsgId, actionIndex, status).catch(() => {
        toast.error('Could not save action status');
      });
    }
  }

  async function confirmProposedAction(
    msg: Message,
    actionIndex: number,
    action: ProposedAction,
  ) {
    const lockKey = `${msg.id}:${actionIndex}`;
    if (savingIdsRef.current.has(lockKey)) return;
    savingIdsRef.current.add(lockKey);
    const targetSessionId = activeId;
    updateMessageActionStatus(targetSessionId, msg.id, actionIndex, 'saving');
    try {
      if (action.type === 'create_bill') {
        await api.createBill(orgId, action.payload);
        toast.success(`Scheduled ${action.payload.label}`);
      } else if (action.type === 'update_bill_status') {
        await api.updateBill(orgId, action.payload.bill_id, { status: action.payload.status });
        toast.success(
          action.payload.status === 'active'
            ? `Added ${action.payload.label} to forecast`
            : `Updated ${action.payload.label}`,
        );
      } else if (action.type === 'update_bill') {
        await api.updateBill(orgId, action.payload.bill_id, {
          ...(action.payload.amount ? { amount: action.payload.amount } : {}),
          ...(action.payload.next_due_date ? { next_due_date: action.payload.next_due_date } : {}),
          ...(action.payload.frequency ? { frequency: action.payload.frequency } : {}),
          ...(action.payload.category ? { category: action.payload.category } : {}),
          ...(action.payload.status ? { status: action.payload.status } : {}),
        });
        toast.success(`Updated ${action.payload.label}`);
      } else if (action.type === 'delete_bill') {
        await api.deleteBill(orgId, action.payload.bill_id);
        toast.success(`Removed ${action.payload.label}`);
      } else if (action.type === 'recategorize_vendor') {
        await api.patchTransaction(orgId, action.payload.transaction_id, {
          category: action.payload.new_category,
          apply_to_vendor: true,
        });
        toast.success(`Updated ${action.payload.vendor} to ${action.payload.new_category}`);
      } else if (action.type === 'mark_invoice_paid') {
        await api.updateInvoice(orgId, action.payload.invoice_id, { status: 'paid' });
        toast.success(`Marked ${action.payload.invoice_number} paid`);
      } else if (action.type === 'update_invoice') {
        await api.updateInvoice(orgId, action.payload.invoice_id, {
          ...(action.payload.paid_amount !== undefined ? { paid_amount: action.payload.paid_amount } : {}),
          ...(action.payload.expected_payment_date !== undefined
            ? { expected_payment_date: action.payload.expected_payment_date }
            : {}),
          ...(action.payload.due_on !== undefined ? { due_on: action.payload.due_on } : {}),
        });
        toast.success(`Updated invoice ${action.payload.invoice_number}`);
      } else if (action.type === 'create_invoice') {
        await api.createInvoice(orgId, action.payload);
        toast.success(`Added invoice ${action.payload.invoice_number}`);
      } else if (action.type === 'toggle_transfer') {
        await api.patchTransaction(orgId, action.payload.transaction_id, {
          is_contra_transfer: action.payload.is_contra_transfer,
        });
        toast.success(
          action.payload.is_contra_transfer
            ? `Marked ${action.payload.counterparty} as internal transfer`
            : `Included ${action.payload.counterparty} in cash flow`,
        );
      }
      updateMessageActionStatus(targetSessionId, msg.id, actionIndex, 'saved', true, msg.serverId);
      onDataMutated();
    } catch (err) {
      updateMessageActionStatus(targetSessionId, msg.id, actionIndex, 'idle');
      toast.error(err instanceof Error ? err.message : 'Could not save change');
    } finally {
      savingIdsRef.current.delete(lockKey);
    }
  }

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={handleClose}
          className="sm:hidden fixed inset-0 z-40 bg-black/30 overscroll-none touch-none"
        />
      )}
      <div
        style={{
          bottom: open
            ? `calc(0.5rem + ${vvLayout?.bottomOffset ?? 0}px + env(safe-area-inset-bottom, 0px))`
            : 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
          ...(open ? { left: 'max(0.75rem, env(safe-area-inset-left, 0px))' } : {}),
        }}
        className={`fixed sm:!right-5 sm:!left-auto flex flex-col items-end ${
          open ? 'z-40' : 'z-20 sm:!bottom-5'
        }`}
      >
      {open ? (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="CashPilot assistant"
          data-assistant-dialog="true"
          data-instant={instantOpen ? 'true' : 'false'}
          style={{
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.06)',
            ...(vvLayout ? { maxHeight: `${Math.min(480, Math.max(160, vvLayout.height - 20))}px` } : {}),
          }}
          className="cp-assistant-panel w-full sm:w-[360px] h-[min(480px,calc(100dvh-84px))] sm:h-[min(460px,calc(100dvh-2.5rem))] rounded-2xl bg-surface border border-line flex flex-col overflow-hidden origin-bottom sm:origin-bottom-right"
        >
          {/* Compact Messenger-style Header */}
          <div className="px-4 py-2.5 sm:py-3 border-b border-line flex items-center justify-between gap-2 shrink-0 bg-surface">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <BrandMark className="rounded-lg shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-ink leading-tight truncate">
                  {showHistory ? 'Chat history' : 'CashPilot'}
                </div>
                {onOpenPlan ? (
                  <button
                    type="button"
                    onClick={onOpenPlan}
                    className="pressable inline-flex items-center gap-1.5 max-w-full min-h-[44px] sm:min-h-0 py-1 sm:py-0.5 text-[11px] text-muted hover:text-ink text-left"
                  >
                    <span className="truncate min-w-0">{orgName}</span>
                    {planLabel && planLabel !== 'Free' && (
                      <span className="px-1.5 py-0.5 rounded bg-subtle text-ink font-medium shrink-0">
                        {planLabel}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 max-w-full py-0.5 text-[11px] text-muted">
                    <span className="truncate min-w-0">{orgName}</span>
                    {planLabel && planLabel !== 'Free' && (
                      <span className="px-1.5 py-0.5 rounded bg-subtle text-ink font-medium shrink-0">
                        {planLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 -mr-1.5 sm:mr-0">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                title="Chat history"
                aria-label="Chat history"
                className={`pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2.5 sm:p-1.5 rounded-lg ${
                  showHistory ? 'bg-subtle text-ink' : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                <History className="w-4 h-4 sm:w-[15px] sm:h-[15px]" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={startNewChat}
                title={messages.length > 0 && !showHistory ? 'Clear / New chat' : 'New chat'}
                aria-label={messages.length > 0 && !showHistory ? 'Clear and start new chat' : 'New chat'}
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2.5 sm:p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle"
              >
                <SquarePen className="w-4 h-4 sm:w-[15px] sm:h-[15px]" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={handleClose}
                title="Close"
                aria-label="Close chat"
                className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2.5 sm:p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle"
              >
                <X className="w-4 h-4 sm:w-[15px] sm:h-[15px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* Body: Either History List OR Active Conversation */}
          {showHistory ? (
            <div className="flex-1 overflow-y-auto bg-surface scroll-contain p-3 space-y-1.5 text-xs">
              {sessions.length === 0 ? (
                <div className="py-12 text-center text-muted">No saved chats yet</div>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                      s.id === activeId
                        ? 'border-ink/25 bg-subtle/70'
                        : 'border-transparent hover:bg-subtle/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (inFlightSessionIdRef.current && inFlightSessionIdRef.current !== s.id) {
                          abortInFlight(true);
                        }
                        setActiveId(s.id);
                        setShowHistory(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="font-medium text-ink truncate">{s.title}</div>
                      <div className="text-[11px] text-muted mt-0.5">
                        {pluralize(s.loaded ? s.messages.length : (s.messageCount ?? s.messages.length), 'message')} · {s.updatedAt}
                      </div>
                    </button>
                    {confirmDeleteChatId === s.id ? (
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteChatId(null)}
                          className="pressable min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1 rounded border border-line text-[11px] text-muted hover:text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSession(s.id)}
                          className="pressable min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1 rounded bg-critical hover:bg-critical/90 text-white text-[11px] font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChatId(s.id)}
                        aria-label="Delete chat"
                        className="pressable min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2 sm:p-1.5 rounded text-muted hover:text-critical shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div ref={logRef} className="flex-1 overflow-y-auto scroll-contain p-3.5 space-y-3 text-xs">
              {messages.length === 0 ? (
                <div className="space-y-3 pt-1">
                  <p className="text-muted leading-relaxed">
                    Ask about your cash flow, bills, hiring plans, or a loan offer.
                  </p>
                  <div className="flex flex-col items-start gap-1.5">
                    {effectivePrompts.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void submitQuestion(p)}
                        className="pressable min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl border border-line bg-canvas text-ink text-left hover:border-ink/30"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.role === 'user' ? 'flex justify-end' : 'flex flex-col items-start gap-1.5'
                    }
                  >
                    <div
                      className={
                        m.role === 'user'
                          ? 'px-3 py-2 rounded-2xl rounded-br-sm bg-ink text-canvas max-w-[82%] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]'
                          : 'px-3 py-2 rounded-2xl rounded-bl-sm bg-subtle text-ink max-w-[88%] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]'
                      }
                    >
                      {m.role === 'assistant' ? cleanAssistantReply(m.text) : m.text}
                    </div>
                    {m.role === 'assistant' && !m.isError && (m.toolsUsed?.length || m.mode === 'deterministic') && (
                      <div className="text-[11px] text-muted px-0.5 leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        {m.toolsUsed && m.toolsUsed.length > 0 && <span>{formatToolsUsed(m.toolsUsed)}</span>}
                        {m.mode === 'deterministic' && (
                          <span>
                            {m.toolsUsed && m.toolsUsed.length > 0 ? '· ' : ''}Basic Q&amp;A
                            {canManageOrg && onOpenPlan ? (
                              <>
                                {' · '}
                                <button
                                  type="button"
                                  onClick={onOpenPlan}
                                  className="pressable inline-flex items-center min-h-[44px] sm:min-h-0 py-1 sm:py-0 text-accent hover:underline font-medium"
                                >
                                  Unlock full AI
                                </button>
                              </>
                            ) : null}
                          </span>
                        )}
                      </div>
                    )}
                    {m.isError && m.retryPrompt && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submitQuestion(m.retryPrompt!)}
                        className="pressable inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 disabled:opacity-40"
                      >
                        <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                        Retry
                      </button>
                    )}
                    {(m.proposedActions || []).map((action, actionIdx) => {
                      const actionSt = m.actionStatuses?.[actionIdx] ?? 'idle';
                      return (
                        <div
                          key={`${m.id}-act-${actionIdx}`}
                          className="cp-collapse w-full max-w-[88%]"
                          data-open={actionSt !== 'dismissed' ? 'true' : 'false'}
                        >
                          <div className="cp-collapse-inner">
                            <div className="rounded-xl border border-line bg-canvas p-2.5 space-y-2">
                              <div className="text-[11px] font-medium text-ink leading-snug break-words">
                                {formatProposedSummary(action, currency)}
                              </div>
                              {action.type === 'create_bill' && (
                                <div className="text-[11px] text-muted">
                                  {action.payload.direction === 'inflow' ? 'Income' : 'Expense'} · Due{' '}
                                  {formatShortDate(action.payload.next_due_date, true)} ·{' '}
                                  {action.payload.category}
                                </div>
                              )}
                              {action.type === 'create_invoice' && (
                                <div className="text-[11px] text-muted">
                                  Due {formatShortDate(action.payload.due_on, true)}
                                </div>
                              )}
                              {actionSt === 'saved' ? (
                                <div className="cp-step-in inline-flex items-center gap-1 text-[11px] font-medium text-good">
                                  <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                                  Saved to workspace
                                </div>
                              ) : canManageOrg ? (
                                <div className="flex items-center gap-2 sm:gap-1.5">
                                  <button
                                    type="button"
                                    disabled={actionSt === 'saving'}
                                    onClick={() => void confirmProposedAction(m, actionIdx, action)}
                                    className="pressable min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg bg-ink text-canvas text-[11px] font-medium disabled:opacity-40"
                                  >
                                    {actionSt === 'saving' ? 'Saving…' : 'Confirm & save'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionSt === 'saving'}
                                    onClick={() =>
                                      updateMessageActionStatus(activeId, m.id, actionIdx, 'dismissed', true, m.serverId)
                                    }
                                    className="pressable min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1.5 sm:py-1 rounded-lg border border-line text-[11px] text-muted hover:text-ink disabled:opacity-40"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              ) : (
                                <div className="text-[11px] text-muted">
                                  Ask a workspace owner or admin to save this change.
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {m.chip && (
                      <button
                        type="button"
                        onClick={() => handleChip(m.chip!)}
                        className="pressable min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30"
                      >
                        {m.chip.label}
                      </button>
                    )}
                    {m.role === 'assistant' &&
                      canManageOrg &&
                      onOpenPlan &&
                      (Boolean(m.noticeCode) ||
                        m.text.includes('token limit reached') ||
                        m.text.includes('Daily AI request limit reached') ||
                        m.text.includes('Daily chat limit reached') ||
                        m.text.includes('check it in Settings')) && (
                        <button
                          type="button"
                          onClick={onOpenPlan}
                          className="pressable min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg bg-ink text-canvas text-[11px] font-medium"
                        >
                          {m.noticeCode === 'byok_decrypt_error' ||
                          m.noticeCode === 'byok_http_error' ||
                          m.text.includes('check it in Settings')
                            ? 'Open AI Settings'
                            : 'Manage plan & tokens'}
                        </button>
                      )}
                  </div>
                ))
              )}
              {busy && !messages.some((m) => m.isStreaming) && (
                <div className="inline-block px-3 py-2 rounded-2xl bg-subtle text-muted animate-pulse">
                  {statusLabel}
                </div>
              )}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(input);
              if (inputRef.current) inputRef.current.style.height = 'auto';
            }}
            className="p-2.5 border-t border-line bg-surface shrink-0"
          >
            <div className="flex items-end gap-1.5 rounded-xl border border-line bg-canvas px-2.5 py-1.5 focus-within:border-ink/35">
              <textarea
                ref={inputRef}
                rows={1}
                maxLength={1000}
                enterKeyHint="send"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 104)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!busy && input.trim()) {
                      void submitQuestion(input);
                      if (inputRef.current) inputRef.current.style.height = 'auto';
                    }
                  }
                }}
                placeholder="Ask a question…"
                className="flex-1 min-w-0 bg-transparent text-base md:text-xs outline-none py-1 text-ink resize-none max-h-[104px] leading-relaxed overflow-y-auto"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="pressable shrink-0 min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-line bg-surface text-ink hover:bg-subtle text-xs font-medium"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="pressable shrink-0 min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg bg-ink text-canvas hover:bg-ink/90 text-xs font-medium disabled:opacity-40"
                >
                  Send
                </button>
              )}
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => {
            setInstantOpen(false);
            onOpenChange(true);
          }}
          title="Ask CashPilot (Ctrl+K / ⌘K)"
          style={{
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.14), 0 1px 3px rgba(0, 0, 0, 0.08)',
          }}
          className="cp-assistant-fab pressable inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-ink text-canvas hover:opacity-90 text-[13px] font-medium"
        >
          <MessageSquare className="w-4 h-4 shrink-0" strokeWidth={1.6} />
          <span>Ask CashPilot</span>
        </button>
      )}
      </div>
    </>
  );
}
