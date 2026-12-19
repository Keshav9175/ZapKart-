/// <reference types="vite/client" />

// Tells TypeScript which VITE_ values exist in .env.local.
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
