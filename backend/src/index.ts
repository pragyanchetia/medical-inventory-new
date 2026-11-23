import {
  ensureRuntimeEnvironment,
  IS_DESKTOP_RUNTIME,
  DATA_DIR,
} from "./config/runtimePaths";

ensureRuntimeEnvironment();

import express, { NextFunction, Request, Response } from "express";
import cors, { CorsOptions } from "cors";
import fs from "fs";
import multer from "multer";
import { DB_FILE_PATH, ensureDatabaseSchema, prisma } from "./db";

import tableRoute from "./routes/tableRoute";
import memoRoute from "./routes/memoRoute";
import userRoute from "./routes/userRoute";
import invoiceRoute from "./routes/invoiceRoute";
import vendorRoute from "./routes/vendorRoute";
import backupRoute from "./routes/backupRoute";

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "127.0.0.1";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:4000",
  "http://127.0.0.1:4000",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);

const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser / curl probes (no Origin header) and allowlisted local WebView origins
    if (!origin || ALLOWED_ORIGINS.has(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    pid: process.pid,
    desktop: IS_DESKTOP_RUNTIME,
    dataDir: DATA_DIR,
  });
});

const checkDatabase = (_req: Request, res: Response, next: NextFunction) => {
  if (!fs.existsSync(DB_FILE_PATH)) {
    console.error(`Database file not found at ${DB_FILE_PATH}!`);
    return res
      .status(404)
      .json({ message: "Database is missing or inaccessible! Upload Backup!" });
  }
  next();
};

app.use("/api/userRoute", checkDatabase, userRoute);
app.use("/api/invoiceRoute", checkDatabase, invoiceRoute);
app.use("/api/vendorRoute", checkDatabase, vendorRoute);
app.use("/api/tableRoute", checkDatabase, tableRoute);
app.use("/api/memoRoute", checkDatabase, memoRoute);
app.use("/api/backupRoute", backupRoute);

// 404 handler for unknown API routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ message: "Requested API endpoint not found." });
});

// Global Express error handler (malformed JSON, CORS errors, multer errors, unexpected errors)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) {
    return;
  }

  if (err instanceof multer.MulterError) {
    const msg =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file is too large (maximum 100 MB)."
        : `File upload error: ${err.message}`;
    return res.status(400).json({ message: msg });
  }

  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ message: "Invalid JSON request payload." });
  }

  if (typeof err?.message === "string" && err.message.includes("not allowed by CORS")) {
    return res.status(403).json({ message: err.message });
  }

  console.error("Unhandled Express error:", err);
  res.status(err?.status || 500).json({
    message: err?.message || "Internal server error.",
  });
});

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
