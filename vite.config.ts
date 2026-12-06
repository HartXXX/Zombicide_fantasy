import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// base "./": the built pages work from any folder of the members site (/members/tyrants/).
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5199, strictPort: true },
  build: { sourcemap: false },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
