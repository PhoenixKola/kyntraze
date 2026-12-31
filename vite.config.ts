import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;
import react from '@vitejs/plugin-react';
/** Vendor code gets stable, named chunks so a game update does not invalidate the cached engine (Phaser alone is about 1.2 MB minified). */
const vendorChunk = (id: string) =>
  /[\\/]node_modules[\\/]phaser[\\/]/.test(id)
    ? 'phaser'
    : /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)
      ? 'react'
      : undefined;
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  base: './',
  // without this the dependency scan walks through every folder of art for more pages
  optimizeDeps: { entries: ['index.html'] },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, watch: { ignored: ['**/test-results/**', '**/.art-stage/**', '**/dist/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: vendorChunk } } },
});
