import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 60000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/auth/**/*.ts',
        'src/services/**/*.ts',
        'src/jobs/**/*.ts',
        'src/middleware/**/*.ts',
      ],
    },
  },
});
