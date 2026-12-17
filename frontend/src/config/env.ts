// Settings that differ per environment. Set them in .env.local (see Vite docs: VITE_* variables).

/** FastAPI base address. Locally '/api' is proxied to http://localhost:8000 by vite.config.ts. */
export const API_BASE = import.meta.env.VITE_API_BASE || '/api';
