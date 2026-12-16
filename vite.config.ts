import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { cwd } from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'vercel') {
    const env = loadEnv(mode, cwd(), 'VITE_');
    if (
      !env.VITE_SUPABASE_URL?.trim() ||
      !(
        env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
        env.VITE_SUPABASE_ANON_KEY?.trim()
      )
    ) {
      throw new Error(
        'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in the Vercel deployment environment.'
      );
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg'],
        manifest: {
          id: '/',
          lang: 'vi',
          name: 'PULSE / KINETIC — Theo dõi tập luyện',
          short_name: 'PULSE',
          theme_color: '#f4f1eb',
          background_color: '#f4f1eb',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        },
        workbox: {
          globPatterns: [
            'index.html',
            'registerSW.js',
            'assets/**/*.{css,js,svg,png,webp,woff2}'
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/auth\/callback(?:[/?]|$)/i]
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.')
      }
    }
  };
});
