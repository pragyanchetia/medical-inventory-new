import fs from "fs";
import os from "os";
import path from "path";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";

export interface TestContext {
  app: Express;
  prisma: PrismaClient;
  tempDir: string;
  resetDb: () => Promise<void>;
  cleanup: () => Promise<void>;
}

/**
 * Boots an isolated SQLite database in a temporary directory via MEDICAL_RMS_DATA_DIR,
 * initializes the schema, and returns the Express app and Prisma client.
 * Never touches backend/prisma/dev.db.
 */
export async function setupApiTestContext(): Promise<TestContext> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "med-inv-api-test-"));
  process.env.MEDICAL_RMS_DATA_DIR = tempDir;
  process.env.ACCESS_TOKEN_SECRET = "test-suite-jwt-secret-key-0123456789";

  // Ensure the database file exists before importing app/db
  const dbDir = path.join(tempDir, "database");
  fs.mkdirSync(dbDir, { recursive: true });
  const dbFile = path.join(dbDir, "shop.db");
  if (!fs.existsSync(dbFile)) {
    fs.writeFileSync(dbFile, "");
  }

  const { ensureDatabaseSchema, prisma } = await import("../../src/db");
  await ensureDatabaseSchema();
  const { default: app } = await import("../../src/app");

  const resetDb = async () => {
    await prisma.$transaction([
      prisma.stockMovement.deleteMany(),
      prisma.salesMemoItem.deleteMany(),
      prisma.salesMemo.deleteMany(),
      prisma.purchaseInvoiceItem.deleteMany(),
      prisma.purchaseInvoice.deleteMany(),
      prisma.batch.deleteMany(),
      prisma.medicine.deleteMany(),
      prisma.manufacturer.deleteMany(),
      prisma.vendor.deleteMany(),
      prisma.patient.deleteMany(),
      prisma.doctor.deleteMany(),
      prisma.user.deleteMany(),
      prisma.shop.deleteMany(),
    ]);
  };

  const cleanup = async () => {
    await prisma.$disconnect();
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Windows may hold SQLite file locks briefly; ignore cleanup race
    }
  };

  return { app, prisma, tempDir, resetDb, cleanup };
}

export const defaultAdminPayload = {
  admId: "admin_01",
  shop_name: "Apollo Test Pharmacy",
  owner_name: "Dr. A. Sharma",
  gstin: "27ABCDE1234F1Z5",
  dl_no: "DL-MH-2026-001",
  address: "123 Health Street, Mumbai",
  primary_phone: "9876543210",
  alternate_phone: "9123456789",
  email: "shop@testpharmacy.com",
  password: "Password123!",
  confirmPassword: "Password123!",
};
