import { defineConfig } from 'astro/config';

// Fully static output (PRD: public pages are static files served by Workers Static Assets,
// so readers never consume Worker request quota).
export default defineConfig({
  site: process.env.SITE_URL || 'https://www.gameriz.com',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'never' },
  compressHTML: true,
  devToolbar: { enabled: false },
});
