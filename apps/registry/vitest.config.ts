import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Load .md and .js.txt as plain strings, as wrangler's Text rule does in the Worker.
  plugins: [
    {
      name: 'md-as-text',
      transform(code, id) {
        if (id.endsWith('.md') || id.endsWith('.js.txt')) return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
