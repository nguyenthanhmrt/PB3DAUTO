import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5174,
    host: 'localhost',
    strictPort: true,
    watch: {
      ignored: [
        '**/exports/**',
        '**/releases/**',
        '**/test-reports/**',
        '**/dist/**',
        '**/.git/**',
        /[\\/](exports|releases|test-reports)([\\/]|$)/,
      ],
    },
  },
  optimizeDeps: {
    entries: ['index.html'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
