// Base URL of the API server. Empty = same origin (default: the server hosts
// the client, and in development Vite proxies /graphql and /api).
// Set VITE_API_URL at build time only when the client is hosted separately,
// e.g. VITE_API_URL=https://pingle-api.onrender.com
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const TOKEN_KEY = 'pingle.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Turns a server media path (/api/images/:id) into a URL the browser can load. */
export const mediaUrl = (path) => (path ? `${API_URL}${path}` : null);
