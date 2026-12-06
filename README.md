# Fena — Orders Management Module

**Source Code:** [https://github.com/StudentVlad5/fena-orders-module](https://github.com/StudentVlad5/fena-orders-module)

A full-stack e-commerce Orders Management module built with **Node.js, Express, TypeScript, PostgreSQL, Prisma, Redis, BullMQ, React, Vite, Tailwind CSS, and TanStack Query**.

The application demonstrates reliable order processing, inventory management, payment/refund workflows, asynchronous notifications, and defensive backend engineering. It includes financial calculations in minor currency units, transactional stock updates, Redis-backed HTTP idempotency, delayed order expiration, a periodic overdue-order sweep, and retryable email jobs.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tech Stack](#tech-stack)
3. [Key Engineering Decisions](#key-engineering-decisions)
4. [Background Workers](#background-workers)
5. [Quick Start with Docker Compose](#quick-start-with-docker-compose)
6. [Local Development Setup](#local-development-setup)
7. [Running Tests](#running-tests)
8. [API Reference](#api-reference)
9. [Assumptions and Known Trade-offs](#assumptions-and-known-trade-offs)
10. [Scalability and Future Roadmap](#scalability-and-future-roadmap)

---

## Architecture Overview

The application separates **local runtime services**, **simulated external adapters**, and **production deployment equivalents**:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           LOCAL / DOCKER COMPOSE RUNTIME                               │
│                                                                                        │
│  ┌──────────────────────┐       HTTP / REST        ┌────────────────────────────────┐  │
│  │    React Frontend    │ ───────────────────────► │       Express API Server       │  │
│  │   (Vite / Nginx)     │  Idempotency-Key header  │  Routes → Controllers → Svc    │  │
│  └──────────────────────┘                          └───────────────┬────────────────┘  │
│                                                                    │                   │
│                                    ┌───────────────────────────────┴────────────────┐  │
│                                    ▼                                                ▼  │
│                       ┌─────────────────────────┐                      ┌────────────┴─────────────┐
│                       │      PostgreSQL 16      │                      │         Redis 7          │
│                       │ • Orders & inventory    │                      │ • HTTP idempotency       │
│                       │ • Coupons & payments    │                      │ • BullMQ queues          │
│                       │ • Email audit records   │                      │ • Lua-safe worker locks  │
│                       └────────────▲────────────┘                      └────────────▲─────────────┘
│                                    │                                                │  │
│                                    └───────────────────────┬────────────────────────┘  │
│                                                            │                           │
│                                             ┌──────────────┴──────────────┐            │
│                                             │    Background Worker        │            │
│                                             │ • Delayed order expiration  │            │
│                                             │ • Periodic overdue sweep    │            │
│                                             │ • Retryable email jobs      │            │
│                                             └──────────────┬──────────────┘            │
└────────────────────────────────────────────────────────────┼───────────────────────────┘
                                                             │
                    ┌────────────────────────────────────────┴────────────────────────────────────────┐
                    ▼                                                                                 ▼
┌───────────────────────────────────────────────────────┐   ┌───────────────────────────────────────────────────────┐
│              SIMULATED ADAPTERS (IN-APP)              │   │              SIMULATED ADAPTERS (IN-APP)              │
│ • Payment Gateway Simulator (SUCCESS / FAILURE)       │   │ • SMTP Outbox Simulator (toggleable 503 via Redis)    │
│   ↳ Production target: Fena / Stripe + Webhooks       │   │   ↳ Production target: AWS SES / SendGrid + Outbox    │
└───────────────────────────────────────────────────────┘   └───────────────────────────────────────────────────────┘
```

### Layered Code Organization

#### Backend (`backend/src/`)

- `config/` — environment validation (`env.ts`), centralized constants (`constants.ts`), Prisma (`prisma.ts`), and Redis (`redis.ts`) clients.
- `types/` — domain enums (`enums.ts`), custom business errors (`errors.ts`), and TypeScript DTO interfaces (`order.types.ts`, `payment.types.ts`).
- `middlewares/` — Redis-backed `idempotency.middleware.ts` and centralized `error.middleware.ts`.
- `routes/` and `controllers/` — thin HTTP transport layer (`customers`, `orders`, `products`, `system`) with Zod request validation.
- `services/` — business logic for pricing (`pricing.service.ts`), orders/inventory (`orders.service.ts`), payments/refunds (`payments.service.ts`), customers/products, and SMTP simulation (`email.service.ts`).
- `queues/` — BullMQ queue definitions (`order.queues.ts` for `order-expiration` and `order-emails`) and retry configuration.
- `utils/` — structured JSON logger (`logger.ts`) and background worker process (`worker.ts`) with Lua-based distributed lock management and graceful shutdown.

#### Frontend (`frontend/src/`)

- `api/` — Axios HTTP client (`client.ts`) with idempotency header injection and error extraction.
- `config/` — UI constants, polling intervals, pagination options, and backorder limits (`constants.ts`).
- `hooks/orders/` — custom React Query hooks isolating state and mutations (`useCreateOrder.ts`, `useOrdersList.ts`, `useOrderDetails.ts`).
- `components/UI/` — reusable primitive components (`Button/Button.tsx`, `Toast/Toast.tsx`).
- `components/orders/` — domain-grouped components:
  - `create_form/` — `CustomerSelector.tsx`, `ProductCatalog.tsx`, `OrderSummary.tsx`.
  - `details_form/` — `OrderInfoCard.tsx`, `PaymentAttemptsLog.tsx`, `EmailOutboxLog.tsx`, `StatusBadge.tsx`.
  - `list/` — `OrdersFiltersBar.tsx`, `OrdersSummaryBar.tsx`, `OrdersTable.tsx`, `OrdersPagination.tsx`.
- `pages/` — clean page composition (`CreateOrderPage.tsx`, `OrdersListPage.tsx`, `OrderDetailsPage.tsx`).
- `utils/` — currency and UTC date/time formatting helpers (`formatters.ts`).

---

## Tech Stack

| Area                 | Technologies                        |
| :------------------- | :---------------------------------- |
| **Backend runtime**  | Node.js 20, TypeScript              |
| **API & Validation** | Express, Zod                        |
| **ORM & Database**   | Prisma, PostgreSQL 16               |
| **Cache & Queues**   | Redis 7, BullMQ, ioredis            |
| **Frontend**         | React 19, TypeScript, Vite          |
| **Styling & State**  | Tailwind CSS, TanStack Query, Axios |
| **Testing**          | Vitest, Supertest, Testing Library  |
| **Containerization** | Docker, Docker Compose              |

---

## Key Engineering Decisions

### 1. Financial Precision with Minor Currency Units

Prices, discounts, VAT amounts, and order totals are represented as integer minor units (pence for `GBP`, cents for `EUR`). This eliminates IEEE 754 floating-point rounding discrepancies in monetary calculations.

### 2. Inventory Consistency and Overselling Prevention

- **Stock protection:** For products where backorders are disabled, `updateMany` checks `inStock >= quantity` before decrementing inventory, preventing concurrent requests from overselling remaining stock. When `allowSellingWhenOutOfStock` is enabled, pre-orders are capped by `MAX_BACKORDER_QUANTITY_PER_ITEM` (5 units).
- **Atomic single-use coupons:** A customer's discount coupon is atomically locked via `updateMany` (`expired = false` and `usedInOrderId = null`) and linked to `usedInOrderId` at order creation. Concurrent attempts to apply the same coupon fail safely with `400 Bad Request`. If an order transitions to `EXPIRED` or `REFUNDED`, the coupon lock (`usedInOrderId`, `usedAt`) is released back to the customer.

### 3. HTTP Idempotency

The following state-mutating endpoints support the `Idempotency-Key` request header:

- `POST /api/orders`
- `POST /api/orders/:id/pay`
- `POST /api/orders/:id/refund`

The Redis-backed middleware acquires an `NX` lock during processing and caches completed responses for 24 hours. Repeated requests with the same key return the cached payload along with the `X-Idempotent-Replay: true` response header.

### 4. Dual-Layer Order Expiration and Inventory Restoration

Unpaid `PENDING` orders have a 10-minute payment window (`ORDER_EXPIRATION_MINUTES`), enforced by two complementary mechanisms:

- **Delayed job:** BullMQ schedules a delayed expiration job at `createdAt + 10 minutes`.
- **Fallback sweep:** A periodic worker queries PostgreSQL for overdue `PENDING` orders (`expiresAt <= now`) sorted oldest-first (`expiresAt ASC`).

Both paths invoke the idempotent `ordersService.expireOrderIfUnpaid` transaction, ensuring safe execution even under concurrent invocations.

### 5. Asynchronous Email Outbox & Fault Isolation

Payment and refund transactions persist `EmailLog` records and enqueue BullMQ jobs (`order-emails`) with exponential backoff retries (`EMAIL_QUEUE_MAX_ATTEMPTS = 4`).

The email worker:

- Acquires a per-email Redis lock (`worker:email:lock:<emailLogId>`) and passes `emailLog.id` as an `idempotencyKey` to the provider adapter.
- Isolates external SMTP errors from PostgreSQL persistence errors so a transient database failure after SMTP dispatch does not falsely overwrite delivery diagnostics.

### 6. Structured JSON Logging

All background worker and email events emit structured JSON logs (`backend/src/utils/logger.ts`) with correlation metadata (`timestamp`, `level`, `service`, `workerInstanceId`, `orderId`, `emailLogId`, `jobId`, attempt counters, and error details).

### 7. Sequential Graceful Shutdown

On `SIGINT` or `SIGTERM`, the worker process (`backend/src/utils/worker.ts`):

1. Clears the periodic sweep timer (`clearInterval`) and signals active batch loops to stop cleanly.
2. Closes BullMQ workers (`expirationWorker.close()`, `emailWorker.close()`) so in-flight jobs finish.
3. Awaits any active sweep iteration (`activeSweepPromise`) so its `finally` block releases the Redis lock.
4. Disconnects Prisma and Redis clients within a bounded `SHUTDOWN_TIMEOUT_MS` safeguard.

---

## Background Workers

The background worker process (`backend/src/utils/worker.ts`) runs three coordinated processing paths:

### 1. Expiration Worker (`order-expiration`)

1. Reads `orderId` from the delayed BullMQ job payload.
2. Calls `ordersService.expireOrderIfUnpaid(orderId)`.
3. Logs structured confirmation if the order transitioned from `PENDING` to `EXPIRED` and stock was restored.

### 2. Overdue-Order Sweep (`SWEEP_INTERVAL_MS`)

1. Acquires a distributed Redis lock (`worker:sweep:lock`) via `SET ... EX SWEEP_LOCK_TTL_SEC NX` stamped with `WORKER_INSTANCE_ID`.
2. Queries `PENDING` orders where `expiresAt <= now`, ordered by `expiresAt ASC` and bounded by `SWEEP_BATCH_SIZE`.
3. Processes each overdue order via `expireOrderIfUnpaid` (breaking early if `isShuttingDown` is triggered).
4. Releases the lock in a `finally` block using an atomic Lua **compare-and-delete** script (`releaseLock`) that verifies `WORKER_INSTANCE_ID` ownership before calling `DEL`.

### 3. Email Worker (`order-emails`)

1. Acquires a per-email Redis lock (`worker:email:lock:<emailLogId>`). If the lock is already held by another replica, throws an error so BullMQ retries the job rather than silently dropping it.
2. Loads the `EmailLog` and order details, skipping missing records or logs already marked `SENT`.
3. Increments the persisted `attempts` counter before contacting the SMTP adapter.
4. Calls `emailService.sendSimulatedEmail` with `idempotencyKey: emailLog.id` inside an isolated `try/catch`; on SMTP failure, updates `status` (`QUEUED` or `FAILED` on final attempt) and rethrows for BullMQ exponential backoff.
5. Persists `status: SENT` and `sentAt` in PostgreSQL in a separate `try/catch` block and atomically releases the Redis lock in `finally`.

---

## Quick Start with Docker Compose

### Prerequisites

- Docker & Docker Compose

### 1. Start the Application

From the repository root:

```bash
cp .env.example .env
docker compose up --build
```

Docker Compose starts and coordinates:

- **PostgreSQL 16** and **Redis 7** (with health checks)
- **Prisma migrations & database seed**
- **Express API server** (`http://localhost:4000`)
- **Background Worker process**
- **React Frontend** (`http://localhost:3000`)

### 2. Seeded Test Accounts & Coupons

| Customer          | Email                       | Country (VAT)        | Currency | Coupons                                                          |
| :---------------- | :-------------------------- | :------------------- | :------- | :--------------------------------------------------------------- |
| **Alice Smith**   | `alice.smith@example.co.uk` | United Kingdom (20%) | `GBP`    | `WELCOME10` (10%), `TECH15` (15% electronics), `OLD20` (expired) |
| **Liam O'Connor** | `liam.oconnor@example.ie`   | Ireland (23%)        | `EUR`    | `FURN12` (12% furniture)                                         |
| **Emma Watson**   | `emma.watson@example.co.uk` | United Kingdom (20%) | `GBP`    | None                                                             |

---

## Local Development Setup

Ensure PostgreSQL 16 and Redis 7 are running locally, then start each service:

### 1. Backend & Worker

```bash
cd backend
cp .env.example .env
npm install

npx prisma migrate deploy
npx prisma db seed

# Starts both Express API and BullMQ Background Worker concurrently
npm run dev
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

---

## Running Tests

### Backend Tests

Ensure the Docker Compose stack is running (so PostgreSQL with applied migrations and Redis are available):

```bash
cd backend
npm test
```

Covers minor-unit pricing and category coupon math (`tests/pricing.service.test.ts`), concurrent overselling prevention, `Idempotency-Key` response replay, post-expiration payment rejection, email outbox logging, and full refunds with stock restoration (`tests/orders.integration.test.ts`).

### Frontend Tests

```bash
cd frontend
npm test
```

Runs unit tests for currency and UTC date formatting utilities (`tests/formatters.test.ts`) using Vitest.

---

## API Reference

| Method         | Endpoint                            | Description                                                                       |
| :------------- | :---------------------------------- | :-------------------------------------------------------------------------------- |
| `GET`          | `/api/health`                       | Service health check                                                              |
| `GET`          | `/api/customers`                    | List customers with country, currency, and coupons                                |
| `GET`          | `/api/customers/by-email?email=...` | Find customer profile by email                                                    |
| `GET`          | `/api/products`                     | List products with stock and currency-specific prices                             |
| `GET`          | `/api/orders`                       | Paginated orders list (`page`, `limit`, `status`, `customerId`) + currency totals |
| `GET`          | `/api/orders/:id`                   | Full order details, line items, payment attempts, and email logs                  |
| `POST`         | `/api/orders`                       | Create order, reserve stock, schedule expiration (`Idempotency-Key`)              |
| `POST`         | `/api/orders/:id/pay`               | Simulate payment (`SUCCESS` / `FAILURE`) & queue email (`Idempotency-Key`)        |
| `POST`         | `/api/orders/:id/refund`            | Process full refund, restore stock, & queue email (`Idempotency-Key`)             |
| `GET` / `POST` | `/api/system/email-simulation`      | Read or toggle simulated SMTP 503 failure across API and Worker via Redis         |

---

## Assumptions and Known Trade-offs

- **Customer-Bound Country & Currency:** The customer's delivery country and order currency are fixed attributes of the `Customer` entity rather than per-checkout overrides. Products without a configured price in the customer's currency cannot be ordered.
- **Single Coupon & Full Refunds:** Only one valid, unused coupon (`usedInOrderId = null`) can be applied per order. Refunds operate on the full order, returning all reserved item quantities to inventory and releasing the applied coupon so the customer can reuse it on a future order.
- **UTC Standardization:** All timestamps are persisted in PostgreSQL in UTC and rendered explicitly in UTC (`DD MMM YYYY, HH:mm:ss UTC`) across the UI to avoid timezone ambiguity.
- **Email Outbox Consistency:** `EmailLog` records are created inside the payment/refund database transaction, followed by enqueuing a BullMQ job. Replacing direct enqueuing with a **Transactional Outbox** poller or CDC (Debezium) would eliminate the narrow failure window where Redis becomes unreachable immediately after a PostgreSQL commit.
- **Distributed Lock Scope:** Redis Lua locks coordinate worker instances, while database transactions and atomic conditional updates remain the primary source of truth for inventory and order state transitions.
- **External Delivery Guarantees:** While `emailLog.id` is passed as an idempotency key to the email service, true exactly-once delivery depends on the external SMTP/HTTP provider honoring that idempotency key if a worker crashes after provider acceptance and before PostgreSQL commits `SENT`.

---

## Scalability and Future Roadmap

### Technical Scalability

- **Stateless Horizontal Scaling:** API and worker processes hold no in-memory business state (locks, idempotency cache, and simulation flags live in Redis/PostgreSQL), enabling independent horizontal scaling behind a load balancer or Kubernetes HPA/KEDA autoscaler.
- **Transactional Outbox / CDC:** Introduce a database-backed outbox poller or Debezium/Kafka pipeline to reliably publish email and domain events after PostgreSQL commits.
- **Database Optimization:** Add composite indexes (`[customerId, createdAt]`, `[status, expiresAt]`), partition high-volume audit tables (`orders`, `payment_attempts`, `email_logs`), and route reporting aggregations to PostgreSQL read replicas.
- **Observability:** Add OpenTelemetry distributed tracing (`traceId` across React, Express, BullMQ, and Worker) and Prometheus/Grafana metrics for queue lag, lock contention, and payment latency.

### Planned Feature Extensions

- **Real Payment Gateway Integration:** Connect a live payment provider (e.g., Fena Open Banking API, Stripe, Adyen) with HMAC webhook signature verification and webhook event deduplication.
- **Partial Refunds & Order Cancellation:** Add `PARTIALLY_REFUNDED` and `CANCELLED` states with line-item refund entities (`Refund`, `RefundItem`) that proportionally recalculate discounts, VAT, and stock restoration.
- **Multi-Warehouse Inventory:** Introduce warehouse-specific stock tables (`WarehouseStock`) and explicit time-bound `StockReservation` records.
- **Advanced Promotions & Tax Rules:** Support fixed-amount coupons, per-customer redemption limits, minimum order thresholds, and product-level VAT categories (standard, reduced, zero-rated).
- **Authentication, RBAC & Operations Tooling:** Add JWT/OAuth role-based access control separating customer portals from admin operations, including one-click manual retry actions for `FAILED` email jobs.

## AI-Assisted Development

AI tools (ChatGPT, Gemini, and GitHub Copilot) were used as engineering accelerators while keeping architectural design and critical concurrency logic under manual control:

- **Where AI accelerated delivery:** Scaffolding Prisma schema migrations, Zod validation schemas, Express route/controller boilerplate, Vitest integration test fixtures, and auditing Docker/TypeScript build configurations.
- **Manual architecture & verification:** Financial arithmetic in integer minor units, atomic conditional database updates (`updateMany`) for stock overselling and single-use coupon locking, Redis Lua compare-and-delete lock ownership, sequential graceful shutdown ordering, and end-to-end runtime validation.
