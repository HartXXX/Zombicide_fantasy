import { defineConfig } from "vite";

/**
 * The rules as one module for the members site's server (src/engine/server.ts): no React, no screen. A later phase
 * copies dist-engine/zombicide-fantasy.js into the site's games layer and runs every command through it.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist-engine",
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    target: "es2022",
    lib: {
      entry: "src/engine/server.ts",
      formats: ["es"],
      fileName: () => "zombicide-fantasy.js",
    },
  },
});
