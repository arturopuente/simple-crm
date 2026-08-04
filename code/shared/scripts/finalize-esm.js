// The package itself is CommonJS, so the ESM output needs its own marker to be
// loaded as ESM by Node and by bundlers.
const fs = require("fs");
const path = require("path");

const esmDir = path.join(__dirname, "..", "dist", "esm");
fs.writeFileSync(path.join(esmDir, "package.json"), JSON.stringify({ type: "module" }, null, 4) + "\n");
