# RestaurantOS

A full-stack multi-tenant SaaS restaurant management platform. Restaurant owners and staff can manage orders, menus, reservations, customers, finances, and their team — all in one command center.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, routes at `/api`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — session signing secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + shadcn/ui + Recharts
- API: Express 5 (at `/api`)
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec → React Query hooks + Zod schemas)
- Auth: Bearer token (JWT-like random token stored in localStorage, validated against `sessions` table)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/restaurant-saas/src/pages/` — all frontend pages (login, register, dashboard, orders, menu, reservations, finance, customers, team, subscription, admin)
- `artifacts/restaurant-saas/src/components/layout/SidebarLayout.tsx` — main authenticated layout with nav sidebar
- `artifacts/restaurant-saas/src/components/auth/AuthContext.tsx` — auth state via `useGetMe` hook
- `artifacts/restaurant-saas/src/main.tsx` — sets up `setAuthTokenGetter` for Bearer token auth
- `artifacts/api-server/src/routes/` — all API route files (auth, dashboard, orders, menu, reservations, finance, customers, team, billing, admin)
- `lib/api-client-react/src/generated/api.schemas.ts` — TypeScript types (source of truth for API shapes)
- `lib/api-zod/src/generated/` — Zod schemas for request/response validation
- `lib/db/src/schema.ts` — DB schema (Drizzle)

## Architecture decisions

- Contract-first: OpenAPI spec → Orval codegen → React Query hooks + Zod schemas used on both client and server
- Multi-tenant: all tables include `companyId` for row-level isolation; `requireAuth` middleware extracts company from session
- Bearer token auth (stored in localStorage) instead of cookies, since the API and frontend can be on different paths
- `setAuthTokenGetter` registered in `main.tsx` so all generated API hooks automatically send `Authorization: Bearer <token>`
- Admin routes gated by `user.role === "owner"` on both server and client

## Product

- **Auth**: Login / Register with 2-step plan selection
- **Dashboard**: Revenue chart, order types pie, top products, recent activity, summary KPIs
- **Orders**: List/filter/paginate orders, update status through pipeline, view order details in sheet
- **Menu**: Category sidebar + product grid, add/edit/delete categories and products, toggle availability
- **Reservations**: Calendar view, create reservations, update status (pending→confirmed→seated→completed)
- **Finance**: Revenue/expense summary, cash flow bar chart, transaction log with add transaction
- **Customers**: Searchable customer list, customer detail sheet with recent orders
- **Team**: Employee list with role management, pending invitations
- **Subscription**: Plan comparison cards, current plan details, invoice history
- **Admin**: SaaS-level metrics (MRR, ARR, churn), company list, MRR growth chart (owner-only)

## User preferences

_Populate as you build._

## Gotchas

- Always run `pnpm --filter @workspace/api-spec run codegen` after changing the OpenAPI spec
- Revenue chart uses `period` query param ("7d"|"30d"|"90d"), not `days`
- All paginated list endpoints return `{ items: [], total, page, limit }` (not `{ data: [] }`)
- `DashboardSummary` is a flat object with `totalRevenue`, `totalOrders`, etc. (not nested)
- `TopProduct` uses `id`, `name`, `totalSold`, `revenue` (not `productId`, `totalQuantity`, `totalRevenue`)
- `AdminCompany` uses `planName` (string), `mrr`, `orderCount` (not `planId`, `monthlyRevenue`)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
