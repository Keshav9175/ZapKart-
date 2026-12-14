import react from '@vitejs/plugin-react'
// Tailwind's Vite plugin: reads our .jsx files and creates CSS for the classes we use.
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
