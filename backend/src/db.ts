import { PrismaClient } from "@prisma/client";
import {
  DB_FILE_PATH,
  ensureRuntimeEnvironment,
} from "./config/runtimePaths";

ensureRuntimeEnvironment();

declare global {
  var prisma: PrismaClient | undefined;
}

export { DB_FILE_PATH };

const dbUrl = `file:${DB_FILE_PATH}`;

export const prisma =
  globalThis.prisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: dbUrl,
      },
    },
  });

globalThis.prisma = prisma;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "Inventory" (
    "medicineId" TEXT NOT NULL PRIMARY KEY,
    "medicine_name" TEXT NOT NULL,
    "medicine_type" TEXT NOT NULL DEFAULT 'NULL',
    "pack" TEXT NOT NULL,
    "mfgBy" TEXT NOT NULL,
    "hsnCode" INTEGER,
    "mkdBy" TEXT,
    "total_stock" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Inventory_medicine_name_key" ON "Inventory"("medicine_name");`,
  `CREATE TABLE IF NOT EXISTS "Batches" (
    "batchId" TEXT NOT NULL PRIMARY KEY,
    "batchNo" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "mrp" REAL NOT NULL,
    "rate" REAL NOT NULL,
    "gst" REAL NOT NULL,
    "discount" REAL NOT NULL,
    "location" TEXT NOT NULL,
    "total_amount" REAL NOT NULL,
    "net_pricing" REAL NOT NULL,
    "expiry" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Batches_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Inventory" ("medicineId") ON DELETE CASCADE ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Batches_batchNo_key" ON "Batches"("batchNo");`,
  `CREATE TABLE IF NOT EXISTS "Vendor_master" (
    "vendorMasterId" TEXT NOT NULL PRIMARY KEY,
    "vendor_name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone_no" TEXT NOT NULL,
    "email" TEXT,
    "dl_no" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_master_vendor_name_key" ON "Vendor_master"("vendor_name");`,
  `CREATE TABLE IF NOT EXISTS "Invoice_master" (
    "invoiceMasterId" TEXT NOT NULL PRIMARY KEY,
    "invoice_date" TEXT NOT NULL,
    "invoice_No" TEXT NOT NULL,
    "gross_amount" REAL NOT NULL,
    "total_discount" REAL NOT NULL,
    "total_gst" REAL NOT NULL,
    "grand_total" REAL NOT NULL,
    "added_stock" INTEGER NOT NULL,
    "vendorMasterId" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Invoice_master_vendorMasterId_fkey" FOREIGN KEY ("vendorMasterId") REFERENCES "Vendor_master" ("vendorMasterId") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_master_invoice_No_key" ON "Invoice_master"("invoice_No");`,
  `CREATE TABLE IF NOT EXISTS "Invoice_prices" (
    "invoicePriceId" TEXT NOT NULL PRIMARY KEY,
    "medicine_name" TEXT NOT NULL,
    "medicine_type" TEXT NOT NULL DEFAULT 'NULL',
    "batchNo" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "mrp" REAL NOT NULL,
    "rate" REAL NOT NULL,
    "gst" REAL NOT NULL,
    "discount" REAL NOT NULL,
    "total_med_amount" REAL NOT NULL,
    "expiry" TEXT NOT NULL,
    "invoiceMasterId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Invoice_prices_invoiceMasterId_fkey" FOREIGN KEY ("invoiceMasterId") REFERENCES "Invoice_master" ("invoiceMasterId") ON DELETE CASCADE ON UPDATE CASCADE
  );`,
  `CREATE TABLE IF NOT EXISTS "Memo_master" (
    "memoMasterId" TEXT NOT NULL PRIMARY KEY,
    "memoNo" TEXT NOT NULL,
    "memoDate" TEXT NOT NULL,
    "patient_name" TEXT NOT NULL,
    "doctor_name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "diagnostics" TEXT,
    "address" TEXT,
    "transaction_id" TEXT,
    "gross_amount" REAL NOT NULL,
    "total_discount" REAL NOT NULL,
    "total_gst" REAL NOT NULL,
    "grand_total" REAL NOT NULL,
    "total_quantity" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Memo_master_memoNo_key" ON "Memo_master"("memoNo");`,
  `CREATE TABLE IF NOT EXISTS "Memo_prices" (
    "memoPriceId" TEXT NOT NULL PRIMARY KEY,
    "medicine_name" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "mrp" REAL NOT NULL,
    "rate" REAL NOT NULL,
    "gst" REAL NOT NULL,
    "discount" REAL NOT NULL,
    "total_price" REAL NOT NULL,
    "expiry" TEXT NOT NULL,
    "pack" TEXT NOT NULL,
    "hsnCode" TEXT,
    "mfgBy" TEXT NOT NULL,
    "memoMasterId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Memo_prices_memoMasterId_fkey" FOREIGN KEY ("memoMasterId") REFERENCES "Memo_master" ("memoMasterId") ON DELETE CASCADE ON UPDATE CASCADE
  );`,
  `CREATE TABLE IF NOT EXISTS "User" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "loginId" TEXT NOT NULL,
    "name" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_loginId_key" ON "User"("loginId");`,
  `CREATE TABLE IF NOT EXISTS "Shop" (
    "shopId" TEXT NOT NULL PRIMARY KEY,
    "shop_name" TEXT NOT NULL,
    "owner_name" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "dl_no" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "primary_phone" TEXT NOT NULL,
    "alternate_phone" TEXT,
    "email" TEXT,
    "adminId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Shop_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User" ("userId") ON DELETE CASCADE ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Shop_gstin_key" ON "Shop"("gstin");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Shop_dl_no_key" ON "Shop"("dl_no");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Shop_adminId_key" ON "Shop"("adminId");`,
  `CREATE TABLE IF NOT EXISTS "RegistrationOtp" (
    "otpId" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,
];

export async function ensureDatabaseSchema(): Promise<void> {
  for (const sql of SCHEMA_STATEMENTS) {
    await prisma.$executeRawUnsafe(sql);
  }
  // Best-effort unique indexes for Vendor dl_no/gstin (skipped safely if legacy DB has duplicate entries)
  for (const idxSql of [
    `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_master_dl_no_key" ON "Vendor_master"("dl_no");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_master_gstin_key" ON "Vendor_master"("gstin");`,
  ]) {
    try {
      await prisma.$executeRawUnsafe(idxSql);
    } catch {
      // Legacy data may contain duplicate dummy values; app-level checks still enforce uniqueness on new records
    }
  }
  // Safely normalize any legacy integer phone values from older backups into TEXT
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "Vendor_master" SET "phone_no" = CAST("phone_no" AS TEXT) WHERE typeof("phone_no") != 'text';`
    );
    await prisma.$executeRawUnsafe(
      `UPDATE "Memo_master" SET "contact" = CAST("contact" AS TEXT) WHERE typeof("contact") != 'text';`
    );
  } catch {
    // Ignore if tables are empty or already normalized
  }
}
