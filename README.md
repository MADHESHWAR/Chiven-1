# CHIVEN SPINNING – Stock Management System

A production-grade Stock Management & Statutory Register System built with **React + Vite + Tailwind CSS**, **Firebase Authentication & Cloud Firestore**, and **Vercel Serverless Functions** using the **Firebase Admin SDK**.

---

## 1. Key Features & Navigation
1. **Dashboard:** Real-time Firestore KPIs (total active items, stock grouped by unit, today's received/issued quantities, pending return inspections, quality rejection summary, low-stock alerts, recent transactions) and 6-month Recharts movement graphs.
2. **Inventory:** Manage materials (`itemCode`, `name`, `description`, `category`, `storeRackNo`, `unit`, `openingStock`, `currentStock`, `pendingReturnStock`, `rejectedStock`, `lowStockLimit`, `remarks`, `isActive`). Enforces case-insensitive unique item codes, blocks manual edits to calculated stock balances, and safely deactivates items without deleting ledger history. Supports units `Kg`, `Gram`, `Nos`, `Piece`, `Box`, `Bag`, `Roll`, `Metre`, `Litre`, `Set`, `Cone`, and `Pack`.
3. **Purchases / Received:** Record incoming stock with optional unit price, live calculated total amount, supplier, invoice number, confirmation modal, and idempotency protection.
4. **Issues / Sales & Adjustments:** Record customer sales, department material issues, and internal stock adjustments (`ADJUSTMENT_IN` / `ADJUSTMENT_OUT` with mandatory explanations). Blocks negative balances atomically.
5. **Returns Management:**
   - **Return to Store (`CUSTOMER_RETURN`):** Supports `PENDING`, `ACCEPTED`, and `REJECTED` inspection statuses. Uninspected (`PENDING`) and `REJECTED` returns never increase Available Stock.
   - **Pending Inspection Queue:** Accept or reject pending returned quantities (`RETURN_ACCEPTED` / `RETURN_REJECTED`).
   - **Supplier Return (`PURCHASE_RETURN`):** Deducts Available Stock once and records `[Supplier Return]` in the register Remarks column.
6. **Quality Rejection:** Record `QUALITY_REJECTION` with reason, optional link to an original receipt (preventing double-rejection beyond remaining unrejected quantity), and explicit control over whether the rejected quantity is deducted from Available Stock.
7. **Stock Maintenance Register:** Reconstructs historical period Opening and Closing balances chronologically from the immutable transaction ledger (independent of today's `currentStock`) with filters for Month, Year, Store / Rack No., Item Code, Category, and zero-movement carryover items. Preserves the exact 12-column register layout:
   1. `S.No.`
   2. `Date`
   3. `Item Code`
   4. `Item / Description`
   5. `Unit`
   6. `Opening Stock`
   7. `Received (Qty)`
   8. `Issued (Qty)`
   9. `Quality Rejection (Qty)`
   10. `Returned Material (Qty)`
   11. `Closing Stock`
   12. `Remarks`
   Includes **CHIVEN SPINNING** heading, `Prepared By`, `Checked By`, and `Authorized Signature` footer, plus multi-page Landscape A4 PDF (`jsPDF` + `jspdf-autotable`) and Excel (`.xlsx` via `ExcelJS`) exports.
8. **Stock History:** Instant client-side search + server-indexed filters by date range, item, and transaction type.
9. **Reports (10 Built-in Reports):** Monthly Stock Maintenance Register, Yearly Stock Maintenance Register, Item-wise Stock Ledger, Received Stock Report, Issued Stock Report, Quality Rejection Report, Returned Material Report, Supplier Return Report, Current Stock Report, and Low Stock Report — all exportable to **PDF** and **Excel (`.xlsx`)** with formula-injection sanitization.
10. **Settings:** Configure app brand name, company logo URL, printed register heading/contact fields, view user profile, change password via Firebase re-authentication, and sign out.

---

## 2. Stock Accounting Formula & Ledger Rules
$$\text{Closing Stock} = \text{Opening Stock} + \text{Received} - \text{Issued} - \text{Quality Rejection (from Available)} + \text{Accepted Returned Material}$$

- **Transaction Types:** `OPENING`, `PURCHASE`, `SALE`, `ISSUE`, `CUSTOMER_RETURN`, `RETURN_ACCEPTED`, `RETURN_REJECTED`, `QUALITY_REJECTION`, `PURCHASE_RETURN`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`.
- **Atomic Concurrency & Deduplication:** All stock mutations execute inside Firestore `db.runTransaction(...)` using `decimal.js` arithmetic and `idempotencyKeys` documents.
- **Role Permissions:** Only active users with `ADMIN`, `STAFF`, or `STORE_KEEPER` roles can execute stock mutations.

---

## 3. Project Folder Structure
```text
├── api/
│   ├── _lib/
│   │   ├── firebaseAdmin.js       # Server-only Firebase Admin SDK init
│   │   ├── http.js                # ID token verification, role guard, error handling
│   │   ├── stockEngine.js         # Decimal-safe atomic stock engine
│   │   └── registerEngine.js      # Historical 12-column register reconstruction
│   ├── auth/me.js
│   ├── items/
│   │   ├── index.js               # GET active items, POST new item + OPENING txn
│   │   └── [id].js                # GET details/history, PATCH metadata, DELETE soft-deactivate
│   ├── transactions/
│   │   ├── index.js               # GET indexed/filtered transaction history
│   │   ├── purchase.js
│   │   ├── sale.js
│   │   ├── issue.js
│   │   ├── return.js
│   │   ├── return-inspect.js
│   │   ├── quality-rejection.js
│   │   └── adjustment.js
│   ├── reports/
│   │   ├── register.js            # GET 12-column Stock Maintenance Register
│   │   └── summary.js             # GET Dashboard KPIs & 10 reports
│   └── settings.js                # GET/PATCH company & register heading settings
├── src/
│   ├── components/                # ConfirmModal, Modal, Pagination, StatusBadge
│   ├── context/                   # AuthContext (session cache + parallel load), ToastContext
│   ├── firebase/config.js         # Firebase Web SDK init from VITE_FIREBASE_*
│   ├── layouts/AppLayout.jsx      # 10-item responsive sidebar & header
│   ├── pages/                     # Lazy-loaded route pages
│   ├── services/apiClient.js      # Bearer token injection, GET cache & deduplication
│   └── utils/                     # format.js, lazy ExcelJS/jsPDF exporters.js
├── tests/
│   ├── stockEngine.test.js
│   ├── registerAndExports.test.js
│   └── apiAndSecurity.test.js
├── firestore.rules                # Client read-only rules for active users; server-only writes
├── firestore.indexes.json         # Composite indexes for items & transactions
├── firebase.json & .firebaserc
├── vercel.json                    # SPA fallback & /api/* routing
└── vite.config.js                 # Code-split chunks + local /api/* dev middleware
```

---

## 4. Performance Optimizations
- **Route & Library Code-Splitting:** Every page is lazy-loaded with `React.lazy()`, and heavy export libraries (`exceljs`, `jspdf`, `jspdf-autotable`) are loaded dynamically only when exporting.
- **Vendor Chunking:** `react-vendor`, `firebase-vendor`, `charts-vendor`, and `icons-vendor` are separated in `vite.config.js`.
- **Auth Hydration & API Cache:** `AuthContext` caches verified profiles in `sessionStorage` and refreshes `users/{uid}` + `settings/company` in parallel; `apiClient.js` caches and deduplicates `GET` requests across tabs and invalidates automatically on mutations.
- **Indexed Firestore Queries:** API endpoints query composite indexes (`isActive + itemCode`, `itemId + transactionDate`, `type + transactionDate`) and skip unnecessary collection reads per report type.

---

## 5. Environment Setup & Running Locally

### 1. Environment Variables (`.env`)
Copy `.env.example` to `.env` and set your Firebase Web SDK keys (`VITE_FIREBASE_*`) and Firebase Admin SDK credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`). Never commit `.env` or service account JSON files.

### 2. Provisioning an Authorized User (No Public Registration)
1. Enable **Email/Password** in **Firebase Console → Authentication** and create a user. Copy its **UID**.
2. In **Firestore Database**, create `users/{UID}`:
   ```json
   {
     "uid": "<USER_UID>",
     "name": "Store Administrator",
     "email": "admin@gmail.com",
     "role": "ADMIN",
     "isActive": true
   }
   ```
3. Publish `firestore.rules` and the 4 composite indexes from `firestore.indexes.json` via Firebase Console or:
   ```bash
   npx -y firebase-tools@latest deploy --only firestore
   ```

### 3. Local Development, Testing & Production Build
```bash
npm install
npm run dev       # Starts Vite + local /api/* serverless middleware on http://localhost:5173
npm test          # Runs 12 automated tests (accounting rules, concurrency, register, PDF/Excel, API auth)
npm run build     # Builds optimized production bundle into dist/
```

---

## 6. Deploying to Vercel
1. Push the repository to Git (ensure `.env` and `*-firebase-adminsdk-*.json` are ignored).
2. Import the project into **Vercel** (Framework Preset: **Vite**).
3. Add all `VITE_FIREBASE_*` and server-only `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` variables in **Vercel → Project Settings → Environment Variables**.
4. Deploy with `npx vercel --prod` (or Git integration) and add your `*.vercel.app` hostname under **Firebase Console → Authentication → Settings → Authorized domains**.
