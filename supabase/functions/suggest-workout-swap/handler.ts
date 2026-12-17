import {
  isSwapRequest,
  swapPreferences,
  type SwapResult
} from '../_shared/workout-swap.ts';
import { chooseExercise } from './provider.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};
const maxBytes = 2048;
const fail = (status: number) =>
  Response.json({ error: 'swap_unavailable' }, { status, headers });

export function loadSwapConfig(env: (key: string) => string | undefined) {
  let publishableKey = env('SUPABASE_ANON_KEY') ?? '';
  try {
    const key = JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS') ?? '{}')?.default;
    if (typeof key === 'string' && key) publishableKey = key;
  } catch {
    publishableKey = '';
  }
  return {
    enabled: env('WORKOUT_SWAP_ENABLED') === 'true',
    url: env('SUPABASE_URL')?.replace(/\/$/, '') ?? '',
    publishableKey,
    model: env('WORKOUT_SWAP_MODEL')?.trim() ?? '',
    key: env('OPENAI_API_KEY')?.trim() ?? ''
  };
}

async function readInput(request: Request) {
  if (
    request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !==
      'application/json' ||
    !request.body
  )
    return fail(400);
  if (Number(request.headers.get('content-length')) > maxBytes)
    return fail(413);
  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.byteLength > maxBytes) {
        await reader.cancel();
        return fail(413);
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
    const body: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))
    );
    return isSwapRequest(body) ? body : fail(400);
  } catch {
    return fail(400);
  }
}

export function createSwapHandler(
  config: ReturnType<typeof loadSwapConfig>,
  send: typeof fetch = fetch,
  timeoutMs = 10000
) {
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return fail(405);
    const authorization = request.headers.get('authorization');
    if (!authorization || !/^Bearer [^\s]+$/i.test(authorization))
      return fail(401);
    if (
      !config.enabled ||
      !config.url ||
      !config.publishableKey ||
      !config.key ||
      !config.model
    )
      return fail(503);
    const input = await readInput(request);
    if (input instanceof Response) return input;
    const signal = AbortSignal.any([
      request.signal,
      AbortSignal.timeout(timeoutMs)
    ]);
    const authHeaders = { authorization, apikey: config.publishableKey };
    try {
      const auth = await send(config.url + '/auth/v1/user', {
        headers: authHeaders,
        redirect: 'error',
        signal
      });
      if (!auth.ok) return fail(auth.status >= 500 ? 503 : 401);
      const user = await auth.json();
      if (
        !user ||
        typeof user.id !== 'string' ||
        !user.id ||
        user.role !== 'authenticated' ||
        user.is_anonymous === true
      )
        return fail(401);
      // PostgREST derives the quota owner from the same bearer token, never the body.
      const quota = await send(
        config.url + '/rest/v1/rpc/consume_workout_swap_quota',
        {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: '{}',
          redirect: 'error',
          signal
        }
      );
      if (!quota.ok) return fail(503);
      const granted = await quota.json();
      if (granted !== true) return fail(granted === false ? 429 : 503);
    } catch {
      return fail(signal.aborted ? 504 : 503);
    }
    try {
      const { current, alternatives, preference, day, slot } = input;
      const to = await chooseExercise(
        { current, alternatives, preference: swapPreferences[preference] },
        { model: config.model, key: config.key },
        signal,
        send
      );
      const result: SwapResult = {
        version: 1,
        change:
          to === null
            ? null
            : { op: 'replaceExercise', day, slot, from: current, to }
      };
      return Response.json(result, { headers });
    } catch {
      return fail(signal.aborted ? 504 : 502);
    }
  };
}
