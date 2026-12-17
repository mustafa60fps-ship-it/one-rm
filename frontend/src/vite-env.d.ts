/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API address for a server build; leave unset locally (Vite proxies /api to the FastAPI server). */
  readonly VITE_API_BASE?: string;
}
