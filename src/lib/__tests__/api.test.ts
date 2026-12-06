import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '@/lib/api';

describe('api client', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: 'cp_csrf=test-csrf-token' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('attaches X-CSRF-Token on mutating requests and parses ApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Invalid workspace name' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      api.updateOrg('org-1', { name: '' }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Invalid workspace name',
    } satisfies Partial<ApiError>);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get('X-CSRF-Token')).toBe('test-csrf-token');
  });

  it('streams SSE status, delta, and done frames in askAssistantStream', async () => {
    const ssePayload = [
      'event: status\ndata: {"stage":"tool_start","tool":"compare_periods"}\n\n',
      'event: delta\ndata: {"text":"Recent net inflow "}\n\n',
      'event: delta\ndata: {"text":"is $2,000."}\n\n',
      'event: done\ndata: {"reply":"Recent net inflow is $2,000.","tools_used":["compare_periods"],"mode":"llm","thread_id":"t-1","proposed_actions":[]}\n\n',
    ].join('');

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload.slice(0, 80)));
        controller.enqueue(encoder.encode(ssePayload.slice(80)));
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(stream, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
      ),
    );

    const statuses: string[] = [];
    let accumulated = '';
    const done = await api.askAssistantStream(
      'org-1',
      'Compare spending',
      [],
      null,
      {
        onStatus: (stage, tool) => statuses.push(`${stage}:${tool ?? ''}`),
        onDelta: (chunk) => {
          accumulated += chunk;
        },
      },
    );

    expect(statuses).toEqual(['tool_start:compare_periods']);
    expect(accumulated).toBe('Recent net inflow is $2,000.');
    expect(done.thread_id).toBe('t-1');
    expect(done.tools_used).toEqual(['compare_periods']);
  });

  it('throws ApiError when HTTP 200 returns invalid JSON or network rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response('<html>502</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      ),
    );
    await expect(api.me()).rejects.toMatchObject({
      status: 200,
      message: 'Server returned an invalid response. Please try again.',
    } satisfies Partial<ApiError>);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')));
    await expect(api.me()).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach the server. Check your connection and try again.',
    } satisfies Partial<ApiError>);
  });
});
