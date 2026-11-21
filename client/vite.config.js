import { defineConfig } from 'vite';

// ../shared holds code the server uses too (the Avalanche Dash track), so let Vite serve it
export default defineConfig({
  server: { fs: { allow: ['..'] } },
});
