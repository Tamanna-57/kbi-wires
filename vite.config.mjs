import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // the 3D intro (three.js and the line, ~150 kB gzipped) is its own chunk, loaded only when the intro plays
    chunkSizeWarningLimit: 700,
  },
});
