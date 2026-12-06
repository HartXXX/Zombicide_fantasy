import { defineConfig } from "vitest/config";

// The random-play probe: `npm run probes` (not part of `npx vitest run`).
export default defineConfig({
  test: { environment: "node", include: ["tools/probes/**/*.test.ts"], testTimeout: 600000 },
});
