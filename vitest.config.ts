import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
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
