import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.test.ts"],
        // Start/close dates are calendar days stored as UTC midnight, so half these
        // suites would otherwise pass or fail depending on the runner's timezone.
        env: { TZ: "UTC" },
        setupFiles: ["src/test/assert-utc.ts"],
        // Each suite owns its own in-memory database, but sqlite3 handles are
        // process-global enough that a single fork keeps runs deterministic.
        pool: "forks",
    },
});
