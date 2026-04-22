import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'tests/e2e/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**'],
      // Command files are tested via e2e (spawning the compiled binary).
      // index.ts is the binary entry point / shebang line.
      // These are intentionally excluded from unit/integration coverage.
      exclude: ['src/index.ts', 'src/commands/**'],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
