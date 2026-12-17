import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { mockTracker, owner } from './tracker-fixture';
import { createSwapHandler } from '../../supabase/functions/suggest-workout-swap/handler';

test.use({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 360, height: 800 }
});
const name = 'Bent Over Barbell Row';
const target = 'ex-freedb-Bent_Over_Barbell_Row';
const ask = 'Gửi yêu cầu';
const open = 'Gợi ý đổi bài bằng AI';

async function setup(page: Page, context: BrowserContext) {
  const api = await mockTracker(context);
  const calls: string[] = [];
  let sessionToken = '';
  let quota = true;
  let mode: 'match' | 'invalid' | 'offline' | 'slow' | 'none' = 'match';
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const handler = createSwapHandler(
    {
      enabled: true,
      url: 'https://test.supabase.co',
      publishableKey: 'mock',
      key: 'test-provider',
      model: 'mock'
    },
    async (url, options) => {
      if (
        String(url).startsWith('https://test.supabase.co/') &&
        (!sessionToken ||
          new Headers(options?.headers).get('authorization') !==
            'Bearer ' + sessionToken)
      )
        return new Response(null, { status: 401 });
      if (String(url).endsWith('/auth/v1/user'))
        return Response.json({
          id: owner,
          role: 'authenticated',
          is_anonymous: false
        });
      if (String(url).endsWith('/rpc/consume_workout_swap_quota'))
        return Response.json(quota);
      calls.push(String(options?.body));
      if (mode === 'slow') await waiting;
      const to =
        mode === 'invalid' ? 'ex-squat' : mode === 'none' ? 'none' : target;
      return Response.json({
        status: 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            status: 'completed',
            content: [{ type: 'output_text', text: JSON.stringify({ to }) }]
          }
        ]
      });
    }
  );
  await context.route('**/functions/v1/suggest-workout-swap', async (route) => {
    const req = route.request();
    if (mode === 'offline') return route.abort('internetdisconnected');
    const res = await handler(
      new Request(req.url(), {
        method: req.method(),
        headers: await req.allHeaders(),
        body: req.postData() ?? undefined
      })
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: await res.text()
    });
  });
  await page.goto('/workout');
  await page.getByRole('button', { name: 'Gợi ý giáo án' }).tap();
  await page.getByRole('radio', { name: 'Tăng cơ' }).tap();
  await page.getByRole('button', { name: 'Xem gợi ý' }).tap();
  await page.getByText('Seated Cable Row', { exact: true }).first().tap();
  const row = page.locator('details[open]');
  await row.getByRole('spinbutton', { name: 'Số hiệp' }).fill('4');
  await row.getByRole('button', { name: open }).tap();
  sessionToken = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('sb-nutrition-e2e-auth-token')!)
        .access_token
  );
  expect(sessionToken).toMatch(/\.fixture$/);
  return {
    api,
    calls,
    row,
    setMode: (value: typeof mode) => {
      mode = value;
    },
    deny: () => {
      quota = false;
    },
    release
  };
}

