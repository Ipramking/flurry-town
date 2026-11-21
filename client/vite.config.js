import { defineConfig } from 'vite';

// ../shared holds code the server uses too (the Avalanche Dash track), so let Vite serve it
export default defineConfig({
  // FT_VITE_ALLOW: a second copy of the project whose node_modules links to the first one's
  server: { fs: { allow: ['..', ...(process.env.FT_VITE_ALLOW ? [process.env.FT_VITE_ALLOW] : [])] } },
  // a second copy of the project can keep its own dependency cache (FT_VITE_CACHE) next to a running dev server
  cacheDir: process.env.FT_VITE_CACHE || undefined,
});
