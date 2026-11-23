# Medical Store RMS — Retail & Inventory Management Suite

A full-stack desktop application for pharmacy retail, wholesale purchase invoicing, batch-level inventory tracking, customer memo billing, and local SQLite backup/restore — packaged as a standalone Windows desktop installer with **Tauri v2**, **Next.js 14**, **Express**, and **Prisma (SQLite)**.

---

## Download (Windows Installer)

Download and run the pre-built Windows x64 installer directly from this repository:

- **[Medical-Store-RMS-1.0.0-x64-setup.exe](./releases/Medical-Store-RMS-1.0.0-x64-setup.exe)** (NSIS x64 Setup, ~29 MB)

> No external Node.js, database server, or runtime installation is required. The installer bundles the UI, a self-contained Node.js SEA backend sidecar, and a pristine SQLite template database.

---

## Key Features

- **Role-Based Access Control (Admin & Employer)**
  - One-time **Shop & Admin registration** with 6-digit OTP verification.
  - Admin can create, enable/disable, reset passwords for, and delete **Employer (`empId`)** accounts, as well as edit shop details (GSTIN, D.L. No., address, contacts).
- **Inventory & Batch Management**
  - Track medicines by batch number, expiry date, rack/location, HSN code, pack, manufacturer, MRP, purchase rate, GST %, and discount %.
  - Live logistics indicators for total stock, stock valuation, low-stock alerts, and expiring-soon batches (within 45 days).
  - Admin quick stock top-up and batch deletion with automatic `Inventory.total_stock` synchronization.
- **Wholesaler & Purchase Invoicing**
  - Register wholesalers with unique ID, name, D.L. No., GSTIN, and phone number.
  - Create purchase invoices that atomically increment batch and total inventory stock and generate printable vendor receipts.
- **Customer Memos & Billing**
  - Auto-generated collision-free memo numbers prefixed by shop initials and `YYMM`.
  - Real-time rupee-accurate gross, discount, GST, and grand total calculation.
  - Atomic stock deduction with stock-cap validation (prevents overselling / negative stock).
  - Admin memo editing (within a 10-day window) with automatic inventory stock delta reconciliation and printable customer receipts.
- **Searchable Data Tables & CSV Export**
  - Dedicated views for Inventory, Wholesalers, Purchases, Sells (with top-selling summary), and Memos, with multi-field filtering, pagination, and one-click CSV export.
- **Safe Database Backup & Restore**
  - Admin-only `.db` backup download and restore.
  - Validates SQLite file headers, clears stale WAL/SHM files, verifies schema integrity, and automatically rolls back to the previous database if restore fails.

---

## Architecture

| Layer | Technology | Role |
| --- | --- | --- |
| **Desktop Shell** | Tauri v2 (Rust) | Native Windows window, single-instance guard, sidecar lifecycle management (`src-tauri/`) |
| **Frontend UI** | Next.js 14 (App Router), Tailwind CSS, Radix UI, MUI, Zod | Static exported UI (`frontend/out/`) loaded inside the Tauri WebView |
| **Backend Sidecar** | Express, TypeScript, Prisma ORM, SQLite, Node 22 SEA | Bundled into a standalone executable (`backend-x86_64-pc-windows-msvc.exe`) listening on `127.0.0.1:4000` |

### Desktop Data & Logs Directory (Windows)

On first launch, the desktop app initializes writable folders under `%APPDATA%\com.medstore.rms\`:

- `database\shop.db` — Local SQLite database (bootstrapped from the bundled empty `template.db`)
- `config\jwt-secret.key` — Per-installation persistent JWT signing secret
- `config\.env` — Optional SMS provider configuration (`SMS_PROVIDER`, `TWILIO_*`, or `FAST2SMS_API_KEY`)
- `logs\latest-otp.txt` — Local OTP code file when registering Admin without an external SMS gateway
- `logs\backend.log` — Backend sidecar stdout/stderr logs

---

## Local Development

### Prerequisites

- **Node.js 22+**
- **Rust (stable)** + **Visual Studio 2022 Build Tools** (Desktop development with C++) for Tauri builds

### Install Dependencies

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### Run Backend & Frontend Separately (Web Dev Mode)

```bash
# Terminal 1 — Backend API (http://127.0.0.1:4000)
cd backend
npx prisma generate
npm run dev

# Terminal 2 — Frontend UI (http://localhost:3000)
cd frontend
npm run dev
```

### Run Tauri Desktop Dev Mode

```bash
npm run desktop:dev
```

---

## Building the Windows Desktop Installers

### Prepare Desktop Assets Only (Icons + Sidecar + Static UI)

```bash
npm run desktop:prepare
```

This runs `scripts/build-desktop-assets.mjs`, which:
1. Extracts and generates the full Tauri icon set (`scripts/extract-icons.mjs`).
2. Bundles the backend with `esbuild`, builds the Node 22 SEA sidecar binary, stages the Prisma native engine, and creates a pristine `template.db` from all Prisma migrations (`scripts/build-sidecar.mjs`).
3. Exports the static Next.js production bundle to `frontend/out/` (`scripts/export-frontend.mjs`).

### Full Production Build (NSIS `.exe` + `.msi`)

```bash
npm run desktop:build
```

Generated artifacts:
- `src-tauri/target/release/medical-store-rms.exe`
- `src-tauri/target/release/bundle/nsis/Medical Store RMS_1.0.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/Medical Store RMS_1.0.0_x64_en-US.msi`

### Automated GitHub Actions Release

Pushing a version tag (e.g., `v1.0.0`) or manually triggering [release-desktop.yml](./.github/workflows/release-desktop.yml) automatically builds and uploads both the NSIS `.exe` and `.msi` Windows installers as workflow artifacts.

---

## Disclaimer

This project is a software development project for medical inventory workflows. It is not a certified medical device or a substitute for validated healthcare or financial systems. Review authentication, access control, data protection, backups, and deployment configuration before using it with real business or patient data.

## Author

**Pragyan Chetia**
