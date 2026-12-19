import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * The admin dashboard is its own app, but it shares the ZapKart component library
 * (web/src/zapkart), the photos (web/public) and some sample data with the website.
 * "@admin/..." = admin/src, "@/..." = web/src.
 */
export default defineConfig({
  publicDir: path('../web/public'),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@admin': path('./src'), '@': path('../web/src') } },
  server: { port: 5174, strictPort: true, fs: { allow: [path('..')] } },
});
