/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Default Bloomii backend API URL baked in at build time for the deployed frontend. */
  readonly VITE_BLOOMII_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
