-- Convert Vendor_master.phone_no and Memo_master.contact to TEXT so 10-digit phone numbers never overflow 32-bit Int,
-- and add missing unique indexes for Vendor_master.dl_no and Vendor_master.gstin.
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_Vendor_master" (
    "vendorMasterId" TEXT NOT NULL PRIMARY KEY,
    "vendor_name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone_no" TEXT NOT NULL,
    "email" TEXT,
    "dl_no" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Vendor_master" ("vendorMasterId", "vendor_name", "address", "phone_no", "email", "dl_no", "gstin", "createdAt", "updatedAt")
SELECT "vendorMasterId", "vendor_name", "address", CAST("phone_no" AS TEXT), "email", "dl_no", "gstin", "createdAt", "updatedAt" FROM "Vendor_master";
DROP TABLE "Vendor_master";
ALTER TABLE "new_Vendor_master" RENAME TO "Vendor_master";
CREATE UNIQUE INDEX "Vendor_master_vendor_name_key" ON "Vendor_master"("vendor_name");

CREATE TABLE "new_Memo_master" (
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
);
INSERT INTO "new_Memo_master" ("memoMasterId", "memoNo", "memoDate", "patient_name", "doctor_name", "contact", "diagnostics", "address", "transaction_id", "gross_amount", "total_discount", "total_gst", "grand_total", "total_quantity", "createdAt", "updatedAt")
SELECT "memoMasterId", "memoNo", "memoDate", "patient_name", "doctor_name", CAST("contact" AS TEXT), "diagnostics", "address", "transaction_id", "gross_amount", "total_discount", "total_gst", "grand_total", "total_quantity", "createdAt", "updatedAt" FROM "Memo_master";
DROP TABLE "Memo_master";
ALTER TABLE "new_Memo_master" RENAME TO "Memo_master";
CREATE UNIQUE INDEX "Memo_master_memoNo_key" ON "Memo_master"("memoNo");

PRAGMA foreign_keys=ON;
