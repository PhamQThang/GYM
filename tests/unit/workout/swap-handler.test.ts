import { describe, expect, it, vi } from 'vitest';
import {
  createSwapHandler,
  loadSwapConfig
} from '../../../supabase/functions/suggest-workout-swap/handler';

const config = {
  enabled: true,
  url: 'https://test.supabase.co',
  publishableKey: 'public-test',
  model: 'test-model',
  key: 'private-test'
};
const token = 'Bearer test.user.session';
const valid = {
  version: 1,
  frequency: 3,
  equipment: 'gym',
  day: 0,
  slot: 2,
  current: 'ex-cable-row',
  alternatives: ['ex-freedb-Bent_Over_Barbell_Row'],
  preference: 'freeWeights'
};
const target = valid.alternatives[0]!;
const owner = '73000000-0000-4000-8000-000000000001';
function request(body: unknown = valid, auth = token, method = 'POST') {
  return new Request(
    'https://test.supabase.co/functions/v1/suggest-workout-swap',
    {
      method,
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body:
        method === 'POST'
          ? typeof body === 'string'
            ? body
            : JSON.stringify(body)
          : undefined
    }
  );
}
function simulated(
  options: {
    auth?: Response;
    quota?: Response;
    to?: string;
    offline?: boolean;
    slow?: boolean;
  } = {}
) {
  const send = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (String(url).startsWith(config.url + '/')) {
      expect(headers.get('authorization')).toBe(token);
      expect(headers.get('apikey')).toBe(config.publishableKey);
      if (String(url) === config.url + '/auth/v1/user')
        return (
          options.auth ??
          Response.json({
            id: owner,
            role: 'authenticated',
            is_anonymous: false
          })
        );
      expect(String(url)).toBe(
        config.url + '/rest/v1/rpc/consume_workout_swap_quota'
      );
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe('{}');
      return options.quota ?? Response.json(true);
    }
    expect(String(url)).toBe('https://api.openai.com/v1/responses');
    if (options.offline) throw Error('private-test');
    if (options.slow)
      return new Promise<Response>((_, reject) =>
        init!.signal!.addEventListener('abort', () => reject(Error('timeout')))
      );
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ to: options.to ?? target })
            }
          ]
        }
      ]
    });
  });
  return send;
}

describe('Edge Function workout swap', () => {
  it('is disabled by default and fails closed on missing config', async () => {
    const send = simulated();
    expect(loadSwapConfig(() => undefined).enabled).toBe(false);
    for (const settings of [
      { enabled: false },
      { key: '' },
      { model: '' },
      { url: '' },
      { publishableKey: '' }
    ]) {
      expect(
        (await createSwapHandler({ ...config, ...settings }, send)(request()))
          .status
      ).toBe(503);
    }
    expect(send).not.toHaveBeenCalled();
  });
  it('uses only server credentials for the provider and accepts the default Supabase public key', () => {
    const env: Record<string, string> = {
      WORKOUT_SWAP_ENABLED: 'true',
      SUPABASE_URL: config.url,
      SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({
        default: config.publishableKey
      }),
      OPENAI_API_KEY: config.key,
      WORKOUT_SWAP_MODEL: config.model
    };
    expect(loadSwapConfig((k) => env[k])).toEqual(config);
    expect(
      loadSwapConfig((k) =>
        k === 'SUPABASE_PUBLISHABLE_KEYS' ? 'bad' : env[k]
      ).publishableKey
    ).toBe('');
  });
  it('handles preflight, disallows GET, forged auth, bad JSON or excessive input without charging', async () => {
    const send = simulated();
    const handle = createSwapHandler(config, send);
    const preflight = await handle(request(valid, '', 'OPTIONS'));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-headers')).toContain(
      'authorization'
    );
    expect((await handle(request(valid, token, 'GET'))).status).toBe(405);
    expect((await handle(request(valid, ''))).status).toBe(401);
    expect((await handle(request('x'.repeat(3000)))).status).toBe(413);
    for (const input of [
      '{',
      null,
      { ...valid, alternatives: ['ex-squat'] },
      { ...valid, account: owner },
      { ...valid, preference: 'other' },
      { ...valid, preference: 'minimal' },
      { ...valid, alternatives: ['ex-lat-pulldown'] }
    ]) {
      expect((await handle(request(input))).status).toBe(400);
    }
    expect(send).not.toHaveBeenCalled();
  });
  it.each([
    new Response(null, { status: 401 }),
    Response.json({ id: owner, role: 'authenticated', is_anonymous: true }),
    Response.json({}),
    Response.json({ role: 'service_role', id: owner })
  ])('rejects expired tokens or unverified accounts', async (auth) => {
    const send = simulated({ auth });
    expect((await createSwapHandler(config, send)(request())).status).toBe(401);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('never calls AI when quota is exhausted or unverifiable', async () => {
    for (const [quota, status] of [
      [Response.json(false), 429],
      [Response.json('true'), 503],
      [new Response(null, { status: 500 }), 503]
    ] as const) {
      const send = simulated({ quota });
      expect((await createSwapHandler(config, send)(request())).status).toBe(
        status
      );
      expect(send).toHaveBeenCalledTimes(2);
    }
  });
  it('authenticates then reserves one turn and returns a single validated patch', async () => {
    const send = simulated();
    const response = await createSwapHandler(config, send)(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      version: 1,
      change: {
        op: 'replaceExercise',
        day: 0,
        slot: 2,
        from: valid.current,
        to: target
      }
    });
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls.map(([url]) => url)).toEqual([
      config.url + '/auth/v1/user',
      config.url + '/rest/v1/rpc/consume_workout_swap_quota',
      'https://api.openai.com/v1/responses'
    ]);
    const provider = send.mock.calls[2]![1]!;
    expect(new Headers(provider.headers).get('authorization')).toBe(
      'Bearer private-test'
    );
    expect(JSON.parse(JSON.parse(String(provider.body)).input)).toEqual({
      current: valid.current,
      alternatives: valid.alternatives,
      preference: 'Ưu tiên tạ tự do'
    });
    expect(JSON.stringify(provider)).not.toContain(token);
    expect(JSON.stringify(provider)).not.toContain(owner);
  });
  it('treats no fit as a valid response and rejects hallucinations and outages', async () => {
    const empty = await createSwapHandler(
      config,
      simulated({ to: 'none' })
    )(request());
    expect(await empty.json()).toEqual({ version: 1, change: null });
    for (const options of [
      { to: valid.current },
      { to: 'wrong' },
      { offline: true }
    ]) {
      const send = simulated(options);
      const res = await createSwapHandler(config, send)(request());
      expect(res.status).toBe(502);
      expect(await res.text()).not.toContain(config.key);
      expect(send).toHaveBeenCalledTimes(3);
    }
  });
  it('aborts slow responses within the configured deadline with no retry', async () => {
    const send = simulated({ slow: true });
    const res = await createSwapHandler(config, send, 100)(request());
    expect(res.status).toBe(504);
    expect(send).toHaveBeenCalledTimes(3);
  });
});
