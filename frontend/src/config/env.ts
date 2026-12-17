// Settings that differ per environment. Set them in frontend/.env.local (Vite reads VITE_* variables).

/**
 * Address of the FastAPI backend. Empty = same origin: locally `npm run dev` proxies /api/... to
 * http://localhost:8000 (vite.config.ts). For a server build set e.g. VITE_API_BASE_URL=https://api.example
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
