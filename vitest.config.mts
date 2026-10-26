import { defineConfig } from "vitest/config";
import { transformWithOxc } from "vite";
import path from "node:path";

export default defineConfig({
  plugins: [
    {
      name: "vite-plugin-tsx-transform",
      transform(code, id) {
        if (id.endsWith(".tsx")) {
          return transformWithOxc(code, id, {
            jsx: { runtime: "automatic", development: true },
          });
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    passWithNoTests: true,
    exclude: ["tests/integration/**", "node_modules/**"],
  },
});
