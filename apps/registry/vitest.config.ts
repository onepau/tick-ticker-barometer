import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Load .md as a plain string, as wrangler's Text rule does in the Worker.
  plugins: [
    {
      name: 'md-as-text',
      transform(code, id) {
        if (id.endsWith('.md')) return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
