/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** FastAPI address for a server build; leave unset locally (Vite proxies /api to port 8000). */
  readonly VITE_API_BASE_URL?: string;
}
