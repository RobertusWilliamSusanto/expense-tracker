import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    passWithNoTests: true,
    exclude: ["tests/integration/**", "node_modules/**"],
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
