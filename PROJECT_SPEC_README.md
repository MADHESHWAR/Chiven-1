# CHIVEN SPINNING – STOCK MANAGEMENT SYSTEM

A complete, from-scratch project blueprint, feature specification, and technical guide for building the **CHIVEN SPINNING – Stock Management System**.

---

## 1. What Is This Project?

**CHIVEN SPINNING – Stock Management System** is a full-stack web application built for a textile spinning company (**CHIVEN SPINNING**) to manage store inventory, raw materials, yarn, cones, spares, and consumables.

It replaces manual paper stock registers and error-prone spreadsheets with a clean, reliable, browser-based system designed so a single non-technical store employee can operate it accurately every day.

---

## 2. Main Goal of the Project

The primary goal is **100% accurate, auditable, and zero-drift stock accounting** for a textile spinning mill while keeping the user interface simple and practical:

1. **Eliminate Manual Calculation Errors:** Automatically compute opening stock, accepted receipts, issues, quality rejections, returned materials, and closing stock from an immutable transaction ledger.
2. **Prevent Physical Stock Mix-Ups:** Strictly separate **Available Stock**, **Pending Returned Materials**, and **Rejected Stock** so unusable or uninspected material is never accidentally issued to production.
3. **Prevent Negative Stock & Double Deductions:** Enforce all stock rules atomically on the backend inside database transactions.
4. **Match Existing Mill Workflows:** Provide a 12-column **Stock Register** matching the client's existing register format, plus one-click **Excel** and **PDF** reports.
5. **Run Reliably Self-Hosted:** Operate on a local Windows office computer with local PostgreSQL, automatic startup, daily backups, and secure remote access via Cloudflare Tunnel—with zero cloud database fees.

---

## 3. Technology Stack

### Frontend
- **React (Vite)** with **JavaScript** (no TypeScript)
- **Tailwind CSS** for a clean, light-theme, responsive UI (navy blue & blue accents, white cards, subtle grey borders)
- **Lucide React** for crisp UI icons
- **Recharts** for dashboard stock movement charts

### Backend
- **Node.js** + **Express.js** (JavaScript)
- **Prisma ORM** with **PostgreSQL** (hosted locally on Windows)
- **bcrypt** for password hashing
- **express-session** + **connect-pg-simple** for PostgreSQL-backed authentication sessions
- **Helmet** & **CORS** for HTTP security

### Reporting & Bulk Data
- **ExcelJS** for Excel (`.xlsx`) template generation, validation/import, and report exports
- **PDFKit** for formatted PDF stock reports
- **Multer** for in-memory Excel file upload handling

### Self-Hosted Operations (Windows Office PC)
- **PM2** (`ecosystem.config.cjs`) for automatic process restarts and log management
- **Windows Task Scheduler** for boot auto-start and daily `pg_dump` backups
- **Cloudflare Tunnel (`cloudflared`)** for secure HTTPS remote access without exposing PostgreSQL

---

## 4. Core Stock Accounting Rules (Non-Negotiable)

Every stock movement in the system must obey these 12 rules on the backend:

1. **Opening Stock** is the initial available quantity and is recorded as an initial `OPENING` stock transaction.
2. **Accepted Receipts** (`Received Qty - Quality Rejection Qty`) increase **Available Stock**.
3. **Receipt Rejections** never increase Available Stock.
4. **Issues** reduce **Available Stock** and are blocked if `Issued Qty > Available Stock`.
5. **Returned Materials** from departments remain separate in **Pending Inspection** (`pendingReturnStock`) until inspected.
6. **Approved Returns** move quantity from Pending Return into **Available Stock**.
7. **Rejected Returns** move quantity from Pending Return into **Rejected Stock**.
8. **Quality Rejection from Existing Available Stock** reduces Available Stock and increases Rejected Stock.
9. **Rejected Stock** is never counted as Available Stock.
10. **Supplier Returns and Disposals** deduct from the selected physical stock category (Rejected Stock or Available Stock).
11. **No Double Deduction:** When previously issued material is returned and later rejected, Available Stock is not deducted a second time.
12. **No Negative Stock:** Available, Pending Return, and Rejected stock balances can never become negative.

---

## 5. Complete Feature List

### 5.1 Authentication & Security
- Single authorized user account initially (expandable later), created via CLI (`npm run create-admin`).
- **No public registration page.**
- Secure session login/logout with `bcrypt` password hashing and password change in Settings.
- All backend API routes protected by session middleware; all inputs validated on the backend.

### 5.2 Navigation Structure
Simple 7-item sidebar (desktop) and slide-out drawer (mobile):
1. **Dashboard**
2. **Inventory**
3. **Stock Register**
4. **Stock Transactions**
5. **Quality & Returns**
6. **Reports**
7. **Settings**

### 5.3 Dashboard
- Live database KPIs:
  - Total Items
  - Total Available Stock
  - Total Stock Received
  - Total Stock Issued
  - Pending Returned Materials (with pending inspection count)
  - Total Rejected Stock
  - Low-Stock Items count
- 6-month **Monthly Stock Movement** bar chart (Accepted Received vs. Issued vs. Rejected).
- **Low-Stock Alerts** list highlighting items at or below threshold.
- **Recent Stock Transactions** table.
- **Quick Action Buttons:** Receive Stock, Issue Stock, Return Material, View Reports.

