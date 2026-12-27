import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  // tsconfig keeps JSX for Next.js; tests that render pages need it compiled.
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      'server-only': path.resolve(__dirname, 'src/test/server-only-stub.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'mcp-server/src/**/*.test.ts'],
    environment: 'node',
    // Database tests share one throwaway Postgres connection; run files serially.
    fileParallelism: false,
  },
})
