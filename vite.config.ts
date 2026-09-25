import { defineConfig } from 'vite';
export default defineConfig({
  optimizeDeps: { include: ['gifenc'] },
  build: { rollupOptions: { input: { studio: 'index.html', character: 'character.html', muscles: 'muscles.html' }, output: { manualChunks: { three: ['three'] } } } },
});
