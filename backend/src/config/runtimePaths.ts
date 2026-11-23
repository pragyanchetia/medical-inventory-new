import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";

let initialized = false;

export const IS_DESKTOP_RUNTIME = Boolean(process.env.MEDICAL_RMS_DATA_DIR);

export const DATA_DIR = process.env.MEDICAL_RMS_DATA_DIR
  ? path.resolve(process.env.MEDICAL_RMS_DATA_DIR)
  : path.resolve(__dirname, "..", "..");

export const DB_FILE_PATH = IS_DESKTOP_RUNTIME
  ? path.join(DATA_DIR, "database", "shop.db")
  : path.join(DATA_DIR, "prisma", "dev.db");

export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const CONFIG_DIR = path.join(DATA_DIR, "config");
export const LOGS_DIR = path.join(DATA_DIR, "logs");
export const OTP_LOG_PATH = path.join(LOGS_DIR, "latest-otp.txt");

function resolveBundledFile(relativeSubpath: string): string | null {
  const execDir = path.dirname(process.execPath);
  const candidates = [
    process.env.MEDICAL_RMS_RESOURCE_DIR
      ? path.join(process.env.MEDICAL_RMS_RESOURCE_DIR, relativeSubpath)
      : "",
    path.join(execDir, "resources", relativeSubpath),
    path.join(execDir, relativeSubpath),
    path.join(execDir, "..", "Resources", relativeSubpath),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function ensureRuntimeEnvironment(): void {
  if (initialized) return;
  initialized = true;

  // 1. Ensure writable directories exist
  for (const dir of [
    path.dirname(DB_FILE_PATH),
    UPLOADS_DIR,
    CONFIG_DIR,
    LOGS_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // 2. Load environment config: prefer AppData config/.env in desktop mode, fallback to local backend/.env
  const userEnvFile = path.join(CONFIG_DIR, ".env");
  const devEnvFile = path.resolve(__dirname, "..", "..", ".env");
  if (fs.existsSync(userEnvFile)) {
    dotenv.config({ path: userEnvFile });
  } else if (fs.existsSync(devEnvFile)) {
    dotenv.config({ path: devEnvFile });
  }

  // 3. Ensure per-installation persistent JWT signing secret
  if (!process.env.ACCESS_TOKEN_SECRET) {
    const secretKeyFile = path.join(CONFIG_DIR, "jwt-secret.key");
    if (fs.existsSync(secretKeyFile)) {
      process.env.ACCESS_TOKEN_SECRET = fs
        .readFileSync(secretKeyFile, "utf8")
        .trim();
    } else {
      const generatedSecret = crypto.randomBytes(64).toString("hex");
      fs.writeFileSync(secretKeyFile, generatedSecret, {
        encoding: "utf8",
        mode: 0o600,
      });
      process.env.ACCESS_TOKEN_SECRET = generatedSecret;
    }
  }

  // 4. Resolve Prisma native query engine binary when running as a packaged sidecar
  if (!process.env.PRISMA_QUERY_ENGINE_LIBRARY) {
    const engineName =
      process.platform === "win32"
        ? "query_engine-windows.dll.node"
        : process.platform === "darwin"
        ? "libquery_engine-darwin-arm64.dylib.node"
        : "libquery_engine-debian-openssl-3.0.x.so.node";

    const resolvedEngine =
      resolveBundledFile(path.join("prisma", engineName)) ||
      resolveBundledFile(engineName);

    if (resolvedEngine) {
      process.env.PRISMA_QUERY_ENGINE_LIBRARY = resolvedEngine;
    }
  }

  // 5. Bootstrap blank template database on first desktop boot if shop.db doesn't exist yet
  if (IS_DESKTOP_RUNTIME && !fs.existsSync(DB_FILE_PATH)) {
    const templateDb =
      resolveBundledFile(path.join("prisma", "template.db")) ||
      resolveBundledFile("template.db");

    if (templateDb) {
      fs.copyFileSync(templateDb, DB_FILE_PATH);
    }
  }
}
