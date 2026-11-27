import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/exports/**',
      '**/releases/**',
      '**/test-reports/**',
      '**/.git/**',
    ],
  },
});
