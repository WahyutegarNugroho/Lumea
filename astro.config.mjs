// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  site: 'https://lumea-whtsn.vercel.app',
  devToolbar: {
    enabled: false
  },
  vite: {
    plugins: [tailwindcss()],
    worker: {
      format: 'es'
    },
    optimizeDeps: {
      include: ['fflate', 'pdf-lib'],
      exclude: ['pdfjs-dist', '@huggingface/transformers']
    },
    server: {
      watch: {
        ignored: ['**/scratch/**', '**/.vercel/**', '**/edge_prof*/**']
      },
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp'
      }
    },
    preview: {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp'
      }
    }
  },

  integrations: [react(), sitemap()],

  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'id', 'es'],
    routing: {
      prefixDefaultLocale: false
    }
  },

  adapter: vercel()
});