import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

/**
 * Manual Manifest V3 multi-entry build.
 * - popup.html / dashboard.html are standard Vite HTML entries.
 * - The background service worker is bundled as a predictable `service-worker.js`.
 * - manifest.json and icons are copied verbatim into dist/.
 */
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'copy-static-assets',
      writeBundle() {
        const outDir = resolve(__dirname, 'dist');
        if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
        copyFileSync(resolve(__dirname, 'manifest.json'), resolve(outDir, 'manifest.json'));
        const iconsSrc = resolve(__dirname, 'public/icons');
        const iconsDst = resolve(outDir, 'icons');
        if (existsSync(iconsSrc)) {
          if (!existsSync(iconsDst)) mkdirSync(iconsDst, { recursive: true });
          for (const size of [16, 32, 48, 128]) {
            const file = `icon-${size}.png`;
            const from = resolve(iconsSrc, file);
            if (existsSync(from)) copyFileSync(from, resolve(iconsDst, file));
          }
        }
        const sound = resolve(__dirname, 'public/notification.mp3');
        if (existsSync(sound)) copyFileSync(sound, resolve(outDir, 'notification.mp3'));
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'popup.html'),
        dashboard: resolve(__dirname, 'dashboard.html'),
        offscreen: resolve(__dirname, 'offscreen.html'),
        'service-worker': resolve(__dirname, 'src/background/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'service-worker' ? 'service-worker.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
