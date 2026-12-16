import type { BrowserContext, Page } from '@playwright/test';
import type { PersonalTrackerBackup } from '../../src/features/tracker/api/personal-tracker';
import type { compactBackupPayload } from '../../src/features/tracker/model/data-management';

export const owner = '9bb8cc33-4510-4fde-9a52-97dfee2b9249';
const origin = 'http://127.0.0.1:3187';

type StoredTrackerBackup =
  PersonalTrackerBackup | ReturnType<typeof compactBackupPayload>;
type FixtureOptions = {
  foods?: object[];
  initial?: StoredTrackerBackup;
  signedIn?: boolean;
};

export async function mockTracker(
  context: BrowserContext,
  { foods = [], initial, signedIn = true }: FixtureOptions = {}
) {
  let saved: { revision: number; payload: StoredTrackerBackup } | null = initial
    ? { revision: 1, payload: initial }
    : null;
  let offlineWriter: Page | null = null;
  const expires = Math.floor(new Date('2027-01-10T05:00:00Z').getTime() / 1000);
  const authUser = {
    id: owner,
    email: 'tracker@example.test',
    email_confirmed_at: '2026-12-08T04:00:00Z',
    aud: 'authenticated',
    user_metadata: {}
  };
  const fixtureToken = [
    'eyJhbGciOiJIUzI1NiJ9',
    Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString(
      'base64url'
    ),
    'fixture'
  ].join('.');
  if (signedIn)
    await context.addInitScript(
      ({ user, token, expiresAt }) => {
        if (!localStorage.getItem('sb-nutrition-e2e-auth-token')) {
          localStorage.setItem(
            'sb-nutrition-e2e-auth-token',
            JSON.stringify({
              access_token: token,
              refresh_token: 'mock-refresh',
              expires_at: expiresAt,
              token_type: 'bearer',
              user
            })
          );
        }
      },
      { user: authUser, token: fixtureToken, expiresAt: expires }
    );
  await context.route('https://nutrition-e2e.supabase.co/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
      'access-control-allow-headers':
        request.headers()['access-control-request-headers'] ??
        'authorization,apikey,content-type,prefer,x-client-info'
    };
    const response = (json: unknown) =>
      route.fulfill({ status: 200, headers, json });
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/user') return response(authUser);
    if (url.pathname === '/auth/v1/logout')
      return route.fulfill({ status: 204, headers });
    if (url.pathname === '/rest/v1/profiles')
      return response([{ id: owner, full_name: 'Người thử', role: 'pt' }]);
    if (url.pathname === '/rest/v1/clients') return response([]);
    if (url.pathname === '/rest/v1/food_catalog') return response(foods);
    if (url.pathname === '/rest/v1/personal_tracker_states') {
      if (request.method() === 'GET') return response(saved ? [saved] : []);
      if (!saved && request.method() === 'POST') {
        saved = { revision: 1, payload: request.postDataJSON().payload };
        return response({ revision: saved.revision });
      }
      if (!saved) return response([]);
      if (request.frame().page() === offlineWriter)
        return route.abort('internetdisconnected');
      if (url.searchParams.get('revision') !== 'eq.' + saved.revision)
        return response([]);
      saved = {
        revision: saved.revision + 1,
        payload: request.postDataJSON().payload
      };
      return response({ revision: saved.revision });
    }
    return route.abort();
  });

  return {
    current: () => saved?.payload,
    publish: (payload: StoredTrackerBackup) => {
      saved = { revision: (saved?.revision ?? 0) + 1, payload };
    },
    blockWritesFrom: (page: Page | null) => {
      offlineWriter = page;
    }
  };
}
