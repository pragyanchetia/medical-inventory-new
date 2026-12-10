import {
  ensureRuntimeEnvironment,
  IS_DESKTOP_RUNTIME,
} from "./config/runtimePaths";

ensureRuntimeEnvironment();

import fs from "fs";
import app from "./app";
import { DB_FILE_PATH, ensureDatabaseSchema, prisma } from "./db";

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "127.0.0.1";

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Promise Rejection:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
});

async function startServer() {
  if (IS_DESKTOP_RUNTIME || fs.existsSync(DB_FILE_PATH)) {
    try {
      await ensureDatabaseSchema();
    } catch (err) {
      console.error("Failed to initialize SQLite schema on boot:", err);
    }
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(
      `Backend server is running on http://${HOST}:${PORT} (desktop=${IS_DESKTOP_RUNTIME})`
    );
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`Port ${PORT} on ${HOST} is already in use.`);
    } else {
      console.error("HTTP server error:", err);
    }
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async (reason: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Shutting down backend (${reason})...`);
    server.close();
    try {
      await prisma.$disconnect();
    } catch {
      // Ignore disconnect errors on exit
    }
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  // In Tauri sidecar mode, closing stdin from the parent automatically terminates the child cleanly
  if (IS_DESKTOP_RUNTIME && process.stdin) {
    process.stdin.resume();
    process.stdin.on("end", () => shutdown("parent-stdin-closed"));
    process.stdin.on("close", () => shutdown("parent-stdin-closed"));
  }
}

startServer();
