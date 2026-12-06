import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
// Relative on purpose: this config is loaded by Node's ESM loader, which can't resolve the
// extensionless TS imports inside the `@notes/shared` source.
import { ATTACHMENT_MIMES } from '../../packages/shared/src/attachments';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // main.tsx registers the worker itself (virtual:pwa-register), so it can reload on update.
      injectRegister: false,
      // Keep the Google Font (IBM Plex Sans Hebrew) available offline. The lazy screen chunks
      // are precached by the default globPatterns.
      workbox: {
        // Push + notificationclick handlers live in public/push-sw.js, the share-target POST in
        // public/share-sw.js.
        importScripts: ['push-sw.js', 'share-sw.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      manifest: {
        name: 'הפתקים שלי',
        short_name: 'הפתקים שלי',
        lang: 'he',
        dir: 'rtl',
        start_url: '/',
        display: 'standalone',
        background_color: '#f3f5f2',
        theme_color: '#f3f5f2',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [{ name: 'files', accept: [...ATTACHMENT_MIMES, 'image/*'] }],
          },
        },
      },
    }),
  ],
  // The one .env / .env.example at the repo root.
  envDir: '../..',
  build: {
    rolldownOptions: {
      output: {
        // Shared vendor code would otherwise land in a chunk named after one of its modules
        // (it was `Icon-*.js`, 305 KB). Name it honestly; lazy screen chunks stay lazy.
        advancedChunks: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|zod|i18next|react-i18next|@tanstack|@supabase|react-router|react-router-dom)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: { port: 5173 },
  test: { environment: 'jsdom' },
});
