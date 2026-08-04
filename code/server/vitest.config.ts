import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.test.ts"],
        // Each suite owns its own in-memory database, but sqlite3 handles are
        // process-global enough that a single fork keeps runs deterministic.
        pool: "forks",
    },
});
