import type { Config } from "@react-router/dev/config";

export default {
    // The CRM is a client-only SPA that talks to the Express API over /api.
    ssr: false,
    appDirectory: "src",
} satisfies Config;
