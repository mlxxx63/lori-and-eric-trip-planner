import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The first test to touch the guide loads all of it, which can take a while on a busy computer
  test: { environment: 'node', testTimeout: 20_000, include: ['src/**/*.test.ts', 'supabase/**/*.test.ts'] },
});
