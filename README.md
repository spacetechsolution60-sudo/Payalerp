# PayalERP Management v1.0

A production-oriented Retail ERP, POS, Inventory, CRM, Accounting/GST, and WooCommerce Sync platform for **Payal Trends**.

## 1. Prerequisites
- Node.js 20 LTS or newer (Node 22+ recommended)
- npm 10 or newer
- A Supabase PostgreSQL project

## 2. Configure Supabase & Environment
1. Open your Supabase project -> **Project Settings -> Database**.
2. Copy the **Transaction Pooler** connection string (port `6543`, `?pgbouncer=true&connection_limit=5`) into `DATABASE_URL` in `.env`.
3. Copy the **Direct** connection string (port `5432`) into `DIRECT_URL` in `.env`.
4. WooCommerce credentials (`WOOCOMMERCE_URL`, `WOOCOMMERCE_CONSUMER_KEY`, `WOOCOMMERCE_CONSUMER_SECRET`) are configured in `.env` on the backend.

## 3. Push Schema & Seed Database
```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

## 4. Run Locally
```bash
npm run dev
```
- **Frontend**: http://localhost:5173
- **API**: http://localhost:4000
- **Health Check**: http://localhost:4000/api/v1/health

Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.
