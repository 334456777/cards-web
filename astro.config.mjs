// @ts-check
import { defineConfig } from 'astro/config';

import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://cards.yusteven.com',          // canonical / sitemap / OG 绝对 URL 的根
  integrations: [sitemap()],
  build: { concurrency: 6 },                   // 分享预览图(src/lib/og.ts)每页一张,并行生成

  vite: {
    plugins: [tailwindcss()]
  }
});