### 5.4 Inventory Management
- Fields: `Item Code`, `Item Name / Description`, `Unit` (Kg, Gram, Metre, Cone, Bag, Box, Piece, Roll, Litre, Set, Pack, Bobbin, Drum), `Opening Stock`, `Available Stock`, `Pending Return Stock`, `Rejected Stock`, `Low-stock Threshold`, `Remarks`.
- Add new item (records `OPENING` transaction automatically).
- Edit item metadata (explicitly blocks manual overwriting of calculated stock balances).
- View item details modal and item-wise transaction history modal.
- Duplicate `Item Code` prevention (case-insensitive).
- Search by Item Code or Item Name, plus "Low-Stock Only" filter.
- Checkbox multi-select bulk delete (soft-deletes active items while preserving historical transactions).
- Export current inventory to Excel (`.xlsx`).

### 5.5 Stock Transactions
Three dedicated forms with confirmation modals before saving:
- **A. Receive Stock:** Date, Item Code/Description, Supplier (optional), Received Qty, Quality Rejection Qty, live calculated `Accepted Qty = Received - Rejection`, Rejected Material handling (`Retain as Rejected Stock` vs `Return to Supplier Immediately`), Remarks.
- **B. Issue Stock:** Date, Item Code/Description, live display of current available balance, Issued Qty (blocks excess issue), Issued To / Department, Remarks.
- **C. Return Material:** Date, Item Code/Description, Returned Qty, Returned From, Remarks (stores into Pending Inspection).

### 5.6 Quality & Returns Inspection
- **Pending Returned Materials Queue:** Inspect pending returns and click **APPROVE** (transfers to Available Stock) or **REJECT** (transfers to Rejected Stock).
- **Reject from Available Stock:** Move damaged/defective stock from Available Stock into Rejected Stock with reason and remarks.
- **Return to Supplier / Dispose:** Remove retained Rejected Stock (or Available Stock) via Supplier Return or Scrap/Disposal.
- **Inspection History Log:** Full audit log of all inspections and dispositions.

### 5.7 Stock Register
Matches the mill's 12-column physical register format:
1. `S.No.`
2. `Date`
3. `Item Code`
4. `Item / Description`
5. `Unit`
6. `Opening Stock`
7. `Received Qty`
8. `Issued Qty`
9. `Quality Rejection Qty`
10. `Returned Material Qty`
11. `Closing Stock`
12. `Remarks`

- Filters: **Month**, **Year**, **Item Code**, **Item Name**.
- Dynamically computes period Opening Stock and Closing Stock from the transaction ledger.
- Displays an **Item-wise Period Summary** table and exports to Excel (`.xlsx`).

### 5.8 Excel Bulk Import & Export
- Downloadable `.xlsx` templates for **Items & Opening Stock** and **Stock Transactions**.
- Upload & **Validate & Preview** before committing: highlights valid vs. invalid rows with exact row-level error messages.
- SHA-256 file hash check prevents accidental duplicate imports of the same file.
- Records full **Excel Import History**.

### 5.9 Reports & Downloads
7 built-in reports with on-screen preview and **Excel (`.xlsx`)** + **PDF (`.pdf`)** downloads:
1. Current Inventory Report
2. Daily Stock Report
3. Monthly Stock Report
4. Yearly Stock Report
5. Item-wise Stock Report
6. Quality Rejection Report
7. Returned Material Report

All PDFs include the **CHIVEN SPINNING – STOCK MANAGEMENT REPORT** header, report title, period, generation date, and paginated landscape tables.

---

## 6. Database Models (Prisma + PostgreSQL)

- **`User`**: Authorized staff credentials (`username`, `fullName`, `role`, `passwordHash`, `isActive`, `lastLoginAt`).
- **`Item`**: Item master + separate balances (`openingStock`, `availableStock`, `pendingReturnStock`, `rejectedStock`, `lowStockThreshold`, `isActive`).
- **`StockTransaction`**: Immutable ledger with `type`, `quantity`, `receivedQty`, `rejectedQty`, `acceptedQty`, exact deltas (`availableDelta`, `pendingReturnDelta`, `rejectedDelta`), post-transaction snapshots (`availableAfter`, `pendingReturnAfter`, `rejectedAfter`), `departmentOrParty`, `remarks`, `referenceKey` (idempotency), and `importId`.
- **`QualityInspection`**: Tracks `RETURN_MATERIAL`, `RECEIPT_REJECTION`, and `AVAILABLE_STOCK` inspections with `status` (`PENDING`, `APPROVED`, `REJECTED`) and `disposition` (`RETAINED`, `RETURNED_TO_SUPPLIER`, `DISPOSED`).
- **`ExcelImportHistory`**: Tracks uploaded file name, SHA-256 `fileHash`, `importType`, row counts, status, and user.

---

## 7. Building & Running From Scratch (Summary)

1. **Database:** Install PostgreSQL locally (bound to `127.0.0.1:5432`) and create `chiven_user` + `chiven_stock`.
2. **Backend Setup:**
   ```powershell
   cd backend
   npm install
   Copy-Item .env.example .env   # Configure DATABASE_URL and SESSION_SECRET
   npx prisma generate
   npx prisma migrate deploy
   npm run create-admin
   ```
3. **Frontend Setup:**
   ```powershell
   cd ../frontend
   npm install
   npm run build   # Or `npm run dev` during development
   ```
4. **Verify:** Run `npm test` in `backend/` against a test database to verify all stock rules, Excel import/export, and PDF generation.
5. **Production Hosting:** Run via PM2 (`ecosystem.config.cjs`), configure Windows Task Scheduler (`deploy/setup-windows-tasks.ps1`) for auto-start and daily backups, and connect a persistent named Cloudflare Tunnel (`deploy/cloudflared-config.example.yml`).
