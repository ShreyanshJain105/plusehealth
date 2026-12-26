import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  esbuild: {
    drop: ['debugger'],
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/react-dom/') ||
            id.includes('/react-router-dom/') ||
            id.includes('/react-router/') ||
            id.includes('/react/') ||
            id.includes('\\react-dom\\') ||
            id.includes('\\react-router-dom\\') ||
            id.includes('\\react-router\\') ||
            id.includes('\\react\\')
          ) {
            return 'react-vendor';
          }
          if (
            id.includes('@tanstack/react-query') ||
            id.includes('/axios/') ||
            id.includes('\\axios\\') ||
            id.includes('/zustand/') ||
            id.includes('\\zustand\\') ||
            id.includes('/zod/') ||
            id.includes('\\zod\\')
          ) {
            return 'query-http';
          }
          if (
            id.includes('framer-motion') ||
            id.includes('lucide-react') ||
            id.includes('sonner')
          ) {
            return 'ui-motion';
          }
          if (id.includes('@radix-ui/')) {
            return 'radix-ui';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
      '/healthz': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
});
