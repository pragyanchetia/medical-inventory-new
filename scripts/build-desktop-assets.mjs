import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

for (const script of [
  "extract-icons.mjs",
  "build-sidecar.mjs",
  "export-frontend.mjs",
]) {
  const scriptPath = path.join(__dirname, script);
  const res = spawnSync(process.execPath, [scriptPath], {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

console.log("[desktop] All Tauri v2 icons, sidecar binary, Prisma resources, and static UI assets are ready.");
