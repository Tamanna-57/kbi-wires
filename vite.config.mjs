import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import content from "./content/plugin.mjs";

export default defineConfig(({ mode }) => {
  // the admin API in the dev server reads ADMIN_PASSWORD (and the rest) from .env.local
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ""))) if (!(key in process.env)) process.env[key] = value;
  return {
    plugins: [content()],
    build: {
      // the 3D intro (three.js and the line, ~150 kB gzipped) is its own chunk, loaded only when the intro plays
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        input: { main: resolve("index.html"), admin: resolve("admin/index.html") },
      },
    },
  };
});
