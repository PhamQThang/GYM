import { describe, expect, it, vi } from 'vitest';
import { chooseExercise } from '../../../supabase/functions/suggest-workout-swap/provider';

const config = { key: 'mock-key', model: 'mock-model' };
const replacement = 'ex-freedb-Bent_Over_Barbell_Row';
const input = {
  current: 'ex-cable-row',
  alternatives: [replacement, 'ex-lat-pulldown'],
  preference: 'Ưu tiên dùng tạ đòn'
};
const signal = new AbortController().signal;
const message = {
  type: 'message',
  role: 'assistant',
  status: 'completed',
  content: [{ type: 'output_text', text: JSON.stringify({ to: replacement }) }]
};
const completed = { status: 'completed', output: [message] };

describe('OpenAI exercise swap adapter', () => {
  it('sends only catalog IDs and the preference, restricting the output to one choice', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        ...completed,
        output: [{ type: 'reasoning', summary: [] }, message]
      })
    );
    const extra = {
      ...input,
      userId: 'private-account',
      history: ['private-history']
    };

    await expect(chooseExercise(extra, config, signal, request)).resolves.toBe(
      replacement
    );
    expect(request).toHaveBeenCalledOnce();
    const [url, options] = request.mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(options?.signal).toBe(signal);
    expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    const headers = new Headers(options?.headers);
    expect(headers.get('authorization')).toBe('Bearer ' + config.key);
    expect(headers.get('content-type')).toBe('application/json');
    const body = JSON.parse(String(options?.body));
    expect(body).toEqual({
      model: config.model,
      store: false,
      max_output_tokens: expect.any(Number),
      instructions: expect.any(String),
      input: JSON.stringify(input),
      text: {
        format: {
          type: 'json_schema',
          name: expect.any(String),
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['to'],
            properties: {
              to: { type: 'string', enum: [...input.alternatives, 'none'] }
            }
          }
        }
      }
    });
    expect(body.max_output_tokens).toBeGreaterThanOrEqual(16);
    expect(body.max_output_tokens).toBeLessThanOrEqual(512);
    expect(options?.body).not.toContain('private-');
    expect(options?.body).not.toContain(config.key);
  });

  it('returns null for an explicit no-match response', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        ...completed,
        output: [
          {
            ...message,
            content: [{ type: 'output_text', text: '{"to":"none"}' }]
          }
        ]
      })
    );
    await expect(
      chooseExercise(input, config, signal, request)
    ).resolves.toBeNull();
  });

  it.each([
    ['failed response', { ...completed, status: 'failed' }],
    ['incomplete response', { ...completed, status: 'incomplete' }],
    ['empty output', { ...completed, output: [] }],
    ['multiple messages', { ...completed, output: [message, message] }],
    [
      'tool output',
      { ...completed, output: [{ type: 'function_call' }, message] }
    ],
    ['wrong role', { ...completed, output: [{ ...message, role: 'user' }] }],
    [
      'incomplete message',
      { ...completed, output: [{ ...message, status: 'incomplete' }] }
    ],
    [
      'refusal',
      { ...completed, output: [{ ...message, content: [{ type: 'refusal' }] }] }
    ],
    [
      'mixed refusal',
      {
        ...completed,
        output: [
          { ...message, content: [...message.content, { type: 'refusal' }] }
        ]
      }
    ]
  ])('rejects %s', async (_, payload) => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(payload));
    await expect(
      chooseExercise(input, config, signal, request)
    ).rejects.toThrow('Swap provider failed');
  });

  it.each([
    'invalid json',
    'null',
    '[]',
    '{}',
    '{"to":null}',
    '{"to":"ex-missing"}',
    JSON.stringify({ to: input.current }),
    JSON.stringify({ to: replacement, sets: 10 })
  ])('rejects invalid structured output %s', async (text) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        ...completed,
        output: [{ ...message, content: [{ type: 'output_text', text }] }]
      })
    );
    await expect(
      chooseExercise(input, config, signal, request)
    ).rejects.toThrow('Swap provider failed');
  });

  it.each([
    ['HTTP error', new Response('sensitive details', { status: 429 })],
    ['invalid response', new Response('sensitive details')],
    ['network error', new Error('sensitive details')]
  ] as const)(
    'does not retry or expose details after %s',
    async (_, result) => {
      const request = vi.fn<typeof fetch>();
      if (result instanceof Error) request.mockRejectedValue(result);
      else request.mockResolvedValue(result);
      await expect(
        chooseExercise(input, config, signal, request)
      ).rejects.toThrow(/^Swap provider failed$/);
      expect(request).toHaveBeenCalledOnce();
    }
  );

  it('skips a request with no candidates', async () => {
    const request = vi.fn<typeof fetch>();
    await expect(
      chooseExercise({ ...input, alternatives: [] }, config, signal, request)
    ).resolves.toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    { ...config, key: ' ' },
    { ...config, model: '' }
  ])(
    'does not call the provider with incomplete server configuration',
    async (incomplete) => {
      const request = vi.fn<typeof fetch>();
      await expect(
        chooseExercise(input, incomplete, signal, request)
      ).rejects.toThrow('Swap provider failed');
      expect(request).not.toHaveBeenCalled();
    }
  );

  it('discards an otherwise valid answer after timeout', async () => {
    const controller = new AbortController();
    const request = vi.fn<typeof fetch>().mockImplementation(async () => {
      controller.abort(new DOMException('Request timed out', 'TimeoutError'));
      return Response.json(completed);
    });
    await expect(
      chooseExercise(input, config, controller.signal, request)
    ).rejects.toThrow('Swap provider failed');
    expect(request).toHaveBeenCalledOnce();
  });
  it('skips a request after cancellation', async () => {
    const request = vi.fn<typeof fetch>();
    await expect(
      chooseExercise(input, config, AbortSignal.abort(), request)
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
