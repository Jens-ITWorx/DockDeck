import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
    setupFiles: ["./src/tests/setup.ts"],
    // Cold module imports on slower Windows hosts exceed the 5s default.
    testTimeout: 20_000,
    coverage: { reporter: ["text", "html"] },
  },
});
