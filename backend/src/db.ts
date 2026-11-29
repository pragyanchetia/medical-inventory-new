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
  `PRAGMA foreign_keys = ON;`,
  `CREATE TABLE IF NOT EXISTS "Shop" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "dlNo" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "primaryPhone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "email" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Shop_gstin_key" ON "Shop"("gstin");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Shop_dlNo_key" ON "Shop"("dlNo");`,
  `CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "loginId" TEXT NOT NULL,
    "name" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_loginId_key" ON "User"("loginId");`,
  `CREATE INDEX IF NOT EXISTS "User_shopId_idx" ON "User"("shopId");`,
  `CREATE TABLE IF NOT EXISTS "Manufacturer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Manufacturer_name_key" ON "Manufacturer"("name");`,
  `CREATE TABLE IF NOT EXISTS "Medicine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "pack" TEXT NOT NULL,
    "hsnCode" TEXT,
    "manufacturerId" TEXT NOT NULL,
    "marketerName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Medicine_manufacturerId_fkey" FOREIGN KEY ("manufacturerId") REFERENCES "Manufacturer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Medicine_name_key" ON "Medicine"("name");`,
  `CREATE INDEX IF NOT EXISTS "Medicine_manufacturerId_idx" ON "Medicine"("manufacturerId");`,
  `CREATE TABLE IF NOT EXISTS "Batch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "medicineId" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "mrp" REAL NOT NULL,
    "rate" REAL NOT NULL,
    "gstPct" REAL NOT NULL,
    "discountPct" REAL NOT NULL,
    "location" TEXT NOT NULL,
    "expiryDate" DATETIME NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Batch_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Batch_medicineId_batchNo_key" ON "Batch"("medicineId", "batchNo");`,
  `CREATE INDEX IF NOT EXISTS "Batch_medicineId_idx" ON "Batch"("medicineId");`,
  `CREATE INDEX IF NOT EXISTS "Batch_expiryDate_idx" ON "Batch"("expiryDate");`,
  `CREATE INDEX IF NOT EXISTS "Batch_isActive_quantity_idx" ON "Batch"("isActive", "quantity");`,
  `CREATE TABLE IF NOT EXISTS "Vendor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendorCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "dlNo" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_vendorCode_key" ON "Vendor"("vendorCode");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_name_key" ON "Vendor"("name");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_dlNo_key" ON "Vendor"("dlNo");`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_gstin_key" ON "Vendor"("gstin");`,
  `CREATE TABLE IF NOT EXISTS "PurchaseInvoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "invoiceNo" TEXT NOT NULL,
    "invoiceDate" DATETIME NOT NULL,
    "vendorId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "grossAmount" REAL NOT NULL,
    "totalDiscount" REAL NOT NULL,
    "totalGst" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PurchaseInvoice_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PurchaseInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseInvoice_invoiceNo_key" ON "PurchaseInvoice"("invoiceNo");`,
  `CREATE INDEX IF NOT EXISTS "PurchaseInvoice_vendorId_idx" ON "PurchaseInvoice"("vendorId");`,
  `CREATE INDEX IF NOT EXISTS "PurchaseInvoice_invoiceDate_idx" ON "PurchaseInvoice"("invoiceDate");`,
  `CREATE TABLE IF NOT EXISTS "PurchaseInvoiceItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "purchaseInvoiceId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitMrp" REAL NOT NULL,
    "unitRate" REAL NOT NULL,
    "gstPct" REAL NOT NULL,
    "discountPct" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PurchaseInvoiceItem_purchaseInvoiceId_fkey" FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PurchaseInvoiceItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE INDEX IF NOT EXISTS "PurchaseInvoiceItem_purchaseInvoiceId_idx" ON "PurchaseInvoiceItem"("purchaseInvoiceId");`,
  `CREATE INDEX IF NOT EXISTS "PurchaseInvoiceItem_batchId_idx" ON "PurchaseInvoiceItem"("batchId");`,
  `CREATE TABLE IF NOT EXISTS "Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS "Patient_phone_idx" ON "Patient"("phone");`,
  `CREATE INDEX IF NOT EXISTS "Patient_name_idx" ON "Patient"("name");`,
  `CREATE TABLE IF NOT EXISTS "Doctor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "specialization" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Doctor_name_key" ON "Doctor"("name");`,
  `CREATE TABLE IF NOT EXISTS "SalesMemo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "memoNo" TEXT NOT NULL,
    "memoDate" DATETIME NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "diagnostics" TEXT,
    "paymentMethod" TEXT NOT NULL DEFAULT 'CASH',
    "paymentStatus" TEXT NOT NULL DEFAULT 'PAID',
    "transactionRef" TEXT,
    "grossAmount" REAL NOT NULL,
    "totalDiscount" REAL NOT NULL,
    "totalGst" REAL NOT NULL,
    "grandTotal" REAL NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SalesMemo_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SalesMemo_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SalesMemo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SalesMemo_memoNo_key" ON "SalesMemo"("memoNo");`,
  `CREATE INDEX IF NOT EXISTS "SalesMemo_memoDate_idx" ON "SalesMemo"("memoDate");`,
  `CREATE INDEX IF NOT EXISTS "SalesMemo_patientId_idx" ON "SalesMemo"("patientId");`,
  `CREATE INDEX IF NOT EXISTS "SalesMemo_doctorId_idx" ON "SalesMemo"("doctorId");`,
  `CREATE TABLE IF NOT EXISTS "SalesMemoItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "salesMemoId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitMrp" REAL NOT NULL,
    "unitRate" REAL NOT NULL,
    "gstPct" REAL NOT NULL,
    "discountPct" REAL NOT NULL,
    "lineTotal" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SalesMemoItem_salesMemoId_fkey" FOREIGN KEY ("salesMemoId") REFERENCES "SalesMemo" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SalesMemoItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE INDEX IF NOT EXISTS "SalesMemoItem_salesMemoId_idx" ON "SalesMemoItem"("salesMemoId");`,
  `CREATE INDEX IF NOT EXISTS "SalesMemoItem_batchId_idx" ON "SalesMemoItem"("batchId");`,
  `CREATE TABLE IF NOT EXISTS "StockMovement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantityDelta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockMovement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  );`,
  `CREATE INDEX IF NOT EXISTS "StockMovement_batchId_createdAt_idx" ON "StockMovement"("batchId", "createdAt");`,
  `CREATE INDEX IF NOT EXISTS "StockMovement_referenceType_referenceId_idx" ON "StockMovement"("referenceType", "referenceId");`,
];

export async function ensureDatabaseSchema(): Promise<void> {
  for (const sql of SCHEMA_STATEMENTS) {
    await prisma.$executeRawUnsafe(sql);
  }
}