test('xem trước, từ chối, áp dụng rồi lưu đúng một bài trên điện thoại', async ({
  page,
  context
}) => {
  const { api, calls, row } = await setup(page, context);
  const swap = row.getByRole('combobox', { name: 'Đổi bài' });
  expect(calls).toHaveLength(0);
  await expect(
    row.getByRole('radio', { name: 'Không cần dụng cụ' })
  ).toHaveCount(0);
  await expect(row.getByText(/có thể tính lượt/)).toBeVisible();
  await row.getByRole('radio', { name: 'Ưu tiên tạ tự do' }).tap();
  await row.getByRole('button', { name: ask }).tap();
  await expect(row.getByText('Đề xuất', { exact: true })).toBeVisible();
  await expect(row.getByText(name, { exact: true }).last()).toBeVisible();
  await expect(swap).toHaveValue('ex-cable-row');
  expect(calls).toHaveLength(1);
  expect(calls[0]).not.toContain(owner);
  expect(calls[0]).not.toContain('fixture');
  expect(JSON.parse(JSON.parse(calls[0]!).input).preference).toBe(
    'Ưu tiên tạ tự do'
  );
  await row.getByRole('button', { name: 'Giữ nguyên' }).tap();
  await expect(swap).toHaveValue('ex-cable-row');
  await row.getByRole('button', { name: open }).tap();
  await row.getByRole('button', { name: ask }).tap();
  await row.getByRole('button', { name: 'Áp dụng', exact: true }).tap();
  await expect(swap).toHaveValue(target);
  await expect(row.getByRole('spinbutton', { name: 'Số hiệp' })).toHaveValue(
    '4'
  );
  expect(api.current()?.data.programs).toHaveLength(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.getByRole('button', { name: 'Lưu giáo án', exact: true }).tap();
  await expect.poll(() => api.current()?.data.programs.length).toBe(1);
  expect(api.current()?.data.workoutExercises[2]).toMatchObject({
    exercise_id: target,
    planned_sets: 4,
    rep_range_min: 8,
    rep_range_max: 12
  });
  await page.reload();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  expect(api.current()?.data.programs).toHaveLength(1);
});

test('chặn bấm lặp, bỏ kết quả trễ khi sửa và bỏ đề xuất nếu đổi tay', async ({
  page,
  context
}) => {
  const { row, setMode, calls, release } = await setup(page, context);
  setMode('slow');
  await row.getByRole('button', { name: ask }).evaluate((el) => {
    (el as HTMLButtonElement).click();
    (el as HTMLButtonElement).click();
  });
  await expect.poll(() => calls.length).toBe(1);
  await row.getByRole('spinbutton', { name: 'Số hiệp' }).fill('6');
  release();
  await expect(row.getByRole('button', { name: open })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Áp dụng' })).toHaveCount(0);
  expect(calls).toHaveLength(1);
  setMode('match');
  await row.getByRole('button', { name: open }).tap();
  await row.getByRole('button', { name: ask }).tap();
  await expect(row.getByRole('button', { name: 'Áp dụng' })).toBeVisible();
  await row
    .getByRole('combobox', { name: 'Đổi bài' })
    .selectOption('ex-lat-pulldown');
  await expect(row.getByRole('button', { name: 'Áp dụng' })).toHaveCount(0);
  await expect(row.getByRole('spinbutton', { name: 'Số hiệp' })).toHaveValue(
    '6'
  );
});

test('bài sai, không khớp, mất mạng và hết lượt không chặn đổi thủ công', async ({
  page,
  context
}) => {
  const { api, row, setMode, deny, calls } = await setup(page, context);
  for (const [mode, copy] of [
    ['invalid', /chưa thể gợi ý/i],
    ['none', /chưa tìm thấy/i],
    ['offline', /chưa thể gợi ý/i]
  ] as const) {
    setMode(mode);
    await row.getByRole('button', { name: ask }).tap();
    await expect(row.getByText(copy)).toBeVisible();
    await expect(row.getByRole('button', { name: 'Áp dụng' })).toHaveCount(0);
  }
  deny();
  setMode('match');
  await row.getByRole('button', { name: ask }).tap();
  await expect(row.getByText(/đã hết lượt/i)).toBeVisible();
  expect(calls).toHaveLength(2);
  await row
    .getByRole('combobox', { name: 'Đổi bài' })
    .selectOption('ex-lat-pulldown');
  await page.getByRole('button', { name: 'Lưu giáo án', exact: true }).tap();
  await expect
    .poll(() => api.current()?.data.workoutExercises[2]?.exercise_id)
    .toBe('ex-lat-pulldown');
});

test('quá thời gian chờ rồi thử lại, không mất bản nháp', async ({
  page,
  context
}) => {
  await page.clock.install();
  const { row, setMode, calls, release, api } = await setup(page, context);
  setMode('slow');
  await row.getByRole('button', { name: ask }).tap();
  await expect.poll(() => calls.length).toBe(1);
  await page.clock.fastForward(12500);
  await expect(row.getByText(/quá thời gian chờ/)).toBeVisible();
  release();
  await expect(row.getByRole('combobox', { name: 'Đổi bài' })).toHaveValue(
    'ex-cable-row'
  );
  await expect(row.getByRole('spinbutton', { name: 'Số hiệp' })).toHaveValue(
    '4'
  );
  setMode('match');
  await row.getByRole('button', { name: ask }).tap();
  await expect(row.getByRole('button', { name: 'Áp dụng' })).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(api.current()?.data.programs).toHaveLength(0);
});
