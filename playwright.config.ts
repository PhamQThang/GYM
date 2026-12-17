import { defineConfig } from '@playwright/test';

const outputDir = 'node_modules/.cache/playwright/dist';

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: 'http://127.0.0.1:3187',
    viewport: { width: 390, height: 844 },
    timezoneId: 'Asia/Ho_Chi_Minh',
    channel: process.env.PLAYWRIGHT_CHANNEL
  },
  webServer: {
    command: `npm run build -- --outDir ${outputDir} && npm run preview -- --outDir ${outputDir} --host 127.0.0.1 --port 3187 --strictPort`,
    url: 'http://127.0.0.1:3187',
    env: {
      VITE_SUPABASE_URL: 'https://nutrition-e2e.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_fixture',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_WORKOUT_SWAP_ENABLED: 'true'
    }
  }
});
