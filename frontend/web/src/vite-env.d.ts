/// <reference types="vite/client" />

// Tells TypeScript which VITE_ values exist in .env.local.
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** Google Maps key for the website. Without it the address form has no map. */
  readonly VITE_GOOGLE_MAPS_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
