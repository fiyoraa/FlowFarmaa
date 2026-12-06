import react from '@vitejs/plugin-react';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    {
      name: 'github-pages-spa-404',
      closeBundle() {
        const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
        const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>FlowFarmaa — Redirecting</title>
    <script>
      (function () {
        var base = ${JSON.stringify(normalizedBase)};
        var pathname = window.location.pathname;
        var relative = pathname.indexOf(base) === 0 ? pathname.slice(base.length - 1) : pathname;
        var target =
          base +
          '?p=' +
          encodeURIComponent(relative + window.location.search + window.location.hash);
        window.location.replace(target);
      })();
    </script>
  </head>
  <body></body>
</html>
`;
        try {
          writeFileSync(resolve(__dirname, 'dist/404.html'), html, 'utf8');
        } catch {
          // Ignore when running tests without dist build output
        }
      },
    },
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
