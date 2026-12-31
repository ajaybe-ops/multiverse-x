import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = import.meta.dirname;

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    sourcemap: false,
    // three.js + mediapipe make a single large studio chunk by design.
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      input: {
        studio: resolve(root, 'studio.html'),
        popup: resolve(root, 'popup.html'),
        meetCamera: resolve(root, 'meet-camera.html'),
        background: resolve(root, 'src/background.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : `assets/${chunk.name}-[hash].js`,
        chunkFileNames: 'assets/chunk-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: { port: 5173, strictPort: false },
});
