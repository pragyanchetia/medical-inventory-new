-- Drop old User table (already cleared of hardcoded rows) and recreate with loginId & metadata
DROP TABLE IF EXISTS "Shop";
DROP TABLE IF EXISTS "RegistrationOtp";
DROP TABLE IF EXISTS "User";

CREATE TABLE "User" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "loginId" TEXT NOT NULL,
    "name" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "User_loginId_key" ON "User"("loginId");

CREATE TABLE "Shop" (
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
);

CREATE UNIQUE INDEX "Shop_gstin_key" ON "Shop"("gstin");
CREATE UNIQUE INDEX "Shop_dl_no_key" ON "Shop"("dl_no");
CREATE UNIQUE INDEX "Shop_adminId_key" ON "Shop"("adminId");

CREATE TABLE "RegistrationOtp" (
    "otpId" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
