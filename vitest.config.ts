import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // tsconfig keeps JSX for Next.js ("preserve"); tests compile it with React's automatic runtime.
  oxc: { jsx: { runtime: "automatic" } },
  // Component tests (*.test.tsx) opt into a DOM with `// @vitest-environment jsdom`.
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"], environment: "node" },
});
