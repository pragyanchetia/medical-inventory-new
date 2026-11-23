import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const frontendDir = path.join(rootDir, "frontend");
const nextCli = path.join(
  frontendDir,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

console.log("[frontend] Building static Next.js export (DESKTOP_BUILD=true)...");
const res = spawnSync(process.execPath, [nextCli, "build"], {
  cwd: frontendDir,
  env: {
    ...process.env,
    DESKTOP_BUILD: "true",
    NODE_ENV: "production",
  },
  stdio: "inherit",
});

if (res.status !== 0) {
  console.error("[frontend] Static export failed.");
  process.exit(res.status || 1);
}

const indexHtml = path.join(frontendDir, "out", "index.html");
if (!fs.existsSync(indexHtml)) {
  console.error(`[frontend] Expected ${indexHtml} was not created!`);
  process.exit(1);
}

console.log("[frontend] Static export ready in frontend/out/.");
