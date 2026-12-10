import {
  ensureRuntimeEnvironment,
  IS_DESKTOP_RUNTIME,
  DATA_DIR,
} from "./config/runtimePaths";

ensureRuntimeEnvironment();

import express, { NextFunction, Request, Response } from "express";
import cors, { CorsOptions } from "cors";
import fs from "fs";
import { DB_FILE_PATH } from "./db";

import tableRoute from "./routes/tableRoute";
import memoRoute from "./routes/memoRoute";
import userRoute from "./routes/userRoute";
import invoiceRoute from "./routes/invoiceRoute";
import vendorRoute from "./routes/vendorRoute";

export const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:4000",
  "http://127.0.0.1:4000",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
  ...(process.env.CORS_ORIGIN ? [process.env.CORS_ORIGIN] : []),
]);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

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
        .json({ message: "Database is missing or inaccessible." });
    }
    next();
  };

  app.use("/api/userRoute", checkDatabase, userRoute);
  app.use("/api/invoiceRoute", checkDatabase, invoiceRoute);
  app.use("/api/vendorRoute", checkDatabase, vendorRoute);
  app.use("/api/tableRoute", checkDatabase, tableRoute);
  app.use("/api/memoRoute", checkDatabase, memoRoute);

  // 404 handler for unknown API routes
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ message: "Requested API endpoint not found." });
  });

  // Global Express error handler (malformed JSON, CORS errors, unexpected errors)
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      return;
    }

    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      return res.status(400).json({ message: "Invalid JSON request payload." });
    }

    if (
      typeof err?.message === "string" &&
      err.message.includes("not allowed by CORS")
    ) {
      return res.status(403).json({ message: err.message });
    }

    console.error("Unhandled Express error:", err);
    res.status(err?.status || 500).json({
      message: err?.message || "Internal server error.",
    });
  });

  return app;
}

const app = createApp();
export default app;
