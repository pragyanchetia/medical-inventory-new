import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "medical-rms-e2e-"));
const dbDir = path.join(tempDir, "database");
fs.mkdirSync(dbDir, { recursive: true });
fs.writeFileSync(path.join(dbDir, "shop.db"), "");

const backendDir = path.resolve("backend");
const tsNodeBin = path.join(
  backendDir,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "ts-node.cmd" : "ts-node"
);

const child = spawn(tsNodeBin, ["src/index.ts"], {
  cwd: backendDir,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    PORT: process.env.E2E_BACKEND_PORT || "4100",
    HOST: "127.0.0.1",
    CORS_ORIGIN: "http://localhost:3100",
    MEDICAL_RMS_DATA_DIR: tempDir,
    ACCESS_TOKEN_SECRET: "e2e-test-jwt-secret-key-0123456789",
  },
});

const cleanup = () => {
  if (!child.killed) {
    child.kill();
  }
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows file lock cleanup race
  }
};

process.on("SIGINT", () => {
  cleanup();
  process.exit(0);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(0);
});

child.on("exit", (code) => {
  cleanup();
  process.exit(code ?? 0);
});
