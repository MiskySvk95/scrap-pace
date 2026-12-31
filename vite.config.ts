import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    dedupe: ["three"],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
