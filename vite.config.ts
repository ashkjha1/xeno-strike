import { defineConfig } from 'vite';

// Vite config. Everything (dev server, build) runs from the project-local node_modules.
export default defineConfig({
  // Relative asset paths, so the build works from any URL (e.g. https://<user>.github.io/<repo>/).
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
    // Three.js alone is ~600 kB minified; keep the warning for real regressions.
    chunkSizeWarningLimit: 1000,
  },
});
