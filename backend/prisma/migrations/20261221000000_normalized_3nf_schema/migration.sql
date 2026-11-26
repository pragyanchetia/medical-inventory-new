-- Normalized 3NF Schema Migration
PRAGMA foreign_keys=OFF;

-- Drop legacy unnormalized tables if present
DROP TABLE IF EXISTS "RegistrationOtp";
DROP TABLE IF EXISTS "Memo_prices";
DROP TABLE IF EXISTS "Memo_master";
DROP TABLE IF EXISTS "Invoice_prices";
DROP TABLE IF EXISTS "Invoice_master";
DROP TABLE IF EXISTS "Vendor_master";
DROP TABLE IF EXISTS "Batches";
DROP TABLE IF EXISTS "Inventory";
DROP TABLE IF EXISTS "Shop";
DROP TABLE IF EXISTS "User";

-- Drop 3NF tables if re-running cleanly
DROP TABLE IF EXISTS "StockMovement";
DROP TABLE IF EXISTS "SalesMemoItem";
DROP TABLE IF EXISTS "SalesMemo";
DROP TABLE IF EXISTS "Doctor";
DROP TABLE IF EXISTS "Patient";
DROP TABLE IF EXISTS "PurchaseInvoiceItem";
DROP TABLE IF EXISTS "PurchaseInvoice";
DROP TABLE IF EXISTS "Vendor";
DROP TABLE IF EXISTS "Batch";
DROP TABLE IF EXISTS "Medicine";
DROP TABLE IF EXISTS "Manufacturer";

CREATE TABLE "Shop" (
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
);
CREATE UNIQUE INDEX "Shop_gstin_key" ON "Shop"("gstin");
CREATE UNIQUE INDEX "Shop_dlNo_key" ON "Shop"("dlNo");

CREATE TABLE "User" (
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
);
CREATE UNIQUE INDEX "User_loginId_key" ON "User"("loginId");
CREATE INDEX "User_shopId_idx" ON "User"("shopId");

CREATE TABLE "Manufacturer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "Manufacturer_name_key" ON "Manufacturer"("name");

CREATE TABLE "Medicine" (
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
);
CREATE UNIQUE INDEX "Medicine_name_key" ON "Medicine"("name");
CREATE INDEX "Medicine_manufacturerId_idx" ON "Medicine"("manufacturerId");

CREATE TABLE "Batch" (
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
);
CREATE UNIQUE INDEX "Batch_medicineId_batchNo_key" ON "Batch"("medicineId", "batchNo");
CREATE INDEX "Batch_medicineId_idx" ON "Batch"("medicineId");
CREATE INDEX "Batch_expiryDate_idx" ON "Batch"("expiryDate");
CREATE INDEX "Batch_isActive_quantity_idx" ON "Batch"("isActive", "quantity");

CREATE TABLE "Vendor" (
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
);
CREATE UNIQUE INDEX "Vendor_vendorCode_key" ON "Vendor"("vendorCode");
CREATE UNIQUE INDEX "Vendor_name_key" ON "Vendor"("name");
CREATE UNIQUE INDEX "Vendor_dlNo_key" ON "Vendor"("dlNo");
CREATE UNIQUE INDEX "Vendor_gstin_key" ON "Vendor"("gstin");

CREATE TABLE "PurchaseInvoice" (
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
);
CREATE UNIQUE INDEX "PurchaseInvoice_invoiceNo_key" ON "PurchaseInvoice"("invoiceNo");
CREATE INDEX "PurchaseInvoice_vendorId_idx" ON "PurchaseInvoice"("vendorId");
CREATE INDEX "PurchaseInvoice_invoiceDate_idx" ON "PurchaseInvoice"("invoiceDate");

CREATE TABLE "PurchaseInvoiceItem" (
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
);
CREATE INDEX "PurchaseInvoiceItem_purchaseInvoiceId_idx" ON "PurchaseInvoiceItem"("purchaseInvoiceId");
CREATE INDEX "PurchaseInvoiceItem_batchId_idx" ON "PurchaseInvoiceItem"("batchId");

CREATE TABLE "Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE INDEX "Patient_phone_idx" ON "Patient"("phone");
CREATE INDEX "Patient_name_idx" ON "Patient"("name");

CREATE TABLE "Doctor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "specialization" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "Doctor_name_key" ON "Doctor"("name");

CREATE TABLE "SalesMemo" (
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
);
CREATE UNIQUE INDEX "SalesMemo_memoNo_key" ON "SalesMemo"("memoNo");
CREATE INDEX "SalesMemo_memoDate_idx" ON "SalesMemo"("memoDate");
CREATE INDEX "SalesMemo_patientId_idx" ON "SalesMemo"("patientId");
CREATE INDEX "SalesMemo_doctorId_idx" ON "SalesMemo"("doctorId");

CREATE TABLE "SalesMemoItem" (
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
);
CREATE INDEX "SalesMemoItem_salesMemoId_idx" ON "SalesMemoItem"("salesMemoId");
CREATE INDEX "SalesMemoItem_batchId_idx" ON "SalesMemoItem"("batchId");

CREATE TABLE "StockMovement" (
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
);
CREATE INDEX "StockMovement_batchId_createdAt_idx" ON "StockMovement"("batchId", "createdAt");
CREATE INDEX "StockMovement_referenceType_referenceId_idx" ON "StockMovement"("referenceType", "referenceId");

PRAGMA foreign_keys=ON;
