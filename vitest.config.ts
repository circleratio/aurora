import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts, whose root points at one of the two apps.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
