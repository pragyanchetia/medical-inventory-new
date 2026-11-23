import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { prisma, DB_FILE_PATH, ensureDatabaseSchema } from "../db";
import { UPLOADS_DIR } from "../config/runtimePaths";
import { isAdmin, AuthRequest } from "../middleware/auth";

const router = express.Router();
const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB cap
});

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "utf8");

function isValidSqliteFile(filePath: string): boolean {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 100) return false;
    fd = fs.openSync(filePath, "r");
    const header = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    return bytesRead === 16 && header.equals(SQLITE_HEADER);
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors
      }
    }
  }
}

function safeUnlink(filePath: string) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

const getDatabasePath = () => DB_FILE_PATH;

// Allow initial backup upload only when DB file is missing or no admin has registered yet;
// otherwise strictly require Admin authorization.
const guardBackupRestore = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const databasePath = getDatabasePath();
    if (!fs.existsSync(databasePath)) {
      return next();
    }
    const adminCount = await prisma.user.count({ where: { role: "admin" } });
    if (adminCount === 0) {
      return next();
    }
    return isAdmin(req, res, next);
  } catch {
    return isAdmin(req, res, next);
  }
};

router.get("/download-backup-data", isAdmin, async (_req: Request, res: Response) => {
  try {
    const databasePath = getDatabasePath();
    if (!fs.existsSync(databasePath)) {
      return res.status(404).json({ message: "Backup Not Found!" });
    }
    res.download(databasePath, "medical-rms-backup.db", (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ message: "Error downloading the backup!" });
      }
    });
  } catch (error) {
    console.error("Database backup download error:", error);
    res.status(500).json({ message: "Server Error while Database backup!" });
  }
});

router.post(
  "/upload-backup",
  guardBackupRestore,
  upload.single("backup"),
  async (req: Request, res: Response) => {
    const uploadedFilePath = req.file?.path;
    if (!uploadedFilePath) {
      return res.status(400).json({ message: "No backup file provided!" });
    }

    if (!isValidSqliteFile(uploadedFilePath)) {
      safeUnlink(uploadedFilePath);
      return res.status(400).json({
        message: "Invalid backup file. Please upload a valid SQLite (.db) database file.",
      });
    }

    const targetPath = getDatabasePath();
    const rollbackPath = `${targetPath}.rollback.bak`;
    let createdRollback = false;

    try {
      await prisma.$disconnect();
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });

      if (fs.existsSync(targetPath)) {
        fs.copyFileSync(targetPath, rollbackPath);
        createdRollback = true;
      }

      // Remove stale SQLite WAL/SHM sidecar files before swapping database
      safeUnlink(`${targetPath}-wal`);
      safeUnlink(`${targetPath}-shm`);
      safeUnlink(`${targetPath}-journal`);

      fs.copyFileSync(uploadedFilePath, targetPath);
      safeUnlink(uploadedFilePath);

      // Verify restored DB is readable and schema-compatible
      await prisma.$connect();
      await ensureDatabaseSchema();
      await prisma.$queryRawUnsafe("SELECT 1;");

      safeUnlink(rollbackPath);
      res.json({ message: "Backup Restored Successfully!" });
    } catch (err) {
      console.error("Failed to restore backup:", err);
      safeUnlink(uploadedFilePath);

      // Roll back to previous working database if restore failed
      if (createdRollback && fs.existsSync(rollbackPath)) {
        try {
          await prisma.$disconnect();
          fs.copyFileSync(rollbackPath, targetPath);
          safeUnlink(rollbackPath);
          await prisma.$connect();
        } catch (rollbackErr) {
          console.error("Failed to roll back database:", rollbackErr);
        }
      }

      res.status(500).json({
        message: "Error Restoring the Backup! Previous database has been preserved.",
      });
    }
  }
);

export default router;
