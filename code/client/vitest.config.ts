import { defineConfig } from "vitest/config";

/**
 * Deliberately not `vite.config.ts`: that one loads the React Router plugin, which
 * wants the framework's route config and server entry. These suites cover the pure
 * modules, so plain node is enough.
 */
export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.test.ts"],
        // The date helpers read UTC calendar fields on purpose, to line up with the
        // server's buckets. Pinning the zone keeps that verifiable off a UTC machine.
        env: { TZ: "UTC" },
        setupFiles: ["src/test/assert-utc.ts"],
    },
});
